//! Chimera Scrapyard on the built host, with the game's own rules: the buttons
//! move through the menus, a turn is told one event at a time, either side can be
//! inspected, and the scripted run in `golden_scrapyard` reaches the story's
//! first fixed fight.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicUsize, Ordering};

/// A fresh saves folder holding the run `tests/saved_runs/seed-N` keeps: one made by
/// the build before the story, waiting at the ladder list. Each call has its
/// own, as the host writes into it.
fn saved(seed: u32) -> PathBuf {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let number = NEXT.fetch_add(1, Ordering::Relaxed);
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR"))
        .join(format!("scrapyard-saves-{}-{number}", std::process::id()));
    let from = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join(format!("tests/saved_runs/seed-{seed}/chimera_scrapyard"));
    fs::create_dir_all(dir.join("chimera_scrapyard")).expect("saves folder");
    for name in ["run.save", "record.save"] {
        fs::copy(from.join(name), dir.join("chimera_scrapyard").join(name)).expect(name);
    }
    dir
}

/// Everything the host printed after `script`, with a run to continue.
fn output(seed: u32, script: &str) -> String {
    host_output(seed, script, Some(&saved(seed)))
}

/// Everything the host printed after `script`, with the saves folder, if any.
fn host_output(seed: u32, script: &str, saves: Option<&Path>) -> String {
    let host = Path::new(env!("CARGO_MANIFEST_DIR"));
    let mut command = Command::new(env!("CARGO_BIN_EXE_miyoo-host"));
    if let Some(saves) = saves {
        command.arg("--saves").arg(saves);
    }
    let out = command
        .arg("--headless")
        .arg("--root")
        .arg(host.join("../.."))
        .arg("--screens")
        .arg(host.join("screens"))
        .arg("--sprites")
        .arg(host.join("sprites"))
        .args(["--game", "chimera_scrapyard", "--seed", &seed.to_string(), "--script", script])
        .output()
        .expect("host starts");
    assert!(
        out.status.success(),
        "{script}: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).expect("utf-8 output")
}

/// PRESS START, Continue and the first ladder.
const TO_FIRST_LADDER: &str = "confirm,confirm,confirm";
/// The pages said as the first fight opens: the Handler's two waking pages and
/// the three of meeting Wobble.
const OPENING_PAGES: usize = 5;

/// The words of the last view after `script`, pressed in the first fight.
fn run(script: &str) -> Vec<String> {
    let opening = ",confirm".repeat(OPENING_PAGES);
    said(&format!("{TO_FIRST_LADDER}{opening},{script}"))
}

/// The words of the last view after `script`, pressed from the title.
fn said(script: &str) -> Vec<String> {
    output(7, script)
        .lines()
        .filter_map(|line| line.strip_prefix("view ").map(str::to_string))
        .collect()
}

fn has(view: &[String], line: &str) -> bool {
    view.iter().any(|l| l == line)
}

fn starts(view: &[String], start: &str) -> bool {
    view.iter().any(|l| l.starts_with(start))
}

/// How many scenes the screen says the story has.
fn scene_count() -> usize {
    let host = Path::new(env!("CARGO_MANIFEST_DIR"));
    let screen = fs::read_to_string(host.join("screens/chimera_scrapyard.lua")).expect("screen");
    let start = screen.find("SCENE_PICTURES = {").expect("scene pictures");
    let end = screen[start..].find("local STORY_STEPS").expect("scene pictures end") + start;
    screen[start..end].matches("{ pages =").count()
}

#[test]
fn the_game_starts_on_the_title_and_the_ladders_show_their_risk() {
    let fresh = |script: &str| -> Vec<String> {
        host_output(7, script, None)
            .lines()
            .filter_map(|line| line.strip_prefix("view ").map(str::to_string))
            .collect()
    };
    let title = fresh("");
    assert!(has(&title, "Chimera Scrapyard"), "{title:?}");
    assert!(has(&title, "PRESS START"), "{title:?}");
    let menu = fresh("confirm");
    assert!(has(&menu, "*New game") && has(&menu, "-Continue"), "{menu:?}");
    // The menu, Continue, then the ladders.
    let ladders = said("confirm,confirm");
    assert!(starts(&ladders, "Boss: you win "), "{ladders:?}");
    assert!(has(&ladders, "BOSS Junk Queen"), "{ladders:?}");
    // The headless run waits while the screen works the chances out.
    let rust = ladders.iter().find(|l| l.starts_with("*Rust Yard |")).expect("a ladder");
    assert!(rust.contains('%') && rust.contains("4 fights, "), "{rust}");
    assert!(output(7, "confirm").contains("frames 2 "));
}

#[test]
fn new_game_plays_the_story_into_the_first_fixed_fight() {
    // PRESS START, New game, then A through the opening and Clank's scene. The
    // host fails on a story picture it cannot show; the last press opens Clank.
    let pictures = fs::read_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("sprites"))
        .expect("sprites")
        .filter(|entry| {
            let name = entry.as_ref().expect("entry").file_name();
            name.to_string_lossy().starts_with("story_")
        })
        .count();
    assert_eq!(pictures, 34);
    assert_eq!(scene_count(), 9);
    let opened = host_output(7, &["confirm"; 10].join(","), None);
    for line in ["speaker Handler", "Break CHEST, then hit CORE.", "Clank", "Press A"] {
        assert!(opened.contains(line), "{line}: {opened}");
    }
    // START skips the opening scene without opening the fight yet.
    let skipped = host_output(7, "confirm,confirm,start", None);
    assert!(!skipped.contains("Clank"), "{skipped}");
    assert!(!skipped.contains("view PRESS START"), "{skipped}");
}

#[test]
fn a_fight_opens_on_the_menu_with_both_sides() {
    let view = run("");
    for line in ["YOU", "Wobble 1/4", "What will you do?", "*Fight", " Skill", " Look", " Quit"] {
        assert!(has(&view, line), "{line}: {view:?}");
    }
    assert_eq!(view.iter().filter(|l| l.starts_with("CORE ")).count(), 2);
    assert_eq!(view.iter().filter(|l| l.starts_with("HD ")).count(), 2);
}

#[test]
fn the_story_opens_and_the_opponent_says_hello_before_the_first_move() {
    // The menu, the first run's help, the first ladder, then the talk it opens
    // with: the words of the packaged talk file, not the screen's own.
    let start = said(TO_FIRST_LADDER);
    for line in ["Wobble 1/4", "Easy now. I have the remote.", "speaker Handler", "Press A"] {
        assert!(has(&start, line), "{line}: {start:?}");
    }
    let hello = said(&format!("{TO_FIRST_LADDER},confirm,confirm"));
    for line in ["BOO. I am the Scary One.", "...Have you seen a gold bolt?", "speaker Wobble"] {
        assert!(has(&hello, line), "{line}: {hello:?}");
    }
    assert!(!has(&hello, "My golden bolt is gone!"), "{hello:?}");
}

#[test]
fn fight_lists_moves_two_by_two_with_uses_and_source_part() {
    fn cells(view: &[String]) -> Vec<&str> {
        view.iter()
            .filter_map(|line| line.contains(" | ").then_some(line.as_str()))
            .collect()
    }

    // The rules queue gave every part an unlimited basic move ahead of its
    // signature. The starter wears six parts, so the list is twelve part moves
    // plus Ram. It opens on the page holding the best move, not necessarily the
    // first page; Rake is that move for the opening fight.
    let opened = run("confirm");
    assert!(starts(&opened, "Pick a move. B: back (5-8 of 13)"), "{opened:?}");
    assert_eq!(
        cells(&opened),
        [
            " Swat |  | Scrap Arm",
            "*Rake | 12/12 | Scrap Arm",
            " Swat |  | Pile Driver",
            " Piston Slam | 3/3 | Pile Driver",
        ],
        "{opened:?}"
    );

    // Up and down move a row (two cells) in the two-column grid; left and right
    // move one cell. Pressing past an edge stays put, so enough ups reach the
    // top row and one left reaches the first cell whether the best move started
    // in the left or right column. From cell 1, two downs a page land on cells
    // 5, 9 and 13.
    let top = format!("confirm{},focus_left", ",focus_up".repeat(7));
    let page = |presses: usize| run(&format!("{top}{}", ",focus_down".repeat(presses)));
    let first = page(0);
    assert!(starts(&first, "Pick a move. B: back (1-4 of 13)"), "{first:?}");
    assert_eq!(
        cells(&first),
        [
            "*Bonk |  | Cracked Skull",
            " Headbutt | 10/10 | Cracked Skull",
            " Bump |  | Ribcage Plating",
            " Shore Up | 2/2 | Ribcage Plating",
        ],
        "{first:?}"
    );
    let second = page(2);
    assert!(starts(&second, "Pick a move. B: back (5-8 of 13)"), "{second:?}");
    assert_eq!(
        cells(&second),
        [
            "*Swat |  | Scrap Arm",
            " Rake | 12/12 | Scrap Arm",
            " Swat |  | Pile Driver",
            " Piston Slam | 3/3 | Pile Driver",
        ],
        "{second:?}"
    );
    let third = page(4);
    assert!(starts(&third, "Pick a move. B: back (9-12 of 13)"), "{third:?}");
    assert_eq!(
        cells(&third),
        [
            "*Boot |  | Salvage Leg",
            " Kick | 12/12 | Salvage Leg",
            " Boot |  | Sprint Coil",
            " Dash | 8/8 | Sprint Coil",
        ],
        "{third:?}"
    );
    // Six downs reach Ram; the seventh presses past the end and stays there.
    let fourth = page(7);
    assert!(starts(&fourth, "Pick a move. B: back (13-13 of 13)"), "{fourth:?}");
    assert_eq!(cells(&fourth), ["*Ram |  | Core"], "{fourth:?}");
    assert!(has(&run("confirm,cancel"), "*Fight"));
}

#[test]
fn a_target_shows_its_odds_and_the_core_waits_to_be_exposed() {
    let view = run("confirm,confirm");
    assert!(view.iter().any(|l| l.contains(" > foe ")), "{view:?}");
    assert!(view.iter().any(|l| l.starts_with("Hit ") && l.contains("  CORE ")), "{view:?}");
    // The core is one of the seven targets: walk to it from wherever the aim is.
    let core = (0..7)
        .map(|steps| format!("confirm,confirm{}", ",focus_right".repeat(steps)))
        .find(|script| run(script).iter().any(|l| l.ends_with(" > foe CORE")))
        .expect("the core is a target");
    assert!(has(&run(&core), "CORE is shut. Break the CHEST!"));
    // Confirming it is refused, said once: nothing is attacked.
    let refused = run(&format!("{core},confirm"));
    assert!(has(&refused, "Pick another part."), "{refused:?}");
    let reasons = refused.iter().filter(|l| *l == "CORE is shut. Break the CHEST!");
    assert_eq!(reasons.count(), 1, "{refused:?}");
}

#[test]
fn a_turn_is_told_one_event_at_a_time() {
    let first = run("confirm,confirm,confirm");
    assert!(starts(&first, "Press A  (1 of "), "{first:?}");
    assert!(starts(&first, "clip "), "{first:?}");
    let second = run("confirm,confirm,confirm,confirm");
    assert!(starts(&second, "Press A  (2 of "), "{second:?}");
    // Enough confirmations return to the menu.
    let mut script = String::from("confirm,confirm,confirm");
    let back = (0..20)
        .find_map(|_| {
            script.push_str(",confirm");
            let view = run(&script);
            has(&view, "What will you do?").then_some(view)
        })
        .expect("the menu returns");
    assert!(has(&back, "*Fight"), "{back:?}");
}

#[test]
fn skills_have_their_own_list_that_skips_to_one_that_can_be_used() {
    let view = run("focus_right,confirm");
    assert!(has(&view, " Patch | 2/2 | Skill"), "{view:?}");
    assert!(has(&view, "*Overclock | 2/2 | Costs 6 CORE"), "{view:?}");
    // Patch has nothing to fix yet, and says so.
    let refused = run("focus_right,confirm,focus_left,confirm");
    assert!(has(&refused, "Nothing to fix yet."), "{refused:?}");
    // Overclock is aimed at the foe.
    let aimed = run("focus_right,confirm,confirm");
    assert!(aimed.iter().any(|l| l.starts_with("Overclock > foe ")), "{aimed:?}");
}

#[test]
fn inspect_shows_one_side_and_l_and_r_change_which() {
    let mine = run("focus_right,focus_right,confirm");
    assert_eq!(mine[0], "YOU", "{mine:?}");
    assert!(mine.iter().any(|l| l.ends_with(" 30/30")), "{mine:?}");
    assert_eq!(run("select")[0], "YOU");
    for script in ["select,tab_next", "select,tab_prev"] {
        assert_eq!(run(script)[0], "Wobble 1/4");
    }
    let closed = run("select,tab_next,select");
    assert!(has(&closed, "What will you do?"), "{closed:?}");
}

#[test]
fn the_scripted_run_reaches_the_first_story_fight() {
    let scenario = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden_scrapyard/scenario.txt");
    let text = std::fs::read_to_string(scenario).expect("scenario file");
    let line = |key: &str| {
        text.lines()
            .find_map(|l| l.strip_prefix(key))
            .expect(key)
            .trim()
            .to_string()
    };
    let seed: u32 = line("seed ").parse().expect("seed");
    let script = line("script ");
    // Without the pause menu's way to Quit at its end.
    let played = script.trim_end_matches(",open_menu,focus_down,focus_down,confirm");
    assert_ne!(played, script, "the scenario ends by quitting");
    let said = output(seed, played);
    let view: Vec<String> = said
        .lines()
        .filter_map(|l| l.strip_prefix("view ").map(str::to_string))
        .collect();
    // The last look was at Clank in the story fight.
    assert!(starts(&view, "Clank"), "{view:?}");
}

#[test]
fn the_same_seed_and_buttons_give_the_same_fight() {
    let script = "confirm,confirm,confirm,confirm,confirm,confirm,confirm,confirm,confirm";
    assert_eq!(run(script), run(script));
}
