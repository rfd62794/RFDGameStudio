//! Software renderer: a 640x480 XRGB8888 canvas and an 8x8 bitmap font.

use font8x8::{UnicodeFonts, BASIC_FONTS};

use crate::contract::View;

pub const WIDTH: usize = 640;
pub const HEIGHT: usize = 480;

const BG: u32 = 0xFF10_1418;
const BAR: u32 = 0xFF1F_2A33;
const TEXT: u32 = 0xFFE8_ECEF;
const DIM: u32 = 0xFF8A_98A5;
const FOCUS: u32 = 0xFFB9_3A32;

/// The host's own menu, in order.
pub const MENU_ITEMS: [&str; 2] = ["Resume", "Quit"];

pub struct Canvas {
    pub pixels: Vec<u32>,
}

impl Canvas {
    pub fn new() -> Canvas {
        Canvas { pixels: vec![BG; WIDTH * HEIGHT] }
    }

    pub fn rect(&mut self, x: usize, y: usize, w: usize, h: usize, colour: u32) {
        for row in y..(y + h).min(HEIGHT) {
            for col in x..(x + w).min(WIDTH) {
                self.pixels[row * WIDTH + col] = colour;
            }
        }
    }

    pub fn text(&mut self, x: usize, y: usize, scale: usize, colour: u32, text: &str) {
        for (i, ch) in text.chars().enumerate() {
            let glyph = BASIC_FONTS.get(ch).or_else(|| BASIC_FONTS.get('?'));
            let Some(glyph) = glyph else { continue };
            for (row, bits) in glyph.iter().enumerate() {
                for col in 0..8 {
                    if bits & (1 << col) != 0 {
                        let px = x + (i * 8 + col) * scale;
                        self.rect(px, y + row * scale, scale, scale, colour);
                    }
                }
            }
        }
    }

    pub fn draw(&mut self, view: &View, menu_focus: Option<usize>) {
        self.rect(0, 0, WIDTH, HEIGHT, BG);
        self.rect(0, 0, WIDTH, 48, BAR);
        self.text(16, 12, 3, TEXT, &view.title);
        for (i, line) in view.lines.iter().enumerate() {
            self.text(16, 64 + i * 22, 2, TEXT, line);
        }
        let top = HEIGHT - 28 - view.actions.len() * 32;
        for (i, label) in view.actions.iter().enumerate() {
            let y = top + i * 32;
            if view.focus == i + 1 {
                self.rect(12, y, WIDTH - 24, 28, FOCUS);
            }
            self.text(24, y + 6, 2, TEXT, label);
        }
        self.rect(0, HEIGHT - 24, WIDTH, 24, BAR);
        self.text(16, HEIGHT - 16, 1, DIM, &view.footer);

        if let Some(focus) = menu_focus {
            self.rect(160, 160, 320, 140, BAR);
            self.text(184, 176, 2, DIM, "Menu");
            for (i, label) in MENU_ITEMS.iter().enumerate() {
                let y = 212 + i * 36;
                if focus == i {
                    self.rect(176, y, 288, 30, FOCUS);
                }
                self.text(192, y + 7, 2, TEXT, label);
            }
        }
    }

    fn rgb(&self) -> Vec<u8> {
        self.pixels
            .iter()
            .flat_map(|p| [(p >> 16) as u8, (p >> 8) as u8, *p as u8])
            .collect()
    }

    /// Binary PPM, for the headless runner.
    pub fn to_ppm(&self) -> Vec<u8> {
        let mut out = format!("P6\n{WIDTH} {HEIGHT}\n255\n").into_bytes();
        out.extend(self.rgb());
        out
    }

    /// 8-bit RGB PNG, for the headless runner and the golden images.
    pub fn to_png(&self) -> Result<Vec<u8>, png::EncodingError> {
        let mut out = Vec::new();
        let mut encoder = png::Encoder::new(&mut out, WIDTH as u32, HEIGHT as u32);
        encoder.set_color(png::ColorType::Rgb);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder.write_header()?;
        writer.write_image_data(&self.rgb())?;
        writer.finish()?;
        Ok(out)
    }
}
