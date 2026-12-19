//! Runs the built host on the PC against the unchanged game files in this repo.

use std::path::{Path, PathBuf};
use std::process::{Command, Output};

fn host(extra: &[&str]) -> Output {
    let host = Path::new(env!("CARGO_MANIFEST_DIR"));
    let repo: PathBuf = host.join("../..");
    Command::new(env!("CARGO_BIN_EXE_miyoo-host"))
        .arg("--headless")
        .arg("--root")
        .arg(&repo)
        .arg("--screens")
        .arg(host.join("screens"))
        .arg("--sprites")
        .arg(host.join("sprites"))
        .args(["--game", "chimera_wilds"])
        .args(extra)
        .output()
        .expect("host starts")
}

fn run(seed: &str, script: &str) -> String {
    let out = host(&["--seed", seed, "--script", script]);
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
    assert!(out.contains("  1W 0L") || out.contains("  0W 1L"), "{out}");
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
    assert!(out.contains("  0W 0L"), "{out}");
}

#[test]
fn left_and_right_move_between_the_side_by_side_actions() {
    let out = run("42", "confirm,focus_right,confirm");
    assert!(out.contains("  0W 0L"), "{out}");
    let out = run("42", "confirm,focus_right,focus_left,confirm");
    assert!(out.contains("view Roll "), "{out}");
    assert!(!out.contains("  0W 0L"), "{out}");
}

#[test]
fn menu_quits() {
    let out = run("42", "open_menu,focus_down,confirm,confirm");
    assert!(out.contains("quit"), "{out}");
    assert!(out.contains("  0W 0L"), "{out}");
}

/// A new file under `target/tmp` holding `text`.
fn harness_file(name: &str, text: &str) -> PathBuf {
    let path = Path::new(env!("CARGO_TARGET_TMPDIR")).join(name);
    std::fs::write(&path, text).expect("harness file");
    path
}

#[test]
fn harness_file_supplies_seed_and_script() {
    let file = harness_file("harness-both.txt", "seed 7\nscript confirm,confirm\n");
    let from_file = host(&["--harness", file.to_str().unwrap()]);
    let from_flags = run("7", "confirm,confirm");
    assert!(from_file.status.success());
    let from_file = String::from_utf8(from_file.stdout).unwrap();
    assert!(from_file.contains("harness "), "{from_file}");
    assert!(from_file.contains("seed 7"), "{from_file}");
    assert_eq!(views(&from_file), views(&from_flags));
}

#[test]
fn flags_override_the_harness_file() {
    let file = harness_file("harness-override.txt", "seed 7\nscript confirm\n");
    let out = host(&["--harness", file.to_str().unwrap(), "--seed", "9", "--script", ""]);
    let out = String::from_utf8(out.stdout).unwrap();
    assert!(out.contains("seed 9"), "{out}");
    assert!(out.contains("frames 1 "), "{out}");
}

#[test]
fn a_missing_harness_file_is_normal_play() {
    let out = host(&["--harness", "no-such-harness.txt"]);
    assert!(out.status.success());
    let out = String::from_utf8(out.stdout).unwrap();
    assert!(!out.contains("harness"), "{out}");
}

#[test]
fn a_bad_harness_file_is_an_error() {
    let file = harness_file("harness-bad.txt", "script jump\n");
    let out = host(&["--harness", file.to_str().unwrap()]);
    assert!(!out.status.success());
    let error = String::from_utf8_lossy(&out.stderr);
    assert!(error.contains("unknown intent jump"), "{error}");
}

#[test]
fn frames_are_written_for_each_step_but_not_for_quitting() {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("headless-frames");
    if dir.exists() {
        std::fs::remove_dir_all(&dir).unwrap();
    }
    let out = host(&[
        "--script",
        "open_menu,focus_down,confirm",
        "--frames",
        dir.to_str().unwrap(),
    ]);
    assert!(out.status.success());
    let mut names: Vec<String> = std::fs::read_dir(&dir)
        .unwrap()
        .map(|e| e.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    assert_eq!(names, ["step-00.png", "step-01.png", "step-02.png"]);
    let first = std::fs::read(dir.join("step-00.png")).unwrap();
    assert_eq!(&first[..8], b"\x89PNG\r\n\x1a\n");
}

#[test]
fn a_new_chimera_is_revealed_part_by_part_once() {
    let out = run("42", "confirm,focus_down,focus_up,confirm,open_menu");
    let reveals: Vec<&str> = out.lines().filter(|l| l.starts_with("anim ")).collect();
    // One reveal of six parts for each of the two encounters, none for other input.
    assert_eq!(reveals.len(), 12, "{out}");
    assert!(reveals[0].starts_with("anim 2 1 "), "{reveals:?}");
    assert!(reveals[6].starts_with("anim 5 1 "), "{reveals:?}");
    assert!(out.contains("frames 6 "), "{out}");
}
