// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
//! Browser adapter over `hosts/core` (ADR-035), step 2: the same host the
//! device and the PC run, driven one call at a time from a web page's frame
//! callback instead of the blocking `runner::play` loop.
//!
//! Built as a WASI reactor (`cdylib`). The page gives the module its game,
//! screen and sprite files through an in-memory WASI filesystem and its flags
//! through WASI args (the same flags `app::parse` reads for every host). The
//! page owns timing (reveal, held A, ticks) using the constants in
//! `runner.rs`, which it reads through `web_timing`; nothing here knows a
//! key, a touch or a game rule.

use std::cell::RefCell;
use std::path::PathBuf;

use host_core::app::{self, Defaults};
use host_core::contract::Result;
use host_core::host::Host;
use host_core::intent::Intent;
use host_core::render::Canvas;
use host_core::runner::{self, HOLD_DELAY, HOLD_EVERY, RELOAD_POLL, REVEAL_HOLD};

/// Intent codes the page sends, in this order (index = code).
const INTENTS: [Intent; 12] = [
    Intent::FocusUp,
    Intent::FocusDown,
    Intent::FocusLeft,
    Intent::FocusRight,
    Intent::Select,
    Intent::Confirm,
    Intent::Cancel,
    Intent::TabPrev,
    Intent::TabNext,
    Intent::OpenMenu,
    Intent::Start,
    Intent::Home,
];

struct Live {
    host: Host,
    /// The figure whose reveal was last owed, as `runner::reveal` tracks it.
    figure: Option<i64>,
}

thread_local! {
    static LIVE: RefCell<Option<Live>> = const { RefCell::new(None) };
    static CANVAS: RefCell<Canvas> = RefCell::new(Canvas::new());
    static ERROR: RefCell<String> = const { RefCell::new(String::new()) };
    static TIMING: [u32; 4] = [
        REVEAL_HOLD.as_millis() as u32,
        HOLD_DELAY.as_millis() as u32,
        HOLD_EVERY.as_millis() as u32,
        RELOAD_POLL.as_millis() as u32,
    ];
}

fn fail(error: impl ToString) -> i32 {
    let message = error.to_string();
    eprintln!("error: {message}");
    ERROR.with(|e| *e.borrow_mut() = message);
    -1
}

fn with_live(f: impl FnOnce(&mut Live) -> Result<i32>) -> i32 {
    LIVE.with(|live| match live.borrow_mut().as_mut() {
        Some(live) => f(live).unwrap_or_else(fail),
        None => fail("the game is not started"),
    })
}

fn start() -> Result<Host> {
    let flags = app::parse(std::env::args().skip(1), &mut |_, _| Ok(false))?;
    let root = flags.root.clone().unwrap_or_else(|| PathBuf::from("/repo"));
    let options = flags.options(Defaults {
        screens: root.join("hosts/miyoo/screens"),
        sprites: root.join("hosts/miyoo/sprites"),
        game: "chimera_scrapyard".to_string(),
        root,
    })?;
    println!("game {} seed {}", options.content.game, options.content.seed);
    Host::start(options.content, options.dev)
}

/// Starts (or starts again) the game from the WASI args. 0 when it runs.
#[no_mangle]
pub extern "C" fn web_start() -> i32 {
    LIVE.with(|live| *live.borrow_mut() = None);
    match start() {
        Ok(host) => {
            LIVE.with(|live| *live.borrow_mut() = Some(Live { host, figure: None }));
            0
        }
        Err(error) => fail(error),
    }
}

/// Asks the game for its screen again (`Host::refresh`).
#[no_mangle]
pub extern "C" fn web_refresh() -> i32 {
    with_live(|live| live.host.refresh().map(|_| 0))
}

/// The last reveal step owed before the screen settles; 0 when none is.
#[no_mangle]
pub extern "C" fn web_reveal() -> i32 {
    with_live(|live| {
        let steps = runner::reveal(live.host.view(), &mut live.figure, live.host.sprites());
        Ok(if steps.is_empty() { 0 } else { *steps.end() as i32 })
    })
}

/// Draws the screen (reveal step `shown`, or settled when 0) and returns where
/// its 640x480 pixels are, one u32 0x00RRGGBB each.
#[no_mangle]
pub extern "C" fn web_draw(shown: i32) -> *const u32 {
    CANVAS.with(|canvas| {
        let mut canvas = canvas.borrow_mut();
        LIVE.with(|live| {
            if let Some(live) = live.borrow().as_ref() {
                live.host.draw(&mut canvas, (shown > 0).then_some(shown as usize));
            }
        });
        canvas.pixels.as_ptr()
    })
}

/// Sends one intent by code (see `INTENTS`). 1 plays on, 0 the player quit.
#[no_mangle]
pub extern "C" fn web_apply(code: i32) -> i32 {
    let Some(intent) = usize::try_from(code).ok().and_then(|i| INTENTS.get(i).copied()) else {
        return fail(format!("unknown intent code {code}"));
    };
    with_live(|live| live.host.apply(intent).map(i32::from))
}

#[no_mangle]
pub extern "C" fn web_wants_tick() -> i32 {
    with_live(|live| Ok(i32::from(live.host.wants_tick())))
}

#[no_mangle]
pub extern "C" fn web_wants_hold() -> i32 {
    with_live(|live| Ok(i32::from(live.host.wants_hold())))
}

#[no_mangle]
pub extern "C" fn web_tick() -> i32 {
    with_live(|live| live.host.tick().map(|_| 0))
}

/// In dev mode, reloads if the marker changed. 1 when the screen needs drawing.
#[no_mangle]
pub extern "C" fn web_poll() -> i32 {
    with_live(|live| Ok(i32::from(live.host.poll())))
}

#[no_mangle]
pub extern "C" fn web_is_dev() -> i32 {
    with_live(|live| Ok(i32::from(live.host.is_dev())))
}

/// `runner.rs` timing in ms: reveal hold, hold delay, hold repeat, reload poll.
#[no_mangle]
pub extern "C" fn web_timing(which: i32) -> i32 {
    TIMING.with(|t| t.get(which as usize).map_or(-1, |v| *v as i32))
}

/// The last error's text, as a pointer and a length.
#[no_mangle]
pub extern "C" fn web_error_ptr() -> *const u8 {
    ERROR.with(|e| e.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn web_error_len() -> i32 {
    ERROR.with(|e| e.borrow().len() as i32)
}

/// A reactor has no entry point; the page calls the exports above.
fn main() {}
