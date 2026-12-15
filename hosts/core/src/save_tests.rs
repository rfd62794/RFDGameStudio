//! The saved texts' storage: `<saves>/<game>/<kind>.save` is read at start,
//! written only when its text changes, kept as `.bak` before the first write
//! of a session, and set aside as `.bad` when the screen marks it damaged.
//! Nothing about a failed read or write stops the game.

use std::fs;
use std::path::{Path, PathBuf};

use super::*;

fn host() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../miyoo")
}

/// A new, empty folder under the temp dir.
fn folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("rfd-saves-{name}-{}", std::process::id()));
    if dir.exists() {
        fs::remove_dir_all(&dir).expect("old folder removed");
    }
    fs::create_dir_all(&dir).expect("folder");
    dir
}

fn content(saves: &Path) -> Content {
    Content {
        root: host().join("../.."),
        screens: host().join("screens"),
        sprites: host().join("sprites"),
        game: "chimera_scrapyard".into(),
        seed: 2,
        saves: Some(saves.to_path_buf()),
    }
}

/// The files of one kind, as paths.
fn files(dir: &Path, kind: &str) -> (PathBuf, PathBuf, PathBuf) {
    (
        dir.join(format!("{kind}.save")),
        dir.join(format!("{kind}.save.bak")),
        dir.join(format!("{kind}.save.bad")),
    )
}

/// The help that leads into a fresh ladder run, as New game opened it before it
/// played the story, and through it onto the ladders. No button leads there now,
/// so the screen is put there.
fn play_ladders(host: &mut Host) {
    let help: mlua::Function = host
        .session
        ._lua
        .load("return function(s) s.mode, s.page, s.back, s.guided, s.note = 'howto', 1, 'new_run', true, nil end")
        .eval()
        .expect("helper parses");
    help.call::<()>(host.session.state.clone()).expect("helper runs");
    for _ in 0..3 {
        host.apply(Intent::Confirm).expect("help and on");
    }
    assert!(host.view().battle.is_some(), "a run is on the ladders");
}

/// From the title's first page onto the ladders of a fresh run.
fn start_a_run(host: &mut Host) {
    host.apply(Intent::Confirm).expect("page on");
    play_ladders(host);
}

#[test]
fn a_run_and_the_record_are_saved_and_continued_after_a_restart() {
    let saves = folder("save-continue");
    let dir = saves.join("chimera_scrapyard");
    let (run_save, _, _) = files(&dir, "run");
    let (record_save, _, _) = files(&dir, "record");
    let mut host = Host::start(content(&saves), false).expect("starts");
    // Before anything is played there is no run to continue.
    assert!(!run_save.exists());
    start_a_run(&mut host);
    let run_text = fs::read(&run_save).expect("run.save written");
    assert_eq!(run_text, host.view().save["run"], "the view's text is the file's");
    assert!(
        String::from_utf8_lossy(&run_text).starts_with("{\"check\":"),
        "a save is the checked envelope"
    );
    let record_text = fs::read(&record_save).expect("record.save written");
    assert!(record_text.starts_with(b"{\"check\":"));

    // A new start on the same folder offers Continue and takes the run up
    // where it stood.
    let mut again = Host::start(content(&saves), false).expect("restarts");
    again.apply(Intent::Confirm).expect("page on");
    let menu = again.view().menu.as_ref().expect("the title menu");
    assert_eq!(menu.focus, 2, "Continue is highlighted");
    assert!(!menu.dim.contains(&2), "Continue can be picked");
    again.apply(Intent::Confirm).expect("continue");
    assert!(again.view().battle.is_some(), "the run resumes");
}

#[test]
fn a_saved_run_asks_before_it_is_written_over() {
    let saves = folder("save-sure");
    let dir = saves.join("chimera_scrapyard");
    let (run_save, run_bak, _) = files(&dir, "run");
    let mut host = Host::start(content(&saves), false).expect("starts");
    start_a_run(&mut host);
    let first = fs::read(&run_save).expect("run.save written");

    // New game asks "Start over?": No returns to the menu with the save kept.
    // (Home lands on the menu page with Continue highlighted; up is New game.)
    host.apply(Intent::Home).expect("home");
    host.apply(Intent::FocusUp).expect("to New game");
    host.apply(Intent::Confirm).expect("pick New game");
    let menu = host.view().menu.as_ref().expect("the question's rows");
    assert_eq!(menu.items, ["No, go back", "Yes"]);
    assert_eq!(menu.focus, 1, "No is highlighted first");
    host.apply(Intent::Confirm).expect("No, go back");
    assert_eq!(
        fs::read(&run_save).expect("the save stays"),
        first,
        "No writes nothing"
    );

    // Yes starts the story's own run and writes it over the saved one; the old
    // text is kept once as .bak. Continue then resumes the story's page.
    host.apply(Intent::FocusUp).expect("to New game");
    host.apply(Intent::Confirm).expect("pick New game");
    host.apply(Intent::FocusRight).expect("to Yes");
    host.apply(Intent::Confirm).expect("Yes");
    assert_eq!(host.view().backdrop.as_deref(), Some("story_01"));
    let story = fs::read(&run_save).expect("the story save");
    assert_ne!(story, first, "the story writes its own run");
    assert_eq!(fs::read(&run_bak).expect("the old save kept"), first);
    host.apply(Intent::Confirm).expect("the next picture");
    assert_eq!(host.view().backdrop.as_deref(), Some("story_02"));
    host.apply(Intent::Home).expect("home");
    host.apply(Intent::Confirm).expect("continue");
    assert_eq!(host.view().backdrop.as_deref(), Some("story_02"));
    play_ladders(&mut host);
    let next = fs::read(&run_save).expect("the new save");
    assert_ne!(next, first, "the new run's text differs");
    assert_ne!(next, story, "the ladder run replaces the story's");
    assert_eq!(fs::read(&run_bak).expect("the old save kept"), first);
    assert!(
        !dir.join("run.save.tmp").exists(),
        "the partial write is renamed away"
    );
}

#[test]
fn a_damaged_save_is_set_aside_and_never_replaced_unasked() {
    let saves = folder("save-damaged");
    let dir = saves.join("chimera_scrapyard");
    fs::create_dir_all(&dir).expect("save folder");
    let (run_save, _, run_bad) = files(&dir, "run");
    fs::write(&run_save, "not a save").expect("damaged file");
    let mut host = Host::start(content(&saves), false).expect("starts");
    assert!(!run_save.exists() && run_bad.exists(), "set aside as .bad");
    assert_eq!(fs::read(&run_bad).unwrap(), b"not a save", "kept as it was");

    // It is said once on the menu page, and browsing writes no run save.
    host.apply(Intent::Confirm).expect("page on");
    assert_eq!(host.view().prompt.as_deref(), Some("Saved game is broken."));
    host.apply(Intent::FocusDown).expect("to Gallery");
    host.apply(Intent::Confirm).expect("gallery");
    host.apply(Intent::Cancel).expect("back");
    assert!(!run_save.exists(), "a damaged file is not replaced unasked");

    // Playing on writes a fresh run.save, and says the broken one is gone.
    play_ladders(&mut host);
    assert!(run_save.exists(), "a new run saves");
    host.apply(Intent::Home).expect("home");
    assert_eq!(
        host.view().prompt.as_deref(),
        Some("The broken save will be replaced.")
    );
}

#[test]
fn an_unreadable_save_is_said_and_set_aside_like_a_damaged_one() {
    let saves = folder("save-unreadable");
    let dir = saves.join("chimera_scrapyard");
    // A folder where run.save should be: a read of it fails, so the kind is
    // surfaced to the screen as an empty, damaged text.
    fs::create_dir_all(dir.join("run.save")).expect("a folder, not a file");
    let mut host = Host::start(content(&saves), false).expect("starts");
    host.apply(Intent::Confirm).expect("page on");
    assert_eq!(host.view().prompt.as_deref(), Some("Saved game is broken."));
    assert!(dir.join("run.save.bad").is_dir(), "set aside unread");
    assert!(!dir.join("run.save").exists(), "no longer in the way");
}

#[test]
fn a_newer_save_is_left_untouched() {
    let saves = folder("save-newer");
    let dir = saves.join("chimera_scrapyard");
    fs::create_dir_all(&dir).expect("save folder");
    // A save envelope whose version is one this build does not know, with a
    // checksum that is true of its payload, like the screen's own pack writes.
    let payload = b"{}";
    let (mut a, mut b) = (1u64, 0u64);
    for &byte in payload {
        a = (a + u64::from(byte)) % 65521;
        b = (b + a) % 65521;
    }
    let check = b * 65536 + a;
    let text = format!(
        "{{\"check\":{check},\"magic\":\"rfdsave\",\"payload\":\"{{}}\",\"version\":99}}"
    );
    let (run_save, _, _) = files(&dir, "run");
    fs::write(&run_save, &text).expect("newer file");
    let mut host = Host::start(content(&saves), false).expect("starts");
    host.apply(Intent::Confirm).expect("page on");
    let menu = host.view().menu.as_ref().expect("the title menu");
    assert!(menu.dim.contains(&2), "Continue stays dim");
    assert_eq!(
        host.view().prompt.as_deref(),
        Some("This save is from a newer game.")
    );
    play_ladders(&mut host);
    assert_eq!(
        fs::read(&run_save).unwrap(),
        text.as_bytes(),
        "a newer save is never replaced"
    );
}

#[test]
fn a_save_that_cannot_be_written_does_not_stop_the_game() {
    let saves = folder("save-blocked");
    // The game's save folder is a file, so nothing under it can be written.
    fs::write(saves.join("chimera_scrapyard"), "a file, not a folder").expect("blocker");
    let mut host = Host::start(content(&saves), false).expect("starts");
    start_a_run(&mut host);
    host.apply(Intent::Confirm).expect("on with the talk");
    host.apply(Intent::Home).expect("home still works");
    assert!(host.view().backdrop.is_some(), "back on the title");
}

#[test]
fn main_menu_keeps_a_saved_run_and_asks_nothing() {
    let saves = folder("save-pause");
    let mut host = Host::start(content(&saves), false).expect("starts");
    start_a_run(&mut host);
    host.apply(Intent::OpenMenu).expect("pause");
    host.apply(Intent::FocusDown).expect("to Main menu");
    host.apply(Intent::Confirm).expect("pick Main menu");
    // A saved run survives Main menu, so the question is skipped.
    assert!(
        host.view()
            .menu
            .as_ref()
            .is_some_and(|menu| menu.items.iter().any(|item| item == "Continue")),
        "straight to the title menu"
    );
}
