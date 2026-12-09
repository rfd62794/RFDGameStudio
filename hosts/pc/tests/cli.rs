//! The built PC host on this repository: which games it runs, what it refuses,
//! and the headless runs.

use std::path::{Path, PathBuf};
use std::process::{Command, Output};

fn repo() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn host(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_pc-host"))
        .arg("--root")
        .arg(repo())
        .args(args)
        .output()
        .expect("host starts")
}

fn said(args: &[&str]) -> String {
    let out = host(args);
    assert!(
        out.status.success(),
        "{args:?}: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).expect("utf-8 output")
}

fn refused(args: &[&str]) -> String {
    let out = host(args);
    assert!(!out.status.success(), "{args:?} was accepted");
    String::from_utf8_lossy(&out.stderr).into_owned()
}

fn listed() -> Vec<String> {
    said(&["--list"]).lines().map(str::to_string).collect()
}

#[test]
fn every_listed_game_runs() {
    let games = listed();
    assert!(!games.is_empty());
    for game in games {
        let out = said(&["--game", &game, "--headless", "--seed", "1", "--script", "confirm"]);
        assert!(out.contains(&format!("game {game} seed 1")), "{out}");
        assert!(out.contains("frames 2 "), "{out}");
    }
}

#[test]
fn a_run_needs_a_game_that_can_run() {
    let games = listed().join(", ");
    for args in [&["--headless"][..], &["--headless", "--game", "no_such_game"]] {
        let error = refused(args);
        assert!(error.contains(&games), "{error}");
    }
}

#[test]
fn the_bench_runs_with_and_without_headless() {
    let game = listed().remove(0);
    for extra in [&["--headless"][..], &[]] {
        let mut args = vec!["--game", game.as_str(), "--bench", "2"];
        args.extend(extra);
        let out = said(&args);
        assert_eq!(out.lines().filter(|l| l.starts_with("bench ")).count(), 20, "{out}");
    }
}

#[test]
fn the_profile_s_settings_can_be_overridden_and_are_checked() {
    let game = listed().remove(0);
    let base = ["--game", game.as_str(), "--headless"];
    let with = |extra: &[&'static str]| [&base[..], extra].concat();
    assert!(said(&with(&[])).contains("scale 2 frame_delay_ms 0"));
    let out = said(&with(&["--scale", "3", "--frame-delay-ms", "32"]));
    assert!(out.contains("scale 3 frame_delay_ms 32"), "{out}");
    assert!(refused(&with(&["--scale", "0"])).contains("--scale must be"));
    assert!(refused(&with(&["--profile", "no-such"])).contains("no-such.yaml"));
}
