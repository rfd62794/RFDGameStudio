//! The live run loop every native host shares: reveal a new figure step by step,
//! show the settled screen, then wait for a press, or in dev mode for a changed
//! reload file.

use std::io;
use std::time::{Duration, Instant};

use crate::contract::{Result, View};
use crate::host::Host;
use crate::intent::Intent;
use crate::present::Times;
use crate::render::Canvas;
use crate::sprites::Sprites;

/// How long each step of a reveal stays on the screen.
pub const REVEAL_HOLD: Duration = Duration::from_millis(70);
/// How often dev mode looks for a changed `reload` file while no button is pressed.
pub const RELOAD_POLL: Duration = Duration::from_millis(200);
/// How long A is held before it starts to repeat on a screen that asks for `hold`.
pub const HOLD_DELAY: Duration = Duration::from_millis(400);
/// The time between repeats after that.
pub const HOLD_EVERY: Duration = Duration::from_millis(150);

/// What happened while the loop waited.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Event {
    Pressed(Intent),
    /// The wait passed without a press.
    Idle,
    /// The host's window is gone.
    Closed,
}

/// A host's live screen and buttons, as the loop uses them.
pub trait Front {
    fn present(&mut self, canvas: &Canvas) -> io::Result<Times>;
    /// Lets `time` pass with the screen as it is. Presses made meanwhile wait for
    /// `next`.
    fn hold(&mut self, time: Duration) -> io::Result<()>;
    /// The next press. With `wait`, `Idle` once that long passes without one;
    /// without it, blocks.
    fn next(&mut self, wait: Option<Duration>) -> io::Result<Event>;
    /// Whether A is down now, as far as the presses and releases read say.
    fn confirm_held(&mut self) -> bool {
        false
    }
}

/// The reveal steps owed before `view` settles: all of them for a new figure,
/// none otherwise.
pub fn reveal(view: &View, last: &mut Option<i64>, sprites: &Sprites) -> std::ops::RangeInclusive<usize> {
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

/// The stages of one frame, for the log.
pub fn stages(draw_us: u128, shown: Times) -> String {
    format!(
        "draw_us {draw_us} present_us {} copy_us {} pan_us {}",
        shown.total(),
        shown.copy_us,
        shown.pan_us
    )
}

#[derive(Default)]
pub struct FrameTimes {
    pub count: u32,
    total_us: u128,
    max_us: u128,
}

impl FrameTimes {
    pub fn record(&mut self, draw_us: u128, shown: Times) {
        let us = draw_us + shown.total();
        self.count += 1;
        self.total_us += us;
        self.max_us = self.max_us.max(us);
        println!("frame {} {}", self.count, stages(draw_us, shown));
    }

    pub fn summary(&self) {
        let avg = self.total_us / u128::from(self.count.max(1));
        println!("frames {} avg_us {avg} max_us {}", self.count, self.max_us);
    }
}

/// Plays on `front` until the player quits or the window closes.
pub fn play(
    host: &mut Host,
    front: &mut dyn Front,
    canvas: &mut Canvas,
    times: &mut FrameTimes,
) -> Result<()> {
    let mut figure = None;
    // Only dev mode wakes without a button.
    let wait = host.is_dev().then_some(RELOAD_POLL);
    // When a held A is next due. Only a real press on a screen that asks for
    // `hold` sets it, so a repeat never carries on past a screen that does not.
    let mut repeat: Option<Instant> = None;
    loop {
        host.refresh()?;
        // Presses made during a reveal wait for the loop to ask for them.
        for shown in reveal(host.view(), &mut figure, host.sprites()) {
            let started = Instant::now();
            host.draw(canvas, Some(shown));
            let drawn = started.elapsed().as_micros();
            let presented = front.present(canvas)?;
            println!("anim {} {shown} {}", times.count + 1, stages(drawn, presented));
            front.hold(REVEAL_HOLD)?;
        }
        let started = Instant::now();
        host.draw(canvas, None);
        let drawn = started.elapsed().as_micros();
        times.record(drawn, front.present(canvas)?);
        // Wait for something that changes the screen. A screen with work to do
        // is not waited on: it is given a tick whenever no press is waiting.
        loop {
            let busy = host.wants_tick();
            if !(host.wants_hold() && front.confirm_held()) {
                repeat = None;
            }
            let due = repeat.map(|at| at.saturating_duration_since(Instant::now()));
            let patience = if busy {
                Some(Duration::ZERO)
            } else {
                match (due, wait) {
                    (Some(due), Some(wait)) => Some(due.min(wait)),
                    (due, wait) => due.or(wait),
                }
            };
            match front.next(patience)? {
                Event::Pressed(intent) => {
                    let holds = host.wants_hold();
                    if !host.apply(intent)? {
                        println!("quit");
                        return Ok(());
                    }
                    if intent == Intent::Confirm {
                        repeat = holds.then(|| Instant::now() + HOLD_DELAY);
                    }
                    break;
                }
                Event::Idle => {
                    if repeat.is_some_and(|at| Instant::now() >= at) && front.confirm_held() {
                        if !host.apply(Intent::Confirm)? {
                            println!("quit");
                            return Ok(());
                        }
                        repeat = Some(Instant::now() + HOLD_EVERY);
                        break;
                    }
                    if host.poll() {
                        break;
                    }
                    if busy {
                        host.tick()?;
                        break;
                    }
                }
                Event::Closed => {
                    println!("closed");
                    return Ok(());
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "runner_tests.rs"]
mod tests;
