//! Software renderer: a 640x480 XRGB8888 canvas and an 8x8 bitmap font.

use font8x8::{UnicodeFonts, BASIC_FONTS};

use crate::contract::View;
use crate::sprites::{Art, Sprite};

pub const WIDTH: usize = 640;
pub const HEIGHT: usize = 480;

/// The figure's space: right of the text, under the title bar. Its canvas is
/// centred across it.
const FIGURE_X: usize = 372;
const FIGURE_Y: usize = 52;
const FIGURE_SPACE: usize = 256;

/// Rows of actions that fit above the footer.
const MAX_ACTIONS: usize = 14;

const BG: u32 = 0xFF10_1418;
const BAR: u32 = 0xFF1F_2A33;
const TEXT: u32 = 0xFFE8_ECEF;
const DIM: u32 = 0xFF8A_98A5;
const FOCUS: u32 = 0xFFB9_3A32;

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

    /// Alpha-composites a picture with its top left at `(x, y)`.
    pub fn blend(&mut self, x: usize, y: usize, sprite: &Sprite) {
        for (row, line) in sprite.rgba.chunks_exact(sprite.width * 4).enumerate() {
            if y + row >= HEIGHT {
                break;
            }
            let start = (y + row) * WIDTH + x;
            for (col, p) in line.chunks_exact(4).take(WIDTH.saturating_sub(x)).enumerate() {
                let alpha = u32::from(p[3]);
                if alpha == 0 {
                    continue;
                }
                let under = &mut self.pixels[start + col];
                let mix = |over: u8, shift: u32| {
                    let below = (*under >> shift) & 0xFF;
                    (u32::from(over) * alpha + below * (255 - alpha) + 127) / 255
                };
                *under = 0xFF00_0000 | mix(p[0], 16) << 16 | mix(p[1], 8) << 8 | mix(p[2], 0);
            }
        }
    }

    fn figure(&mut self, art: &Art, size: (usize, usize)) {
        let left = FIGURE_X + FIGURE_SPACE.saturating_sub(size.0) / 2;
        if let Some(colour) = art.frame {
            let (x, y, w, h) = (left - 4, FIGURE_Y, size.0 + 8, size.1 + 4);
            self.rect(x, y, w, 3, colour);
            self.rect(x, y + h - 3, w, 3, colour);
            self.rect(x, y, 3, h, colour);
            self.rect(x + w - 3, y, 3, h, colour);
        }
        for layer in &art.layers {
            self.blend(left + layer.x, FIGURE_Y + layer.y, layer);
        }
    }

    pub fn draw(
        &mut self,
        view: &View,
        art: Option<(&Art, (usize, usize))>,
        menu_focus: Option<usize>,
    ) {
        self.rect(0, 0, WIDTH, HEIGHT, BG);
        self.rect(0, 0, WIDTH, 48, BAR);
        self.text(16, 12, 3, TEXT, &view.title);
        for (i, line) in view.lines.iter().enumerate() {
            self.text(16, 64 + i * 22, 2, TEXT, line);
        }
        if let Some((art, size)) = art {
            self.figure(art, size);
        }
        // A longer list scrolls so that the focused action stays in view.
        let first = view.focus.saturating_sub(MAX_ACTIONS);
        let shown = view.actions.len().min(MAX_ACTIONS);
        let top = HEIGHT - 28 - shown * 32;
        for (i, label) in view.actions.iter().enumerate().skip(first).take(shown) {
            let y = top + (i - first) * 32;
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
            for (i, label) in ["Resume", "Quit"].iter().enumerate() {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_action_list_scrolls_to_the_focus() {
        let view = |focus| View {
            title: String::new(),
            footer: String::new(),
            lines: Vec::new(),
            actions: (1..=20).map(|n| n.to_string()).collect(),
            focus,
            figure: None,
        };
        for focus in [1, 14, 15, 20] {
            let mut canvas = Canvas::new();
            canvas.draw(&view(focus), None, None);
            let highlighted = (0..HEIGHT)
                .filter(|y| canvas.pixels[y * WIDTH + 12] == FOCUS)
                .count();
            assert_eq!(highlighted, 28, "focus {focus}");
        }
    }

    #[test]
    fn blending_mixes_by_alpha_and_clips_at_the_edges() {
        let mut canvas = Canvas::new();
        canvas.rect(0, 0, WIDTH, HEIGHT, 0xFF00_0000);
        let sprite = Sprite {
            x: 0,
            y: 0,
            width: 3,
            rgba: vec![200, 100, 50, 255, 200, 100, 50, 0, 200, 100, 50, 128],
        };
        canvas.blend(0, 0, &sprite);
        assert_eq!(canvas.pixels[..3], [0xFFC8_6432, 0xFF00_0000, 0xFF64_3219]);
        canvas.blend(WIDTH - 1, HEIGHT - 1, &sprite);
        assert_eq!(canvas.pixels[WIDTH * HEIGHT - 1], 0xFFC8_6432);
    }
}
