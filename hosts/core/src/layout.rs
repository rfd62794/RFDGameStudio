//! The spacing plan for the 640x480 screen, and where everything in a view goes.
//!
//! ```text
//!   0 ┌ title bar: name ............................ power, endurance, record ┐
//!  48 │ names      │              figure (256x320)               │     names │
//!     │ head       │   a thin line runs from each name to its    │     chest │
//!     │ left arm   │   part                                      │ right arm │
//!     │ left leg   │                                             │ right leg │
//! 382 │                       result: roll, scores, verdict                 │
//! 416 │ [ first action                 ] [ second action                  ] │
//! 456 └ footer hints ───────────────────────────────────────────────────────┘
//! ```
//!
//! Nothing here knows a game rule: the view says what to write, and the figure's
//! layout file says where each part's line ends and how high its name sits.

use crate::battle;
use crate::battle_art::Backdrop;
use crate::contract::{More, Skin, Verdict, View};
use crate::shots;
use crate::sprites::{Art, Layer, Sprites, Tag};

pub const WIDTH: usize = 640;
pub const HEIGHT: usize = 480;

/// A glyph of the 8x8 font is this wide and high at scale 1.
pub const GLYPH: usize = 8;
/// The size of all text that has room for it.
const SCALE: usize = 2;
/// Space between the screen's edge and anything on it.
pub const MARGIN: usize = 8;
/// Space inside the bars, left and right of their text.
const BAR_PADDING: usize = 12;

pub const TITLE_BAR: Rect = Rect::new(0, 0, WIDTH, 36);
pub const FOOTER_BAR: Rect = Rect::new(0, HEIGHT - 24, WIDTH, 24);
/// The figure's canvas, centred across the screen: the studio's "hero" size.
pub const STAGE: Rect = Rect::new((WIDTH - 256) / 2, 48, 256, 320);

/// Width of a name column: ten characters.
pub const COLUMN_WIDTH: usize = 10 * GLYPH * SCALE;
pub const LEFT_COLUMN: Rect = Rect::new(MARGIN, STAGE.y, COLUMN_WIDTH, STAGE.h);
pub const RIGHT_COLUMN: Rect = Rect::new(WIDTH - MARGIN - COLUMN_WIDTH, STAGE.y, COLUMN_WIDTH, STAGE.h);
/// Distance from one line of a name to the next.
const NAME_LINE: usize = GLYPH * SCALE + 2;
/// Least space between two names in one column.
pub const NAME_GAP: usize = 10;
/// Space between a name and the start of its line.
const LEADER_GAP: usize = 4;

pub const RESULT_BAR: Rect = Rect::new(MARGIN, 382, WIDTH - 2 * MARGIN, 28);
pub const ACTION_ROW: Rect = Rect::new(MARGIN, RESULT_BAR.y + RESULT_BAR.h + 6, WIDTH - 2 * MARGIN, 32);
/// Actions side by side. A longer list shows the pair that holds the focus.
const ACTIONS_SHOWN: usize = 2;

pub const BAR: u32 = 0xFF1F_2A33;
pub const TEXT: u32 = 0xFFE8_ECEF;
pub const DIM: u32 = 0xFFA6_B4C0;
pub const FOCUS: u32 = 0xFFB9_3A32;
pub const BUTTON: u32 = 0xFF27_3541;
pub const WIN: u32 = 0xFF2E_7D32;
pub const LOSS: u32 = 0xFF9E_2B25;

/// The pocket skin's colours: a box's fill, its outer and inner edges, the
/// focused cell and the cursor beside its label.
pub const BOX_FILL: u32 = 0xFF1B_2A6B;
pub const BOX_OUTER: u32 = 0xFFE8_ECEF;
pub const BOX_INNER: u32 = 0xFF5C_7CFA;
pub const CELL_FOCUS: u32 = 0xFF2C_46A8;
pub const CURSOR: u32 = 0xFFE0_3131;
/// The cursor's size: a right-pointing triangle of 2x2 blocks.
pub const CURSOR_SIZE: (usize, usize) = (8, 14);
/// How far a box's edges reach in: the 2 px outer edge and the 2 px inner one.
pub const BOX_EDGE: usize = 4;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: usize,
    pub y: usize,
    pub w: usize,
    pub h: usize,
}

impl Rect {
    pub const fn new(x: usize, y: usize, w: usize, h: usize) -> Rect {
        Rect { x, y, w, h }
    }
}

/// One line of text and the size it is written at.
#[derive(Debug)]
pub struct Text {
    pub x: usize,
    pub y: usize,
    pub scale: usize,
    pub colour: u32,
    /// A dark echo drawn one pixel each way first, for words over a picture.
    pub outline: Option<u32>,
    pub text: String,
}

impl Text {
    #[cfg(test)]
    pub fn rect(&self) -> Rect {
        Rect::new(self.x, self.y, width_of(&self.text, self.scale), GLYPH * self.scale)
    }
}

/// The line from a part's name to the part itself, in screen pixels.
#[derive(Debug)]
pub struct Leader {
    pub from: (usize, usize),
    pub to: (usize, usize),
    #[cfg_attr(not(test), allow(dead_code))]
    pub part: String,
}

/// A figure and the screen position of its canvas.
pub struct Staged<'a> {
    pub at: (usize, usize),
    pub art: Art<'a>,
    /// What is picked out on this figure, and in which colour.
    pub mark: Option<(Mark, u32)>,
    /// Drawn at half size, every second pixel: a figure of a backdrop's crowd.
    pub half: bool,
}

/// A figure, or any picture, placed by a screen point that may lie off the
/// screen: whatever falls outside is clipped on all four sides.
pub struct Placed<'a> {
    pub at: (isize, isize),
    pub art: Art<'a>,
    pub mark: Option<(Mark, u32)>,
    /// 0 to 100: how much darker the figure is drawn (its colours scaled, no blending
    /// with what is under it beyond its own alpha).
    pub dim: u8,
}

/// The state of the pause menu a canvas is asked to draw.
#[derive(Clone, Copy)]
pub struct Pause {
    /// The highlighted row, 0-based.
    pub focus: usize,
    /// Asking `Lose this game?` with No and Yes in the rows' places.
    pub asking: bool,
}

/// The pause menu's rows for a view: Quit last, and the way home when it
/// offers one.
pub fn pause_rows(home: bool) -> &'static [&'static str] {
    if home {
        &["Resume", "Main menu", "Quit"]
    } else {
        &["Resume", "Quit"]
    }
}

/// Where a backdrop's menu box sits on the open left, and the space a row has.
/// The box's height fits its rows and never reaches below y 420.
pub const MENU_BOX: Rect = Rect::new(28, 200, 260, 420 - 200);
const MENU_ROW: usize = 36;
const MENU_FILL: usize = 30;
/// The band the prompt's one line is centred in.
const PROMPT: Rect = Rect::new(0, 436, WIDTH, 24);
/// The dark outline a prompt keeps so it reads over the picture.
pub const PROMPT_EDGE: u32 = 0xFF0A_0E12;
/// Most figures a backdrop's crowd holds.
const CROWD: usize = 4;

#[derive(Debug, PartialEq, Eq)]
pub enum Mark {
    /// A ring round the part with this id.
    Part(String),
    /// A diamond for the core, about this screen pixel.
    Core((usize, usize)),
}

/// The way an arrow points: the direction that reaches more of the view.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Way {
    Left,
    Right,
    Up,
    Down,
}

/// A red arrow on an edge, `at` its box's top-left pixel. Sideways arrows are
/// the cursor's size; up and down are that size turned.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Arrow {
    pub at: (usize, usize),
    pub way: Way,
}

/// The `n/m` count of a paged view, drawn small and red like the arrows, `at`
/// its top-left pixel.
#[derive(Debug, PartialEq, Eq)]
pub struct Count {
    pub at: (usize, usize),
    pub text: String,
}

#[derive(Default)]
pub struct Plan<'a> {
    /// Flat areas, painted first, in order.
    pub fills: Vec<(Rect, u32)>,
    /// Pocket boxes, whose fill goes under the fills and whose edges go over.
    pub boxes: Vec<Rect>,
    /// A pocket cursor's top-left pixel, beside the focused label.
    pub cursors: Vec<(usize, usize)>,
    /// Red arrows on the edges, each lit only while its way reaches more.
    pub arrows: Vec<Arrow>,
    /// The `n/m` counts of paged views, drawn small and red like the arrows.
    pub counts: Vec<Count>,
    pub texts: Vec<Text>,
    pub leaders: Vec<Leader>,
    pub figures: Vec<Staged<'a>>,
    /// A shot's figures and bursts, drawn after `figures`, in order.
    pub placed: Vec<Placed<'a>>,
    /// An opaque picture of the whole screen, copied in under everything else.
    pub scene: Option<&'a Backdrop>,
    /// A picture that covers the screen, under everything else.
    pub backdrop: Option<Layer<'a>>,
    /// The backdrop's figures at half size, under the boxes and words.
    pub crowd: Vec<Staged<'a>>,
    /// The pause menu offers `Main menu` over this plan.
    pub home: bool,
    /// The look this plan is drawn in.
    pub skin: Skin,
}

pub fn width_of(text: &str, scale: usize) -> usize {
    text.chars().count() * GLYPH * scale
}

/// What a pocket box on `area` leaves for what it holds.
pub fn inside_of(area: Rect) -> Rect {
    Rect::new(
        area.x + BOX_EDGE,
        area.y + BOX_EDGE,
        area.w.saturating_sub(2 * BOX_EDGE),
        area.h.saturating_sub(2 * BOX_EDGE),
    )
}

/// The part of `a` that is inside `b`.
pub fn intersect(a: Rect, b: Rect) -> Rect {
    let (x, y) = (a.x.max(b.x), a.y.max(b.y));
    Rect::new(
        x,
        y,
        (a.x + a.w).min(b.x + b.w).saturating_sub(x),
        (a.y + a.h).min(b.y + b.h).saturating_sub(y),
    )
}

/// The largest scale at which `text` fits `width`; if none does, as much of it
/// as fits at the smallest.
pub fn fit(text: &str, width: usize) -> (String, usize) {
    for scale in (1..=SCALE).rev() {
        if width_of(text, scale) <= width {
            return (text.to_string(), scale);
        }
    }
    (text.chars().take(width / GLYPH).collect(), 1)
}

/// Breaks a name between words into lines of at most `limit` characters. A word
/// longer than that is cut.
pub fn wrap(name: &str, limit: usize) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for word in name.split_whitespace() {
        let mut rest: Vec<char> = word.chars().collect();
        if let Some(line) = lines.last_mut() {
            if line.chars().count() + 1 + rest.len() <= limit {
                line.push(' ');
                line.extend(rest);
                continue;
            }
        }
        while rest.len() > limit {
            lines.push(rest.drain(..limit).collect());
        }
        lines.push(rest.into_iter().collect());
    }
    lines
}

/// Where each block of a column starts: as near its wanted middle as the column's
/// ends and the blocks above and below allow. `blocks` are `(middle, height)`,
/// ordered by middle.
fn stack(column: Rect, blocks: &[(usize, usize)]) -> Vec<usize> {
    let mut tops = Vec::with_capacity(blocks.len());
    let mut free = column.y;
    for &(middle, height) in blocks {
        let top = middle.saturating_sub(height / 2).max(free);
        tops.push(top);
        free = top + height + NAME_GAP;
    }
    let mut limit = column.y + column.h;
    for (top, &(_, height)) in tops.iter_mut().zip(blocks).rev() {
        *top = (*top).min(limit.saturating_sub(height));
        limit = top.saturating_sub(NAME_GAP);
    }
    tops
}

impl Plan<'_> {
    fn text(&mut self, x: usize, y: usize, scale: usize, colour: u32, text: String) {
        self.texts.push(Text { x, y, scale, colour, outline: None, text });
    }

    /// Text in the middle of `area`, with a dark outline round every glyph.
    pub fn outlined(&mut self, area: Rect, colour: u32, text: &str) {
        let (text, scale) = fit(text, area.w);
        let x = area.x + (area.w - width_of(&text, scale)) / 2;
        let y = area.y + area.h.saturating_sub(GLYPH * scale) / 2;
        self.texts.push(Text { x, y, scale, colour, outline: Some(PROMPT_EDGE), text });
    }

    /// Text at the left of `area`, in the middle of its height.
    pub fn left(&mut self, area: Rect, colour: u32, text: &str) {
        let (text, scale) = fit(text, area.w);
        let y = area.y + area.h.saturating_sub(GLYPH * scale) / 2;
        self.text(area.x, y, scale, colour, text);
    }

    /// Text at the right of `area`, in the middle of its height.
    pub fn right(&mut self, area: Rect, colour: u32, text: &str) {
        let (text, scale) = fit(text, area.w);
        let x = area.x + area.w - width_of(&text, scale);
        let y = area.y + area.h.saturating_sub(GLYPH * scale) / 2;
        self.text(x, y, scale, colour, text);
    }

    /// Text in the middle of `area`.
    pub fn centred(&mut self, area: Rect, colour: u32, text: &str) {
        let (text, scale) = fit(text, area.w);
        let x = area.x + (area.w - width_of(&text, scale)) / 2;
        let y = area.y + area.h.saturating_sub(GLYPH * scale) / 2;
        self.text(x, y, scale, colour, text);
    }

    /// Text in the middle of `area`, also small enough for its height.
    pub fn inside(&mut self, area: Rect, colour: u32, text: &str) {
        let (text, scale) = fit(text, area.w);
        let scale = scale.min((area.h / GLYPH).max(1));
        let text: String = text.chars().take(area.w / (GLYPH * scale)).collect();
        let x = area.x + (area.w - width_of(&text, scale)) / 2;
        let y = area.y + area.h.saturating_sub(GLYPH * scale) / 2;
        self.text(x, y, scale, colour, text);
    }

    /// Puts the pocket cursor at the left inside edge of `at` (inside the box
    /// that holds `label`), on `label`'s line, and returns what is left of
    /// `label` beside it.
    pub fn cursor_left_of(&mut self, at: Rect, label: Rect) -> Rect {
        let x = at.x + 2;
        let y = label.y + label.h.saturating_sub(CURSOR_SIZE.1) / 2;
        self.cursors.push((x, y));
        let left = x + CURSOR_SIZE.0 + 2;
        Rect::new(left, label.y, (label.x + label.w).saturating_sub(left), label.h)
    }

    fn title_bar(&mut self, title: &str, status: &str) {
        self.fills.push((TITLE_BAR, BAR));
        let usable = TITLE_BAR.w - 2 * BAR_PADDING;
        let (status, status_scale) = fit(status, usable);
        let status_width = width_of(&status, status_scale);
        // The status keeps its place at the right; the title takes what is left.
        let (title, title_scale) = fit(title, usable.saturating_sub(status_width + BAR_PADDING));
        let middle = |scale: usize| (TITLE_BAR.h - GLYPH * scale) / 2;
        self.text(BAR_PADDING, middle(title_scale), title_scale, TEXT, title);
        let x = TITLE_BAR.w - BAR_PADDING - status_width;
        self.text(x, middle(status_scale), status_scale, DIM, status);
    }

    /// The names of one side's parts, each with its line to the figure at `at`.
    fn names(&mut self, at: (usize, usize), column: Rect, left: bool, tags: &[(&Tag, &str)]) {
        let mut side: Vec<(Vec<String>, &Tag)> = tags
            .iter()
            .filter(|(tag, _)| tag.left == left)
            .map(|(tag, name)| (wrap(name, column.w / (GLYPH * SCALE)), *tag))
            .collect();
        side.sort_by_key(|(_, tag)| tag.label_y);
        let blocks: Vec<(usize, usize)> = side
            .iter()
            .map(|(lines, tag)| {
                let height = (lines.len() * NAME_LINE).saturating_sub(NAME_LINE - GLYPH * SCALE);
                (at.1 + tag.label_y, height)
            })
            .collect();
        for ((lines, tag), (top, &(_, height))) in
            side.into_iter().zip(stack(column, &blocks).into_iter().zip(&blocks))
        {
            let mut widest = 0;
            for (i, line) in lines.into_iter().enumerate() {
                let width = width_of(&line, SCALE);
                widest = widest.max(width);
                // Both columns are set against the figure.
                let x = if left { column.x + column.w - width } else { column.x };
                self.text(x, top + i * NAME_LINE, SCALE, TEXT, line);
            }
            if widest == 0 {
                continue;
            }
            let from_x = if left {
                column.x + column.w + LEADER_GAP
            } else {
                column.x - LEADER_GAP
            };
            self.leaders.push(Leader {
                from: (from_x, top + height / 2),
                to: (at.0 + tag.anchor.0, at.1 + tag.anchor.1),
                part: tag.id.clone(),
            });
        }
    }

    fn actions(&mut self, actions: &[String], focus: usize) {
        let first = focus.saturating_sub(1) / ACTIONS_SHOWN * ACTIONS_SHOWN;
        let width = (ACTION_ROW.w - MARGIN * (ACTIONS_SHOWN - 1)) / ACTIONS_SHOWN;
        let shown = actions.iter().enumerate().skip(first).take(ACTIONS_SHOWN);
        for (i, label) in shown {
            let x = ACTION_ROW.x + (i - first) * (width + MARGIN);
            let button = Rect::new(x, ACTION_ROW.y, width, ACTION_ROW.h);
            if self.skin == Skin::Pocket {
                self.boxes.push(button);
                let inner = inside_of(button);
                let label_at = if focus == i + 1 {
                    self.fills.push((inner, CELL_FOCUS));
                    self.cursor_left_of(inner, inner)
                } else {
                    inner
                };
                self.inside(label_at, TEXT, label);
            } else {
                let colour = if focus == i + 1 { FOCUS } else { BUTTON };
                self.fills.push((button, colour));
                self.centred(button, TEXT, label);
            }
        }
    }
}

/// The arrows of `more` on the edges of `area`, each straddling its edge and
/// pointing out, and the `n/m` count centred on the bottom edge — shifted
/// right of the down arrow when one is drawn. An arrow is pushed only while
/// its flag says that way reaches more.
pub fn more_on(plan: &mut Plan, area: Rect, more: &More) {
    let mid_x = area.x + area.w / 2;
    let mid_y = area.y + area.h.saturating_sub(CURSOR_SIZE.1) / 2;
    if more.left {
        plan.arrows.push(Arrow { at: (area.x - CURSOR_SIZE.0 / 2, mid_y), way: Way::Left });
    }
    if more.right {
        plan.arrows.push(Arrow {
            at: (area.x + area.w - CURSOR_SIZE.0 / 2, mid_y),
            way: Way::Right,
        });
    }
    let mid_top = mid_x - CURSOR_SIZE.1 / 2;
    if more.up {
        plan.arrows.push(Arrow { at: (mid_top, area.y - 2), way: Way::Up });
    }
    if more.down {
        plan.arrows.push(Arrow { at: (mid_top, area.y + area.h - 4), way: Way::Down });
    }
    if let (Some(page), Some(pages)) = (more.page, more.pages) {
        let text = format!("{page}/{pages}");
        let x = mid_x + usize::from(more.down) * 28 - text.len() * GLYPH / 2;
        plan.counts.push(Count { at: (x, area.y + area.h - GLYPH), text });
    }
}

/// The rows of a menu box on the open left: the red cursor on the focused row,
/// the dim rows dark, the box growing to fit and never below MENU_BOX's end.
fn menu_box(plan: &mut Plan, menu: &crate::contract::Menu) {
    let rows = menu.items.len();
    if rows == 0 {
        return;
    }
    let height = (MENU_ROW * (rows - 1) + MENU_FILL + 2 * BOX_EDGE).min(MENU_BOX.h);
    let area = Rect::new(MENU_BOX.x, MENU_BOX.y, MENU_BOX.w, height);
    plan.boxes.push(area);
    let inner = inside_of(area);
    for (i, item) in menu.items.iter().enumerate() {
        let row = intersect(Rect::new(inner.x, inner.y + i * MENU_ROW, inner.w, MENU_FILL), inner);
        let colour = if menu.dim.contains(&(i + 1)) { DIM } else { TEXT };
        let label_at = if menu.focus == i + 1 {
            plan.fills.push((row, CELL_FOCUS));
            plan.cursor_left_of(row, row)
        } else {
            row
        };
        plan.inside(label_at, colour, item);
    }
    if plan.skin == Skin::Pocket {
        more_on(plan, area, &menu.more);
    }
}

/// A backdrop view: the picture covers the screen, the crowd stands on it at
/// half size, and the menu box and prompt sit on top. Nothing else is drawn.
fn backdrop_plan<'a>(view: &View, sprites: &'a Sprites) -> Plan<'a> {
    let mut plan = Plan {
        skin: view.skin,
        home: view.home,
        backdrop: sprites
            .backdrop(view.backdrop.as_deref().unwrap_or_default())
            .map(Layer::plain),
        ..Plan::default()
    };
    for member in view.crowd.iter().take(CROWD) {
        let figure = &member.figure;
        plan.crowd.push(Staged {
            at: (member.x, member.y),
            art: sprites.art(figure, &figure.pose, sprites.reveal_steps()),
            mark: None,
            half: true,
        });
    }
    if let Some(menu) = &view.menu {
        menu_box(&mut plan, menu);
    }
    if let Some(prompt) = &view.prompt {
        plan.outlined(PROMPT, TEXT, prompt);
    }
    plan
}

/// Lays out `view`. `shown` is how many slots of a new figure have appeared
/// while it is still appearing; the result waits until it is whole.
pub fn plan<'a>(view: &View, sprites: &'a Sprites, shown: Option<usize>) -> Plan<'a> {
    if view.backdrop.is_some() {
        return backdrop_plan(view, sprites);
    }
    if let Some(sides) = &view.battle {
        let mut plan = match sides.shot {
            Some(shot) => shots::plan(sides, shot, sprites, view.skin),
            None => battle::plan(sides, sprites, view.skin),
        };
        plan.home = view.home;
        return plan;
    }
    let mut plan = Plan {
        skin: view.skin,
        home: view.home,
        ..Plan::default()
    };
    plan.title_bar(&view.title, &view.status);

    if let Some(figure) = &view.figure {
        let pose = if shown.is_some() { "idle" } else { &figure.pose };
        let art = sprites.art(figure, pose, shown.unwrap_or(sprites.reveal_steps()));
        let at = (STAGE.x + STAGE.w.saturating_sub(sprites.width) / 2, STAGE.y);
        let tags: Vec<(&Tag, &str)> = art
            .tags
            .iter()
            .filter_map(|tag| {
                let index = figure.parts.iter().position(|id| *id == tag.id)?;
                Some((tag, figure.names.get(index)?.as_str()))
            })
            .collect();
        plan.names(at, LEFT_COLUMN, true, &tags);
        plan.names(at, RIGHT_COLUMN, false, &tags);
        plan.figures.push(Staged { at, art, mark: None, half: false });
    }
    if let Some(notice) = &view.notice {
        if view.skin == Skin::Pocket {
            // A box sized to the text, with at least 12 px of padding, in STAGE.
            let (text, scale) = fit(notice, STAGE.w - 24);
            let (w, h) = (width_of(&text, scale) + 24, GLYPH * scale + 24);
            let area = Rect::new(
                STAGE.x + (STAGE.w - w) / 2,
                STAGE.y + (STAGE.h - h) / 2,
                w,
                h,
            );
            plan.boxes.push(area);
            plan.inside(inside_of(area), DIM, &text);
        } else {
            plan.centred(STAGE, DIM, notice);
        }
    }
    if let Some(result) = view.result.as_ref().filter(|_| shown.is_none()) {
        let colour = match result.verdict {
            Verdict::Win => WIN,
            Verdict::Loss => LOSS,
        };
        plan.fills.push((RESULT_BAR, colour));
        plan.centred(RESULT_BAR, TEXT, &result.text);
    }

    plan.actions(&view.actions, view.focus);
    plan.fills.push((FOOTER_BAR, BAR));
    plan.centred(FOOTER_BAR, DIM, &view.footer);
    if view.skin == Skin::Pocket {
        // A view that goes on to more: arrows at the ends of the footer's row
        // and above and below the stage, the `n/m` count under the stage,
        // right of the down arrow when one is drawn.
        let more = &view.more;
        let ends = FOOTER_BAR.y + (FOOTER_BAR.h - CURSOR_SIZE.1) / 2;
        if more.left {
            plan.arrows.push(Arrow { at: (MARGIN + 2, ends), way: Way::Left });
        }
        if more.right {
            plan.arrows.push(Arrow {
                at: (WIDTH - MARGIN - 2 - CURSOR_SIZE.0, ends),
                way: Way::Right,
            });
        }
        let mid_top = (WIDTH - CURSOR_SIZE.1) / 2;
        if more.up {
            plan.arrows.push(Arrow { at: (mid_top, TITLE_BAR.h + 4), way: Way::Up });
        }
        if more.down {
            plan.arrows.push(Arrow {
                at: (mid_top, ACTION_ROW.y + ACTION_ROW.h),
                way: Way::Down,
            });
        }
        if let (Some(page), Some(pages)) = (more.page, more.pages) {
            let text = format!("{page}/{pages}");
            let x = WIDTH / 2 + usize::from(more.down) * 28 - text.len() * GLYPH / 2;
            plan.counts.push(Count { at: (x, ACTION_ROW.y + ACTION_ROW.h), text });
        }
    }
    plan
}

#[cfg(test)]
#[path = "layout_screen_tests.rs"]
pub mod screen_tests;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_break_between_words() {
        assert_eq!(wrap("Blast Shield Torso", 10), ["Blast", "Shield", "Torso"]);
        assert_eq!(wrap("Tactical Visor", 10), ["Tactical", "Visor"]);
        assert_eq!(wrap("Iron Dome", 10), ["Iron Dome"]);
        assert_eq!(wrap("Extraordinarily", 10), ["Extraordin", "arily"]);
        assert!(wrap("", 10).is_empty());
    }

    #[test]
    fn stacked_blocks_keep_their_gap_and_stay_in_the_column() {
        let column = Rect::new(0, 40, 160, 336);
        for blocks in [
            [(40, 52), (45, 52), (50, 52)],
            [(370, 52), (372, 52), (376, 52)],
            [(60, 52), (200, 16), (320, 34)],
        ] {
            let tops = stack(column, &blocks);
            assert!(tops[0] >= column.y, "{tops:?}");
            assert!(tops[2] + blocks[2].1 <= column.y + column.h, "{tops:?}");
            for i in 1..3 {
                assert!(tops[i] >= tops[i - 1] + blocks[i - 1].1 + NAME_GAP, "{tops:?}");
            }
        }
        // With room, each block sits around the height it asks for.
        assert_eq!(stack(column, &[(100, 16), (200, 34)]), [92, 183]);
    }

    #[test]
    fn text_shrinks_before_it_is_cut() {
        assert_eq!(fit("abcd", 64), ("abcd".to_string(), 2));
        assert_eq!(fit("abcd", 63), ("abcd".to_string(), 1));
        assert_eq!(fit("abcd", 24), ("abc".to_string(), 1));
    }

    #[test]
    fn a_long_action_list_shows_the_pair_that_holds_the_focus() {
        let actions: Vec<String> = (1..=5).map(|n| n.to_string()).collect();
        for (focus, expected) in [(1, ["1", "2"].as_slice()), (4, &["3", "4"]), (5, &["5"])] {
            let mut plan = Plan::default();
            plan.actions(&actions, focus);
            let shown: Vec<&str> = plan.texts.iter().map(|t| t.text.as_str()).collect();
            assert_eq!(shown, expected, "focus {focus}");
            assert_eq!(plan.fills.iter().filter(|(_, c)| *c == FOCUS).count(), 1);
        }
    }
}
