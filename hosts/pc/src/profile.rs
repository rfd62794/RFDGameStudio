//! A device profile: the data file that says how a PC window stands in for one
//! device (see `profiles/`).

use std::collections::HashMap;
use std::fs;
use std::ops::RangeInclusive;
use std::path::{Path, PathBuf};

use host_core::contract::Result;
use host_core::intent::Intent;
use minifb::Key;
use yaml_rust2::{Yaml, YamlLoader};

use crate::keys;

/// The profile used when none is named.
pub const DEFAULT: &str = "miyoo-mini-plus";
/// Where named profiles live, from the repository root.
const FOLDER: &str = "hosts/pc/profiles";
pub const SCALES: RangeInclusive<usize> = 1..=8;
pub const DELAYS: RangeInclusive<u64> = 0..=1000;

#[derive(Debug)]
pub struct Profile {
    /// The device's name, for the window's title.
    pub name: String,
    pub scale: usize,
    pub frame_delay_ms: u64,
    /// From the repository root.
    pub screens: PathBuf,
    /// From the repository root.
    pub sprites: PathBuf,
    pub keys: HashMap<Key, Intent>,
}

/// The settings a profile file holds: all of them, and nothing else.
const SETTINGS: [&str; 6] = ["name", "scale", "frame_delay_ms", "screens", "sprites", "keys"];

/// The file `wanted` stands for: a path to a `.yaml` file as it is, anything else
/// the name of a profile in the repository at `root`.
pub fn path(root: &Path, wanted: &str) -> PathBuf {
    if wanted.ends_with(".yaml") {
        PathBuf::from(wanted)
    } else {
        root.join(FOLDER).join(format!("{wanted}.yaml"))
    }
}

fn text(doc: &Yaml, key: &str) -> Result<String> {
    doc[key]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| format!("{key} must be text").into())
}

fn number<T>(doc: &Yaml, key: &str, allowed: RangeInclusive<T>) -> Result<T>
where
    T: TryFrom<i64> + PartialOrd + std::fmt::Display,
{
    doc[key]
        .as_i64()
        .and_then(|n| T::try_from(n).ok())
        .filter(|n| allowed.contains(n))
        .ok_or_else(|| {
            format!(
                "{key} must be a whole number from {} to {}",
                allowed.start(),
                allowed.end()
            )
            .into()
        })
}

fn key_map(doc: &Yaml) -> Result<HashMap<Key, Intent>> {
    let entries = doc["keys"]
        .as_hash()
        .filter(|entries| !entries.is_empty())
        .ok_or("keys must map key names to intents")?;
    entries
        .iter()
        .map(|(key, intent)| {
            let name = key.as_str().ok_or("keys: each key name must be text")?;
            let key = keys::named(name).ok_or_else(|| format!("keys: unknown key {name}"))?;
            let intent = intent
                .as_str()
                .ok_or_else(|| format!("keys: {name} names no intent"))?;
            let intent = Intent::from_name(intent)
                .ok_or_else(|| format!("keys: unknown intent {intent}"))?;
            Ok((key, intent))
        })
        .collect()
}

fn parse(yaml: &str) -> Result<Profile> {
    let doc = YamlLoader::load_from_str(yaml)?
        .into_iter()
        .next()
        .ok_or("the profile is empty")?;
    let settings = doc.as_hash().ok_or("a profile is a list of settings")?;
    for key in settings.keys() {
        if !key.as_str().is_some_and(|key| SETTINGS.contains(&key)) {
            let key = key.as_str().unwrap_or("that is not text");
            return Err(format!("unknown setting {key}").into());
        }
    }
    Ok(Profile {
        name: text(&doc, "name")?,
        scale: number(&doc, "scale", SCALES)?,
        frame_delay_ms: number(&doc, "frame_delay_ms", DELAYS)?,
        screens: text(&doc, "screens")?.into(),
        sprites: text(&doc, "sprites")?.into(),
        keys: key_map(&doc)?,
    })
}

pub fn load(path: &Path) -> Result<Profile> {
    let named = |e: String| format!("{}: {e}", path.display());
    let yaml = fs::read_to_string(path).map_err(|e| named(e.to_string()))?;
    Ok(parse(&yaml).map_err(|e| named(e.to_string()))?)
}

#[cfg(test)]
mod tests {
    use super::*;

    const GOOD: &str = "name: Test\nscale: 3\nframe_delay_ms: 32\nscreens: a/screens\nsprites: a/sprites\nkeys:\n  Space: confirm\n  Up: focus_up\n";

    fn repo() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
    }

    #[test]
    fn every_setting_is_read() {
        let profile = parse(GOOD).expect("reads");
        assert_eq!(profile.name, "Test");
        assert_eq!((profile.scale, profile.frame_delay_ms), (3, 32));
        assert_eq!(profile.screens, PathBuf::from("a/screens"));
        assert_eq!(profile.sprites, PathBuf::from("a/sprites"));
        assert_eq!(
            profile.keys,
            HashMap::from([(Key::Space, Intent::Confirm), (Key::Up, Intent::FocusUp)])
        );
    }

    #[test]
    fn the_miyoo_profile_sends_what_the_device_buttons_send() {
        let profile = load(&path(&repo(), DEFAULT)).expect("loads");
        use Intent::*;
        let expected = HashMap::from([
            (Key::Up, FocusUp),
            (Key::Down, FocusDown),
            (Key::Left, FocusLeft),
            (Key::Right, FocusRight),
            (Key::Space, Confirm),
            (Key::LeftCtrl, Cancel),
            (Key::LeftShift, Select),
            (Key::RightCtrl, Select),
            (Key::E, TabPrev),
            (Key::T, TabNext),
            (Key::Enter, OpenMenu),
            (Key::Escape, OpenMenu),
        ]);
        assert_eq!(profile.keys, expected);
        assert_eq!((profile.scale, profile.frame_delay_ms), (2, 0));
        assert!(repo().join(&profile.screens).is_dir());
        assert!(repo().join(&profile.sprites).join("layout.json").is_file());
    }

    #[test]
    fn a_name_is_a_file_in_the_profile_folder_and_a_yaml_path_is_itself() {
        let root = Path::new("repo");
        assert_eq!(
            path(root, "other"),
            root.join("hosts/pc/profiles").join("other.yaml")
        );
        assert_eq!(path(root, "x/y.yaml"), PathBuf::from("x/y.yaml"));
    }

    #[test]
    fn a_mistake_is_refused_and_named() {
        for (old, new, said) in [
            ("scale: 3", "scale: 0", "scale"),
            ("scale: 3", "scale: 9", "scale"),
            ("scale: 3", "scale: big", "scale"),
            ("frame_delay_ms: 32", "frame_delay_ms: -1", "frame_delay_ms"),
            ("scale: 3\n", "", "scale"),
            ("screens: a/screens\n", "", "screens"),
            ("name: Test", "name: Test\nspeed: 2", "speed"),
            ("Space: confirm", "Spacebar: confirm", "Spacebar"),
            ("Space: confirm", "Space: jump", "jump"),
            ("keys:\n  Space: confirm\n  Up: focus_up\n", "keys: {}\n", "keys"),
        ] {
            let text = GOOD.replace(old, new);
            assert_ne!(text, GOOD, "{old}");
            let error = parse(&text).expect_err(new).to_string();
            assert!(error.contains(said), "{new}: {error}");
        }
    }

    #[test]
    fn a_missing_file_is_named() {
        let error = load(Path::new("no-such.yaml")).expect_err("no file").to_string();
        assert!(error.contains("no-such.yaml"), "{error}");
    }
}
