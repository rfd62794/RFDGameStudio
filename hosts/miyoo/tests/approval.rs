//! The visual-check gate. `sprites/approved.json` lists every legacy sprite
//! file that has been looked at, with the checksum it had then, and the digest
//! of each approved battle contact sheet's source file set. Packaging fails
//! for a file or sheet group that is not listed or has changed since. The list
//! is written by whoever does the check, never by the sprite build.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use yaml_rust2::{Yaml, YamlLoader};

fn sprite_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("sprites")
}

fn yaml(text: &str) -> Yaml {
    // JSON is a subset of YAML.
    YamlLoader::load_from_str(text).expect("json parses as yaml").remove(0)
}

fn map(doc: &Yaml, key: &str) -> BTreeMap<String, String> {
    let Some(hash) = doc[key].as_hash() else {
        return BTreeMap::new();
    };
    hash.iter()
        .map(|(name, sum)| {
            let text = |node: &yaml_rust2::Yaml| node.as_str().expect("text").to_string();
            (text(name), text(sum))
        })
        .collect()
}

/// The approved checksum of each legacy file, by file name.
fn approved(manifest: &str) -> BTreeMap<String, String> {
    map(&yaml(manifest), "sprites")
}

/// The approved digest of each battle sheet group.
fn approved_sheets(manifest: &str) -> BTreeMap<String, String> {
    map(&yaml(manifest), "sheets")
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// A file's SHA-256. A `.json` file is hashed with CRLF read as LF, so a
/// Windows checkout (autocrlf) and a Linux one approve the same bytes. Pictures
/// are hashed as they are.
fn sha256_file(path: &Path) -> String {
    let bytes = fs::read(path).expect("file reads");
    if path.extension().is_some_and(|e| e == "json") {
        let mut text = Vec::with_capacity(bytes.len());
        for (i, &byte) in bytes.iter().enumerate() {
            if !(byte == b'\r' && bytes.get(i + 1) == Some(&b'\n')) {
                text.push(byte);
            }
        }
        return hex(&Sha256::digest(text));
    }
    hex(&Sha256::digest(bytes))
}

/// Everything that decides what the legacy paper-doll screen shows: the
/// pictures and their layout. A folder beside them holds the named pictures a
/// view's backdrop names; its files are listed as `<folder>/<name>.png`.
/// `battle/` is gated by sheet digest instead.
fn files(dir: &Path) -> BTreeMap<String, String> {
    let mut found = Vec::new();
    for entry in fs::read_dir(dir).expect("sprite folder") {
        let path = entry.expect("entry").path();
        if path.is_dir() {
            if path.file_name().is_some_and(|name| name == "battle") {
                continue;
            }
            for entry in fs::read_dir(&path).expect("picture folder") {
                let file = entry.expect("entry").path();
                if file.extension().is_some_and(|e| e == "png") {
                    let folder = path.file_name().expect("folder name");
                    let name = file.file_name().expect("name");
                    found.push(format!(
                        "{}/{}",
                        folder.to_string_lossy(),
                        name.to_string_lossy()
                    ));
                }
            }
        } else if path.extension().is_some_and(|e| e == "png") || path.ends_with("layout.json") {
            found.push(path.file_name().expect("name").to_string_lossy().into_owned());
        }
    }
    found
        .iter()
        .map(|name| (name.clone(), sha256_file(&dir.join(name))))
        .collect()
}

fn yaml_file(path: &Path) -> Option<Yaml> {
    let text = fs::read_to_string(path).ok()?;
    Some(yaml(&text))
}

/// The source files a sheet group approves, relative to `sprites/` and sorted.
/// For a size they are `used.json`, the size layout, and every part and shadow
/// picture of the stances the game uses. For the scene they are `used.json`,
/// the scene layout and every scene picture.
fn group_paths(dir: &Path, group: &str) -> BTreeSet<String> {
    let battle = dir.join("battle");
    let mut paths = BTreeSet::from([
        "battle/used.json".to_string(),
        format!("battle/{group}/layout.json"),
    ]);
    let Some(used) = yaml_file(&battle.join("used.json")) else {
        return paths;
    };
    let Some(layout) = yaml_file(&battle.join(group).join("layout.json")) else {
        return paths;
    };
    if group == "scene" {
        if let Some(layers) = layout["layers"].as_hash() {
            for layer in layers.values() {
                if let Some(file) = layer["file"].as_str() {
                    paths.insert(format!("battle/scene/{file}"));
                }
            }
        }
        return paths;
    }
    let Some(stances) = used[group].as_vec() else {
        return paths;
    };
    for stance in stances {
        let stance = stance.as_str().expect("stance name");
        if let Some(file) = layout["shadow"][stance]["file"].as_str() {
            paths.insert(format!("battle/{group}/{file}"));
        }
        if let Some(parts) = layout["parts"].as_hash() {
            for part in parts.values() {
                if let Some(file) = part["views"]["front"][stance]["file"].as_str() {
                    paths.insert(format!("battle/{group}/{file}"));
                }
            }
        }
    }
    paths
}

/// The group digest: one `<path> <file SHA-256>` line per source file, sorted
/// by path, each ending in a newline.
fn group_digest(dir: &Path, paths: &BTreeSet<String>) -> String {
    let mut lines = String::new();
    for path in paths {
        lines.push_str(path);
        lines.push(' ');
        lines.push_str(&sha256_file(&dir.join(path)));
        lines.push('\n');
    }
    hex(&Sha256::digest(lines.as_bytes()))
}

/// One line for each reason the legacy sprites may not be packaged.
fn legacy_problems(dir: &Path, manifest: &str) -> Vec<String> {
    let (listed, found) = (approved(manifest), files(dir));
    let mut problems = Vec::new();
    for (name, sum) in &found {
        match listed.get(name) {
            None => problems.push(format!("{name}: not approved")),
            Some(approved) if approved != sum => {
                problems.push(format!("{name}: changed since it was approved"));
            }
            Some(_) => {}
        }
    }
    for name in listed.keys().filter(|name| !found.contains_key(*name)) {
        problems.push(format!("{name}: approved but not there"));
    }
    problems
}

/// One line for each reason a battle sheet group may not be packaged.
fn sheet_problems(dir: &Path, manifest: &str) -> Vec<String> {
    let listed = approved_sheets(manifest);
    let mut problems = Vec::new();
    for group in ["s55", "s75", "scene"] {
        let paths = group_paths(dir, group);
        let missing: Vec<String> = paths
            .iter()
            .filter(|path| !dir.join(path).exists())
            .cloned()
            .collect();
        if !missing.is_empty() {
            problems.push(format!("battle {group}: listed picture missing: {}", missing.join(", ")));
            continue;
        }
        match listed.get(group) {
            None => problems.push(format!("battle {group}: sheet not approved")),
            Some(approved) if approved != &group_digest(dir, &paths) => {
                problems.push(format!("battle {group}: sheet changed since it was approved"));
            }
            Some(_) => {}
        }
    }
    problems
}

/// One line for each reason the sprites may not be packaged.
fn problems(dir: &Path, manifest: &str) -> Vec<String> {
    let mut problems = legacy_problems(dir, manifest);
    if dir.join("battle").exists() {
        problems.extend(sheet_problems(dir, manifest));
    }
    problems
}

#[test]
#[ignore = "the packaging gate: scripts/build.ps1 -Package runs it"]
fn every_sprite_is_approved_as_it_is() {
    let dir = sprite_dir();
    let manifest = fs::read_to_string(dir.join("approved.json")).expect("approved.json");
    let problems = problems(&dir, &manifest);
    assert!(
        problems.is_empty(),
        "{} sprite files may not be packaged:\n{}",
        problems.len(),
        problems.join("\n")
    );
}

#[test]
fn the_committed_manifest_names_only_sprite_files_that_exist() {
    let dir = sprite_dir();
    let manifest = fs::read_to_string(dir.join("approved.json")).expect("approved.json");
    let found = files(&dir);
    for name in approved(&manifest).keys() {
        assert!(found.contains_key(name), "{name} is approved but not there");
    }
}

fn write_battle_fixture(dir: &Path) {
    fs::create_dir_all(dir.join("battle/s55")).expect("s55 folder");
    fs::create_dir_all(dir.join("battle/s75")).expect("s75 folder");
    fs::create_dir_all(dir.join("battle/scene")).expect("scene folder");
    fs::write(
        dir.join("battle/used.json"),
        br#"{"s55":["guard"],"s75":[],"s100":[]}"#,
    )
    .expect("used");
    fs::write(
        dir.join("battle/s55/layout.json"),
        br#"{"shadow":{"guard":{"file":"shadow-guard.png"}},"parts":{}}"#,
    )
    .expect("s55 layout");
    fs::write(dir.join("battle/s55/shadow-guard.png"), b"abc").expect("shadow");
    fs::write(dir.join("battle/s75/layout.json"), br#"{"shadow":{},"parts":{}}"#).expect("s75 layout");
    fs::write(dir.join("battle/scene/layout.json"), br#"{"layers":{}}"#).expect("scene layout");
}

fn approved_manifest(dir: &Path, legacy: &str) -> String {
    let sheets = ["s55", "s75", "scene"]
        .iter()
        .map(|group| {
            let paths = group_paths(dir, group);
            format!("\"{group}\":\"{}\"", group_digest(dir, &paths))
        })
        .collect::<Vec<_>>()
        .join(",");
    format!("{{\"sprites\":{{{legacy}}},\"sheets\":{{{sheets}}}}}")
}

#[test]
fn an_unapproved_a_changed_and_a_missing_sprite_are_each_refused() {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("approval");
    if dir.exists() {
        fs::remove_dir_all(&dir).expect("old folder removed");
    }
    fs::create_dir_all(dir.join("title")).expect("folder");
    fs::write(dir.join("a.png"), b"abc").expect("a");
    fs::write(dir.join("title/backdrop.png"), b"abc").expect("backdrop");
    fs::write(dir.join("layout.json"), b"{}").expect("layout");
    write_battle_fixture(&dir);
    // The published SHA-256 of "abc".
    let abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    let layout = &files(&dir)["layout.json"];
    let legacy = format!("\"a.png\":\"{abc}\",\"title/backdrop.png\":\"{abc}\",\"layout.json\":\"{layout}\"");
    let full = approved_manifest(&dir, &legacy);
    assert!(problems(&dir, &full).is_empty());

    let empty = approved_manifest(&dir, "");
    assert_eq!(
        problems(&dir, &empty),
        [
            "a.png: not approved",
            "layout.json: not approved",
            "title/backdrop.png: not approved"
        ]
    );

    fs::write(dir.join("a.png"), b"abd").expect("a changes");
    assert_eq!(problems(&dir, &full), ["a.png: changed since it was approved"]);

    fs::remove_file(dir.join("a.png")).expect("a goes");
    assert_eq!(problems(&dir, &full), ["a.png: approved but not there"]);
}

#[test]
fn an_unapproved_a_changed_and_a_missing_sheet_are_each_refused() {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("sheet-approval");
    if dir.exists() {
        fs::remove_dir_all(&dir).expect("old folder removed");
    }
    fs::create_dir_all(&dir).expect("folder");
    fs::write(dir.join("layout.json"), b"{}").expect("layout");
    write_battle_fixture(&dir);
    let layout = &files(&dir)["layout.json"];
    let approved = approved_manifest(&dir, &format!("\"layout.json\":\"{layout}\""));
    assert!(sheet_problems(&dir, &approved).is_empty());

    assert_eq!(
        sheet_problems(&dir, r#"{"sprites":{},"sheets":{}}"#),
        [
            "battle s55: sheet not approved",
            "battle s75: sheet not approved",
            "battle scene: sheet not approved"
        ]
    );

    fs::write(dir.join("battle/s55/shadow-guard.png"), b"abd").expect("sheet file changes");
    assert_eq!(
        sheet_problems(&dir, &approved),
        ["battle s55: sheet changed since it was approved"]
    );

    fs::remove_file(dir.join("battle/s55/shadow-guard.png")).expect("sheet file goes");
    assert_eq!(
        sheet_problems(&dir, &approved),
        ["battle s55: listed picture missing: battle/s55/shadow-guard.png"]
    );
}
