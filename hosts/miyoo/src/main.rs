//! Miyoo Mini Plus host.
//!
//!   miyoo-host --root DIR --screens DIR [--game ID] [--seed N] [--harness FILE]
//!   miyoo-host ... --headless [--script confirm,focus_down] [--frames DIR] [--dump frame.ppm]
//!   miyoo-host ... --state FILE
//!
//! `--harness` names an optional file holding a seed and a script (see
//! `harness.rs`); flags override it, and a missing file means normal play. On
//! the device only the seed and the state switch apply: buttons still come from
//! the device. The state feed (`state.rs`) is written only with `--state` or
//! `state on`.

mod contract;
#[cfg(target_os = "linux")]
mod device;
mod harness;
mod intent;
mod render;
mod state;

use std::path::PathBuf;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use contract::{Result, Session};
use intent::Intent;
use render::{Canvas, MENU_ITEMS};
use state::{Feed, Snapshot};

struct Args {
    root: PathBuf,
    screens: PathBuf,
    game: String,
    seed: i64,
    headless: bool,
    script: Vec<Intent>,
    dump: Option<PathBuf>,
    frames: Option<PathBuf>,
    /// The harness file that was found and read.
    harness: Option<PathBuf>,
    state: Option<PathBuf>,
}

fn parse_args() -> Result<Args> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(42);
    let mut args = Args {
        root: PathBuf::from("content"),
        screens: PathBuf::from("content/screens"),
        game: "chimera_wilds".into(),
        seed: now as i64,
        headless: false,
        script: Vec::new(),
        dump: None,
        frames: None,
        harness: None,
        state: None,
    };
    let mut seed = None;
    let mut script = None;
    let mut harness_file: Option<PathBuf> = None;
    let mut it = std::env::args().skip(1);
    while let Some(flag) = it.next() {
        if flag == "--headless" {
            args.headless = true;
            continue;
        }
        let value = it.next().ok_or_else(|| format!("{flag} needs a value"))?;
        match flag.as_str() {
            "--root" => args.root = value.into(),
            "--screens" => args.screens = value.into(),
            "--game" => args.game = value,
            "--seed" => seed = Some(value.parse()?),
            "--dump" => args.dump = Some(value.into()),
            "--frames" => args.frames = Some(value.into()),
            "--harness" => harness_file = Some(value.into()),
            "--state" => args.state = Some(value.into()),
            "--script" => script = Some(harness::parse_script(&value)?),
            _ => return Err(format!("unknown flag {flag}").into()),
        }
    }
    if let Some(path) = harness_file {
        if let Some(found) = harness::load(&path)? {
            seed = seed.or(found.seed);
            script = script.or(Some(found.script));
            if found.state && args.state.is_none() {
                args.state = Some(state::DEFAULT_PATH.into());
            }
            args.harness = Some(path);
        }
    }
    args.seed = seed.unwrap_or(args.seed);
    args.script = script.unwrap_or_default();
    if args.frames.is_some() && !args.headless {
        return Err("--frames needs --headless".into());
    }
    Ok(args)
}

/// Host-level menu state. `Some(0)` is Resume, `Some(1)` is Quit.
#[derive(Default)]
struct App {
    menu: Option<usize>,
}

impl App {
    /// Returns false when the player quits.
    fn apply(&mut self, session: &Session, intent: Intent) -> Result<bool> {
        match (self.menu, intent) {
            (None, Intent::OpenMenu) => self.menu = Some(0),
            (None, other) => session.handle(other.name())?,
            (Some(i), Intent::FocusUp | Intent::FocusDown) => self.menu = Some(1 - i),
            (Some(1), Intent::Confirm) => return Ok(false),
            (Some(_), Intent::Confirm | Intent::Cancel | Intent::OpenMenu) => self.menu = None,
            (Some(_), _) => {}
        }
        Ok(true)
    }
}

/// Writes the state feed, if there is one. A failure is logged and play goes on.
fn publish(feed: Option<&Feed>, session: &Session, app: &App, frame: u32, exited: bool) {
    let Some(feed) = feed else { return };
    let written = (|| -> Result<()> {
        let view = session.view()?;
        let (screen, focus) = match app.menu {
            _ if exited => ("exited", None),
            Some(i) => ("menu", MENU_ITEMS.get(i).map(|label| (i + 1, *label))),
            None => (
                "game",
                view.focus
                    .checked_sub(1)
                    .and_then(|i| view.actions.get(i))
                    .map(|label| (view.focus, label.as_str())),
            ),
        };
        let fields = session.fields()?;
        feed.write(&Snapshot { frame, screen, focus, fields })?;
        Ok(())
    })();
    if let Err(e) = written {
        eprintln!("state feed: {e}");
    }
}

#[derive(Default)]
struct FrameTimes {
    count: u32,
    total_us: u128,
    max_us: u128,
}

impl FrameTimes {
    fn record(&mut self, draw_us: u128, present_us: u128) {
        let us = draw_us + present_us;
        self.count += 1;
        self.total_us += us;
        self.max_us = self.max_us.max(us);
        println!("frame {} draw_us {draw_us} present_us {present_us}", self.count);
    }

    fn summary(&self) {
        let avg = self.total_us / u128::from(self.count.max(1));
        println!("frames {} avg_us {avg} max_us {}", self.count, self.max_us);
    }
}

fn run() -> Result<()> {
    let args = parse_args()?;
    if let Some(path) = &args.harness {
        println!("harness {}", path.display());
    }
    println!("game {} seed {}", args.game, args.seed);
    let session = contract::load(&args.root, &args.screens, &args.game, args.seed)?;
    let mut app = App::default();
    let mut canvas = Canvas::new();
    let mut times = FrameTimes::default();
    let feed = args.state.as_deref().map(Feed::new);

    if args.headless {
        if let Some(dir) = &args.frames {
            std::fs::create_dir_all(dir)?;
        }
        let mut step = 0;
        let mut script = args.script.iter();
        loop {
            let started = Instant::now();
            canvas.draw(&session.view()?, app.menu);
            let drawn = started.elapsed().as_micros();
            publish(feed.as_ref(), &session, &app, times.count + 1, false);
            times.record(drawn, 0);
            if let Some(dir) = &args.frames {
                std::fs::write(dir.join(format!("step-{step:02}.png")), canvas.to_png()?)?;
            }
            step += 1;
            match script.next() {
                Some(&intent) => {
                    if !app.apply(&session, intent)? {
                        publish(feed.as_ref(), &session, &app, times.count, true);
                        println!("quit");
                        break;
                    }
                }
                None => break,
            }
        }
        let view = session.view()?;
        for line in &view.lines {
            println!("view {line}");
        }
        if let Some(path) = args.dump {
            std::fs::write(path, canvas.to_ppm())?;
        }
    } else {
        run_device(&session, &mut app, &mut canvas, &mut times, feed.as_ref())?;
    }
    times.summary();
    Ok(())
}

#[cfg(target_os = "linux")]
fn run_device(
    session: &Session,
    app: &mut App,
    canvas: &mut Canvas,
    times: &mut FrameTimes,
    feed: Option<&Feed>,
) -> Result<()> {
    let mut buttons = device::Buttons::open()?;
    let mut fb = device::Framebuffer::open()?;
    loop {
        let started = Instant::now();
        canvas.draw(&session.view()?, app.menu);
        let drawn = started.elapsed().as_micros();
        fb.present(canvas)?;
        let presented = started.elapsed().as_micros() - drawn;
        // Before the frame line, so that a reader of the log finds the state ready.
        publish(feed, session, app, times.count + 1, false);
        times.record(drawn, presented);
        if !app.apply(session, buttons.next_intent()?)? {
            publish(feed, session, app, times.count, true);
            println!("quit");
            return Ok(());
        }
    }
}

#[cfg(not(target_os = "linux"))]
fn run_device(
    _: &Session,
    _: &mut App,
    _: &mut Canvas,
    _: &mut FrameTimes,
    _: Option<&Feed>,
) -> Result<()> {
    Err("device mode needs Linux; use --headless".into())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}
