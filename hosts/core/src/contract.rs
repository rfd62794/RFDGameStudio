//! The four-file contract, mirroring `studio/loader.py`: engine primitives, then
//! declared systems, then the game's logic, all in one Lua state.

use std::collections::BTreeMap;
use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};

use mlua::{Lua, Table, Value};
use yaml_rust2::{Yaml, YamlLoader};

use crate::battle_view::{self, Battle};

pub type Result<T> = std::result::Result<T, Box<dyn Error>>;

/// Same order as `PRIMITIVE_LOAD_ORDER` in `studio/loader.py`.
const PRIMITIVES: [&str; 7] = [
    "action", "entity", "resolution", "consequence", "movement", "physics", "lifecycle",
];

pub struct Session {
    pub _lua: Lua,
    /// The screen table returned by `screens/<game>.lua`.
    pub screen: Table,
    /// The state that screen keeps between intents.
    pub state: Table,
    /// The rules' files in the order they were joined, each with the number of
    /// lines before it.
    rules: Vec<(String, usize)>,
}

fn read(path: &Path) -> Result<String> {
    fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()).into())
}

fn yaml_file(path: &Path) -> Result<Yaml> {
    let docs = YamlLoader::load_from_str(&read(path)?)
        .map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(docs.into_iter().next().unwrap_or(Yaml::Null))
}

fn to_lua(lua: &Lua, node: &Yaml) -> Result<Value> {
    Ok(match node {
        Yaml::Boolean(b) => Value::Boolean(*b),
        Yaml::Integer(i) => Value::Integer(*i),
        Yaml::Real(s) => Value::Number(s.parse::<f64>()?),
        Yaml::String(s) => Value::String(lua.create_string(s)?),
        Yaml::Array(items) => {
            let t = lua.create_table()?;
            for (i, item) in items.iter().enumerate() {
                t.set(i + 1, to_lua(lua, item)?)?;
            }
            Value::Table(t)
        }
        Yaml::Hash(map) => {
            let t = lua.create_table()?;
            for (k, v) in map {
                t.set(to_lua(lua, k)?, to_lua(lua, v)?)?;
            }
            Value::Table(t)
        }
        Yaml::Null => Value::Nil,
        other => return Err(format!("unsupported YAML node: {other:?}").into()),
    })
}

/// `root` holds `games/`, `engine/` and `screens/`.
pub fn load(root: &Path, screens: &Path, game_id: &str, seed: i64) -> Result<Session> {
    load_saved(root, screens, game_id, seed, None)
}

/// `load` with the texts of the saved files read at start: `saved` maps a
/// kind to the text of `<saves>/<game>/<kind>.save`, and the screen's `new`
/// gets it as its third argument.
pub fn load_saved(
    root: &Path,
    screens: &Path,
    game_id: &str,
    seed: i64,
    saved: Option<&BTreeMap<String, Vec<u8>>>,
) -> Result<Session> {
    let game = root.join("games").join(game_id);
    let engine = root.join("engine");
    let lua = Lua::new();
    // RNG Option 2: the framework's mulberry32 loads first and its default
    // instance takes the session seed, so the game's draws are the same on
    // every runtime. Game Lua never calls math.random or math.randomseed.
    let rng = engine.join("framework/rng.lua");
    lua.load(read(&rng)?)
        .set_name("=engine/framework/rng.lua")
        .exec()
        .map_err(|e| format!("engine/framework/rng.lua: {e}"))?;
    lua.load(format!("Framework.rng.seed_default({seed}); SEED = {seed}"))
        .exec()?;

    let data = yaml_file(&game.join("data.yaml"))?;
    for field in ["id", "name", "version", "studio"] {
        if data["game"][field].as_str().is_none() {
            return Err(format!("data.yaml: missing string field game.{field}").into());
        }
    }
    let ui = yaml_file(&game.join("ui.yaml"))?;
    let systems = yaml_file(&game.join("systems.yaml"))?;

    let mut sources = Vec::new();
    for name in PRIMITIVES {
        sources.push(engine.join("primitives").join(format!("{name}.lua")));
    }
    for item in systems["engine_systems"].as_vec().into_iter().flatten() {
        let name = item.as_str().ok_or("engine_systems entries must be strings")?;
        sources.push(engine.join("systems").join(format!("{name}.lua")));
    }
    match systems["lua_files"].as_vec() {
        Some(files) if !files.is_empty() => {
            for f in files {
                sources.push(game.join(f.as_str().ok_or("lua_files entries must be strings")?));
            }
        }
        _ => sources.push(game.join("logic.lua")),
    }
    let mut chunk = String::new();
    let mut rules = Vec::new();
    for path in &sources {
        let shown = path.strip_prefix(root).unwrap_or(path);
        rules.push((
            shown.to_string_lossy().replace('\\', "/"),
            chunk.matches('\n').count(),
        ));
        chunk.push_str(&read(path)?);
        chunk.push_str("\n\n");
    }
    lua.load(chunk)
        .set_name(format!("={RULES}"))
        .exec()
        .map_err(|e| locate(&rules, &e.to_string()))?;

    // A `save` folder in the game declares it saves: the framework's own JSON
    // and save envelope load first, then the game's saved-shape files in name
    // order, so the screen below them can read and write saved texts.
    let declared = game.join("save");
    if declared.is_dir() {
        let mut files = Vec::new();
        for path in [
            engine.join("framework/json.lua"),
            engine.join("framework/save.lua"),
        ] {
            if path.is_file() {
                files.push(path);
            }
        }
        let mut own: Vec<PathBuf> = fs::read_dir(&declared)?
            .map(|entry| entry.map(|e| e.path()))
            .collect::<std::io::Result<_>>()?;
        own.sort();
        files.extend(
            own.into_iter()
                .filter(|path| path.extension().is_some_and(|ext| ext == "lua")),
        );
        for path in files {
            let name = path
                .strip_prefix(root)
                .unwrap_or(&path)
                .to_string_lossy()
                .replace('\\', "/");
            lua.load(read(&path)?).set_name(format!("={name}")).exec()?;
        }
    }

    let screen_path = screens.join(format!("{game_id}.lua"));
    let screen: Table = lua
        .load(read(&screen_path)?)
        .set_name(format!("=screens/{game_id}.lua"))
        .eval()?;
    let new: mlua::Function = screen.get("new")?;
    let texts = lua.create_table()?;
    if let Some(saved) = saved {
        for (kind, text) in saved {
            texts.set(kind.as_str(), lua.create_string(text)?)?;
        }
    }
    let state: Table = new.call((to_lua(&lua, &data)?, to_lua(&lua, &ui)?, texts))?;

    Ok(Session {
        _lua: lua,
        screen,
        state,
        rules,
    })
}

/// The name Lua gives the joined rules in its messages.
const RULES: &str = "rules";
/// The deepest a state's tables may nest; a table that holds itself reaches it.
const DEEPEST: usize = 32;

/// `message` with each `rules:LINE` turned into the file and the line in it.
fn locate(rules: &[(String, usize)], message: &str) -> String {
    let prefix = format!("{RULES}:");
    let mut out = String::new();
    let mut rest = message;
    while let Some(at) = rest.find(&prefix) {
        let after = &rest[at + prefix.len()..];
        let digits: String = after.chars().take_while(char::is_ascii_digit).collect();
        let found = digits.parse::<usize>().ok().and_then(|line| {
            let (file, before) = rules.iter().rev().find(|(_, before)| *before < line)?;
            Some(format!("{file}:{}", line - before))
        });
        out.push_str(&rest[..at]);
        match found {
            Some(place) => {
                out.push_str(&place);
                rest = &after[digits.len()..];
            }
            None => {
                out.push_str(&prefix);
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

/// A copy of plain data in another Lua state.
fn carried(lua: &Lua, value: Value, depth: usize) -> Result<Value> {
    Ok(match value {
        Value::Nil => Value::Nil,
        Value::Boolean(b) => Value::Boolean(b),
        Value::Integer(i) => Value::Integer(i),
        Value::Number(n) => Value::Number(n),
        Value::String(s) => Value::String(lua.create_string(&*s.as_bytes())?),
        Value::Table(table) => {
            if depth >= DEEPEST {
                return Err("the state nests too deeply to carry over".into());
            }
            let copy = lua.create_table()?;
            for pair in table.pairs::<Value, Value>() {
                let (key, value) = pair?;
                copy.set(
                    carried(lua, key, depth + 1)?,
                    carried(lua, value, depth + 1)?,
                )?;
            }
            Value::Table(copy)
        }
        other => {
            return Err(format!("the state holds a {}, which cannot carry over", other.type_name()).into())
        }
    })
}

/// What the screen asks the host to draw. Plain text; no rendering knowledge.
pub struct View {
    pub title: String,
    /// Short standing facts, shown beside the title.
    pub status: String,
    pub footer: String,
    /// Shown where the figure goes when there is none.
    pub notice: Option<String>,
    pub result: Option<Outcome>,
    pub actions: Vec<String>,
    pub focus: usize,
    pub figure: Option<Figure>,
    /// Present for a screen of two creatures, which replaces the rest.
    pub battle: Option<Battle>,
    /// The screen has work it can do a piece at a time: it asks to be sent
    /// `tick` while no button is waiting.
    pub tick: bool,
    /// Holding A plays on: the host repeats `confirm` while it is down. Absent on
    /// any screen where a choice matters.
    pub hold: bool,
    /// The look the screen is drawn with: `pocket` for boxed text and a pixel
    /// cursor; absent or nil keeps the plain one. Any other name is an error.
    pub skin: Skin,
    /// The name of a picture folder under the sprites: `<sprites>/<name>/backdrop.png`
    /// covers the whole screen, and no title bar, footer or figure is drawn. A
    /// name with no picture is an error that names it.
    pub backdrop: Option<String>,
    /// A pocket box on the open left of a backdrop: one row per item, the red
    /// cursor on the focused row.
    pub menu: Option<Menu>,
    /// One line centred near the bottom, drawn with a dark outline so it reads
    /// over the picture.
    pub prompt: Option<String>,
    /// Whole figures drawn over the backdrop at half size, top-left at x, y.
    pub crowd: Vec<Crowd>,
    /// The START button is sent to the screen as the intent `start` and opens
    /// no menu.
    pub start: bool,
    /// The pause menu offers `Main menu`, which asks `Lose this game?` and then
    /// sends the screen the intent `home`.
    pub home: bool,
    /// The player chose to close the app: the host ends the run as it does for
    /// the pause menu's Quit. The screen never writes or clears a save for it.
    pub quit: bool,
    /// Saved texts by kind: the screen asks that `<saves>/<game>/<kind>.save`
    /// hold this text. A kind absent is left alone, so a screen can keep a
    /// newer save untouched.
    pub save: BTreeMap<String, Vec<u8>>,
    /// The kinds whose saved file proved damaged: the host sets each aside as
    /// `<kind>.save.bad` rather than throwing it away.
    pub bad: Vec<String>,
    /// Where the view goes on to more than it shows, for the whole view.
    pub more: More,
}

/// A menu box on a backdrop screen.
pub struct Menu {
    pub items: Vec<String>,
    /// The row the cursor is on, 1-based; 0 is no row.
    pub focus: usize,
    /// The rows that are drawn dim and cannot be chosen, 1-based.
    pub dim: Vec<usize>,
    /// Where the menu goes on to more rows than it shows.
    pub more: More,
}

/// Where a view or a panel goes on to more than it shows: each flag lights
/// the arrow on that edge while pressing that way reaches more, `page` and
/// `pages` the `n/m` count of a paged view. A view of one page or a list of
/// one row sets none.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct More {
    pub left: bool,
    pub right: bool,
    pub up: bool,
    pub down: bool,
    /// This page of `pages`; both absent on a view of one page.
    pub page: Option<usize>,
    pub pages: Option<usize>,
}

/// One figure of a backdrop's crowd, at half size.
pub struct Crowd {
    pub figure: Figure,
    pub x: usize,
    pub y: usize,
}

/// One line saying how the last turn went.
pub struct Outcome {
    pub text: String,
    pub verdict: Verdict,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Verdict {
    Win,
    Loss,
}

/// Which look a view is drawn in.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Skin {
    /// The flat bars and fills the host has always had.
    #[default]
    Plain,
    /// Edged boxes and a pixel cursor, like a pocket console's.
    Pocket,
}

/// A paper-doll figure: which part pictures, what each is called, in which pose.
/// `key` changes when it is a new figure, which the host reveals part by part;
/// without one there is no reveal.
pub struct Figure {
    pub parts: Vec<String>,
    /// The name of each part, in the order of `parts`.
    pub names: Vec<String>,
    pub pose: String,
    pub key: Option<i64>,
    /// Which drawing of each part: `front`, unless the screen asks for another.
    pub view: String,
    /// Turned left to right, so that it faces the other way.
    pub mirror: bool,
    /// The ids of the parts that are broken, which are greyed.
    pub broken: Vec<String>,
}

pub fn strings(table: &Table, key: &str) -> Result<Vec<String>> {
    let items: Table = table.get(key)?;
    Ok(items.sequence_values::<String>().collect::<mlua::Result<_>>()?)
}

pub fn figure(table: &Table) -> Result<Figure> {
    let broken = match table.get::<Option<Table>>("broken")? {
        Some(_) => strings(table, "broken")?,
        None => Vec::new(),
    };
    Ok(Figure {
        parts: strings(table, "parts")?,
        names: strings(table, "names")?,
        pose: table.get("pose")?,
        key: table.get("key")?,
        view: table.get::<Option<String>>("view")?.unwrap_or_else(|| "front".into()),
        mirror: table.get::<Option<bool>>("mirror")?.unwrap_or(false),
        broken,
    })
}

/// Where more of a view lies, as a screen's `can_left`/`can_right`/`can_up`/
/// `can_down`/`page`/`pages` fields set it. Fields absent mean none.
pub fn more(table: &Table) -> Result<More> {
    Ok(More {
        left: table.get::<Option<bool>>("can_left")?.unwrap_or(false),
        right: table.get::<Option<bool>>("can_right")?.unwrap_or(false),
        up: table.get::<Option<bool>>("can_up")?.unwrap_or(false),
        down: table.get::<Option<bool>>("can_down")?.unwrap_or(false),
        page: table.get("page")?,
        pages: table.get("pages")?,
    })
}

fn menu(table: &Table) -> Result<Menu> {
    let dim = match table.get::<Option<Table>>("dim")? {
        Some(dim) => dim
            .sequence_values::<usize>()
            .collect::<mlua::Result<_>>()?,
        None => Vec::new(),
    };
    Ok(Menu {
        items: strings(table, "items")?,
        focus: table.get::<Option<usize>>("focus")?.unwrap_or(0),
        dim,
        more: more(table)?,
    })
}

fn crowd(table: &Table) -> Result<Vec<Crowd>> {
    let mut crowd = Vec::new();
    for member in table.sequence_values::<Table>() {
        let member = member?;
        crowd.push(Crowd {
            figure: figure(&member.get::<Table>("figure")?)?,
            x: member.get("x")?,
            y: member.get("y")?,
        });
    }
    Ok(crowd)
}

fn outcome(table: &Table) -> Result<Outcome> {
    let verdict: String = table.get("verdict")?;
    Ok(Outcome {
        text: table.get("text")?,
        verdict: match verdict.as_str() {
            "win" => Verdict::Win,
            "loss" => Verdict::Loss,
            other => return Err(format!("unknown verdict {other}").into()),
        },
    })
}

impl Session {
    pub fn view(&self) -> Result<View> {
        let f: mlua::Function = self.screen.get("view")?;
        let t: Table = f.call(self.state.clone())?;
        let drawn = t.get::<Option<Table>>("figure")?;
        let result = t.get::<Option<Table>>("result")?;
        let battle = t.get::<Option<Table>>("battle")?;
        let menu_rows = t.get::<Option<Table>>("menu")?;
        let crowd_rows = t.get::<Option<Table>>("crowd")?;
        let skin = match t.get::<Option<String>>("skin")?.as_deref() {
            None => Skin::Plain,
            Some("pocket") => Skin::Pocket,
            Some(other) => return Err(format!("unknown skin {other}").into()),
        };
        let mut save = BTreeMap::new();
        if let Some(kinds) = t.get::<Option<Table>>("save")? {
            for pair in kinds.pairs::<String, mlua::LuaString>() {
                let (kind, text) = pair?;
                save.insert(kind, text.as_bytes().to_vec());
            }
        }
        let bad = match t.get::<Option<Table>>("bad")? {
            Some(bad) => bad
                .sequence_values::<String>()
                .collect::<mlua::Result<_>>()?,
            None => Vec::new(),
        };
        Ok(View {
            figure: drawn.as_ref().map(figure).transpose()?,
            battle: battle.as_ref().map(battle_view::battle).transpose()?,
            skin,
            result: result.as_ref().map(outcome).transpose()?,
            title: t.get("title")?,
            status: t.get("status")?,
            footer: t.get("footer")?,
            notice: t.get("notice")?,
            actions: strings(&t, "actions")?,
            focus: t.get("focus")?,
            tick: t.get::<Option<bool>>("tick")?.unwrap_or(false),
            hold: t.get::<Option<bool>>("hold")?.unwrap_or(false),
            backdrop: t.get("backdrop")?,
            menu: menu_rows.as_ref().map(menu).transpose()?,
            prompt: t.get("prompt")?,
            crowd: crowd_rows
                .as_ref()
                .map(crowd)
                .transpose()?
                .unwrap_or_default(),
            start: t.get::<Option<bool>>("start")?.unwrap_or(false),
            home: t.get::<Option<bool>>("home")?.unwrap_or(false),
            quit: t.get::<Option<bool>>("quit")?.unwrap_or(false),
            save,
            bad,
            more: more(&t)?,
        })
    }

    /// Names the file and line in a message about the rules.
    pub fn locate(&self, message: &str) -> String {
        locate(&self.rules, message)
    }

    /// Takes over the state of `old`, if both screens declare the same `version`
    /// and this one has `restore(state, old_state)`. True when it did.
    pub fn adopt(&self, old: &Session) -> Result<bool> {
        let version = |s: &Session| s.screen.get::<Option<i64>>("version");
        let mine = version(self)?;
        if mine.is_none() || mine != version(old)? {
            return Ok(false);
        }
        let Some(restore) = self.screen.get::<Option<mlua::Function>>("restore")? else {
            return Ok(false);
        };
        let state = carried(&self._lua, Value::Table(old.state.clone()), 0)?;
        restore.call::<()>((self.state.clone(), state))?;
        Ok(true)
    }

    pub fn handle(&self, intent: &str) -> Result<()> {
        let f: mlua::Function = self.screen.get("handle")?;
        f.call::<()>((self.state.clone(), intent))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::locate;

    #[test]
    fn a_line_of_the_joined_rules_is_named_by_its_own_file() {
        let rules = [("a.lua".to_string(), 0), ("b.lua".to_string(), 10)];
        assert_eq!(
            locate(&rules, "rules:3: x, from rules:12: y"),
            "a.lua:3: x, from b.lua:2: y"
        );
        assert_eq!(locate(&rules, "rules: none, rules:0: z"), "rules: none, rules:0: z");
    }
}
