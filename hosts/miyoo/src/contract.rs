//! The four-file contract, mirroring `studio/loader.py`: engine primitives, then
//! declared systems, then the game's logic, all in one Lua state.

use std::error::Error;
use std::fs;
use std::path::Path;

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
    let game = root.join("games").join(game_id);
    let engine = root.join("engine");
    let lua = Lua::new();
    lua.load(format!("math.randomseed({seed})")).exec()?;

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
    for path in &sources {
        chunk.push_str(&read(path)?);
        chunk.push_str("\n\n");
    }
    lua.load(chunk).set_name(game_id).exec()?;

    let screen_path = screens.join(format!("{game_id}.lua"));
    let screen: Table = lua.load(read(&screen_path)?).set_name("screen").eval()?;
    let new: mlua::Function = screen.get("new")?;
    let state: Table = new.call((to_lua(&lua, &data)?, to_lua(&lua, &ui)?))?;

    Ok(Session { _lua: lua, screen, state })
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
        Ok(View {
            figure: drawn.as_ref().map(figure).transpose()?,
            battle: battle.as_ref().map(battle_view::battle).transpose()?,
            result: result.as_ref().map(outcome).transpose()?,
            title: t.get("title")?,
            status: t.get("status")?,
            footer: t.get("footer")?,
            notice: t.get("notice")?,
            actions: strings(&t, "actions")?,
            focus: t.get("focus")?,
        })
    }

    pub fn handle(&self, intent: &str) -> Result<()> {
        let f: mlua::Function = self.screen.get("handle")?;
        f.call::<()>((self.state.clone(), intent))?;
        Ok(())
    }
}
