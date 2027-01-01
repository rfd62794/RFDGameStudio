//! The Miyoo host's golden frames, drawn by the built PC host: the same scenario
//! must give the same pixels, so the PC shows what the device renderer draws.

use std::collections::BTreeSet;
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::process::Command;

fn repo() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// The names of the frames in a folder.
fn frames(dir: &Path) -> BTreeSet<String> {
    fs::read_dir(dir)
        .expect("frame folder")
        .map(|entry| entry.expect("entry").file_name().to_string_lossy().into_owned())
        .filter(|name| name.ends_with(".png"))
        .collect()
}

/// A picture's size and pixels.
fn picture(path: &Path) -> (u32, u32, Vec<u8>) {
    let file = File::open(path).expect("png opens");
    let mut reader = png::Decoder::new(file).read_info().expect("png header");
    let mut data = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut data).expect("png data");
    data.truncate(info.buffer_size());
    (info.width, info.height, data)
}

fn scenario_seed(goldens: &Path) -> String {
    let text = fs::read_to_string(goldens.join("scenario.txt")).expect("scenario file");
    text.lines()
        .find_map(|line| line.trim().strip_prefix("seed "))
        .expect("the scenario names a seed")
        .trim()
        .to_string()
}

fn saves(game: &str, goldens: &Path, frames: &Path) -> Option<PathBuf> {
    if game != "chimera_scrapyard" {
        return None;
    }
    let dir = frames.with_extension("saves");
    if dir.exists() {
        fs::remove_dir_all(&dir).expect("old saves removed");
    }
    fs::create_dir_all(dir.join(game)).expect("saves folder");
    let from = repo()
        .join("hosts/miyoo/tests")
        .join(format!("saved_runs/seed-{}", scenario_seed(goldens)))
        .join(game);
    for name in ["run.save", "record.save"] {
        fs::copy(from.join(name), dir.join(game).join(name)).expect(name);
    }
    Some(dir)
}

/// Runs `scenario` of the Miyoo host's tests on `game` and compares every frame.
fn check(game: &str, scenario: &str) {
    let goldens = repo().join("hosts/miyoo/tests").join(scenario);
    let actual = Path::new(env!("CARGO_TARGET_TMPDIR")).join(scenario);
    if actual.exists() {
        fs::remove_dir_all(&actual).expect("old frames removed");
    }
    let mut command = Command::new(env!("CARGO_BIN_EXE_pc-host"));
    if let Some(saves) = saves(game, &goldens, &actual) {
        command.arg("--saves").arg(saves);
    }
    let out = command
        .arg("--root")
        .arg(repo())
        .args(["--game", game, "--headless", "--harness"])
        .arg(goldens.join("scenario.txt"))
        .arg("--frames")
        .arg(&actual)
        .output()
        .expect("host starts");
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
    let log = String::from_utf8_lossy(&out.stdout);
    assert!(log.contains("quit"), "the scenario ends by quitting: {log}");
    let expected = frames(&goldens);
    assert!(!expected.is_empty(), "there are golden frames");
    assert_eq!(frames(&actual), expected);
    let changed: Vec<&String> = expected
        .iter()
        .filter(|name| picture(&actual.join(name)) != picture(&goldens.join(name)))
        .collect();
    assert!(changed.is_empty(), "pixels differ in {changed:?}, see {}", actual.display());
    println!("{scenario}: {} frames identical", expected.len());
}

#[test]
fn creature_frames_match_the_device_goldens() {
    check("chimera_wilds", "golden");
}

#[test]
fn battle_frames_match_the_device_goldens() {
    check("chimera_scrapyard", "golden_scrapyard");
}
