//! The state feed: what is on the screen, as one JSON object, replaced on every
//! frame. Written only when the harness asks for it.
//!
//! ```text
//! {"frame":3,"screen":"game","focus":{"index":1,"label":"..."},"fields":{...}}
//! ```
//!
//! `screen` is `game`, `menu` or `exited`. The host knows nothing about the game:
//! `fields` is whatever the screen's optional `state` function returns.

use std::fs;
use std::path::{Path, PathBuf};

use mlua::Value;

use crate::contract::Result;

/// Where the feed goes when the harness file asks for it.
pub const DEFAULT_PATH: &str = "/tmp/rfd-state.json";
const MAX_DEPTH: u32 = 8;

fn quoted(text: &str) -> String {
    let mut out = String::from("\"");
    for c in text.chars() {
        match c {
            '"' | '\\' => {
                out.push('\\');
                out.push(c);
            }
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// A Lua value of plain data as JSON. Object keys are sorted.
pub fn to_json(value: &Value) -> Result<String> {
    encode(value, 0)
}

fn encode(value: &Value, depth: u32) -> Result<String> {
    Ok(match value {
        Value::Nil => "null".into(),
        Value::Boolean(b) => b.to_string(),
        Value::Integer(i) => i.to_string(),
        Value::Number(n) if n.is_finite() => n.to_string(),
        Value::Number(_) => "null".into(),
        Value::String(s) => quoted(&s.to_string_lossy()),
        Value::Table(table) => {
            if depth >= MAX_DEPTH {
                return Err("state is nested too deeply".into());
            }
            let mut pairs = Vec::new();
            for pair in table.pairs::<Value, Value>() {
                pairs.push(pair?);
            }
            let length = table.raw_len();
            if length > 0 && pairs.len() == length {
                let mut items = Vec::new();
                for i in 1..=length {
                    items.push(encode(&table.raw_get::<Value>(i)?, depth + 1)?);
                }
                format!("[{}]", items.join(","))
            } else {
                let mut members = Vec::new();
                for (key, item) in &pairs {
                    let key = match key {
                        Value::String(s) => s.to_string_lossy(),
                        Value::Integer(i) => i.to_string(),
                        other => return Err(format!("state key of type {}", other.type_name()).into()),
                    };
                    members.push(format!("{}:{}", quoted(&key), encode(item, depth + 1)?));
                }
                members.sort();
                format!("{{{}}}", members.join(","))
            }
        }
        other => return Err(format!("state value of type {}", other.type_name()).into()),
    })
}

pub struct Snapshot<'a> {
    pub frame: u32,
    pub screen: &'a str,
    /// The focused item, counted from 1, and its label.
    pub focus: Option<(usize, &'a str)>,
    /// JSON from the screen.
    pub fields: String,
}

impl Snapshot<'_> {
    pub fn json(&self) -> String {
        let focus = match self.focus {
            Some((index, label)) => {
                format!("{{\"index\":{index},\"label\":{}}}", quoted(label))
            }
            None => "null".into(),
        };
        format!(
            "{{\"frame\":{},\"screen\":{},\"focus\":{focus},\"fields\":{}}}\n",
            self.frame,
            quoted(self.screen),
            self.fields
        )
    }
}

pub struct Feed {
    path: PathBuf,
}

impl Feed {
    pub fn new(path: &Path) -> Feed {
        Feed { path: path.to_path_buf() }
    }

    /// Replaces the file in one step, so a reader never sees half of it.
    pub fn write(&self, snapshot: &Snapshot) -> std::io::Result<()> {
        let mut next = self.path.clone().into_os_string();
        next.push(".new");
        fs::write(&next, snapshot.json())?;
        fs::rename(&next, &self.path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mlua::Lua;

    fn json(source: &str) -> Result<String> {
        let lua = Lua::new();
        let value: Value = lua.load(source).eval()?;
        to_json(&value)
    }

    #[test]
    fn plain_lua_data_becomes_json_with_sorted_keys() {
        assert_eq!(
            json(r#"return { b = { 1, 2.5, true }, a = "x\"\n", c = {} }"#).unwrap(),
            r#"{"a":"x\"\u000a","b":[1,2.5,true],"c":{}}"#
        );
        assert_eq!(json("return nil").unwrap(), "null");
    }

    #[test]
    fn functions_and_cycles_are_refused() {
        assert!(json("return { f = print }").is_err());
        assert!(json("local t = {} t.self = t return t").is_err());
    }

    #[test]
    fn a_snapshot_names_the_focus() {
        let snapshot = Snapshot {
            frame: 2,
            screen: "menu",
            focus: Some((1, "Resume")),
            fields: "{}".into(),
        };
        assert_eq!(
            snapshot.json(),
            "{\"frame\":2,\"screen\":\"menu\",\"focus\":{\"index\":1,\"label\":\"Resume\"},\"fields\":{}}\n"
        );
    }
}
