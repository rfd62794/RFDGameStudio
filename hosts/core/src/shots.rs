//! The three shots of a fight, each from its own size of art: the wide shot
//! (the fight, `s55`), the comparison card before it and the impact frame on a
//! hit (both `s75`).
//!
//! ```text
//!   8 [YOU                  82/100] [54/90                RIVAL 1]   wide, impact:
//!  32 [pips]                         [pips]                         core bars and pips
//!                  yours                      theirs
//!                   \o/                        \o/
//! 362 -------------- 300 ---------------- 480 -----------           floor line
//! 392            [ message, two lines at most ]
//! 436            [ Fight ]  [ Skill ]  [ Inspect ]                   compact panel
//! ```
//!
//! The screen supplies every word, number, share and choice; this module only
//! places them. Nothing here knows a rule, an event, what a stance means or what
//! a flag is.

use crate::battle::{buttons_in, filled, grid_in, health_colour, pips, EMPTY, FAILING, HALVES, MARKS};
use crate::battle_art::{Aim, BattleArt, NEAR, WIDE};
use crate::battle_view::{Battle, Card, Combatant, Impact, Lead, Panel, Shot};
use crate::contract::{More, Skin};
use crate::layout::{
    fit, inside_of, more_on, width_of, wrap, Count, Mark, Placed, Plan, Rect, Text, BAR, BOX_EDGE, DIM, GLYPH,
    HEIGHT,
    MARGIN, PROMPT_EDGE, TEXT, WIDTH,
};
use crate::sprites::{Art, Layer, Sprites};

/// Where each side's floor point goes in the wide shot, yours then theirs.
pub const WIDE_ORIGINS: [(isize, isize); 2] = [(300, 362), (480, 362)];
/// And on the comparison card.
pub const CARD_ORIGINS: [(isize, isize); 2] = [(98, 356), (542, 356)];
/// The attacker's floor point in the impact frame, when yours then theirs strikes.
pub const IMPACT_ORIGINS: [(isize, isize); 2] = [(178, 398), (462, 398)];
/// How far past the strike point the struck part is put, sideways.
pub const STRIKE_PAST: isize = 18;
/// The defender's floor point stays at least this far from the attacker's...
pub const APART: isize = 120;
/// ...and no further right than this, or no further left than that when the
/// attacker is theirs.
pub const FAR_RIGHT: isize = 560;
pub const FAR_LEFT: isize = 80;
/// Where a point goes that a picture has no anchor for: above the floor point.
const NO_ANCHOR: (isize, isize) = (0, -100);

/// The header: a core bar 22 rows high at y 8, and the pips below it.
pub const BAR_Y: usize = MARGIN;
pub const BAR_HEIGHT: usize = 22;
pub const HEADER_PIPS_Y: usize = 32;
/// The lowest row of the header: pips of 18 rows at `HEADER_PIPS_Y`.
pub const HEADER_END: usize = HEADER_PIPS_Y + 18;
const BAR_PADDING: usize = 4;
const BAR_GAP: usize = 8;

/// The wide shot's panels.
pub const COMPACT: Rect = Rect::new(260, 436, 372, 36);
pub const FULL: Rect = Rect::new(MARGIN, 388, WIDTH - 2 * MARGIN, 84);
/// A compact message has at most two lines of this many characters, at these rows.
pub const COMPACT_CHARS: usize = 23;
pub const COMPACT_ROWS: [usize; 2] = [392, 412];
pub const FULL_MESSAGE_Y: usize = 370;
const PANEL_LINE: usize = 20;
const FULL_BUTTON: usize = 40;
const CELL: usize = 40;

/// The comparison card.
pub const CARD_TITLE: Rect = Rect::new(120, 8, 400, 28);
pub const CARD_ROWS: Rect = Rect::new(192, 62, 256, 5 * ROW);
pub const ROW: usize = 58;
const CARD_PLATES: [Rect; 2] = [Rect::new(8, 372, 232, 44), Rect::new(400, 372, 232, 44)];
const CARD_BUTTONS: Rect = Rect::new(120, 436, 400, 36);
const BUTTON_GAP: usize = 16;
const BAR_ROW_Y: usize = 28;
const BAR_ROW_HEIGHT: usize = 18;

/// The impact frame's lines, and the amount's size and colours.
pub const IMPACT_MESSAGE_Y: usize = 414;
pub const IMPACT_PANEL_Y: usize = 446;
pub const AMOUNT_SCALE: usize = 4;
const AMOUNT: u32 = 0xFFFF_E066;
const AMOUNT_RAISE: usize = 80;

fn text(plan: &mut Plan, x: usize, y: usize, scale: usize, colour: u32, text: &str) {
    plan.texts.push(Text { x, y, scale, colour, outline: None, text: text.to_string() });
}

/// A box in the pocket look, a flat bar in the plain one.
fn backing(plan: &mut Plan, area: Rect) {
    if plan.skin == Skin::Pocket {
        plan.boxes.push(area);
    } else {
        plan.fills.push((area, BAR));
    }
}

/// `left` and `right` in one line across `area`, at the largest size at which
/// they fit with a gap between; at the smallest, the longer is cut.
fn pair(plan: &mut Plan, area: Rect, left: &str, right: &str) {
    let inner = area.w.saturating_sub(2 * BAR_PADDING);
    let scale = if width_of(left, 2) + width_of(right, 2) + BAR_GAP <= inner { 2 } else { 1 };
    let (mut left, mut right) = (left.to_string(), right.to_string());
    while width_of(&left, scale) + width_of(&right, scale) + BAR_GAP > inner && !(left.is_empty() && right.is_empty()) {
        if left.chars().count() >= right.chars().count() {
            left.pop();
        } else {
            right.pop();
        }
    }
    let y = area.y + area.h.saturating_sub(GLYPH * scale) / 2;
    text(plan, area.x + BAR_PADDING, y, scale, TEXT, &left);
    let x = area.x + area.w - BAR_PADDING - width_of(&right, scale);
    text(plan, x, y, scale, TEXT, &right);
}

/// Each side's core bar and its pips. Yours reads owner then core, theirs core
/// then owner, so the two numbers face each other.
fn header(plan: &mut Plan, sprites: &Sprites, battle: &Battle) {
    for (at, combatant) in [&battle.mine, &battle.theirs].into_iter().enumerate() {
        let half = HALVES[at];
        let bar = Rect::new(half.x + MARGIN, BAR_Y, half.w - 2 * MARGIN, BAR_HEIGHT);
        let core = &combatant.core;
        plan.fills.push((bar, EMPTY));
        let colour = if core.exposed { FAILING } else { health_colour(core.share) };
        plan.fills.push((filled(bar, core.share), colour));
        let short = core.short.as_deref().unwrap_or(&core.text);
        if at == 0 {
            pair(plan, bar, &combatant.owner, short);
        } else {
            pair(plan, bar, short, &combatant.owner);
        }
        pips(plan, sprites, combatant, at, HEADER_PIPS_Y);
    }
}

/// One side's figure at `origin`, its mark ringed or diamonded, in `size`'s art.
fn fighter<'a>(
    plan: &mut Plan<'a>,
    art: &'a BattleArt,
    size: &str,
    combatant: &Combatant,
    side: usize,
    origin: (isize, isize),
) {
    let figure = &combatant.figure;
    let Some(at) = art.top_left(size, figure.mirror, origin) else {
        return;
    };
    let mark = combatant.marked.as_ref().and_then(|what| match what.as_str() {
        "core" => {
            let found = art.offset(size, figure, &figure.pose, "core", Aim::Middle)?;
            let (x, y) = (origin.0 + found.0, origin.1 + found.1);
            Some(Mark::Core((x.max(0) as usize, y.max(0) as usize)))
        }
        part => Some(Mark::Part(part.to_string())),
    });
    plan.placed.push(Placed {
        at,
        art: art.art(size, figure, &figure.pose),
        mark: mark.map(|mark| (mark, MARKS[side])),
    });
}

/// The plan of a view with a `shot`. The art must have been made ready with
/// `Sprites::show_battle`; without it only the words are laid out.
pub fn plan<'a>(battle: &Battle, shot: Shot, sprites: &'a Sprites, skin: Skin) -> Plan<'a> {
    let mut plan = Plan { skin, ..Plan::default() };
    let Some(art) = sprites.battle_art() else {
        return plan;
    };
    match shot {
        Shot::Wide => wide(&mut plan, battle, sprites, art),
        Shot::Card => card_shot(&mut plan, battle, art),
        Shot::Impact => impact_shot(&mut plan, battle, sprites, art),
    }
    plan
}

fn wide<'a>(plan: &mut Plan<'a>, battle: &Battle, sprites: &'a Sprites, art: &'a BattleArt) {
    plan.scene = art.wide(battle.foreground.as_deref());
    header(plan, sprites, battle);
    for (side, combatant) in [&battle.mine, &battle.theirs].into_iter().enumerate() {
        fighter(plan, art, WIDE, combatant, side, WIDE_ORIGINS[side]);
    }
    let lines = wrap(&battle.message, COMPACT_CHARS);
    let compact = battle.speaker.is_none()
        && lines.len() <= 2
        && match &battle.panel {
            Panel::Buttons { items, .. } => items.len() <= 3,
            Panel::Lines { lines, .. } => lines.len() <= 1 && lines.iter().all(|l| l.chars().count() <= COMPACT_CHARS),
            Panel::Grid { .. } => false,
        };
    if compact {
        for (line, row) in lines.iter().zip(COMPACT_ROWS) {
            plan.outlined(Rect::new(COMPACT.x, row, COMPACT.w, 16), TEXT, line);
        }
        backing(plan, COMPACT);
        panel(plan, &battle.panel, COMPACT, false);
        return;
    }
    let message = Rect::new(MARGIN, FULL_MESSAGE_Y, WIDTH - 2 * MARGIN, 16);
    backing(plan, FULL);
    match &battle.speaker {
        // After the panel, so that its edges paint over the panel's.
        Some(name) if plan.skin == Skin::Pocket => {
            let width = (name.chars().count() * 16 + 24).min(FULL.w - 2 * MARGIN);
            let area = Rect::new(FULL.x + MARGIN, FULL.y - 20, width, 24);
            plan.boxes.push(area);
            plan.inside(inside_of(area), TEXT, name);
        }
        Some(name) if battle.message.is_empty() => plan.outlined(message, TEXT, name),
        _ => plan.outlined(message, TEXT, &battle.message),
    }
    panel(plan, &battle.panel, FULL, true);
}

/// What the bottom panel holds, in `area`.
fn panel(plan: &mut Plan, contents: &Panel, area: Rect, full: bool) {
    let more = match contents {
        Panel::Buttons { items, focus, more } => {
            buttons_in(plan, items, *focus, area, if full { FULL_BUTTON } else { area.h });
            more
        }
        Panel::Grid { cells, focus, more } => {
            if full && plan.skin == Skin::Pocket {
                // Inside the box's edge, so that the second row's detail line clears it.
                let inner = inside_of(area);
                grid_in(plan, cells, *focus, inner, (inner.h - 4) / 2);
            } else {
                grid_in(plan, cells, *focus, area, CELL);
            }
            more
        }
        Panel::Lines { lines, more } => {
            let inner = inside_of(area);
            for (i, line) in lines.iter().take(if full { 4 } else { 1 }).enumerate() {
                let colour = if i == 0 { TEXT } else { DIM };
                if full && plan.skin == Skin::Pocket {
                    plan.inside(Rect::new(inner.x, inner.y + i * PANEL_LINE, inner.w, 16), colour, line);
                } else if full {
                    plan.centred(Rect::new(area.x, area.y + 2 + i * PANEL_LINE, area.w, 16), colour, line);
                } else {
                    // The one line a compact panel holds fills it from edge to edge.
                    plan.centred(Rect::new(area.x, area.y + area.h.saturating_sub(16) / 2, area.w, 16), colour, line);
                }
            }
            more
        }
    };
    if plan.skin == Skin::Pocket {
        if full {
            // The page count sits on the line above the box, at its right end, not on its edge.
            more_on(plan, area, &More { page: None, pages: None, ..*more });
            if let (Some(page), Some(pages)) = (more.page, more.pages) {
                let text = format!("{page}/{pages}");
                let x = area.x + area.w - BOX_EDGE - text.len() * GLYPH;
                plan.counts.push(Count { at: (x, area.y - GLYPH - 2), text });
            }
        } else {
            more_on(plan, area, more);
        }
    }
}

/// How the colours of a row's side read: bright when it leads.
fn shades(lead: Lead) -> [(u32, u32); 2] {
    let dim = |colour: u32| 0xFF00_0000 | ((colour >> 1) & 0x007F_7F7F);
    let bright = |side: usize| (MARKS[side], TEXT);
    let faint = |side: usize| (dim(MARKS[side]), DIM);
    match lead {
        Lead::Mine => [bright(0), faint(1)],
        Lead::Theirs => [faint(0), bright(1)],
        Lead::Both => [bright(0), bright(1)],
    }
}

/// `label` between the two values on one line of `area`: the largest size at which
/// the three fit with gaps, else the smallest, with the label cut to what is left.
fn row_texts(plan: &mut Plan, area: Rect, label: &str, mine: (&str, u32), theirs: (&str, u32)) {
    let scale = if width_of(label, 2) + width_of(mine.0, 2) + width_of(theirs.0, 2) + 2 * BAR_GAP <= area.w { 2 } else { 1 };
    let cut = |value: &str| -> String { value.chars().take(8).collect() };
    let (mine_text, theirs_text) = (cut(mine.0), cut(theirs.0));
    let (mine_w, theirs_w) = (width_of(&mine_text, scale), width_of(&theirs_text, scale));
    let free = area.w.saturating_sub(mine_w + theirs_w + 2 * BAR_GAP);
    let label: String = label.chars().take(free / (GLYPH * scale)).collect();
    let y = area.y + area.h.saturating_sub(GLYPH * scale) / 2;
    text(plan, area.x, y, scale, mine.1, &mine_text);
    text(plan, area.x + area.w - theirs_w, y, scale, theirs.1, &theirs_text);
    let (from, to) = (area.x + mine_w + BAR_GAP, area.x + area.w - theirs_w - BAR_GAP);
    let x = from + to.saturating_sub(from).saturating_sub(width_of(&label, scale)) / 2;
    text(plan, x, y, scale, TEXT, &label);
}

fn card_shot<'a>(plan: &mut Plan<'a>, battle: &Battle, art: &'a BattleArt) {
    let Some(card) = &battle.card else {
        return;
    };
    plan.scene = art.pit(true);
    for (side, combatant) in [&battle.mine, &battle.theirs].into_iter().enumerate() {
        fighter(plan, art, NEAR, combatant, side, CARD_ORIGINS[side]);
    }
    card_words(plan, card);
    // Two buttons, each in a box of its own, side by side under the plates.
    if let Panel::Buttons { items, focus, .. } = &battle.panel {
        let count = items.len().max(1);
        let width = (CARD_BUTTONS.w - BUTTON_GAP * (count - 1)) / count;
        for (i, label) in items.iter().enumerate() {
            let x = CARD_BUTTONS.x + i * (width + BUTTON_GAP);
            let area = Rect::new(x, CARD_BUTTONS.y, width, CARD_BUTTONS.h);
            let focused = if *focus == i + 1 { 1 } else { 0 };
            backing_outline(plan, area);
            buttons_in(plan, std::slice::from_ref(label), focused, area, area.h);
        }
    }
}

/// A button's box on the pocket look; the plain look fills the button itself.
fn backing_outline(plan: &mut Plan, area: Rect) {
    if plan.skin == Skin::Pocket {
        plan.boxes.push(area);
    }
}

fn card_words(plan: &mut Plan, card: &Card) {
    backing(plan, CARD_TITLE);
    plan.inside(inside_of(CARD_TITLE), TEXT, &card.title);
    backing(plan, CARD_ROWS);
    let inner_x = CARD_ROWS.x + 12;
    let track = CARD_ROWS.w - 24;
    let middle = inner_x + track / 2;
    for (i, row) in card.rows.iter().take(5).enumerate() {
        let top = CARD_ROWS.y + i * ROW;
        let [mine, theirs] = shades(row.lead);
        row_texts(
            plan,
            Rect::new(inner_x, top + 8, track, 16),
            &row.label,
            (&row.mine, mine.1),
            (&row.theirs, theirs.1),
        );
        let y = top + BAR_ROW_Y;
        plan.fills.push((Rect::new(inner_x, y, track, BAR_ROW_HEIGHT), EMPTY));
        let reach = |share: u8| track / 2 * usize::from(share.min(100)) / 100;
        let mine_reach = reach(row.mine_share);
        plan.fills.push((Rect::new(middle - mine_reach, y, mine_reach, BAR_ROW_HEIGHT), mine.0));
        plan.fills.push((Rect::new(middle, y, reach(row.theirs_share), BAR_ROW_HEIGHT), theirs.0));
        plan.fills.push((Rect::new(middle - 1, y - 2, 2, BAR_ROW_HEIGHT + 4), TEXT));
    }
    for (side, plate) in [&card.mine, &card.theirs].into_iter().enumerate() {
        let area = CARD_PLATES[side];
        backing(plan, area);
        let inner = inside_of(area);
        plan.inside(Rect::new(inner.x, inner.y + 2, inner.w, 16), TEXT, &plate.name);
        plan.inside(Rect::new(inner.x, inner.y + 20, inner.w, 16), DIM, &plate.line);
    }
}

/// Where an impact frame puts the two sides.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Strike {
    /// Which side strikes: 0 is yours.
    pub attacker: usize,
    /// Each side's floor point.
    pub origins: [(isize, isize); 2],
    /// Where the blow leaves from, and where the struck part ends up.
    pub from: (isize, isize),
    pub target: (isize, isize),
    /// The defender could not go as far as the blow needed.
    pub stopped: bool,
}

/// Places the defender so that the struck part is `STRIKE_PAST` pixels past the
/// strike point, within the limits on where its floor point may go.
pub fn strike(art: &BattleArt, battle: &Battle, impact: &Impact) -> Strike {
    let attacker = usize::from(impact.by_theirs);
    let defender = 1 - attacker;
    let sides = [&battle.mine.figure, &battle.theirs.figure];
    let start = IMPACT_ORIGINS[attacker];
    let (atk, def) = (sides[attacker], sides[defender]);
    let blow = art.offset(NEAR, atk, &atk.pose, &impact.from, Aim::Blow).unwrap_or(NO_ANCHOR);
    let hit = art.offset(NEAR, def, &def.pose, &impact.to, Aim::Middle).unwrap_or(NO_ANCHOR);
    let from = (start.0 + blow.0, start.1 + blow.1);
    let (way, low, high) = if attacker == 0 {
        (1, start.0 + APART, FAR_RIGHT)
    } else {
        (-1, FAR_LEFT, start.0 - APART)
    };
    let wanted = from.0 + way * STRIKE_PAST - hit.0;
    let x = wanted.clamp(low, high);
    let place = (x, start.1);
    let mut origins = [start; 2];
    origins[defender] = place;
    Strike {
        attacker,
        origins,
        from,
        target: (place.0 + hit.0, place.1 + hit.1),
        stopped: x != wanted,
    }
}

fn impact_shot<'a>(plan: &mut Plan<'a>, battle: &Battle, sprites: &'a Sprites, art: &'a BattleArt) {
    let Some(impact) = &battle.impact else {
        return;
    };
    plan.scene = art.pit(false);
    header(plan, sprites, battle);
    let at = strike(art, battle, impact);
    let sides = [&battle.mine, &battle.theirs];
    // The struck side first, so that the blow lands over it.
    for side in [1 - at.attacker, at.attacker] {
        fighter(plan, art, NEAR, sides[side], side, at.origins[side]);
    }
    if let Some((sprite, centre)) = art.burst(impact.glancing) {
        let corner = (at.target.0 - centre.0 as isize, at.target.1 - centre.1 as isize);
        plan.placed.push(Placed {
            at: corner,
            art: Art { layers: vec![Layer::plain(sprite)], tags: Vec::new(), mirror: false },
            mark: None,
        });
    }
    if !impact.amount.is_empty() {
        let (shown, scale) = fit_amount(&impact.amount);
        let width = width_of(&shown, scale);
        let x = (at.target.0 - width as isize / 2).clamp(MARGIN as isize, (WIDTH - MARGIN - width) as isize) as usize;
        let (low, high) = (HEADER_END + 6, HEIGHT - MARGIN - GLYPH * scale);
        let y = (at.target.1 - AMOUNT_RAISE as isize).clamp(low as isize, high as isize) as usize;
        let shade = scale.div_ceil(2) + 1;
        text(plan, x + shade, y + shade, scale, PROMPT_EDGE, &shown);
        // A dark ring round every glyph keeps it readable over a yellow part.
        plan.texts.push(Text { x, y, scale, colour: AMOUNT, outline: Some(PROMPT_EDGE), text: shown });
    }
    let message = Rect::new(MARGIN, IMPACT_MESSAGE_Y, WIDTH - 2 * MARGIN, 16);
    plan.outlined(message, TEXT, &battle.message);
    let line = match &battle.panel {
        Panel::Lines { lines, .. } => lines.first().cloned(),
        Panel::Buttons { items, focus, .. } => items.get(focus.saturating_sub(1)).cloned(),
        Panel::Grid { cells, focus, .. } => cells.get(focus.saturating_sub(1)).map(|cell| cell.title.clone()),
    };
    if let Some(line) = line {
        plan.outlined(Rect::new(MARGIN, IMPACT_PANEL_Y, WIDTH - 2 * MARGIN, 16), TEXT, &line);
    }
}

/// The amount at its own size, smaller only if it would not fit across the screen.
fn fit_amount(amount: &str) -> (String, usize) {
    for scale in (1..=AMOUNT_SCALE).rev() {
        if width_of(amount, scale) <= WIDTH - 2 * MARGIN {
            return (amount.to_string(), scale);
        }
    }
    fit(amount, WIDTH - 2 * MARGIN)
}
