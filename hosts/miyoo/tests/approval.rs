//! The visual-check gate. `sprites/approved.json` lists every sprite file that has
//! been looked at, with the checksum it had then. Packaging fails for a file that
//! is not listed or has changed since. The list is written by whoever does the
//! check, never by the sprite build.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use yaml_rust2::YamlLoader;

fn sprite_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("sprites")
}

/// The approved checksum of each file, by file name.
fn approved(manifest: &str) -> BTreeMap<String, String> {
    // JSON is a subset of YAML.
    let doc = YamlLoader::load_from_str(manifest)
        .expect("approved.json parses")
        .remove(0);
    doc["sprites"]
        .as_hash()
        .expect("approved.json: no sprites map")
        .iter()
        .map(|(name, sum)| {
            let text = |node: &yaml_rust2::Yaml| node.as_str().expect("text").to_string();
            (text(name), text(sum))
        })
        .collect()
}

/// Everything that decides what the screen shows: the pictures and their layout.
/// A folder beside them holds the named pictures a view's backdrop names; its
/// files are listed as `<folder>/<name>.png`.
fn files(dir: &Path) -> BTreeMap<String, String> {
    let mut found = Vec::new();
    for entry in fs::read_dir(dir).expect("sprite folder") {
        let path = entry.expect("entry").path();
        if path.is_dir() {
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
        .map(|name| {
            let sum = Sha256::digest(fs::read(dir.join(name)).expect("sprite reads"));
            let sum = sum.iter().map(|byte| format!("{byte:02x}")).collect();
            (name.clone(), sum)
        })
        .collect()
}

/// One line for each reason the sprites may not be packaged.
fn problems(dir: &Path, manifest: &str) -> Vec<String> {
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
    // The published SHA-256 of "abc".
    let abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    let layout = &files(&dir)["layout.json"];
    let full = format!(
        r#"{{"sprites":{{"a.png":"{abc}","title/backdrop.png":"{abc}","layout.json":"{layout}"}}}}"#
    );
    assert!(problems(&dir, &full).is_empty());

    assert_eq!(
        problems(&dir, r#"{"sprites":{}}"#),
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
