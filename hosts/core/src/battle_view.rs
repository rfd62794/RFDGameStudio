//! What a screen asks the host to draw for two creatures facing each other.
//! Plain words and numbers; no rule and no rendering knowledge.

use mlua::Table;

use crate::contract::{figure, more, strings, Figure, More, Result};

/// The most a creature may be dimmed: a screen asking for more is held to it, so the
/// dimmed side is never lost on the dark screen.
pub const DIM_MOST: u8 = 80;

pub struct Battle {
    /// Drawn on the left.
    pub mine: Combatant,
    /// Drawn on the right.
    pub theirs: Combatant,
    pub message: String,
    /// Who is talking, shown in a name box over the panel in the pocket look.
    pub speaker: Option<String>,
    pub panel: Panel,
    /// Which of the three pictures of a fight this is. Absent: the screen as it
    /// has always been drawn.
    pub shot: Option<Shot>,
    /// A picture of the scene folder drawn over the wide shot's background.
    pub foreground: Option<String>,
    /// What an impact shot shows; present with that shot.
    pub impact: Option<Impact>,
    /// What a comparison card shows; present with that shot.
    pub card: Option<Card>,
}

/// The three ways to show a fight, each from its own size of art.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shot {
    Wide,
    Card,
    Impact,
}

/// Which side a hit comes from, and where it lands.
pub struct Impact {
    /// True when the other side's creature strikes.
    pub by_theirs: bool,
    /// The slot of the striking part, or `core`.
    pub from: String,
    /// The slot of the struck part, or `core`.
    pub to: String,
    pub amount: String,
    pub glancing: bool,
}

/// Who leads a row of the comparison card.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lead {
    Mine,
    Theirs,
    Both,
}

pub struct Row {
    pub label: String,
    pub mine: String,
    pub theirs: String,
    /// 0 to 100: how far each side's bar reaches from the middle.
    pub mine_share: u8,
    pub theirs_share: u8,
    pub lead: Lead,
}

/// The name plate under one side of the card.
pub struct Plate {
    pub name: String,
    pub line: String,
}

pub struct Card {
    pub title: String,
    pub rows: Vec<Row>,
    pub mine: Plate,
    pub theirs: Plate,
}

pub struct Combatant {
    pub owner: String,
    pub core: Core,
    pub figure: Figure,
    pub pips: Vec<Pip>,
    /// The id of the part picked out, or `core`.
    pub marked: Option<String>,
    /// The animation this creature plays for what is being told: the place the
    /// animation tables will plug in.
    pub clip: Option<String>,
    /// 0 to 100: how much darker this creature is drawn, so that the other one is
    /// the one to look at (the speaker in a talk). Absent or 0: drawn as it is.
    pub dim: u8,
}

pub struct Core {
    pub text: String,
    /// What the header of a shot shows in the bar instead of `text`.
    pub short: Option<String>,
    /// 0 to 100.
    pub share: u8,
    pub exposed: bool,
}

/// One part's health in the row under its creature.
pub struct Pip {
    pub slot: String,
    pub label: String,
    /// 0 to 100; 0 is destroyed.
    pub share: u8,
}

/// One entry of a grid of choices.
pub struct Cell {
    pub title: String,
    /// Beside the title, such as uses left.
    pub note: String,
    /// Under the title, such as the part it comes from.
    pub detail: String,
    pub enabled: bool,
}

/// The bottom of the screen. `focus` counts from 1. Each kind's `more` says
/// where the panel goes on past what is drawn; absent flags light no arrow.
pub enum Panel {
    Buttons { items: Vec<String>, focus: usize, more: More },
    Grid { cells: Vec<Cell>, focus: usize, more: More },
    Lines { lines: Vec<String>, more: More },
}

fn list<T>(table: &Table, key: &str, read: impl Fn(Table) -> Result<T>) -> Result<Vec<T>> {
    let items: Table = table.get(key)?;
    items.sequence_values::<Table>().map(|item| read(item?)).collect()
}

fn combatant(table: &Table) -> Result<Combatant> {
    let core: Table = table.get("core")?;
    let drawn: Table = table.get("figure")?;
    Ok(Combatant {
        owner: table.get("owner")?,
        core: Core {
            text: core.get("text")?,
            short: core.get("short")?,
            share: core.get("share")?,
            exposed: core.get("exposed")?,
        },
        figure: figure(&drawn)?,
        pips: list(table, "pips", |pip| {
            Ok(Pip {
                slot: pip.get("slot")?,
                label: pip.get("label")?,
                share: pip.get("share")?,
            })
        })?,
        marked: table.get("marked")?,
        clip: table.get("clip")?,
        dim: table.get::<Option<u8>>("dim")?.unwrap_or(0).min(DIM_MOST),
    })
}

fn panel(table: &Table) -> Result<Panel> {
    let kind: String = table.get("kind")?;
    let more = more(table)?;
    Ok(match kind.as_str() {
        "buttons" => Panel::Buttons {
            items: strings(table, "items")?,
            focus: table.get("focus")?,
            more,
        },
        "grid" => Panel::Grid {
            cells: list(table, "cells", |cell| {
                Ok(Cell {
                    title: cell.get("title")?,
                    note: cell.get("note")?,
                    detail: cell.get("detail")?,
                    enabled: cell.get("enabled")?,
                })
            })?,
            focus: table.get("focus")?,
            more,
        },
        "lines" => Panel::Lines {
            lines: strings(table, "items")?,
            more,
        },
        other => return Err(format!("unknown panel {other}").into()),
    })
}

fn side(name: &str) -> Result<bool> {
    match name {
        "mine" => Ok(false),
        "theirs" => Ok(true),
        other => Err(format!("unknown side {other}").into()),
    }
}

fn impact(table: &Table) -> Result<Impact> {
    let by: String = table.get("by")?;
    Ok(Impact {
        by_theirs: side(&by)?,
        from: table.get("from")?,
        to: table.get("to")?,
        amount: table.get("amount")?,
        glancing: table.get::<Option<bool>>("glancing")?.unwrap_or(false),
    })
}

fn plate(table: &Table) -> Result<Plate> {
    Ok(Plate {
        name: table.get("name")?,
        line: table.get("line")?,
    })
}

fn card(table: &Table) -> Result<Card> {
    let rows = list(table, "rows", |row| {
        let lead: String = row.get("lead")?;
        Ok(Row {
            label: row.get("label")?,
            mine: row.get("mine")?,
            theirs: row.get("theirs")?,
            mine_share: row.get("mine_share")?,
            theirs_share: row.get("theirs_share")?,
            lead: match lead.as_str() {
                "mine" => Lead::Mine,
                "theirs" => Lead::Theirs,
                "both" => Lead::Both,
                other => return Err(format!("unknown lead {other}").into()),
            },
        })
    })?;
    Ok(Card {
        title: table.get("title")?,
        rows,
        mine: plate(&table.get::<Table>("mine")?)?,
        theirs: plate(&table.get::<Table>("theirs")?)?,
    })
}

pub fn battle(table: &Table) -> Result<Battle> {
    let (mine, theirs): (Table, Table) = (table.get("mine")?, table.get("theirs")?);
    let bottom: Table = table.get("panel")?;
    let shot = match table.get::<Option<String>>("shot")?.as_deref() {
        None => None,
        Some("wide") => Some(Shot::Wide),
        Some("card") => Some(Shot::Card),
        Some("impact") => Some(Shot::Impact),
        Some(other) => return Err(format!("unknown shot {other}").into()),
    };
    let impact = table.get::<Option<Table>>("impact")?.as_ref().map(impact).transpose()?;
    let card = table.get::<Option<Table>>("card")?.as_ref().map(card).transpose()?;
    match (shot, &impact, &card) {
        (Some(Shot::Impact), None, _) => return Err("an impact shot has no impact".into()),
        (Some(Shot::Card), _, None) => return Err("a card shot has no card".into()),
        _ => {}
    }
    Ok(Battle {
        mine: combatant(&mine)?,
        theirs: combatant(&theirs)?,
        message: table.get("message")?,
        speaker: table.get("speaker")?,
        panel: panel(&bottom)?,
        shot,
        foreground: table.get("foreground")?,
        impact,
        card,
    })
}
