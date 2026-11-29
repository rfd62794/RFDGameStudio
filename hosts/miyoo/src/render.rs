//! Software renderer: a 640x480 XRGB8888 canvas and an 8x8 bitmap font.

use font8x8::{UnicodeFonts, BASIC_FONTS};

use crate::layout::{Plan, BAR, DIM, FOCUS, TEXT};
use crate::sprites::{Art, Sprite};

pub use crate::layout::{HEIGHT, WIDTH};

const BG: u32 = 0xFF10_1418;
/// The line from a name to its part, and the dot where it ends.
const LEADER: u32 = 0xFFC9_D4DE;
const LEADER_EDGE: u32 = 0xFF05_080B;
/// The quit menu's box, in the middle of the screen: x, y, width, height.
const MENU: (usize, usize, usize, usize) = (160, 160, 320, 140);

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

    /// A straight line two pixels thick, from `from` to `to`.
    fn line(&mut self, from: (usize, usize), to: (usize, usize), colour: u32) {
        let (dx, dy) = (to.0 as isize - from.0 as isize, to.1 as isize - from.1 as isize);
        let steps = dx.abs().max(dy.abs()).max(1);
        for step in 0..=steps {
            let x = from.0 as isize + dx * step / steps;
            let y = from.1 as isize + dy * step / steps;
            self.rect(x as usize, y as usize, 2, 2, colour);
        }
    }

    /// Halves the brightness of everything drawn so far.
    fn dim(&mut self) {
        for pixel in &mut self.pixels {
            *pixel = 0xFF00_0000 | ((*pixel >> 1) & 0x007F_7F7F);
        }
    }

    pub fn draw(&mut self, plan: &Plan, art: Option<&Art>, menu_focus: Option<usize>) {
        self.rect(0, 0, WIDTH, HEIGHT, BG);
        for (area, colour) in &plan.fills {
            self.rect(area.x, area.y, area.w, area.h, *colour);
        }
        for layer in art.iter().flat_map(|art| &art.layers) {
            self.blend(plan.figure.0 + layer.x, plan.figure.1 + layer.y, layer);
        }
        for leader in &plan.leaders {
            self.line(leader.from, leader.to, LEADER);
            let (x, y) = (leader.to.0.saturating_sub(3), leader.to.1.saturating_sub(3));
            self.rect(x, y, 8, 8, LEADER_EDGE);
            self.rect(x + 2, y + 2, 4, 4, LEADER);
        }
        for text in &plan.texts {
            self.text(text.x, text.y, text.scale, text.colour, &text.text);
        }

        if let Some(focus) = menu_focus {
            let (x, y, w, h) = MENU;
            self.dim();
            self.rect(x - 2, y - 2, w + 4, h + 4, DIM);
            self.rect(x, y, w, h, BAR);
            self.text(x + 24, y + 16, 2, DIM, "Menu");
            for (i, label) in ["Resume", "Quit"].iter().enumerate() {
                let row = y + 52 + i * 36;
                if focus == i {
                    self.rect(x + 16, row, w - 32, 30, FOCUS);
                }
                self.text(x + 32, row + 7, 2, TEXT, label);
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
    fn the_quit_menu_dims_the_screen_and_marks_its_choice() {
        let mut canvas = Canvas::new();
        canvas.draw(&Plan::default(), None, Some(1));
        let at = |x: usize, y: usize| canvas.pixels[y * WIDTH + x];
        assert_eq!(at(0, 0), 0xFF08_0A0C);
        assert_eq!(at(MENU.0 + 18, MENU.1 + 52 + 36), FOCUS);
        assert_eq!(at(MENU.0 + 18, MENU.1 + 52), BAR);
    }

    #[test]
    fn a_line_reaches_both_ends() {
        let mut canvas = Canvas::new();
        canvas.line((10, 20), (50, 4), LEADER);
        assert_eq!(canvas.pixels[20 * WIDTH + 10], LEADER);
        assert_eq!(canvas.pixels[4 * WIDTH + 50], LEADER);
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
