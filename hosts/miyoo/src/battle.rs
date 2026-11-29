//! The battle screen: yours on the left, the other side's on the right, facing
//! it.
//!
//! ```text
//!   0 ┌ your side's name                 │ their side's name              ┐
//!  20 │ [ core health ................ ] │ [ core health ................ ]
//!  40 │      your figure (256x320)       │      their figure (256x320)    │
//! 361 │ [part health pips: six]          │ [part health pips: six]        │
//! 383 │                    one message, one event at a time               │
//! 402 └ panel: three buttons, a 2x2 list of choices, or up to four lines  ┘
//! ```
//!
//! A mirrored figure's arm and leg pips swap places, so each stays on the side of
//! the limb it names. Which part is picked out, every number and every word
//! come from the view.

use crate::battle_view::{Battle, Cell, Combatant, Panel};
use crate::layout::{
    Mark, Plan, Rect, Staged, BAR, BUTTON, DIM, FOCUS, HEIGHT, MARGIN, TEXT, WIDTH,
};
use crate::sprites::Sprites;

pub const HEADER: Rect = Rect::new(0, 0, WIDTH, 40);
/// Each side's half of the screen, between the core bar and the pips.
pub const HALVES: [Rect; 2] = [
    Rect::new(0, HEADER.h, WIDTH / 2, 320),
    Rect::new(WIDTH / 2, HEADER.h, WIDTH / 2, 320),
];
const NAME_Y: usize = 2;
const CORE_Y: usize = 20;
const CORE_HEIGHT: usize = 19;
pub const PIP_Y: usize = HALVES[0].y + HALVES[0].h + 1;
const PIP: (usize, usize) = (48, 19);
const PIP_GAP: usize = 3;
pub const MESSAGE: Rect = Rect::new(MARGIN, PIP_Y + PIP.1 + 3, WIDTH - 2 * MARGIN, 18);
pub const PANEL: Rect = Rect::new(MARGIN, MESSAGE.y + MESSAGE.h + 1, WIDTH - 2 * MARGIN, HEIGHT - MESSAGE.y - MESSAGE.h - 3);
/// Height of one line of text in the panel.
const PANEL_LINE: usize = 19;
const BUTTON_HEIGHT: usize = 40;
const CELL_HEIGHT: usize = 37;

/// The outline round a picked part, yours and theirs.
pub const MARKS: [u32; 2] = [0xFFFF_D23F, 0xFFFF_5A4A];
const EMPTY: u32 = 0xFF2A_333D;
const SOUND: u32 = 0xFF2E_7D32;
const HURT: u32 = 0xFF8A_6A14;
const FAILING: u32 = 0xFFA3_2F27;

fn health_colour(share: u8) -> u32 {
    match share {
        51.. => SOUND,
        26..=50 => HURT,
        _ => FAILING,
    }
}

fn filled(area: Rect, share: u8) -> Rect {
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
    let origin = (half.x + half.w.saturating_sub(sprites.width) / 2, half.y);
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
    });

    for pip in &combatant.pips {
        let (left, row) = sprites.place_of(&pip.slot);
        // The first row is the head and the chest, which have no side to keep.
        let turned = figure.mirror && row > 0;
        let place = row * 2 + usize::from(left == turned);
        let area = Rect::new(
            half.x + MARGIN + place * (PIP.0 + PIP_GAP),
            PIP_Y,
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
    let count = items.len().max(1);
    let width = (PANEL.w - MARGIN * (count - 1)) / count;
    for (i, label) in items.iter().enumerate() {
        let x = PANEL.x + i * (width + MARGIN);
        let y = PANEL.y + (PANEL.h - BUTTON_HEIGHT) / 2;
        let button = Rect::new(x, y, width, BUTTON_HEIGHT);
        plan.fills.push((button, if focus == i + 1 { FOCUS } else { BUTTON }));
        plan.centred(button, TEXT, label);
    }
}

/// Up to four choices, two across.
fn grid(plan: &mut Plan, cells: &[Cell], focus: usize) {
    let width = (PANEL.w - MARGIN) / 2;
    for (i, cell) in cells.iter().take(4).enumerate() {
        let x = PANEL.x + (i % 2) * (width + MARGIN);
        let y = PANEL.y + (i / 2) * (CELL_HEIGHT + 2);
        let area = Rect::new(x, y, width, CELL_HEIGHT);
        plan.fills.push((area, if focus == i + 1 { FOCUS } else { BUTTON }));
        let colour = if cell.enabled { TEXT } else { DIM };
        let inside = width - 2 * MARGIN;
        let note_width = cell.note.chars().count() * 16;
        let title_width = inside.saturating_sub(note_width + MARGIN);
        plan.left(Rect::new(x + MARGIN, y + 2, title_width, 16), colour, &cell.title);
        plan.right(Rect::new(x + MARGIN + inside - note_width, y + 2, note_width, 16), colour, &cell.note);
        let detail = if focus == i + 1 { TEXT } else { DIM };
        plan.left(Rect::new(x + MARGIN, y + 20, inside, 16), detail, &cell.detail);
    }
}

pub fn plan<'a>(battle: &Battle, sprites: &'a Sprites) -> Plan<'a> {
    let mut plan = Plan::default();
    plan.fills.push((HEADER, BAR));
    side(&mut plan, sprites, &battle.mine, 0);
    side(&mut plan, sprites, &battle.theirs, 1);
    plan.centred(MESSAGE, TEXT, &battle.message);
    match &battle.panel {
        Panel::Buttons { items, focus } => buttons(&mut plan, items, *focus),
        Panel::Grid { cells, focus } => grid(&mut plan, cells, *focus),
        Panel::Lines(lines) => {
            for (i, line) in lines.iter().take(PANEL.h / PANEL_LINE).enumerate() {
                let area = Rect::new(PANEL.x, PANEL.y + i * PANEL_LINE, PANEL.w, 16);
                plan.centred(area, if i == 0 { TEXT } else { DIM }, line);
            }
        }
    }
    plan
}

#[cfg(test)]
#[path = "battle_screen_tests.rs"]
mod screen_tests;
