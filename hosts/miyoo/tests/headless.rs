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

/// The state feed after a run of `script` with seed 42.
fn state_after(name: &str, script: &str) -> String {
    let path = Path::new(env!("CARGO_TARGET_TMPDIR")).join(name);
    let _ = std::fs::remove_file(&path);
    let out = host(&[
        "--seed",
        "42",
        "--script",
        script,
        "--state",
        path.to_str().unwrap(),
    ]);
    assert!(out.status.success());
    std::fs::read_to_string(&path).expect("state file")
}

#[test]
fn the_state_feed_follows_the_screen() {
    assert_eq!(
        state_after("state-start.json", ""),
        "{\"frame\":1,\"screen\":\"game\",\"focus\":{\"index\":1,\"label\":\"Face the Wilds\"},\"fields\":{\"fought\":false,\"losses\":0,\"wins\":0}}\n"
    );
    let fought = state_after("state-fought.json", "confirm,confirm");
    assert!(fought.contains("\"frame\":3,"), "{fought}");
    assert!(fought.contains("\"fought\":true"), "{fought}");
    assert!(fought.contains("\"roll\":"), "{fought}");
    assert!(fought.contains("\"parts\":{\"chest\":"), "{fought}");
    let menu = state_after("state-menu.json", "open_menu,focus_down");
    assert!(
        menu.contains("\"screen\":\"menu\",\"focus\":{\"index\":2,\"label\":\"Quit\"}"),
        "{menu}"
    );
    let exited = state_after("state-exit.json", "open_menu,focus_down,confirm");
    assert!(
        exited.starts_with("{\"frame\":3,\"screen\":\"exited\",\"focus\":null,"),
        "{exited}"
    );
}

#[test]
fn the_harness_file_can_ask_for_the_state_feed() {
    let default = Path::new("/tmp/rfd-state.json");
    let _ = std::fs::remove_file(default);
    let quiet = harness_file("harness-quiet.txt", "seed 42\n");
    assert!(host(&["--harness", quiet.to_str().unwrap()]).status.success());
    assert!(!default.exists(), "no feed unless asked");
    let asking = harness_file("harness-state.txt", "seed 42\nstate on\n");
    assert!(host(&["--harness", asking.to_str().unwrap()]).status.success());
    let state = std::fs::read_to_string(default).expect("default state file");
    assert!(state.contains("\"screen\":\"game\""), "{state}");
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
