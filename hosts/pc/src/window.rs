//! The run loop's screen and buttons made of a window: frames shown larger, key
//! presses kept until the loop asks, the window kept alive while it waits.

use std::io;
use std::thread;
use std::time::{Duration, Instant};

use host_core::intent::Intent;
use host_core::present::Times;
use host_core::render::{Canvas, WIDTH};
use host_core::runner::{Event, Front};
use minifb::Key;

use crate::keys::Presses;

/// How long the window rests between looks at what the system has for it.
const REST: Duration = Duration::from_millis(8);

/// What the window system had to say.
pub struct Pumped {
    pub open: bool,
    /// Whether the window has the keyboard.
    pub focused: bool,
    /// Keys that went down (or repeated), or came up, in order.
    pub keys: Vec<(Key, bool)>,
}

/// A window, as far as `Windowed` needs one.
pub trait Surface {
    /// Shows a frame of the window's own size.
    fn show(&mut self, pixels: &[u32]) -> io::Result<()>;
    /// Handles what is waiting, without blocking.
    fn pump(&mut self) -> Pumped;
}

/// Each pixel of the 640x480 `frame` as a square `scale` pixels wide, into `out`.
pub fn enlarge(frame: &[u32], scale: usize, out: &mut Vec<u32>) {
    out.clear();
    out.reserve(frame.len() * scale * scale);
    for row in frame.chunks_exact(WIDTH) {
        let start = out.len();
        for &pixel in row {
            out.extend(std::iter::repeat_n(pixel, scale));
        }
        for _ in 1..scale {
            out.extend_from_within(start..start + WIDTH * scale);
        }
    }
}

pub struct Windowed<S> {
    surface: S,
    presses: Presses,
    scale: usize,
    /// Waited before each frame, to stand in for a slower device.
    delay: Duration,
    large: Vec<u32>,
    open: bool,
}

impl<S: Surface> Windowed<S> {
    pub fn new(surface: S, presses: Presses, scale: usize, delay: Duration) -> Windowed<S> {
        Windowed {
            surface,
            presses,
            scale,
            delay,
            large: Vec::new(),
            open: true,
        }
    }
}

impl<S: Surface> Windowed<S> {
    /// Looks at the window once, keeping any presses for later.
    fn look(&mut self) {
        let said = self.surface.pump();
        self.open = said.open;
        for (key, down) in said.keys {
            self.presses.change(key, down);
        }
        if !said.focused {
            self.presses.release_all();
        }
    }
}

impl<S: Surface> Front for Windowed<S> {
    fn present(&mut self, canvas: &Canvas) -> io::Result<Times> {
        if !self.delay.is_zero() {
            self.hold(self.delay)?;
        }
        if !self.open {
            return Ok(Times::default());
        }
        let started = Instant::now();
        enlarge(&canvas.pixels, self.scale, &mut self.large);
        self.surface.show(&self.large)?;
        Ok(Times {
            copy_us: started.elapsed().as_micros(),
            pan_us: 0,
        })
    }

    fn hold(&mut self, time: Duration) -> io::Result<()> {
        let started = Instant::now();
        while self.open {
            self.look();
            let left = time.saturating_sub(started.elapsed());
            if left.is_zero() {
                break;
            }
            thread::sleep(left.min(REST));
        }
        Ok(())
    }

    fn confirm_held(&mut self) -> bool {
        self.presses.held(Intent::Confirm)
    }

    fn next(&mut self, wait: Option<Duration>) -> io::Result<Event> {
        let started = Instant::now();
        // A wait of nothing still hears the window once, or a screen that is
        // never waited on would never get a press.
        if wait.is_some_and(|wait| wait.is_zero()) {
            self.look();
        }
        loop {
            if !self.open {
                return Ok(Event::Closed);
            }
            if let Some(intent) = self.presses.take() {
                return Ok(Event::Pressed(intent));
            }
            if wait.is_some_and(|wait| started.elapsed() >= wait) {
                return Ok(Event::Idle);
            }
            self.look();
            // A press or a closed window is answered at once.
            if self.open && self.presses.is_empty() {
                thread::sleep(REST);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::collections::{HashMap, VecDeque};

    use host_core::intent::Intent;
    use host_core::render::HEIGHT;

    use super::*;

    /// A window that says what the test queued, one batch for each look.
    #[derive(Default)]
    struct Fake {
        batches: VecDeque<Pumped>,
        looks: usize,
        shown: Vec<Vec<u32>>,
        /// Closes itself at this look.
        closes_at: Option<usize>,
    }

    fn keys(keys: &[(Key, bool)]) -> Pumped {
        Pumped {
            open: true,
            focused: true,
            keys: keys.to_vec(),
        }
    }

    impl Surface for Fake {
        fn show(&mut self, pixels: &[u32]) -> io::Result<()> {
            self.shown.push(pixels.to_vec());
            Ok(())
        }

        fn pump(&mut self) -> Pumped {
            self.looks += 1;
            let mut said = self.batches.pop_front().unwrap_or_else(|| keys(&[]));
            said.open = self.closes_at.is_none_or(|at| self.looks < at);
            said
        }
    }

    fn window(fake: Fake, delay_ms: u64) -> Windowed<Fake> {
        let map = HashMap::from([(Key::Space, Intent::Confirm), (Key::Up, Intent::FocusUp)]);
        Windowed::new(fake, Presses::new(map), 2, Duration::from_millis(delay_ms))
    }

    const SOON: Option<Duration> = Some(Duration::from_millis(30));

    #[test]
    fn each_pixel_becomes_a_square() {
        let frame: Vec<u32> = (0..(WIDTH * HEIGHT) as u32).collect();
        let mut large = Vec::new();
        for scale in [1, 2, 3] {
            enlarge(&frame, scale, &mut large);
            assert_eq!(large.len(), frame.len() * scale * scale);
            for (x, y) in [(0, 0), (1, 0), (0, 1), (639, 0), (320, 240), (639, 479)] {
                for dy in 0..scale {
                    for dx in 0..scale {
                        let at = (y * scale + dy) * WIDTH * scale + x * scale + dx;
                        assert_eq!(large[at], frame[y * WIDTH + x], "{scale}: {x},{y}");
                    }
                }
            }
        }
    }

    #[test]
    fn a_frame_is_shown_at_the_window_s_size() {
        let mut window = window(Fake::default(), 0);
        let mut canvas = Canvas::new();
        canvas.rect(0, 0, 1, 1, 0xFF12_3456);
        window.present(&canvas).expect("shown");
        let shown = &window.surface.shown[0];
        assert_eq!(shown.len(), WIDTH * HEIGHT * 4);
        assert_eq!([shown[0], shown[1], shown[WIDTH * 2]], [0xFF12_3456; 3]);
        assert_ne!(shown[2], 0xFF12_3456);
    }

    #[test]
    fn presses_made_during_a_hold_wait_in_order() {
        let mut fake = Fake::default();
        fake.batches.push_back(keys(&[(Key::Space, true)]));
        fake.batches.push_back(keys(&[(Key::Space, false), (Key::Up, true)]));
        let mut window = window(fake, 0);
        let started = Instant::now();
        window.hold(Duration::from_millis(40)).expect("held");
        assert!(started.elapsed() >= Duration::from_millis(40));
        assert!(window.surface.looks >= 2, "the window stayed alive");
        assert_eq!(window.next(None).unwrap(), Event::Pressed(Intent::Confirm));
        assert_eq!(window.next(None).unwrap(), Event::Pressed(Intent::FocusUp));
        assert_eq!(window.next(SOON).unwrap(), Event::Idle);
    }

    #[test]
    fn waiting_without_a_limit_lasts_until_a_press() {
        let mut fake = Fake::default();
        for _ in 0..4 {
            fake.batches.push_back(keys(&[]));
        }
        fake.batches.push_back(keys(&[(Key::Up, true)]));
        let mut window = window(fake, 0);
        assert_eq!(window.next(None).unwrap(), Event::Pressed(Intent::FocusUp));
        assert_eq!(window.surface.looks, 5);
    }

    #[test]
    fn waiting_rests_between_looks() {
        let mut window = window(Fake::default(), 0);
        assert_eq!(window.next(Some(Duration::from_millis(80))).unwrap(), Event::Idle);
        // A busy wait would look thousands of times.
        assert!(window.surface.looks <= 20, "{}", window.surface.looks);
    }

    #[test]
    fn closing_the_window_ends_everything() {
        let fake = Fake {
            closes_at: Some(2),
            ..Fake::default()
        };
        let mut window = window(fake, 0);
        assert_eq!(window.next(None).unwrap(), Event::Closed);
        let (looks, started) = (window.surface.looks, Instant::now());
        window.hold(Duration::from_secs(5)).expect("returns");
        window.present(&Canvas::new()).expect("nothing to do");
        assert!(started.elapsed() < Duration::from_secs(1));
        assert_eq!(window.surface.looks, looks);
        assert!(window.surface.shown.is_empty());
        assert_eq!(window.next(None).unwrap(), Event::Closed);
    }

    #[test]
    fn losing_the_keyboard_releases_every_key() {
        let mut fake = Fake::default();
        fake.batches.push_back(keys(&[(Key::Space, true)]));
        fake.batches.push_back(Pumped {
            open: true,
            focused: false,
            keys: Vec::new(),
        });
        fake.batches.push_back(keys(&[(Key::Space, true)]));
        let mut window = window(fake, 0);
        for _ in 0..2 {
            assert_eq!(window.next(None).unwrap(), Event::Pressed(Intent::Confirm));
        }
    }

    #[test]
    fn a_frame_delay_waits_before_showing_and_keeps_the_presses() {
        let mut fake = Fake::default();
        fake.batches.push_back(keys(&[(Key::Space, true)]));
        let mut window = window(fake, 40);
        let started = Instant::now();
        window.present(&Canvas::new()).expect("shown");
        assert!(started.elapsed() >= Duration::from_millis(40));
        assert_eq!(window.surface.shown.len(), 1);
        assert_eq!(window.next(SOON).unwrap(), Event::Pressed(Intent::Confirm));
    }
}
