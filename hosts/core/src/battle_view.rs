//! What a screen asks the host to draw for two creatures facing each other.
//! Plain words and numbers; no rule and no rendering knowledge.

use mlua::Table;

use crate::contract::{figure, more, strings, Figure, More, Result};

pub struct Battle {
    /// Drawn on the left.
    pub mine: Combatant,
    /// Drawn on the right.
    pub theirs: Combatant,
    pub message: String,
    /// Who is talking, shown in a name box over the panel in the pocket look.
    pub speaker: Option<String>,
    pub panel: Panel,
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
}

pub struct Core {
    pub text: String,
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

pub fn battle(table: &Table) -> Result<Battle> {
    let (mine, theirs): (Table, Table) = (table.get("mine")?, table.get("theirs")?);
    let bottom: Table = table.get("panel")?;
    Ok(Battle {
        mine: combatant(&mine)?,
        theirs: combatant(&theirs)?,
        message: table.get("message")?,
        speaker: table.get("speaker")?,
        panel: panel(&bottom)?,
    })
}
