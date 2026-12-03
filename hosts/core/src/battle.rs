//! The battle screen: yours on the left, the other side's on the right, facing
//! it.
//!
//! ```text
//!   8 ┌ your side's name                 │ their side's name              ┐
//!  25 │ [ core health ................ ] │ [ core health ................ ]
//!  46 │          your figure             │          their figure          │
//! 348 │ [part health pips: six]          │ [part health pips: six]        │
//! 368 │                    one message, one event at a time               │
//! 386 └ panel: three buttons, a 2x2 list of choices, or up to four lines  ┘
//! ```
//!
//! The first and last 8 rows are a safe margin. A figure's canvas is 320 rows
//! high but is drawn on in only some of them; the words use the rest.
//!
//! A mirrored figure's arm and leg pips swap places, so each stays on the side of
//! the limb it names. Which part is picked out, every number and every word
//! come from the view.

use crate::battle_view::{Battle, Cell, Combatant, Panel};
use crate::contract::Skin;
use crate::layout::{
    inside_of, intersect, more_on, Mark, Plan, Rect, Staged, BAR, BUTTON, CELL_FOCUS, DIM, FOCUS,
    HEIGHT, MARGIN, TEXT, WIDTH,
};
use crate::sprites::Sprites;

/// The rows of a figure's canvas that any layer reaches, the backdrop included.
/// A test holds every chimera in every pose to them.
const FIGURE_ROWS: (usize, usize) = (10, 311);
const NAME_Y: usize = MARGIN;
const CORE_Y: usize = NAME_Y + 17;
const CORE_HEIGHT: usize = 18;
pub const HEADER: Rect = Rect::new(0, 0, WIDTH, CORE_Y + CORE_HEIGHT + 1);
/// Each side's half of the screen, between the core bar and the pips: where its
/// figure is drawn. The gap above is room for the ring round a picked head.
pub const HALVES: [Rect; 2] = [
    Rect::new(0, HEADER.h + 2, WIDTH / 2, FIGURE_ROWS.1 - FIGURE_ROWS.0),
    Rect::new(WIDTH / 2, HEADER.h + 2, WIDTH / 2, FIGURE_ROWS.1 - FIGURE_ROWS.0),
];
pub const PIP_Y: usize = HALVES[0].y + HALVES[0].h + 1;
const PIP: (usize, usize) = (48, 18);
const PIP_GAP: usize = 3;
pub const MESSAGE: Rect = Rect::new(MARGIN, PIP_Y + PIP.1 + 2, WIDTH - 2 * MARGIN, 16);
pub const PANEL: Rect = Rect::new(
    MARGIN,
    MESSAGE.y + MESSAGE.h + 2,
    WIDTH - 2 * MARGIN,
    HEIGHT - MARGIN - (MESSAGE.y + MESSAGE.h + 2),
);
/// From one line of text in the panel to the next, and the space over the first.
const PANEL_LINE: usize = 22;
const PANEL_TOP: usize = 2;
const PANEL_LINES: usize = 4;
const BUTTON_HEIGHT: usize = 40;
/// A choice: its title and the line under it, with room round both.
const CELL_HEIGHT: usize = 41;
const CELL_GAP: usize = 4;
const CELL_TITLE_Y: usize = 3;
const CELL_DETAIL_Y: usize = 22;

/// The outline round a picked part, yours and theirs.
pub const MARKS: [u32; 2] = [0xFFFF_D23F, 0xFFFF_5A4A];
pub(crate) const EMPTY: u32 = 0xFF2A_333D;
const SOUND: u32 = 0xFF2E_7D32;
const HURT: u32 = 0xFF8A_6A14;
pub(crate) const FAILING: u32 = 0xFFA3_2F27;

/// The little box for a speaker's name: on the message line, resting on the panel.
pub fn name_box(name: &str) -> Rect {
    let width = name.chars().count() * 16 + 24;
    Rect::new(PANEL.x + MARGIN, PANEL.y - 20, width.min(PANEL.w - 2 * MARGIN), 24)
}

pub(crate) fn health_colour(share: u8) -> u32 {
    match share {
        51.. => SOUND,
        26..=50 => HURT,
        _ => FAILING,
    }
}

pub(crate) fn filled(area: Rect, share: u8) -> Rect {
    Rect::new(area.x, area.y, area.w * usize::from(share.min(100)) / 100, area.h)
}

/// One side: its name and core bar, its figure and its pips.
fn side<'a>(plan: &mut Plan<'a>, sprites: &'a Sprites, combatant: &Combatant, at: usize) {
    let half = HALVES[at];
    let width = half.w - 2 * MARGIN;
    let name = Rect::new(half.x + MARGIN, NAME_Y, width, 16);
    if at == 0 {
        plan.left(name, TEXT, &combatant.owner);
    } else {
        plan.right(name, TEXT, &combatant.owner);
    }
    let bar = Rect::new(half.x + MARGIN, CORE_Y, width, CORE_HEIGHT);
    let core = &combatant.core;
    plan.fills.push((bar, EMPTY));
    let colour = if core.exposed { FAILING } else { health_colour(core.share) };
    plan.fills.push((filled(bar, core.share), colour));
    plan.centred(bar, TEXT, &core.text);

    let figure = &combatant.figure;
    // The canvas starts above its half by the rows nothing is drawn on.
    let origin = (
        half.x + half.w.saturating_sub(sprites.width) / 2,
        half.y - FIGURE_ROWS.0,
    );
    let art = sprites.art(figure, &figure.pose, sprites.reveal_steps());
    // The core sits in the middle of the chest.
    let core_at = || {
        let chest = art.layers.iter().find(|layer| {
            let part = layer.part.as_deref();
            part.and_then(|id| sprites.slot_of(id)) == Some("chest")
        })?;
        let x = origin.0 + chest.x + chest.width() / 2;
        Some(Mark::Core((x, origin.1 + chest.y + chest.height() / 2)))
    };
    let mark = combatant.marked.as_ref().and_then(|what| match what.as_str() {
        "core" => core_at(),
        part => Some(Mark::Part(part.to_string())),
    });
    // The animation tables to come will move each layer here, by the clip the
    // creature is playing (`combatant.clip`) and the frame.
    plan.figures.push(Staged {
        at: origin,
        art,
        mark: mark.map(|mark| (mark, MARKS[at])),
        half: false,
    });

    pips(plan, sprites, combatant, at, PIP_Y);
}

/// The row of part health pips under one side, at height `y`.
pub(crate) fn pips(plan: &mut Plan, sprites: &Sprites, combatant: &Combatant, at: usize, y: usize) {
    let half = HALVES[at];
    let figure = &combatant.figure;
    for pip in &combatant.pips {
        let (left, row) = sprites.place_of(&pip.slot);
        // The first row is the head and the chest, which have no side to keep.
        let turned = figure.mirror && row > 0;
        let place = row * 2 + usize::from(left == turned);
        let area = Rect::new(
            half.x + MARGIN + place * (PIP.0 + PIP_GAP),
            y,
            PIP.0,
            PIP.1,
        );
        let picked = combatant.marked.as_ref().is_some_and(|marked| {
            sprites.slot_of(marked).is_some_and(|slot| slot == pip.slot)
        });
        // A picked pip sits in a frame of its side's mark colour.
        let inner = Rect::new(area.x + 2, area.y + 1, area.w - 4, area.h - 2);
        plan.fills.push((area, if picked { MARKS[at] } else { EMPTY }));
        plan.fills.push((inner, EMPTY));
        plan.fills.push((filled(inner, pip.share), health_colour(pip.share)));
        let colour = if pip.share == 0 { DIM } else { TEXT };
        plan.centred(area, colour, &pip.label);
    }
}

fn buttons(plan: &mut Plan, items: &[String], focus: usize) {
    buttons_in(plan, items, focus, PANEL, BUTTON_HEIGHT);
}

/// `items` side by side across `panel`, each `height` high and in the middle of it.
pub(crate) fn buttons_in(plan: &mut Plan, items: &[String], focus: usize, panel: Rect, height: usize) {
    let count = items.len().max(1);
    let width = (panel.w - MARGIN * (count - 1)) / count;
    for (i, label) in items.iter().enumerate() {
        let x = panel.x + i * (width + MARGIN);
        let y = panel.y + (panel.h - height) / 2;
        let button = Rect::new(x, y, width, height);
        if plan.skin == Skin::Pocket {
            let label_at = if focus == i + 1 {
                // The fill covers the button; the box's edges paint over where
                // it abuts them, and the cursor keeps inside.
                plan.fills.push((button, CELL_FOCUS));
                plan.cursor_left_of(intersect(button, inside_of(panel)), button)
            } else {
                button
            };
            plan.inside(label_at, TEXT, label);
        } else {
            plan.fills.push((button, if focus == i + 1 { FOCUS } else { BUTTON }));
            plan.centred(button, TEXT, label);
        }
    }
}

/// Up to four choices, two across.
fn grid(plan: &mut Plan, cells: &[Cell], focus: usize) {
    grid_in(plan, cells, focus, PANEL, CELL_HEIGHT);
}

/// `grid` on `panel`, with cells `height` high.
pub(crate) fn grid_in(plan: &mut Plan, cells: &[Cell], focus: usize, panel: Rect, height: usize) {
    let width = (panel.w - MARGIN) / 2;
    for (i, cell) in cells.iter().take(4).enumerate() {
        let x = panel.x + (i % 2) * (width + MARGIN);
        let y = panel.y + (i / 2) * (height + CELL_GAP);
        let area = Rect::new(x, y, width, height);
        let focused = focus == i + 1;
        let pocket = plan.skin == Skin::Pocket;
        match (pocket, focused) {
            (true, true) => plan.fills.push((area, CELL_FOCUS)),
            (false, _) => plan.fills.push((area, if focused { FOCUS } else { BUTTON })),
            _ => {}
        }
        let colour = if cell.enabled { TEXT } else { DIM };
        let inside = width - 2 * MARGIN;
        let note_width = cell.note.chars().count() * 16;
        let title_width = inside.saturating_sub(note_width + MARGIN);
        let mut title = Rect::new(x + MARGIN, y + CELL_TITLE_Y, title_width, 16);
        if focused && pocket {
            title = plan.cursor_left_of(intersect(area, inside_of(panel)), title);
        }
        plan.left(title, colour, &cell.title);
        let note = Rect::new(x + MARGIN + inside - note_width, title.y, note_width, 16);
        plan.right(note, colour, &cell.note);
        let detail = if focused { TEXT } else { DIM };
        // A short cell lifts its detail line so that it ends inside the cell.
        let detail_y = CELL_DETAIL_Y.min(height.saturating_sub(17));
        plan.left(Rect::new(x + MARGIN, y + detail_y, inside, 16), detail, &cell.detail);
    }
}

pub fn plan<'a>(battle: &Battle, sprites: &'a Sprites, skin: Skin) -> Plan<'a> {
    let mut plan = Plan {
        skin,
        ..Plan::default()
    };
    plan.fills.push((HEADER, BAR));
    side(&mut plan, sprites, &battle.mine, 0);
    side(&mut plan, sprites, &battle.theirs, 1);
    if skin == Skin::Pocket {
        // The message line is one glyph high: a box around it would shrink the words.
        plan.boxes.push(PANEL);
    }
    match &battle.speaker {
        // After the panel, so that its edges paint over the panel's.
        Some(name) if skin == Skin::Pocket => {
            plan.boxes.push(name_box(name));
            plan.inside(inside_of(name_box(name)), TEXT, name);
        }
        Some(name) if battle.message.is_empty() => plan.centred(MESSAGE, TEXT, name),
        _ => plan.centred(MESSAGE, TEXT, &battle.message),
    }
    let more = match &battle.panel {
        Panel::Buttons { items, focus, more } => {
            buttons(&mut plan, items, *focus);
            more
        }
        Panel::Grid { cells, focus, more } => {
            grid(&mut plan, cells, *focus);
            more
        }
        Panel::Lines { lines, more } => {
            let inner = inside_of(PANEL);
            for (i, line) in lines.iter().take(PANEL_LINES).enumerate() {
                let colour = if i == 0 { TEXT } else { DIM };
                if skin == Skin::Pocket {
                    // A name box rests on the panel's top: the words start below it.
                    let top = if battle.speaker.is_some() { 6 } else { 0 };
                    let height = (inner.h - top) / PANEL_LINES;
                    let row = Rect::new(inner.x, inner.y + top + i * height, inner.w, height);
                    plan.inside(row, colour, line);
                } else {
                    let y = PANEL.y + PANEL_TOP + i * PANEL_LINE;
                    plan.centred(Rect::new(PANEL.x, y, PANEL.w, 16), colour, line);
                }
            }
            more
        }
    };
    if skin == Skin::Pocket {
        more_on(&mut plan, PANEL, more);
    }
    plan
}

#[cfg(test)]
#[path = "battle_screen_tests.rs"]
mod screen_tests;
