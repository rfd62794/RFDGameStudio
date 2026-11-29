//! Getting a canvas into framebuffer pages, and the ways of doing it that the
//! bench compares. Nothing here touches a device, so the PC runs the same code.
//!
//! The Mini Plus panel is mounted upside down: a frame is written rotated by 180
//! degrees, centred in the visible area, into the page after the one on show.

use std::io;
use std::time::Instant;

use crate::render::{Canvas, HEIGHT, WIDTH};
use crate::turn::{self, Turn};

/// A framebuffer's shape. `stride` is in pixels, not bytes.
#[derive(Clone, Copy, Debug)]
pub struct Geometry {
    pub xres: usize,
    pub yres: usize,
    pub stride: usize,
    pub pages: usize,
}

impl Geometry {
    /// Where canvas row `y` starts in `page`: the row it lands on, and the
    /// leftmost pixel of the reversed row.
    fn row_start(&self, page: usize, y: usize) -> usize {
        let left = (self.xres - WIDTH) / 2;
        let top = (self.yres - HEIGHT) / 2;
        let row = page * self.yres + self.yres - 1 - (top + y);
        row * self.stride + self.xres - left - WIDTH
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Method {
    /// One volatile write for each pixel: what the host did first, kept to
    /// measure against.
    Pixel,
    /// Each row is turned round in a buffer in cached memory, then copied whole.
    Rows,
    /// Each row is turned round straight into the framebuffer.
    Direct,
    /// As `Direct`, sixteen pixels at a time with the CPU's vector unit. Where
    /// there is none it is `Direct`.
    Neon,
    /// As `Rows`, but only the rows that differ from what the page already holds.
    Changed,
}

impl Method {
    pub const ALL: [Method; 5] = [
        Method::Pixel,
        Method::Rows,
        Method::Direct,
        Method::Neon,
        Method::Changed,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Method::Pixel => "pixel",
            Method::Rows => "rows",
            Method::Direct => "direct",
            Method::Neon => "neon",
            Method::Changed => "changed",
        }
    }
}

/// The way the app presents: the one that measured fastest on the device, or
/// the next fastest where the CPU has no vector unit.
pub fn chosen() -> Method {
    match turn::vector() {
        Some(_) => Method::Neon,
        None => Method::Direct,
    }
}

/// Copies canvases into pages by one method.
pub struct Copier {
    method: Method,
    /// How `Neon` turns a row on this machine.
    fastest: Turn,
    /// What each page holds, for `Changed`; empty until the page is first written.
    held: Vec<Vec<u32>>,
}

impl Copier {
    pub fn new(method: Method) -> Copier {
        Copier {
            method,
            fastest: turn::vector().unwrap_or(turn::scalar),
            held: Vec::new(),
        }
    }

    /// Writes `canvas` into `page` of `fb`. A row that would fall outside `fb` is
    /// left out.
    pub fn copy(&mut self, canvas: &[u32], fb: &mut [u32], shape: &Geometry, page: usize) {
        if self.held.len() <= page {
            self.held.resize_with(page + 1, Vec::new);
        }
        let held = &mut self.held[page];
        let known = held.len() == canvas.len();
        let mut line = [0u32; WIDTH];
        for (y, row) in canvas.chunks_exact(WIDTH).take(HEIGHT).enumerate() {
            let start = shape.row_start(page, y);
            let Some(target) = fb.get_mut(start..start + WIDTH) else {
                continue;
            };
            match self.method {
                Method::Pixel => {
                    for (to, from) in target.iter_mut().rev().zip(row) {
                        // SAFETY: `to` is a valid, aligned pixel of `fb`.
                        unsafe { std::ptr::write_volatile(to, *from) };
                    }
                }
                Method::Direct => turn::scalar(target, row),
                Method::Neon => (self.fastest)(target, row),
                Method::Rows | Method::Changed => {
                    if self.method == Method::Changed
                        && known
                        && held[y * WIDTH..(y + 1) * WIDTH] == *row
                    {
                        continue;
                    }
                    turn::scalar(&mut line, row);
                    target.copy_from_slice(&line);
                }
            }
        }
        if self.method == Method::Changed {
            held.clear();
            held.extend_from_slice(canvas);
        }
    }
}

/// How long the two halves of putting a frame on the screen took.
#[derive(Clone, Copy, Default, Debug)]
pub struct Times {
    /// Writing the frame into the page.
    pub copy_us: u128,
    /// Asking the driver to show it, which may wait for the display.
    pub pan_us: u128,
}

impl Times {
    pub fn total(self) -> u128 {
        self.copy_us + self.pan_us
    }
}

/// Somewhere frames can be shown.
pub trait Screen: Send {
    fn set_method(&mut self, method: Method);
    fn present(&mut self, canvas: &Canvas) -> io::Result<Times>;
}

/// A framebuffer in ordinary memory, shaped like the device's, for the PC. It
/// shows nothing, so panning costs nothing.
pub struct Memory {
    pub fb: Vec<u32>,
    shape: Geometry,
    page: usize,
    copier: Copier,
}

impl Memory {
    pub fn new(shape: Geometry) -> Memory {
        Memory {
            fb: vec![0; shape.stride * shape.yres * shape.pages],
            shape,
            page: 0,
            copier: Copier::new(chosen()),
        }
    }

    /// The Mini Plus: 640x480, two pages.
    pub fn mini_plus() -> Memory {
        Memory::new(Geometry {
            xres: WIDTH,
            yres: HEIGHT,
            stride: WIDTH,
            pages: 2,
        })
    }
}

impl Screen for Memory {
    fn set_method(&mut self, method: Method) {
        self.copier = Copier::new(method);
    }

    fn present(&mut self, canvas: &Canvas) -> io::Result<Times> {
        self.page = (self.page + 1) % self.shape.pages;
        let started = Instant::now();
        self.copier
            .copy(&canvas.pixels, &mut self.fb, &self.shape, self.page);
        let copy_us = started.elapsed().as_micros();
        Ok(Times { copy_us, pan_us: 0 })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A canvas whose every pixel differs, with `mark` mixed into some rows.
    fn canvas(mark: u32) -> Canvas {
        let mut canvas = Canvas::new();
        for (i, pixel) in canvas.pixels.iter_mut().enumerate() {
            *pixel = i as u32;
        }
        canvas.rect(5, 100, 50, 3, mark);
        canvas.rect(0, HEIGHT - 1, 1, 1, mark);
        canvas
    }

    /// Rows with spare pixels, a visible area larger than the canvas, three pages.
    const ODD: Geometry = Geometry {
        xres: WIDTH + 8,
        yres: HEIGHT + 4,
        stride: WIDTH + 11,
        pages: 3,
    };

    #[test]
    fn a_frame_lands_turned_round_and_centred() {
        let mut screen = Memory::new(ODD);
        let frame = canvas(0xFFFF_FFFF);
        screen.present(&frame).expect("shown");
        // The first present goes to page 1.
        let at = |x: usize, y: usize| screen.fb[(ODD.yres + y) * ODD.stride + x];
        // Canvas (0, 0) shows at the far corner of the centred area.
        assert_eq!(at(4 + WIDTH - 1, 2 + HEIGHT - 1), frame.pixels[0]);
        assert_eq!(at(4, 2), frame.pixels[WIDTH * HEIGHT - 1]);
        // Nothing around it is written.
        assert_eq!((at(3, 2), at(4 + WIDTH, 2), at(4, 1)), (0, 0, 0));
        assert!(screen.fb[..ODD.stride * ODD.yres].iter().all(|p| *p == 0));
    }

    #[test]
    fn every_method_leaves_the_same_pages_over_changing_frames() {
        let frames = [1, 2, 2, 3, 1, 1, 4].map(canvas);
        let run = |method| {
            let mut screen = Memory::new(ODD);
            screen.set_method(method);
            let mut seen = Vec::new();
            for frame in &frames {
                screen.present(frame).expect("shown");
                seen.push(screen.fb.clone());
            }
            seen
        };
        let expected = run(Method::Pixel);
        for method in Method::ALL {
            assert!(run(method) == expected, "{}", method.name());
        }
    }

    #[test]
    fn a_framebuffer_too_small_for_a_page_is_not_overrun() {
        let shape = Geometry {
            xres: WIDTH,
            yres: HEIGHT,
            stride: WIDTH,
            pages: 1,
        };
        let mut fb = vec![0; WIDTH * 10 + 7];
        for method in Method::ALL {
            Copier::new(method).copy(&canvas(9).pixels, &mut fb, &shape, 0);
        }
        // The canvas's last rows land first in the page, which is all there is.
        assert_eq!(fb[WIDTH * 10 - 1], canvas(9).pixels[(HEIGHT - 10) * WIDTH]);
    }
}
