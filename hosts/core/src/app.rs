//! The command line every native host shares:
//!
//!   HOST [--root DIR] [--screens DIR] [--sprites DIR] [--game ID] [--seed N] [--harness FILE]
//!   HOST ... --headless [--script confirm,focus_down] [--frames DIR] [--dump frame.ppm]
//!   HOST ... [--headless] [--script ...] --bench N
//!   HOST ... --dev
//!
//! `--harness` names an optional file holding a seed and a script (see
//! `harness.rs`); flags override it, and a missing file means normal play. In
//! live play only the seed applies: presses still come from the host.
//!
//! `--bench N` applies the script, then draws the screen it leads to N times for
//! each way of presenting (see `bench.rs`) and quits: live through the host's
//! screen, with `--headless` through memory.
//!
//! `--dev` reloads the content when the reload file changes, keeps running
//! through errors and writes them on the screen (see `host.rs`). Release
//! packages do not pass it.
//!
//! `--saves DIR` is where the saved texts live: `<DIR>/<game>/<kind>.save` is
//! read at start and written when its text changes (see `host.rs`). Without
//! it nothing is read or written.
//!
//! A host says where things are when no flag does, and may add flags of its own.

use std::path::PathBuf;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use crate::battle_view::Panel;
use crate::bench;
use crate::contract::{Result, View};
use crate::harness;
use crate::host::{Content, Host};
use crate::intent::Intent;
use crate::present::{Memory, Screen, Times};
use crate::render::Canvas;
use crate::runner::{self, reveal, stages, FrameTimes, Front};

/// What the command line said. `None` leaves it to the host.
#[derive(Default)]
pub struct Flags {
    pub root: Option<PathBuf>,
    pub screens: Option<PathBuf>,
    pub sprites: Option<PathBuf>,
    pub game: Option<String>,
    pub seed: Option<i64>,
    pub headless: bool,
    pub dev: bool,
    pub script: Option<Vec<Intent>>,
    pub dump: Option<PathBuf>,
    pub frames: Option<PathBuf>,
    pub harness: Option<PathBuf>,
    pub bench: Option<u32>,
    /// Where the saved texts are read and written, under `<saves>/<game>/`.
    pub saves: Option<PathBuf>,
}

/// What a host uses where the command line says nothing.
pub struct Defaults {
    pub root: PathBuf,
    pub screens: PathBuf,
    pub sprites: PathBuf,
    pub game: String,
}

/// A run, settled.
pub struct Options {
    pub content: Content,
    pub headless: bool,
    pub dev: bool,
    pub script: Vec<Intent>,
    pub dump: Option<PathBuf>,
    pub frames: Option<PathBuf>,
    /// The harness file that was found and read.
    pub harness: Option<PathBuf>,
    /// Frames to draw for each variant, instead of playing.
    pub bench: Option<u32>,
    /// The file dev mode watches; without one, `reload` in the content folder.
    pub marker: Option<PathBuf>,
}

/// What a host brings to a run.
pub trait Platform {
    /// The live screen and buttons, opened when play starts.
    fn front(&mut self) -> Result<Box<dyn Front>>;
    /// The live screen alone, for `--bench` without `--headless`.
    fn screen(&mut self) -> Result<Box<dyn Screen>>;
}

/// The value of `flag`: the next argument.
pub fn value(flag: &str, rest: &mut dyn Iterator<Item = String>) -> Result<String> {
    rest.next().ok_or_else(|| format!("{flag} needs a value").into())
}

/// Reads the arguments. A flag that is not shared goes to `own`, which takes any
/// value it needs and returns whether the flag is the host's.
pub fn parse(
    args: impl IntoIterator<Item = String>,
    own: &mut dyn FnMut(&str, &mut dyn Iterator<Item = String>) -> Result<bool>,
) -> Result<Flags> {
    let mut flags = Flags::default();
    let mut it = args.into_iter();
    while let Some(flag) = it.next() {
        match flag.as_str() {
            "--headless" => flags.headless = true,
            "--dev" => flags.dev = true,
            "--root" => flags.root = Some(value(&flag, &mut it)?.into()),
            "--screens" => flags.screens = Some(value(&flag, &mut it)?.into()),
            "--sprites" => flags.sprites = Some(value(&flag, &mut it)?.into()),
            "--game" => flags.game = Some(value(&flag, &mut it)?),
            "--seed" => flags.seed = Some(value(&flag, &mut it)?.parse()?),
            "--dump" => flags.dump = Some(value(&flag, &mut it)?.into()),
            "--frames" => flags.frames = Some(value(&flag, &mut it)?.into()),
            "--harness" => flags.harness = Some(value(&flag, &mut it)?.into()),
            "--saves" => flags.saves = Some(value(&flag, &mut it)?.into()),
            "--script" => flags.script = Some(harness::parse_script(&value(&flag, &mut it)?)?),
            "--bench" => flags.bench = Some(value(&flag, &mut it)?.parse()?),
            other => {
                if !own(other, &mut it)? {
                    return Err(format!("unknown flag {other}").into());
                }
            }
        }
    }
    Ok(flags)
}

impl Flags {
    /// Fills what was not said from the harness file, then from `defaults`.
    pub fn options(self, defaults: Defaults) -> Result<Options> {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(42);
        let (mut seed, mut script) = (self.seed, self.script);
        let mut found_harness = None;
        if let Some(path) = self.harness {
            if let Some(found) = harness::load(&path)? {
                seed = seed.or(found.seed);
                script = script.or(Some(found.script));
                found_harness = Some(path);
            }
        }
        if self.frames.is_some() && !self.headless {
            return Err("--frames needs --headless".into());
        }
        Ok(Options {
            content: Content {
                root: self.root.unwrap_or(defaults.root),
                screens: self.screens.unwrap_or(defaults.screens),
                sprites: self.sprites.unwrap_or(defaults.sprites),
                game: self.game.unwrap_or(defaults.game),
                seed: seed.unwrap_or(now as i64),
                saves: self.saves,
            },
            headless: self.headless,
            dev: self.dev,
            script: script.unwrap_or_default(),
            dump: self.dump,
            frames: self.frames,
            harness: found_harness,
            bench: self.bench,
            marker: None,
        })
    }
}

/// The words of a view, for the headless runner's log.
fn said(view: &View) -> Vec<String> {
    let mut words = Vec::new();
    if let Some(battle) = &view.battle {
        for side in [&battle.mine, &battle.theirs] {
            words.push(side.owner.clone());
            words.push(side.core.text.clone());
            words.extend(side.pips.iter().map(|p| format!("{} {}", p.label, p.share)));
            words.extend(side.clip.iter().map(|clip| format!("clip {clip}")));
        }
        words.extend(battle.speaker.iter().map(|name| format!("speaker {name}")));
        words.push(battle.message.clone());
        match &battle.panel {
            Panel::Buttons { items, focus, .. } => {
                words.extend(items.iter().enumerate().map(|(i, item)| {
                    let mark = if i + 1 == *focus { "*" } else { " " };
                    format!("{mark}{item}")
                }));
            }
            Panel::Grid { cells, focus, .. } => {
                words.extend(cells.iter().enumerate().map(|(i, c)| {
                    let mark = if i + 1 == *focus { "*" } else { " " };
                    format!("{mark}{} | {} | {}", c.title, c.note, c.detail)
                }));
            }
            Panel::Lines { lines, .. } => words.extend(lines.iter().cloned()),
        }
        return words;
    }
    words.push(view.title.clone());
    words.push(view.status.clone());
    words.extend(view.figure.iter().flat_map(|figure| figure.names.iter().cloned()));
    words.extend(view.notice.iter().cloned());
    words.extend(view.result.iter().map(|result| result.text.clone()));
    if let Some(menu) = &view.menu {
        words.extend(menu.items.iter().enumerate().map(|(i, item)| {
            let mark = if i + 1 == menu.focus {
                "*"
            } else if menu.dim.contains(&(i + 1)) {
                "-"
            } else {
                " "
            };
            format!("{mark}{item}")
        }));
    }
    words.extend(view.prompt.iter().cloned());
    for member in &view.crowd {
        words.extend(member.figure.names.iter().cloned());
    }
    words
}

/// Applies the script, then measures the screen it leads to.
fn run_bench(host: &mut Host, script: &[Intent], screen: &mut dyn Screen, frames: u32) -> Result<()> {
    for &intent in script {
        if !host.apply(intent)? {
            break;
        }
    }
    for line in bench::bench(screen, host.view(), host.sprites(), frames)? {
        println!("{line}");
    }
    Ok(())
}

/// More ticks than any screen should need to finish.
const MOST_TICKS: u32 = 100_000;

/// Ticks the screen until it asks for no more.
fn settle(host: &mut Host) -> Result<()> {
    for _ in 0..MOST_TICKS {
        if !host.wants_tick() {
            return Ok(());
        }
        host.tick()?;
    }
    Err("the screen never stops asking for tick".into())
}

/// Plays the script with no screen, writing the frames if asked.
fn headless(
    host: &mut Host,
    options: &Options,
    canvas: &mut Canvas,
    times: &mut FrameTimes,
) -> Result<()> {
    if let Some(dir) = &options.frames {
        std::fs::create_dir_all(dir)?;
    }
    let mut step = 0;
    let mut script = options.script.iter();
    let mut figure = None;
    loop {
        host.poll();
        host.refresh()?;
        // A script presses like a player who waits: the screen first finishes
        // what it does between presses.
        settle(host)?;
        for shown in reveal(host.view(), &mut figure, host.sprites()) {
            let started = Instant::now();
            host.draw(canvas, Some(shown));
            let drawn = started.elapsed().as_micros();
            let idle = stages(drawn, Times::default());
            println!("anim {} {shown} {idle}", times.count + 1);
            if let Some(dir) = &options.frames {
                let name = format!("anim-{step:02}-{shown}.png");
                std::fs::write(dir.join(name), canvas.to_png()?)?;
            }
        }
        let started = Instant::now();
        host.draw(canvas, None);
        times.record(started.elapsed().as_micros(), Times::default());
        if let Some(dir) = &options.frames {
            std::fs::write(dir.join(format!("step-{step:02}.png")), canvas.to_png()?)?;
        }
        step += 1;
        match script.next() {
            Some(&intent) => {
                if !host.apply(intent)? {
                    println!("quit");
                    break;
                }
            }
            None => break,
        }
    }
    host.refresh()?;
    for line in said(host.view()) {
        println!("view {line}");
    }
    if let Some(path) = &options.dump {
        std::fs::write(path, canvas.to_ppm())?;
    }
    Ok(())
}

/// Starts the game and does what `options` ask: bench, headless run or play.
pub fn run(options: Options, platform: &mut dyn Platform) -> Result<()> {
    if let Some(path) = &options.harness {
        println!("harness {}", path.display());
    }
    println!("game {} seed {}", options.content.game, options.content.seed);
    let content = Content {
        root: options.content.root.clone(),
        screens: options.content.screens.clone(),
        sprites: options.content.sprites.clone(),
        game: options.content.game.clone(),
        seed: options.content.seed,
        saves: options.content.saves.clone(),
    };
    let mut host = Host::start(content, options.dev)?;
    if let Some(marker) = &options.marker {
        host.watch(marker.clone());
    }
    let mut canvas = Canvas::new();
    let mut times = FrameTimes::default();

    if let Some(frames) = options.bench {
        if options.headless {
            let mut screen = Memory::mini_plus();
            return run_bench(&mut host, &options.script, &mut screen, frames);
        }
        let mut screen = platform.screen()?;
        return run_bench(&mut host, &options.script, screen.as_mut(), frames);
    }

    if options.headless {
        headless(&mut host, &options, &mut canvas, &mut times)?;
    } else {
        let mut front = platform.front()?;
        runner::play(&mut host, front.as_mut(), &mut canvas, &mut times)?;
    }
    times.summary();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn defaults() -> Defaults {
        Defaults {
            root: "root".into(),
            screens: "screens".into(),
            sprites: "sprites".into(),
            game: "a_game".into(),
        }
    }

    fn words(args: &[&str]) -> Vec<String> {
        args.iter().map(|a| a.to_string()).collect()
    }

    fn read(args: &[&str]) -> Result<Flags> {
        parse(words(args), &mut |_, _| Ok(false))
    }

    #[test]
    fn what_is_not_said_comes_from_the_host() {
        let options = read(&["--seed", "7"]).unwrap().options(defaults()).unwrap();
        assert_eq!(options.content.root, PathBuf::from("root"));
        assert_eq!(options.content.screens, PathBuf::from("screens"));
        assert_eq!(options.content.sprites, PathBuf::from("sprites"));
        assert_eq!((options.content.game.as_str(), options.content.seed), ("a_game", 7));
        assert!(!options.headless && !options.dev && options.script.is_empty());
    }

    #[test]
    fn every_shared_flag_is_read() {
        let flags = read(&[
            "--root", "r", "--screens", "sc", "--sprites", "sp", "--game", "g", "--seed", "3",
            "--headless", "--dev", "--script", "confirm,cancel", "--dump", "d", "--frames", "f",
            "--bench", "4",
        ])
        .unwrap();
        let options = flags.options(defaults()).unwrap();
        assert_eq!(options.content.root, PathBuf::from("r"));
        assert_eq!(options.content.screens, PathBuf::from("sc"));
        assert_eq!(options.content.sprites, PathBuf::from("sp"));
        assert_eq!((options.content.game.as_str(), options.content.seed), ("g", 3));
        assert!(options.headless && options.dev);
        assert_eq!(options.script, [Intent::Confirm, Intent::Cancel]);
        assert_eq!(options.dump, Some("d".into()));
        assert_eq!(options.frames, Some("f".into()));
        assert_eq!(options.bench, Some(4));
    }

    #[test]
    fn a_host_takes_its_own_flags_and_the_rest_are_refused() {
        let mut taken = Vec::new();
        parse(words(&["--size", "9", "--headless"]), &mut |flag, rest| {
            if flag != "--size" {
                return Ok(false);
            }
            taken.push(value(flag, rest)?);
            Ok(true)
        })
        .unwrap();
        assert_eq!(taken, ["9"]);
        let refused = |args: &[&str]| read(args).err().expect("refused").to_string();
        assert_eq!(refused(&["--size", "9"]), "unknown flag --size");
        assert_eq!(refused(&["--seed"]), "--seed needs a value");
        let error = read(&["--frames", "f"]).unwrap().options(defaults());
        assert_eq!(error.err().expect("refused").to_string(), "--frames needs --headless");
    }
}
