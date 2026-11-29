//! Miyoo Mini Plus host.
//!
//!   miyoo-host --root DIR --screens DIR [--game ID] [--seed N] [--harness FILE]
//!   miyoo-host ... --headless [--script confirm,focus_down] [--frames DIR] [--dump frame.ppm]
//!   miyoo-host ... [--sprites DIR]
//!
//! `--harness` names an optional file holding a seed and a script (see
//! `harness.rs`); flags override it, and a missing file means normal play. On
//! the device only the seed applies: buttons still come from the device.

mod battle;
mod battle_view;
mod contract;
#[cfg(target_os = "linux")]
mod device;
mod harness;
mod intent;
mod layout;
mod render;
mod sprites;

use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use battle_view::Panel;
use contract::{Result, Session, View};
use intent::Intent;
use render::Canvas;
use sprites::Sprites;

/// How long each step of a reveal stays on the device's screen.
const REVEAL_HOLD: Duration = Duration::from_millis(70);

struct Args {
    root: PathBuf,
    screens: PathBuf,
    sprites: PathBuf,
    game: String,
    seed: i64,
    headless: bool,
    script: Vec<Intent>,
    dump: Option<PathBuf>,
    frames: Option<PathBuf>,
    /// The harness file that was found and read.
    harness: Option<PathBuf>,
}

fn parse_args() -> Result<Args> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(42);
    let mut args = Args {
        root: PathBuf::from("content"),
        screens: PathBuf::from("content/screens"),
        sprites: PathBuf::from("content/sprites"),
        game: "chimera_wilds".into(),
        seed: now as i64,
        headless: false,
        script: Vec::new(),
        dump: None,
        frames: None,
        harness: None,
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
            "--sprites" => args.sprites = value.into(),
            "--game" => args.game = value,
            "--seed" => seed = Some(value.parse()?),
            "--dump" => args.dump = Some(value.into()),
            "--frames" => args.frames = Some(value.into()),
            "--harness" => harness_file = Some(value.into()),
            "--script" => script = Some(harness::parse_script(&value)?),
            _ => return Err(format!("unknown flag {flag}").into()),
        }
    }
    if let Some(path) = harness_file {
        if let Some(found) = harness::load(&path)? {
            seed = seed.or(found.seed);
            script = script.or(Some(found.script));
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

/// Draws `view`. With `shown`, its figure is part-way through its reveal and
/// still in the idle pose.
fn draw(canvas: &mut Canvas, view: &View, sprites: &Sprites, menu: Option<usize>, shown: Option<usize>) {
    canvas.draw(&layout::plan(view, sprites, shown), menu);
}

/// The reveal steps owed before `view` settles: all of them for a new figure,
/// none otherwise.
fn reveal(view: &View, last: &mut Option<i64>, sprites: &Sprites) -> std::ops::RangeInclusive<usize> {
    let key = view.figure.as_ref().and_then(|f| f.key);
    if key.is_some() && key != *last {
        *last = key;
        1..=sprites.reveal_steps()
    } else {
        #[allow(clippy::reversed_empty_ranges)]
        let none = 1..=0;
        none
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
        words.push(battle.message.clone());
        match &battle.panel {
            Panel::Buttons { items, focus } => {
                words.extend(items.iter().enumerate().map(|(i, item)| {
                    let mark = if i + 1 == *focus { "*" } else { " " };
                    format!("{mark}{item}")
                }));
            }
            Panel::Grid { cells, focus } => {
                words.extend(cells.iter().enumerate().map(|(i, c)| {
                    let mark = if i + 1 == *focus { "*" } else { " " };
                    format!("{mark}{} | {} | {}", c.title, c.note, c.detail)
                }));
            }
            Panel::Lines(lines) => words.extend(lines.iter().cloned()),
        }
        return words;
    }
    words.push(view.title.clone());
    words.push(view.status.clone());
    words.extend(view.figure.iter().flat_map(|figure| figure.names.iter().cloned()));
    words.extend(view.notice.iter().cloned());
    words.extend(view.result.iter().map(|result| result.text.clone()));
    words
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
    let sprites = Sprites::load(&args.sprites)?;
    let mut app = App::default();
    let mut canvas = Canvas::new();
    let mut times = FrameTimes::default();

    if args.headless {
        if let Some(dir) = &args.frames {
            std::fs::create_dir_all(dir)?;
        }
        let mut step = 0;
        let mut script = args.script.iter();
        let mut figure = None;
        loop {
            let view = session.view()?;
            for shown in reveal(&view, &mut figure, &sprites) {
                let started = Instant::now();
                draw(&mut canvas, &view, &sprites, app.menu, Some(shown));
                let drawn = started.elapsed().as_micros();
                println!("anim {} {shown} draw_us {drawn} present_us 0", times.count + 1);
                if let Some(dir) = &args.frames {
                    let name = format!("anim-{step:02}-{shown}.png");
                    std::fs::write(dir.join(name), canvas.to_png()?)?;
                }
            }
            let started = Instant::now();
            draw(&mut canvas, &view, &sprites, app.menu, None);
            times.record(started.elapsed().as_micros(), 0);
            if let Some(dir) = &args.frames {
                std::fs::write(dir.join(format!("step-{step:02}.png")), canvas.to_png()?)?;
            }
            step += 1;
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
        for line in said(&session.view()?) {
            println!("view {line}");
        }
        if let Some(path) = args.dump {
            std::fs::write(path, canvas.to_ppm())?;
        }
    } else {
        run_device(&session, &sprites, &mut app, &mut canvas, &mut times)?;
    }
    times.summary();
    Ok(())
}

#[cfg(target_os = "linux")]
fn run_device(
    session: &Session,
    sprites: &Sprites,
    app: &mut App,
    canvas: &mut Canvas,
    times: &mut FrameTimes,
) -> Result<()> {
    let mut buttons = device::Buttons::open()?;
    let mut fb = device::Framebuffer::open()?;
    let mut figure = None;
    loop {
        let view = session.view()?;
        // Presses made during a reveal wait in the input queue.
        for shown in reveal(&view, &mut figure, sprites) {
            let started = Instant::now();
            draw(canvas, &view, sprites, app.menu, Some(shown));
            let drawn = started.elapsed().as_micros();
            fb.present(canvas)?;
            let presented = started.elapsed().as_micros() - drawn;
            println!("anim {} {shown} draw_us {drawn} present_us {presented}", times.count + 1);
            std::thread::sleep(REVEAL_HOLD);
        }
        let started = Instant::now();
        draw(canvas, &view, sprites, app.menu, None);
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
fn run_device(
    _: &Session,
    _: &Sprites,
    _: &mut App,
    _: &mut Canvas,
    _: &mut FrameTimes,
) -> Result<()> {
    Err("device mode needs Linux; use --headless".into())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}
