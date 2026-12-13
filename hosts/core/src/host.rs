//! The running game as the host holds it: the content it loaded, the quit menu,
//! and in `--dev` mode the reloading of data, rules, screens and sprites without
//! restarting.
//!
//! In dev mode the host watches a `reload` file in the content folder. When what
//! is in it changes, everything is loaded again beside the running version; the
//! new one takes over only if it loads and can describe its screen. The screen's
//! state is carried across when both versions declare the same `version` and the
//! screen has `restore`; otherwise the screen starts again. A failed reload, or
//! an error while playing, is written on the screen and the last good version
//! keeps running. Without `--dev` the file is never looked at.

use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Instant;

use crate::contract::{self, Result, Session, View};
use crate::intent::Intent;
use crate::layout::{self, Pause};
use crate::render::Canvas;
use crate::sprites::Sprites;

/// The intent a screen is sent while its view asks for `tick`.
const TICK: &str = "tick";

/// The file in the content folder whose change asks for a reload.
pub const MARKER: &str = "reload";

/// Where the game is loaded from.
pub struct Content {
    pub root: PathBuf,
    pub screens: PathBuf,
    pub sprites: PathBuf,
    pub game: String,
    pub seed: i64,
    /// The `--saves` folder; absent, nothing is read or written.
    pub saves: Option<PathBuf>,
}

impl Content {
    fn load(&self, seed: i64) -> Result<(Session, Sprites)> {
        let saved = self.saved();
        let session =
            contract::load_saved(&self.root, &self.screens, &self.game, seed, Some(&saved))?;
        Ok((session, Sprites::load(&self.sprites)?))
    }

    /// The game's own folder under `--saves`: `<saves>/<game>/`.
    fn save_dir(&self) -> Option<PathBuf> {
        self.saves.as_ref().map(|saves| saves.join(&self.game))
    }

    /// The saved texts by kind, as `<saves>/<game>/<kind>.save` holds them at
    /// start. A file that cannot be read is said of and skipped.
    fn saved(&self) -> BTreeMap<String, Vec<u8>> {
        let mut saved = BTreeMap::new();
        let Some(dir) = self.save_dir() else {
            return saved;
        };
        let Ok(entries) = fs::read_dir(&dir) else {
            return saved;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            let Some(kind) = name.strip_suffix(".save") else {
                continue;
            };
            match fs::read(&path) {
                Ok(text) => {
                    saved.insert(kind.to_string(), text);
                }
                Err(error) => {
                    println!("save {name} not read: {error}");
                    // The file is there but cannot be read: an empty text is
                    // one the screen reports as damaged and sets aside.
                    saved.insert(kind.to_string(), Vec::new());
                }
            }
        }
        saved
    }
}

/// Writes `text` to `path` as one whole step: a `.tmp` beside it first,
/// flushed to the card, then the rename, so a truncated write is never the
/// file a next start reads.
fn write_save(path: &Path, text: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut part = path.as_os_str().to_owned();
    part.push(".tmp");
    let mut file = fs::File::create(&part)?;
    file.write_all(text)?;
    file.sync_all()?;
    drop(file);
    fs::rename(&part, path)
}

struct Dev {
    marker: PathBuf,
    /// What the marker held when it was last looked at.
    seen: Option<Vec<u8>>,
    reloads: i64,
    /// Why the last reload was refused.
    refused: Option<String>,
    /// What went wrong while playing, until something next works.
    failed: Option<String>,
}

pub struct Host {
    content: Content,
    session: Session,
    sprites: Sprites,
    /// The last screen the game described.
    view: View,
    /// The pause menu's state: open with a focused row, and asking `Lose this
    /// game?` before the way home is taken.
    pause: Option<Pause>,
    dev: Option<Dev>,
    /// The text each kind's file is known to hold: what was read at start,
    /// then what each write put there, so an unchanged kind is never written.
    written: BTreeMap<String, Vec<u8>>,
    /// The kinds whose file was set aside as `.bad` already.
    aside: HashSet<String>,
    /// The kinds whose file was kept as `.bak` before the first write.
    backed: HashSet<String>,
}

/// The view with its backdrop, if it names one, made ready to draw: one the
/// sprites do not hold or cannot read is an error naming it.
fn checked(sprites: &mut Sprites, view: View) -> Result<View> {
    if let Some(name) = &view.backdrop {
        sprites.show(name)?;
    }
    if let Some(report) = view.battle.as_ref().map(|battle| sprites.show_battle(battle)).transpose()?.flatten() {
        for line in sprites.battle_log(report) {
            println!("{line}");
        }
    }
    Ok(view)
}

impl Host {
    pub fn start(content: Content, dev: bool) -> Result<Host> {
        let (session, mut sprites) = content.load(content.seed)?;
        let view = checked(&mut sprites, session.view()?)?;
        let dev = dev.then(|| {
            let marker = content.root.join(MARKER);
            // What is already there asks for nothing.
            let seen = fs::read(&marker).ok();
            Dev {
                marker,
                seen,
                reloads: 0,
                refused: None,
                failed: None,
            }
        });
        let mut host = Host {
            written: content.saved(),
            content,
            session,
            sprites,
            view,
            pause: None,
            dev,
            aside: HashSet::new(),
            backed: HashSet::new(),
        };
        host.store();
        Ok(host)
    }

    /// In dev mode, watches `marker` instead of `reload` in the content folder.
    pub fn watch(&mut self, marker: PathBuf) {
        if let Some(dev) = &mut self.dev {
            // What is already there asks for nothing.
            dev.seen = fs::read(&marker).ok();
            dev.marker = marker;
        }
    }

    pub fn is_dev(&self) -> bool {
        self.dev.is_some()
    }

    pub fn view(&self) -> &View {
        &self.view
    }

    pub fn sprites(&self) -> &Sprites {
        &self.sprites
    }

    /// What is wrong, in dev mode.
    pub fn error(&self) -> Option<&str> {
        let dev = self.dev.as_ref()?;
        dev.refused.as_deref().or(dev.failed.as_deref())
    }

    /// In dev mode an error is kept to be shown and play goes on; otherwise it
    /// ends the run.
    fn survive(&mut self, done: Result<()>) -> Result<()> {
        let Err(error) = done else { return Ok(()) };
        let Some(dev) = &mut self.dev else {
            return Err(error);
        };
        let message = self.session.locate(&error.to_string());
        println!("error {message}");
        dev.failed = Some(message);
        Ok(())
    }

    /// Asks the game for its screen again.
    pub fn refresh(&mut self) -> Result<()> {
        let done = self
            .session
            .view()
            .and_then(|view| checked(&mut self.sprites, view))
            .map(|view| self.view = view);
        self.survive(done)?;
        self.store();
        Ok(())
    }

    /// Writes the saved texts the view carries: each changed kind's
    /// `<kind>.save`, a damaged kind's file set aside as `<kind>.save.bad`,
    /// and the previous file kept as `<kind>.save.bak` before the first write
    /// of a session. With no `--saves` nothing happens; every failure is said
    /// of and play goes on.
    fn store(&mut self) {
        let Some(dir) = self.content.save_dir() else {
            return;
        };
        for kind in self.view.bad.clone() {
            if !self.aside.insert(kind.clone()) {
                continue;
            }
            let path = dir.join(format!("{kind}.save"));
            if !path.exists() {
                continue;
            }
            let mut bad = path.as_os_str().to_owned();
            bad.push(".bad");
            let _ = fs::remove_file(&bad);
            match fs::rename(&path, &bad) {
                Ok(()) => {
                    self.written.remove(&kind);
                }
                Err(error) => println!("save {kind} not set aside: {error}"),
            }
        }
        for (kind, text) in self.view.save.clone() {
            if self.written.get(&kind) == Some(&text) {
                continue;
            }
            let path = dir.join(format!("{kind}.save"));
            if path.exists() && !self.backed.contains(&kind) {
                let mut bak = path.as_os_str().to_owned();
                bak.push(".bak");
                match fs::rename(&path, &bak) {
                    Ok(()) => {
                        self.backed.insert(kind.clone());
                    }
                    Err(error) => println!("save {kind} backup failed: {error}"),
                }
            }
            match write_save(&path, &text) {
                Ok(()) => {
                    self.written.insert(kind, text);
                }
                Err(error) => println!("save {kind} not written: {error}"),
            }
        }
    }

    /// Whether the game asks for time while no button is pressed. Not while the
    /// pause menu is open, nor after an error, which asking again would repeat.
    pub fn wants_tick(&self) -> bool {
        self.view.tick && self.pause.is_none() && self.error().is_none()
    }

    /// Whether a held A should repeat: the screen asks for it, and neither the
    /// pause menu nor an error is over it.
    pub fn wants_hold(&self) -> bool {
        self.view.hold && self.pause.is_none() && self.error().is_none()
    }

    /// Gives the screen the time it asked for, as the intent `tick`, which is no
    /// button's and cannot be scripted.
    pub fn tick(&mut self) -> Result<()> {
        let done = self.session.handle(TICK);
        self.survive(done)?;
        self.refresh()
    }

    /// The screen is told `home` and the pause menu goes away.
    fn home(&mut self) -> Result<()> {
        self.pause = None;
        let done = self.session.handle(Intent::Home.name());
        self.survive(done)?;
        self.refresh()
    }

    /// Returns false when the player quits.
    pub fn apply(&mut self, intent: Intent) -> Result<bool> {
        match (self.pause, intent) {
            (None, Intent::OpenMenu) => self.pause = Some(Pause { focus: 0, asking: false }),
            // START opens the menu wherever the view does not claim it.
            (None, Intent::Start) if !self.view.start => {
                self.pause = Some(Pause { focus: 0, asking: false })
            }
            (None, Intent::Home) => self.home()?,
            (None, other) => {
                if let Some(dev) = &mut self.dev {
                    dev.failed = None;
                }
                let done = self.session.handle(other.name());
                self.survive(done)?;
                self.refresh()?;
                if self.view.quit {
                    return Ok(false);
                }
            }
            (Some(pause), Intent::FocusUp | Intent::FocusDown) => {
                let rows = if pause.asking {
                    2
                } else {
                    layout::pause_rows(self.view.home).len()
                };
                let step = match intent {
                    Intent::FocusUp => rows - 1,
                    _ => 1,
                };
                self.pause = Some(Pause {
                    focus: (pause.focus + step) % rows,
                    asking: pause.asking,
                });
            }
            (Some(Pause { focus: 1, asking: true }), Intent::Confirm) => self.home()?,
            (Some(pause), Intent::Confirm) if pause.asking => {
                // No: back to the pause menu's rows, on `Main menu`.
                self.pause = Some(Pause { focus: 1, asking: false });
            }
            (Some(pause), Intent::Confirm) => {
                match layout::pause_rows(self.view.home)[pause.focus] {
                    // Main menu keeps a saved run, so it asks nothing when
                    // there is one to continue.
                    "Main menu" if self.written.contains_key("run") => self.home()?,
                    "Main menu" => self.pause = Some(Pause { focus: 0, asking: true }),
                    "Quit" => return Ok(false),
                    _ => self.pause = None,
                }
            }
            (Some(pause), Intent::Cancel | Intent::OpenMenu | Intent::Start) => {
                self.pause = if pause.asking {
                    // The question gives way to the pause menu's rows.
                    Some(Pause { focus: 1, asking: false })
                } else {
                    None
                };
            }
            (Some(_), _) => {}
        }
        Ok(true)
    }

    /// Loads everything again. The new version, and whether it kept the state.
    fn replacement(&self, seed: i64) -> Result<(Session, Sprites, View, bool)> {
        let (session, mut sprites) = self.content.load(seed)?;
        let carried = session.adopt(&self.session).and_then(|kept| {
            let view = checked(&mut sprites, session.view()?)?;
            Ok((kept, view))
        });
        match carried {
            Ok((kept, view)) => Ok((session, sprites, view, kept)),
            Err(error) => {
                // The old state does not suit the new files: start the screen again.
                println!("reload state dropped: {}", session.locate(&error.to_string()));
                let (session, mut sprites) = self.content.load(seed)?;
                let view = session
                    .view()
                    .and_then(|view| checked(&mut sprites, view))
                    .map_err(|e| session.locate(&e.to_string()))?;
                Ok((session, sprites, view, false))
            }
        }
    }

    /// In dev mode, reloads if the marker has changed. True when the screen needs
    /// drawing again.
    pub fn poll(&mut self) -> bool {
        let Some(dev) = &mut self.dev else {
            return false;
        };
        let now = fs::read(&dev.marker).ok();
        if now.is_none() || now == dev.seen {
            return false;
        }
        dev.seen = now;
        dev.reloads += 1;
        // A new seed each time, so that what follows is not a replay of the start.
        let seed = self.content.seed.wrapping_add(dev.reloads);
        let started = Instant::now();
        let result = self.replacement(seed);
        let Some(dev) = &mut self.dev else {
            return false;
        };
        match result {
            Ok((session, sprites, view, kept)) => {
                (self.session, self.sprites, self.view) = (session, sprites, view);
                (dev.refused, dev.failed) = (None, None);
                let state = if kept { "kept" } else { "restarted" };
                println!("reload ok state {state} ms {}", started.elapsed().as_millis());
            }
            Err(error) => {
                println!("reload refused: {error}");
                dev.refused = Some(error.to_string());
            }
        }
        true
    }

    /// Draws the screen. With `shown`, its figure is part-way through its reveal
    /// and still in the idle pose.
    pub fn draw(&self, canvas: &mut Canvas, shown: Option<usize>) {
        canvas.draw(&layout::plan(&self.view, &self.sprites, shown), self.pause);
        if let Some(error) = self.error() {
            canvas.banner(error);
        }
    }
}

#[cfg(test)]
#[path = "host_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "save_tests.rs"]
mod save_tests;
