//! Reloading, on a copy of the content in a folder of its own.

use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};

use super::*;
use crate::render::{FOCUS_BANNER, HEIGHT, WIDTH};

fn copy(from: &Path, to: &Path) {
    fs::create_dir_all(to).expect("folder");
    for entry in fs::read_dir(from).expect("source folder") {
        let path = entry.expect("entry").path();
        let target = to.join(path.file_name().expect("name"));
        if path.is_dir() {
            copy(&path, &target);
        } else {
            fs::copy(&path, &target).expect("file copied");
        }
    }
}

/// Content laid out as the packaged app has it, removed when dropped.
struct Folder {
    dir: PathBuf,
    touches: usize,
}

impl Folder {
    fn new() -> Folder {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let name = format!(
            "miyoo-reload-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        let dir = std::env::temp_dir().join(name);
        let _ = fs::remove_dir_all(&dir);
        // The screens and sprites the tests use are the Miyoo host's.
        let host = Path::new(env!("CARGO_MANIFEST_DIR")).join("../miyoo");
        for part in ["engine/primitives", "engine/systems", "games/chimera_wilds"] {
            copy(&host.join("../..").join(part), &dir.join(part));
        }
        for part in ["screens", "sprites"] {
            copy(&host.join(part), &dir.join(part));
        }
        Folder { dir, touches: 0 }
    }

    fn start(&self, dev: bool) -> Host {
        let content = Content {
            root: self.dir.clone(),
            screens: self.dir.join("screens"),
            sprites: self.dir.join("sprites"),
            game: "chimera_wilds".into(),
            seed: 2,
        };
        Host::start(content, dev).expect("starts")
    }

    /// Replaces `old` with `new` in a file, which must contain it.
    fn edit(&self, file: &str, old: &str, new: &str) {
        let path = self.dir.join(file);
        let text = fs::read_to_string(&path).expect("reads");
        assert!(text.contains(old), "{file} has no {old}");
        fs::write(path, text.replacen(old, new, 1)).expect("writes");
    }

    fn touch(&mut self) {
        self.touches += 1;
        fs::write(self.dir.join(MARKER), format!("{}", self.touches)).expect("marker");
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

const SCREEN: &str = "screens/chimera_wilds.lua";
const FOOTER: &str = "D-pad: move  A: confirm  START: menu";

/// A host in dev mode that has played one turn, and its record.
fn played(folder: &Folder) -> (Host, String) {
    let mut host = folder.start(true);
    host.apply(Intent::Confirm).expect("a turn");
    let record = host.view().status.clone();
    assert!(record.ends_with("1W 0L") || record.ends_with("0W 1L"), "{record}");
    (host, record)
}

#[test]
fn a_changed_screen_is_taken_up_when_the_marker_changes_and_the_state_stays() {
    let mut folder = Folder::new();
    let (mut host, record) = played(&folder);
    folder.edit(SCREEN, FOOTER, "reloaded");
    assert!(!host.poll(), "nothing asked for a reload");
    assert_eq!(host.view().footer, FOOTER);

    folder.touch();
    assert!(host.poll());
    assert_eq!(host.view().footer, "reloaded");
    assert_eq!(host.view().status, record);
    assert!(host.view().figure.is_some() && host.error().is_none());
    assert!(!host.poll(), "one change is one reload");
}

#[test]
fn changed_data_rules_and_layout_are_read_again() {
    let mut folder = Folder::new();
    let (mut host, record) = played(&folder);
    folder.edit("games/chimera_wilds/data.yaml", "power: 90", "power: 91");
    folder.edit(
        "games/chimera_wilds/ui.yaml",
        "title: \"Chimera Wilds\"",
        "title: \"Reloaded\"",
    );
    folder.touch();
    assert!(host.poll());
    assert_eq!(host.view().title, "Reloaded");
    assert_eq!(host.view().status, record.replace("PWR 90", "PWR 91"));
}

#[test]
fn a_broken_edit_is_refused_named_by_file_and_line_and_the_game_goes_on() {
    let mut folder = Folder::new();
    let (mut host, record) = played(&folder);
    folder.edit(SCREEN, "local screen = {}", "local screen = {} oops(");
    folder.touch();
    assert!(host.poll(), "the error needs drawing");
    let error = host.error().expect("an error").to_string();
    assert!(error.contains("screens/chimera_wilds.lua:"), "{error}");
    assert_eq!((host.view().status.clone(), host.view().footer.as_str()), (record, FOOTER));
    let mut canvas = Canvas::new();
    host.draw(&mut canvas, None);
    assert!(canvas.pixels.contains(&FOCUS_BANNER));
    // The last good version still plays, and the refusal stays in view.
    host.apply(Intent::Confirm).expect("a turn");
    assert!(host.error().is_some());

    folder.edit(SCREEN, "local screen = {} oops(", "local screen = {}");
    folder.touch();
    assert!(host.poll());
    assert_eq!(host.error(), None);
}

#[test]
fn an_error_in_the_rules_names_their_file_and_line_and_does_not_stop_the_app() {
    let mut folder = Folder::new();
    let (mut host, record) = played(&folder);
    folder.edit(
        "games/chimera_wilds/logic.lua",
        "local player_score = player_power + player_endurance + roll",
        "local player_score = nothing.here",
    );
    folder.touch();
    assert!(host.poll() && host.error().is_none(), "{:?}", host.error());
    assert!(host.apply(Intent::Confirm).expect("goes on"));
    let error = host.error().expect("an error");
    let line = fs::read_to_string(folder.dir.join("games/chimera_wilds/logic.lua"))
        .expect("rules")
        .lines()
        .position(|l| l.contains("nothing.here"))
        .expect("the line")
        + 1;
    assert!(
        error.contains(&format!("games/chimera_wilds/logic.lua:{line}:")),
        "{error}"
    );
    assert_eq!(host.view().status, record);
}

#[test]
fn a_new_state_version_starts_the_screen_again() {
    let mut folder = Folder::new();
    let (mut host, _) = played(&folder);
    folder.edit(SCREEN, "screen.version = 1", "screen.version = 2");
    folder.touch();
    assert!(host.poll() && host.error().is_none());
    assert!(host.view().status.ends_with("0W 0L"), "{}", host.view().status);
}

#[test]
fn a_state_the_new_screen_cannot_use_is_dropped() {
    let mut folder = Folder::new();
    let (mut host, _) = played(&folder);
    // The new screen reads a field the carried state does not have.
    folder.edit(
        SCREEN,
        "function screen.view(s)",
        "function screen.view(s)\n  assert(s.wins + s.losses == 0, 'old state')",
    );
    folder.touch();
    assert!(host.poll() && host.error().is_none(), "{:?}", host.error());
    assert!(host.view().status.ends_with("0W 0L"));
}

#[test]
fn bad_sprites_are_refused_and_the_old_ones_stay() {
    let mut folder = Folder::new();
    let (mut host, _) = played(&folder);
    fs::remove_file(folder.dir.join("sprites/head_iron-idle.png")).expect("removed");
    folder.touch();
    assert!(host.poll());
    assert!(host.error().expect("an error").contains("head_iron-idle.png"));
    let mut canvas = Canvas::new();
    host.draw(&mut canvas, None);
    assert_eq!(canvas.pixels.len(), WIDTH * HEIGHT);
}

#[test]
fn without_dev_the_marker_means_nothing_and_an_error_ends_the_run() {
    let mut folder = Folder::new();
    folder.edit(
        "games/chimera_wilds/logic.lua",
        "local player_score = player_power + player_endurance + roll",
        "local player_score = nothing.here",
    );
    let mut host = folder.start(false);
    folder.edit(SCREEN, FOOTER, "reloaded");
    folder.touch();
    assert!(!host.poll());
    assert_eq!(host.view().footer, FOOTER);
    assert!(host.apply(Intent::Confirm).is_err());
}

#[test]
fn a_marker_already_there_asks_for_nothing() {
    let mut folder = Folder::new();
    folder.touch();
    let mut host = folder.start(true);
    assert!(!host.poll());
}
