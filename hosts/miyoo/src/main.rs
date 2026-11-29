//! Miyoo Mini Plus host.
//!
//!   miyoo-host --root DIR --screens DIR [--game ID] [--seed N] [--harness FILE]
//!   miyoo-host ... --headless [--script confirm,focus_down] [--frames DIR] [--dump frame.ppm]
//!   miyoo-host ... [--sprites DIR]
//!   miyoo-host ... [--headless] [--script ...] --bench N
//!   miyoo-host ... --dev
//!
//! `--harness` names an optional file holding a seed and a script (see
//! `harness.rs`); flags override it, and a missing file means normal play. On
//! the device only the seed applies: buttons still come from the device.
//!
//! `--bench N` applies the script, then draws the screen it leads to N times for
//! each way of presenting (see `bench.rs`) and quits: on the device through the
//! framebuffer, with `--headless` through memory.
//!
//! `--dev` reloads the content when the `reload` file in the root changes, keeps
//! running through errors and writes them on the screen (see `host.rs`). Release
//! packages do not pass it.

#[cfg(target_os = "linux")]
mod device;
#[cfg(any(target_os = "linux", test))]
mod keys;

use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use host_core::battle_view::Panel;
use host_core::contract::{Result, View};
use host_core::host::{Content, Host};
use host_core::intent::Intent;
use host_core::present::{Memory, Screen, Times};
use host_core::render::Canvas;
use host_core::sprites::Sprites;
use host_core::{bench, harness};

/// How long each step of a reveal stays on the device's screen.
#[cfg(target_os = "linux")]
const REVEAL_HOLD: Duration = Duration::from_millis(70);
/// How often dev mode looks for a changed `reload` file while no button is pressed.
#[cfg(target_os = "linux")]
const RELOAD_POLL: Duration = Duration::from_millis(200);

struct Args {
    root: PathBuf,
    screens: PathBuf,
    sprites: PathBuf,
    game: String,
    seed: i64,
    headless: bool,
    dev: bool,
    script: Vec<Intent>,
    dump: Option<PathBuf>,
    frames: Option<PathBuf>,
    /// The harness file that was found and read.
    harness: Option<PathBuf>,
    /// Frames to draw for each variant, instead of playing.
    bench: Option<u32>,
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
        dev: false,
        script: Vec::new(),
        dump: None,
        frames: None,
        harness: None,
        bench: None,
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
        if flag == "--dev" {
            args.dev = true;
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
            "--bench" => args.bench = Some(value.parse()?),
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

/// The stages of one frame, for the log.
fn stages(draw_us: u128, shown: Times) -> String {
    format!(
        "draw_us {draw_us} present_us {} copy_us {} pan_us {}",
        shown.total(),
        shown.copy_us,
        shown.pan_us
    )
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

#[derive(Default)]
struct FrameTimes {
    count: u32,
    total_us: u128,
    max_us: u128,
}

impl FrameTimes {
    fn record(&mut self, draw_us: u128, shown: Times) {
        let us = draw_us + shown.total();
        self.count += 1;
        self.total_us += us;
        self.max_us = self.max_us.max(us);
        println!("frame {} {}", self.count, stages(draw_us, shown));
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
    let content = Content {
        root: args.root,
        screens: args.screens,
        sprites: args.sprites,
        game: args.game,
        seed: args.seed,
    };
    let mut host = Host::start(content, args.dev)?;
    let mut canvas = Canvas::new();
    let mut times = FrameTimes::default();

    if let Some(frames) = args.bench {
        if args.headless {
            let mut screen = Memory::mini_plus();
            return run_bench(&mut host, &args.script, &mut screen, frames);
        }
        return bench_device(&mut host, &args.script, frames);
    }

    if args.headless {
        if let Some(dir) = &args.frames {
            std::fs::create_dir_all(dir)?;
        }
        let mut step = 0;
        let mut script = args.script.iter();
        let mut figure = None;
        loop {
            host.poll();
            host.refresh()?;
            for shown in reveal(host.view(), &mut figure, host.sprites()) {
                let started = Instant::now();
                host.draw(&mut canvas, Some(shown));
                let drawn = started.elapsed().as_micros();
                let idle = stages(drawn, Times::default());
                println!("anim {} {shown} {idle}", times.count + 1);
                if let Some(dir) = &args.frames {
                    let name = format!("anim-{step:02}-{shown}.png");
                    std::fs::write(dir.join(name), canvas.to_png()?)?;
                }
            }
            let started = Instant::now();
            host.draw(&mut canvas, None);
            times.record(started.elapsed().as_micros(), Times::default());
            if let Some(dir) = &args.frames {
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
        if let Some(path) = args.dump {
            std::fs::write(path, canvas.to_ppm())?;
        }
    } else {
        run_device(&mut host, &mut canvas, &mut times)?;
    }
    times.summary();
    Ok(())
}

#[cfg(target_os = "linux")]
fn run_device(host: &mut Host, canvas: &mut Canvas, times: &mut FrameTimes) -> Result<()> {
    let mut buttons = device::Buttons::open()?;
    let mut fb = device::Framebuffer::open()?;
    let mut figure = None;
    // Only dev mode wakes without a button.
    let wait = host.is_dev().then_some(RELOAD_POLL);
    loop {
        host.refresh()?;
        // Presses made during a reveal wait in the input queue.
        for shown in reveal(host.view(), &mut figure, host.sprites()) {
            let started = Instant::now();
            host.draw(canvas, Some(shown));
            let drawn = started.elapsed().as_micros();
            let presented = fb.present(canvas)?;
            println!("anim {} {shown} {}", times.count + 1, stages(drawn, presented));
            std::thread::sleep(REVEAL_HOLD);
        }
        let started = Instant::now();
        host.draw(canvas, None);
        let drawn = started.elapsed().as_micros();
        times.record(drawn, fb.present(canvas)?);
        // Wait for something that changes the screen.
        loop {
            match buttons.next_intent(wait)? {
                Some(intent) => {
                    if !host.apply(intent)? {
                        println!("quit");
                        return Ok(());
                    }
                    break;
                }
                None => {
                    if host.poll() {
                        break;
                    }
                }
            }
        }
    }
}

#[cfg(target_os = "linux")]
fn bench_device(host: &mut Host, script: &[Intent], frames: u32) -> Result<()> {
    let mut fb = device::Framebuffer::open()?;
    run_bench(host, script, &mut fb, frames)
}

#[cfg(not(target_os = "linux"))]
fn bench_device(_: &mut Host, _: &[Intent], _: u32) -> Result<()> {
    Err("device mode needs Linux; use --headless".into())
}

#[cfg(not(target_os = "linux"))]
fn run_device(_: &mut Host, _: &mut Canvas, _: &mut FrameTimes) -> Result<()> {
    Err("device mode needs Linux; use --headless".into())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}
