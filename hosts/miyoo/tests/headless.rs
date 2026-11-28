//! Runs the built host on the PC against the unchanged game files in this repo.

use std::path::{Path, PathBuf};
use std::process::Command;

fn run(seed: &str, script: &str) -> String {
    let host = Path::new(env!("CARGO_MANIFEST_DIR"));
    let repo: PathBuf = host.join("../..");
    let out = Command::new(env!("CARGO_BIN_EXE_miyoo-host"))
        .arg("--headless")
        .arg("--root")
        .arg(&repo)
        .arg("--screens")
        .arg(host.join("screens"))
        .args(["--game", "chimera_wilds", "--seed", seed, "--script", script])
        .output()
        .expect("host starts");
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).expect("utf-8 output")
}

fn views(output: &str) -> Vec<&str> {
    output.lines().filter(|l| l.starts_with("view ")).collect()
}

#[test]
fn confirm_plays_one_encounter() {
    let out = run("42", "confirm");
    assert!(out.contains("Record 1W 0L") || out.contains("Record 0W 1L"), "{out}");
    assert!(out.contains("frames 2 "), "{out}");
}

#[test]
fn same_seed_and_intents_give_the_same_result() {
    let a = run("7", "confirm,confirm,confirm");
    let b = run("7", "confirm,confirm,confirm");
    assert_eq!(views(&a), views(&b));
}

#[test]
fn second_action_clears_the_record() {
    let out = run("42", "confirm,focus_down,confirm");
    assert!(out.contains("Record 0W 0L"), "{out}");
}

#[test]
fn menu_quits() {
    let out = run("42", "open_menu,focus_down,confirm,confirm");
    assert!(out.contains("quit"), "{out}");
    assert!(out.contains("Record 0W 0L"), "{out}");
}
