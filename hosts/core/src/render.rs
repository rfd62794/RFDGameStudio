//! Software renderer: a 640x480 XRGB8888 canvas and an 8x8 bitmap font.

use font8x8::{UnicodeFonts, BASIC_FONTS};

use crate::battle_art::Backdrop;
use crate::contract::Skin;
use crate::layout::{
    pause_rows, wrap, Mark, Pause, Plan, Rect, Staged, Way, BAR, BOX_EDGE, BOX_FILL, BOX_INNER,
    BOX_OUTER, CELL_FOCUS, CURSOR, CURSOR_SIZE, DIM, FOCUS, TEXT,
};
use crate::sprites::{Art, Layer};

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

    /// One source pixel over the canvas pixel at `at`, mixed by its alpha.
    fn over(&mut self, at: usize, p: [u8; 4]) {
        let alpha = u32::from(p[3]);
        if alpha == 0 {
            return;
        }
        let under = &mut self.pixels[at];
        let mix = |over: u8, shift: u32| {
            let below = (*under >> shift) & 0xFF;
            (u32::from(over) * alpha + below * (255 - alpha) + 127) / 255
        };
        *under = 0xFF00_0000 | mix(p[0], 16) << 16 | mix(p[1], 8) << 8 | mix(p[2], 0);
    }

    /// Alpha-composites a layer of the figure whose canvas is at `at`.
    pub fn blend(&mut self, at: (usize, usize), layer: &Layer) {
        self.blend_at((at.0 as isize, at.1 as isize), layer);
    }

    /// `blend` for a canvas whose corner may lie off the screen: the layer is
    /// clipped on all four sides.
    pub fn blend_at(&mut self, at: (isize, isize), layer: &Layer) {
        self.blend_dimmed(at, layer, 0);
    }

    /// `blend_at` with the layer's colours darkened by `dim` percent (0 to 100): the
    /// pixels are scaled before they go over the canvas, so alpha is its own.
    pub fn blend_dimmed(&mut self, at: (isize, isize), layer: &Layer, dim: u8) {
        let keep = 100 - u32::from(dim.min(100));
        let (left, top) = (at.0 + layer.x as isize, at.1 + layer.y as isize);
        let rows = (-top).max(0) as usize..layer.height().min((HEIGHT as isize - top).max(0) as usize);
        let cols = (-left).max(0) as usize..layer.width().min((WIDTH as isize - left).max(0) as usize);
        for row in rows {
            let start = (top + row as isize) as usize * WIDTH;
            for col in cols.clone() {
                let mut p = layer.pixel(col, row);
                if keep < 100 {
                    for channel in &mut p[..3] {
                        *channel = (u32::from(*channel) * keep / 100) as u8;
                    }
                }
                self.over(start + (left + col as isize) as usize, p);
            }
        }
    }

    /// Alpha-composites a layer at half size: each canvas pixel takes the
    /// layer's even rows and columns, for the figures of a backdrop's crowd.
    fn blend_half(&mut self, at: (usize, usize), layer: &Layer) {
        let (left, top) = (at.0 + layer.x / 2, at.1 + layer.y / 2);
        for row in 0..(layer.height() / 2).min(HEIGHT.saturating_sub(top)) {
            let start = (top + row) * WIDTH + left;
            for col in 0..(layer.width() / 2).min(WIDTH.saturating_sub(left)) {
                self.over(start + col, layer.pixel(2 * col, 2 * row));
            }
        }
    }

    /// Draws `colour` round the solid pixels of a layer.
    #[cfg_attr(not(test), allow(dead_code))]
    fn outline(&mut self, at: (usize, usize), layer: &Layer, colour: u32) {
        self.outline_at((at.0 as isize, at.1 as isize), layer, colour);
    }

    fn outline_at(&mut self, at: (isize, isize), layer: &Layer, colour: u32) {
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
                let x = at.0 + layer.x as isize + col;
                let y = at.1 + layer.y as isize + row;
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
            if staged.half {
                self.blend_half(staged.at, layer);
            } else {
                self.blend(staged.at, layer);
            }
        }
    }

    /// Marks go on top of every figure.
    fn mark(&mut self, staged: &Staged) {
        self.mark_of(&staged.mark, &staged.art, (staged.at.0 as isize, staged.at.1 as isize));
    }

    fn mark_of(&mut self, mark: &Option<(Mark, u32)>, art: &Art, at: (isize, isize)) {
        match mark {
            Some((Mark::Core((x, y)), colour)) => self.diamond(*x, *y, *colour),
            Some((Mark::Part(id), colour)) => {
                let worn = art.layers.iter().find(|l| l.part.as_ref() == Some(id));
                if let Some(layer) = worn {
                    self.outline_at(at, layer, *colour);
                }
            }
            None => {}
        }
    }

    /// The opaque picture of a whole screen, copied in row by row.
    fn copy_scene(&mut self, scene: &Backdrop) {
        for (row, source) in self.pixels.chunks_exact_mut(WIDTH).zip(scene.pixels.chunks_exact(WIDTH)) {
            row.copy_from_slice(source);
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

    /// A red arrow pointing `way` from its box at `at`: the cursor's triangle,
    /// turned. Sideways arrows are 8 wide and 14 high, up and down 14 and 8.
    fn arrow(&mut self, at: (usize, usize), way: Way) {
        let (x, y) = at;
        let blocks = |i: usize| {
            if i <= CURSOR_SIZE.0 / 4 { i + 1 } else { CURSOR_SIZE.1 / 2 - i }
        };
        match way {
            Way::Right => self.cursor(x, y),
            Way::Left => {
                for row in 0..CURSOR_SIZE.1 / 2 {
                    let w = blocks(row) * 2;
                    self.rect(x + CURSOR_SIZE.0 - w, y + row * 2, w, 2, CURSOR);
                }
            }
            Way::Down => {
                for col in 0..CURSOR_SIZE.1 / 2 {
                    self.rect(x + col * 2, y, 2, blocks(col) * 2, CURSOR);
                }
            }
            Way::Up => {
                for col in 0..CURSOR_SIZE.1 / 2 {
                    let h = blocks(col) * 2;
                    self.rect(x + col * 2, y + CURSOR_SIZE.0 - h, 2, h, CURSOR);
                }
            }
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

    /// A word with a dark outline: the text itself in the outline colour one
    /// pixel each way first, then over the top in its own colour.
    fn halo(&mut self, text: &crate::layout::Text) {
        if let Some(edge) = text.outline {
            for (dx, dy) in [
                (-1isize, -1isize),
                (0, -1),
                (1, -1),
                (-1, 0),
                (1, 0),
                (-1, 1),
                (0, 1),
                (1, 1),
            ] {
                let x = (text.x as isize + dx).max(0) as usize;
                let y = (text.y as isize + dy).max(0) as usize;
                self.text(x, y, text.scale, edge, &text.text);
            }
        }
        self.text(text.x, text.y, text.scale, text.colour, &text.text);
    }

    /// The pause menu's box, its heading and its rows, over a dimmed screen.
    /// When `pause.asking`, the heading is the question and No and Yes stand
    /// in the rows' places.
    fn pause_menu(&mut self, plan: &Plan, pause: Pause) {
        let (x, y, w, _) = MENU;
        self.dim();
        let (heading, rows): (&str, &[&str]) = if pause.asking {
            ("Lose this game?", &["No", "Yes"])
        } else {
            ("Menu", pause_rows(plan.home))
        };
        // Two rows fit the old box; a third row grows it by a row's height.
        let h = MENU.3.max(52 + rows.len() * 36 + 16);
        if plan.skin == Skin::Pocket {
            self.box_fill(Rect::new(x, y, w, h));
            self.box_edges(Rect::new(x, y, w, h));
            self.text(x + 24, y + 16, 2, DIM, heading);
            for (i, label) in rows.iter().enumerate() {
                let row = y + 52 + i * 36;
                if pause.focus == i {
                    self.rect(x + 16, row, w - 32, 30, CELL_FOCUS);
                    self.cursor(x + 18, row + 8);
                }
                self.text(x + 32, row + 7, 2, TEXT, label);
            }
        } else {
            self.rect(x - 2, y - 2, w + 4, h + 4, DIM);
            self.rect(x, y, w, h, BAR);
            self.text(x + 24, y + 16, 2, DIM, heading);
            for (i, label) in rows.iter().enumerate() {
                let row = y + 52 + i * 36;
                if pause.focus == i {
                    self.rect(x + 16, row, w - 32, 30, FOCUS);
                }
                self.text(x + 32, row + 7, 2, TEXT, label);
            }
        }
    }

    pub fn draw(&mut self, plan: &Plan, pause: Option<Pause>) {
        match plan.scene {
            Some(scene) => self.copy_scene(scene),
            None => self.rect(0, 0, WIDTH, HEIGHT, BG),
        }
        if let Some(backdrop) = &plan.backdrop {
            self.blend((0, 0), backdrop);
        }
        for staged in &plan.crowd {
            self.figure(staged);
        }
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
        for placed in &plan.placed {
            for layer in &placed.art.layers {
                self.blend_dimmed(placed.at, layer, placed.dim);
            }
        }
        for staged in &plan.figures {
            self.mark(staged);
        }
        for placed in &plan.placed {
            self.mark_of(&placed.mark, &placed.art, placed.at);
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
        for arrow in &plan.arrows {
            self.arrow(arrow.at, arrow.way);
        }
        for count in &plan.counts {
            self.text(count.at.0, count.at.1, 1, CURSOR, &count.text);
        }
        for text in &plan.texts {
            self.halo(text);
        }

        if let Some(pause) = pause {
            self.pause_menu(plan, pause);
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
        canvas.draw(&Plan::default(), Some(Pause { focus: 1, asking: false }));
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
