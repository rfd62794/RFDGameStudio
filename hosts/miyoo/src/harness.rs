//! The optional harness file: a fixed seed and an input script for repeatable runs.
//!
//! ```text
//! # comment
//! seed 42
//! script focus_down,confirm
//! state on
//! ```
//!
//! `state on` asks for the state feed (see `state.rs`).

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use crate::contract::Result;
use crate::intent::Intent;

#[derive(Debug, Default, PartialEq)]
pub struct Harness {
    pub seed: Option<i64>,
    pub script: Vec<Intent>,
    pub state: bool,
}

/// Comma-separated intent names.
pub fn parse_script(value: &str) -> Result<Vec<Intent>> {
    value
        .split(',')
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .map(|name| Intent::from_name(name).ok_or_else(|| format!("unknown intent {name}").into()))
        .collect()
}

fn parse(text: &str) -> Result<Harness> {
    let mut harness = Harness::default();
    for line in text.lines().map(str::trim) {
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        match line.split_once(' ') {
            Some(("seed", value)) => {
                let value = value.trim();
                harness.seed = Some(value.parse().map_err(|e| format!("seed {value}: {e}"))?);
            }
            Some(("script", value)) => harness.script = parse_script(value)?,
            Some(("state", "on")) => harness.state = true,
            Some(("state", "off")) => harness.state = false,
            _ => return Err(format!("unknown harness line: {line}").into()),
        }
    }
    Ok(harness)
}

/// `None` when there is no file, which is normal play.
pub fn load(path: &Path) -> Result<Option<Harness>> {
    let named = |e: String| format!("{}: {e}", path.display());
    match fs::read_to_string(path) {
        Ok(text) => Ok(Some(parse(&text).map_err(|e| named(e.to_string()))?)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(named(e.to_string()).into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_seed_and_script_with_comments_and_crlf() {
        let harness = parse("# note\r\nseed 7\r\n\r\nscript confirm, open_menu\r\n").unwrap();
        assert_eq!(harness.seed, Some(7));
        assert_eq!(harness.script, [Intent::Confirm, Intent::OpenMenu]);
        assert!(!harness.state);
        assert!(parse("state on").unwrap().state);
    }

    #[test]
    fn refuses_unknown_lines_intents_and_seeds() {
        for bad in ["speed 2", "seed", "seed x", "script a_button", "state maybe"] {
            assert!(parse(bad).is_err(), "{bad}");
        }
    }
}
