//! Chimera Scrapyard on the built host, against the STAND-IN rules: the buttons
//! move through the menus, a turn is told one event at a time, and either side
//! can be inspected.

use std::path::{Path, PathBuf};
use std::process::Command;

#[allow(dead_code)]
mod standin {
    include!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/fixtures/standin_root.rs"
    ));
}

/// The words of the last view after `script`.
fn run(name: &str, seed: u32, script: &str) -> Vec<String> {
    let host = Path::new(env!("CARGO_MANIFEST_DIR"));
    let root: PathBuf = standin::standin_root(&Path::new(env!("CARGO_TARGET_TMPDIR")).join(name));
    let out = Command::new(env!("CARGO_BIN_EXE_miyoo-host"))
        .arg("--headless")
        .arg("--root")
        .arg(&root)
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
    String::from_utf8(out.stdout)
        .expect("utf-8 output")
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

#[test]
fn a_fight_opens_on_the_menu_with_both_sides() {
    let view = run("menu", 7, "");
    for line in ["YOU", "RIVAL 1", "What will you do?", "*Fight", " Skill", " Inspect"] {
        assert!(has(&view, line), "{line}: {view:?}");
    }
    assert_eq!(view.iter().filter(|l| l.starts_with("CORE ")).count(), 2);
    assert_eq!(view.iter().filter(|l| l.starts_with("HD ")).count(), 2);
}

#[test]
fn fight_lists_moves_two_by_two_with_uses_and_source_part() {
    let view = run("moves", 7, "confirm");
    assert!(has(&view, "*Headbutt | 10/10 | Cracked Skull"), "{view:?}");
    assert!(has(&view, " Patch Plate | 2/2 | Ribcage Plating"), "{view:?}");
    assert!(has(&view, " Rake | 12/12 | Scrap Arm"), "{view:?}");
    assert!(has(&view, " Piston Slam | 3/3 | Pile Driver"), "{view:?}");
    assert!(starts(&view, "Choose a move. B: back (1-4 of 7)"), "{view:?}");
    // Down past the last row turns the page.
    let next = run("moves-next", 7, "confirm,focus_down,focus_down");
    assert!(starts(&next, "*Kick | "), "{next:?}");
    assert!(starts(&next, "Choose a move. B: back (5-7 of 7)"), "{next:?}");
    assert!(has(&run("moves-back", 7, "confirm,cancel"), "*Fight"));
}

#[test]
fn a_target_shows_its_odds_and_the_core_waits_to_be_exposed() {
    let view = run("target", 7, "confirm,confirm");
    assert!(has(&view, "Headbutt > foe HEAD"), "{view:?}");
    assert!(starts(&view, "HIT 85%  PART 10  CORE 2"), "{view:?}");
    let chest = run("target-chest", 7, "confirm,confirm,focus_right");
    assert!(has(&chest, "Headbutt > foe CHEST"), "{chest:?}");
    assert!(starts(&chest, "HIT 85%  PART 10  CORE 5"), "{chest:?}");
    let core = run("target-core", 7, "confirm,confirm,focus_left");
    assert!(has(&core, "Headbutt > foe CORE"), "{core:?}");
    assert!(has(&core, "The core is not exposed."), "{core:?}");
    // Confirming it is refused: nothing is attacked.
    let refused = run("target-refused", 7, "confirm,confirm,focus_left,confirm");
    assert!(has(&refused, "Headbutt > foe CORE"), "{refused:?}");
}

#[test]
fn a_turn_is_told_one_event_at_a_time() {
    let first = run("event-1", 7, "confirm,confirm,confirm");
    assert!(has(&first, "You: Headbutt!"), "{first:?}");
    assert!(has(&first, "clip attack_melee"), "{first:?}");
    assert!(starts(&first, "A: next  (1 of "), "{first:?}");
    let second = run("event-2", 7, "confirm,confirm,confirm,confirm");
    assert!(starts(&second, "A: next  (2 of "), "{second:?}");
    // Enough confirmations return to the menu.
    let mut script = String::from("confirm,confirm,confirm");
    let back = (0..20)
        .find_map(|n| {
            script.push_str(",confirm");
            let view = run(&format!("event-back-{n}"), 7, &script);
            has(&view, "What will you do?").then_some(view)
        })
        .expect("the menu returns");
    assert!(has(&back, "*Fight"), "{back:?}");
}

#[test]
fn skills_have_their_own_list() {
    let view = run("skills", 7, "focus_right,confirm");
    assert!(has(&view, "*Patch | 2/2 | Skill"), "{view:?}");
    assert!(has(&view, " Overclock | 2/2 | Skill"), "{view:?}");
    // Patch aims at your own parts, none damaged yet.
    let aimed = run("skills-aim", 7, "focus_right,confirm,confirm");
    assert!(has(&aimed, "Patch > your HEAD"), "{aimed:?}");
    assert!(has(&aimed, "Not damaged."), "{aimed:?}");
    // Overclock needs no target.
    let used = run("skills-use", 7, "focus_right,confirm,focus_right,confirm");
    assert!(has(&used, "You use Overclock."), "{used:?}");
}

#[test]
fn inspect_shows_one_side_and_l_and_r_change_which() {
    let mine = run("inspect", 7, "focus_left,confirm");
    assert_eq!(mine[0], "YOU", "{mine:?}");
    assert!(mine.iter().any(|l| l.ends_with(" 30/30")), "{mine:?}");
    assert_eq!(run("inspect-select", 7, "select")[0], "YOU");
    for (name, script) in [("inspect-r", "select,tab_next"), ("inspect-l", "select,tab_prev")] {
        assert_eq!(run(name, 7, script)[0], "RIVAL 1");
    }
    let closed = run("inspect-closed", 7, "select,tab_next,select");
    assert!(has(&closed, "What will you do?"), "{closed:?}");
}

#[test]
fn the_same_seed_and_buttons_give_the_same_fight() {
    let script = "confirm,confirm,confirm,confirm,confirm,confirm,confirm,confirm,confirm";
    assert_eq!(run("same-a", 11, script), run("same-b", 11, script));
}
