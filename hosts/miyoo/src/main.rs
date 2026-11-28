//! Miyoo Mini Plus host.
//!
//!   miyoo-host --root DIR --screens DIR [--game ID] [--seed N]
//!   miyoo-host ... --headless --script confirm,focus_down [--dump frame.ppm]

mod contract;
#[cfg(target_os = "linux")]
mod device;
mod intent;
mod render;

use std::path::PathBuf;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use contract::{Result, Session};
use intent::Intent;
use render::Canvas;

struct Args {
    root: PathBuf,
    screens: PathBuf,
    game: String,
    seed: i64,
    headless: bool,
    script: Vec<Intent>,
    dump: Option<PathBuf>,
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
    };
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
            "--seed" => args.seed = value.parse()?,
            "--dump" => args.dump = Some(value.into()),
            "--script" => {
                for name in value.split(',').filter(|s| !s.is_empty()) {
                    args.script.push(
                        Intent::from_name(name).ok_or_else(|| format!("unknown intent {name}"))?,
                    );
                }
            }
            _ => return Err(format!("unknown flag {flag}").into()),
        }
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
    println!("game {} seed {}", args.game, args.seed);
    let session = contract::load(&args.root, &args.screens, &args.game, args.seed)?;
    let mut app = App::default();
    let mut canvas = Canvas::new();
    let mut times = FrameTimes::default();

    if args.headless {
        let mut script = args.script.iter();
        loop {
            let started = Instant::now();
            canvas.draw(&session.view()?, app.menu);
            times.record(started.elapsed().as_micros(), 0);
            match script.next() {
                Some(&intent) => {
                    if !app.apply(&session, intent)? {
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
        run_device(&session, &mut app, &mut canvas, &mut times)?;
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
) -> Result<()> {
    let mut buttons = device::Buttons::open()?;
    let mut fb = device::Framebuffer::open()?;
    loop {
        let started = Instant::now();
        canvas.draw(&session.view()?, app.menu);
        let drawn = started.elapsed().as_micros();
        fb.present(canvas)?;
        times.record(drawn, started.elapsed().as_micros() - drawn);
        if !app.apply(session, buttons.next_intent()?)? {
            println!("quit");
            return Ok(());
        }
    }
}

#[cfg(not(target_os = "linux"))]
fn run_device(_: &Session, _: &mut App, _: &mut Canvas, _: &mut FrameTimes) -> Result<()> {
    Err("device mode needs Linux; use --headless".into())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}
