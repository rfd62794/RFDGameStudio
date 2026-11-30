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

use std::fs;
use std::path::PathBuf;
use std::time::Instant;

use crate::contract::{self, Result, Session, View};
use crate::intent::Intent;
use crate::layout;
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
}

impl Content {
    fn load(&self, seed: i64) -> Result<(Session, Sprites)> {
        let session = contract::load(&self.root, &self.screens, &self.game, seed)?;
        Ok((session, Sprites::load(&self.sprites)?))
    }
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
    /// The quit menu: `Some(0)` is Resume, `Some(1)` is Quit.
    menu: Option<usize>,
    dev: Option<Dev>,
}

impl Host {
    pub fn start(content: Content, dev: bool) -> Result<Host> {
        let (session, sprites) = content.load(content.seed)?;
        let view = session.view()?;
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
        Ok(Host {
            content,
            session,
            sprites,
            view,
            menu: None,
            dev,
        })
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
        let done = self.session.view().map(|view| self.view = view);
        self.survive(done)
    }

    /// Whether the game asks for time while no button is pressed. Not while the
    /// quit menu is open, nor after an error, which asking again would repeat.
    pub fn wants_tick(&self) -> bool {
        self.view.tick && self.menu.is_none() && self.error().is_none()
    }

    /// Gives the screen the time it asked for, as the intent `tick`, which is no
    /// button's and cannot be scripted.
    pub fn tick(&mut self) -> Result<()> {
        let done = self.session.handle(TICK);
        self.survive(done)?;
        self.refresh()
    }

    /// Returns false when the player quits.
    pub fn apply(&mut self, intent: Intent) -> Result<bool> {
        match (self.menu, intent) {
            (None, Intent::OpenMenu) => self.menu = Some(0),
            (None, other) => {
                if let Some(dev) = &mut self.dev {
                    dev.failed = None;
                }
                let done = self.session.handle(other.name());
                self.survive(done)?;
                self.refresh()?;
            }
            (Some(i), Intent::FocusUp | Intent::FocusDown) => self.menu = Some(1 - i),
            (Some(1), Intent::Confirm) => return Ok(false),
            (Some(_), Intent::Confirm | Intent::Cancel | Intent::OpenMenu) => self.menu = None,
            (Some(_), _) => {}
        }
        Ok(true)
    }

    /// Loads everything again. The new version, and whether it kept the state.
    fn replacement(&self, seed: i64) -> Result<(Session, Sprites, View, bool)> {
        let (session, sprites) = self.content.load(seed)?;
        let carried = session.adopt(&self.session).and_then(|kept| {
            let view = session.view()?;
            Ok((kept, view))
        });
        match carried {
            Ok((kept, view)) => Ok((session, sprites, view, kept)),
            Err(error) => {
                // The old state does not suit the new files: start the screen again.
                println!("reload state dropped: {}", session.locate(&error.to_string()));
                let (session, sprites) = self.content.load(seed)?;
                let view = session
                    .view()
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
        canvas.draw(&layout::plan(&self.view, &self.sprites, shown), self.menu);
        if let Some(error) = self.error() {
            canvas.banner(error);
        }
    }
}

#[cfg(test)]
#[path = "host_tests.rs"]
mod tests;
