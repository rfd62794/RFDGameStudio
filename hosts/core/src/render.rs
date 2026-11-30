//! Software renderer: a 640x480 XRGB8888 canvas and an 8x8 bitmap font.

use font8x8::{UnicodeFonts, BASIC_FONTS};

use crate::contract::Skin;
use crate::layout::{
    wrap, Mark, Plan, Rect, Staged, BAR, BOX_EDGE, BOX_FILL, BOX_INNER, BOX_OUTER, CELL_FOCUS,
    CURSOR, CURSOR_SIZE, DIM, FOCUS, TEXT,
};
use crate::sprites::Layer;

pub use crate::layout::{HEIGHT, WIDTH};

const BG: u32 = 0xFF10_1418;
/// The line from a name to its part, and the dot where it ends.
const LEADER: u32 = 0xFFC9_D4DE;
const LEADER_EDGE: u32 = 0xFF05_080B;
/// The border of the error box in dev mode.
pub const FOCUS_BANNER: u32 = 0xFFFF_6A3D;
/// Characters in a line of the error box, and its most lines.
const BANNER: (usize, usize) = (37, 8);
/// How far the outline round a picked part reaches past it.
const MARK_REACH: isize = 3;
/// The quit menu's box, in the middle of the screen: x, y, width, height.
const MENU: (usize, usize, usize, usize) = (160, 160, 320, 140);

pub struct Canvas {
    pub pixels: Vec<u32>,
}

impl Default for Canvas {
    fn default() -> Canvas {
        Canvas::new()
    }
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

    /// Alpha-composites a layer of the figure whose canvas is at `at`.
    pub fn blend(&mut self, at: (usize, usize), layer: &Layer) {
        let (left, top) = (at.0 + layer.x, at.1 + layer.y);
        for row in 0..layer.height().min(HEIGHT.saturating_sub(top)) {
            let start = (top + row) * WIDTH + left;
            for col in 0..layer.width().min(WIDTH.saturating_sub(left)) {
                let p = layer.pixel(col, row);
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

    /// Draws `colour` round the solid pixels of a layer.
    fn outline(&mut self, at: (usize, usize), layer: &Layer, colour: u32) {
        let (width, height) = (layer.width() as isize, layer.height() as isize);
        let solid = |col: isize, row: isize| {
            (0..width).contains(&col)
                && (0..height).contains(&row)
                && layer.pixel(col as usize, row as usize)[3] >= 128
        };
        for row in -MARK_REACH..height + MARK_REACH {
            for col in -MARK_REACH..width + MARK_REACH {
                if solid(col, row) {
                    continue;
                }
                let near = (-MARK_REACH..=MARK_REACH).any(|dy| {
                    (-MARK_REACH..=MARK_REACH).any(|dx| {
                        dx * dx + dy * dy <= MARK_REACH * MARK_REACH && solid(col + dx, row + dy)
                    })
                });
                let x = (at.0 + layer.x) as isize + col;
                let y = (at.1 + layer.y) as isize + row;
                if near && (0..WIDTH as isize).contains(&x) && (0..HEIGHT as isize).contains(&y) {
                    self.pixels[y as usize * WIDTH + x as usize] = colour;
                }
            }
        }
    }

    /// A diamond ring about `(x, y)`: the core.
    fn diamond(&mut self, x: usize, y: usize, colour: u32) {
        const SIZE: isize = 16;
        for dy in -SIZE..=SIZE {
            for dx in -SIZE..=SIZE {
                let distance = dx.abs() + dy.abs();
                let shade = match distance {
                    12..=15 => colour,
                    10..=11 | 16 => LEADER_EDGE,
                    0..=4 => colour,
                    _ => continue,
                };
                let (px, py) = (x as isize + dx, y as isize + dy);
                self.rect(px.max(0) as usize, py.max(0) as usize, 1, 1, shade);
            }
        }
    }

    fn figure(&mut self, staged: &Staged) {
        for layer in &staged.art.layers {
            self.blend(staged.at, layer);
        }
    }

    /// Marks go on top of every figure.
    fn mark(&mut self, staged: &Staged) {
        match &staged.mark {
            Some((Mark::Core((x, y)), colour)) => self.diamond(*x, *y, *colour),
            Some((Mark::Part(id), colour)) => {
                let worn = staged.art.layers.iter().find(|l| l.part.as_ref() == Some(id));
                if let Some(layer) = worn {
                    self.outline(staged.at, layer, *colour);
                }
            }
            None => {}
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

    /// The fill of a pocket box, drawn under whatever the box holds.
    fn box_fill(&mut self, area: Rect) {
        if area.w > 2 * BOX_EDGE && area.h > 2 * BOX_EDGE {
            self.rect(
                area.x + BOX_EDGE,
                area.y + BOX_EDGE,
                area.w - 2 * BOX_EDGE,
                area.h - 2 * BOX_EDGE,
                BOX_FILL,
            );
        }
    }

    /// A pocket box's edges, each corner cut by a 4x4 notch.
    fn box_edges(&mut self, area: Rect) {
        let Rect { x, y, w, h } = area;
        if w < 2 * BOX_EDGE || h < 2 * BOX_EDGE {
            return;
        }
        let (iw, ih) = (w - 2 * BOX_EDGE, h - 2 * BOX_EDGE);
        for (inset, colour) in [(0, BOX_OUTER), (2, BOX_INNER)] {
            self.rect(x + BOX_EDGE, y + inset, iw, 2, colour);
            self.rect(x + BOX_EDGE, y + h - 2 - inset, iw, 2, colour);
            self.rect(x + inset, y + BOX_EDGE, 2, ih, colour);
            self.rect(x + w - 2 - inset, y + BOX_EDGE, 2, ih, colour);
        }
    }

    /// The pocket cursor: a right-pointing triangle of 2x2 pixel blocks.
    fn cursor(&mut self, x: usize, y: usize) {
        for row in 0..CURSOR_SIZE.1 / 2 {
            let blocks = if row <= CURSOR_SIZE.0 / 4 { row + 1 } else { CURSOR_SIZE.1 / 2 - row };
            self.rect(x, y + row * 2, blocks * 2, 2, CURSOR);
        }
    }

    /// What is wrong, over the top of the screen.
    pub fn banner(&mut self, message: &str) {
        let mut lines: Vec<String> = message
            .lines()
            .flat_map(|line| wrap(line, BANNER.0))
            .filter(|line| !line.is_empty())
            .collect();
        lines.truncate(BANNER.1);
        let height = (lines.len() + 1) * 18 + 16;
        self.rect(8, 8, WIDTH - 16, height, FOCUS_BANNER);
        self.rect(11, 11, WIDTH - 22, height - 6, LEADER_EDGE);
        self.text(24, 18, 2, FOCUS_BANNER, "Error: last good version runs");
        for (i, line) in lines.iter().enumerate() {
            self.text(24, 36 + i * 18, 2, TEXT, line);
        }
    }

    pub fn draw(&mut self, plan: &Plan, menu_focus: Option<usize>) {
        self.rect(0, 0, WIDTH, HEIGHT, BG);
        for area in &plan.boxes {
            self.box_fill(*area);
        }
        for (area, colour) in &plan.fills {
            self.rect(area.x, area.y, area.w, area.h, *colour);
        }
        for area in &plan.boxes {
            self.box_edges(*area);
        }
        for staged in &plan.figures {
            self.figure(staged);
        }
        for staged in &plan.figures {
            self.mark(staged);
        }
        for leader in &plan.leaders {
            self.line(leader.from, leader.to, LEADER);
            let (x, y) = (leader.to.0.saturating_sub(3), leader.to.1.saturating_sub(3));
            self.rect(x, y, 8, 8, LEADER_EDGE);
            self.rect(x + 2, y + 2, 4, 4, LEADER);
        }
        for (x, y) in &plan.cursors {
            self.cursor(*x, *y);
        }
        for text in &plan.texts {
            self.text(text.x, text.y, text.scale, text.colour, &text.text);
        }

        if let Some(focus) = menu_focus {
            let (x, y, w, h) = MENU;
            self.dim();
            if plan.skin == Skin::Pocket {
                self.box_fill(Rect::new(x, y, w, h));
                self.box_edges(Rect::new(x, y, w, h));
                self.text(x + 24, y + 16, 2, DIM, "Menu");
                for (i, label) in ["Resume", "Quit"].iter().enumerate() {
                    let row = y + 52 + i * 36;
                    if focus == i {
                        self.rect(x + 16, row, w - 32, 30, CELL_FOCUS);
                        self.cursor(x + 18, row + 8);
                    }
                    self.text(x + 32, row + 7, 2, TEXT, label);
                }
            } else {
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
    use crate::sprites::Sprite;

    #[test]
    fn the_quit_menu_dims_the_screen_and_marks_its_choice() {
        let mut canvas = Canvas::new();
        canvas.draw(&Plan::default(), Some(1));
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
        let layer = Layer::plain(&sprite);
        canvas.blend((0, 0), &layer);
        assert_eq!(canvas.pixels[..3], [0xFFC8_6432, 0xFF00_0000, 0xFF64_3219]);
        canvas.blend((WIDTH - 1, HEIGHT - 1), &layer);
        assert_eq!(canvas.pixels[WIDTH * HEIGHT - 1], 0xFFC8_6432);
    }

    #[test]
    fn a_marked_part_is_ringed_without_being_painted_over() {
        let mut canvas = Canvas::new();
        let sprite = Sprite {
            x: 10,
            y: 10,
            width: 1,
            rgba: vec![200, 100, 50, 255],
        };
        let layer = Layer::plain(&sprite);
        canvas.blend((0, 0), &layer);
        canvas.outline((0, 0), &layer, LEADER);
        let at = |x: usize, y: usize| canvas.pixels[y * WIDTH + x];
        assert_eq!(at(10, 10), 0xFFC8_6432);
        assert_eq!((at(13, 10), at(10, 7), at(12, 12)), (LEADER, LEADER, LEADER));
        assert_eq!(at(14, 10), BG);
    }
}
