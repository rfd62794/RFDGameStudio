//! The real window: `minifb` on Windows.

use std::io;
use std::sync::mpsc::{self, Receiver, Sender};

use host_core::contract::Result;
use host_core::render::{HEIGHT, WIDTH};
use minifb::{InputCallback, Key, ScaleMode, Window, WindowOptions};

use crate::window::{Pumped, Surface};

/// Hands every key change to the host, repeats included.
struct Changes(Sender<(Key, bool)>);

impl InputCallback for Changes {
    fn add_char(&mut self, _: u32) {}

    fn set_key_state(&mut self, key: Key, down: bool) {
        // Nobody listens only while the window is being taken down.
        let _ = self.0.send((key, down));
    }
}

#[cfg(windows)]
mod system {
    const SM_CXSCREEN: i32 = 0;
    const SM_CYSCREEN: i32 = 1;

    #[link(name = "user32")]
    extern "system" {
        fn SetProcessDPIAware() -> i32;
        fn GetSystemMetrics(index: i32) -> i32;
    }

    /// Without this a scaled display stretches the window, which blurs it and
    /// can push it off the screen.
    pub fn exact_pixels() {
        // SAFETY: takes nothing and changes only how this process is drawn.
        unsafe { SetProcessDPIAware() };
    }

    /// The main display's width and height in pixels.
    pub fn display() -> (usize, usize) {
        // SAFETY: reads two numbers from the system.
        let (w, h) = unsafe { (GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN)) };
        (w.max(0) as usize, h.max(0) as usize)
    }
}

#[cfg(not(windows))]
mod system {
    pub fn exact_pixels() {}

    pub fn display() -> (usize, usize) {
        (0, 0)
    }
}

pub struct Desktop {
    // Declared first, so that it goes before the pixels it paints from.
    window: Window,
    /// What the window shows. It repaints itself from here at any time, so this
    /// is only ever overwritten, never moved.
    pixels: Box<[u32]>,
    width: usize,
    height: usize,
    changes: Receiver<(Key, bool)>,
}

impl Desktop {
    /// A window of the 640x480 screen at `scale`, one pixel to one pixel, at the
    /// top of the main display.
    pub fn open(title: &str, scale: usize) -> Result<Desktop> {
        let (width, height) = (WIDTH * scale, HEIGHT * scale);
        system::exact_pixels();
        let options = WindowOptions {
            scale_mode: ScaleMode::UpperLeft,
            ..WindowOptions::default()
        };
        let mut window =
            Window::new(title, width, height, options).map_err(|e| format!("window: {e}"))?;
        let (across, down) = system::display();
        if across > 0 {
            if width > across || height >= down {
                eprintln!("the {width}x{height} window does not fit the {across}x{down} display; try a smaller --scale");
            }
            window.set_position((across.saturating_sub(width) / 2) as isize, 0);
        }
        let (sender, changes) = mpsc::channel();
        window.set_input_callback(Box::new(Changes(sender)));
        Ok(Desktop {
            window,
            pixels: vec![0; width * height].into_boxed_slice(),
            width,
            height,
            changes,
        })
    }
}

impl Surface for Desktop {
    fn show(&mut self, pixels: &[u32]) -> io::Result<()> {
        if pixels.len() != self.pixels.len() {
            return Err(io::Error::other("the frame is not the window's size"));
        }
        self.pixels.copy_from_slice(pixels);
        self.window
            .update_with_buffer(&self.pixels, self.width, self.height)
            .map_err(io::Error::other)
    }

    fn pump(&mut self) -> Pumped {
        self.window.update();
        Pumped {
            open: self.window.is_open(),
            focused: self.window.is_active(),
            keys: self.changes.try_iter().collect(),
        }
    }
}
