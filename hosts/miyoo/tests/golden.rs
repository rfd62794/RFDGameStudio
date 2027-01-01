//! Pixel goldens: the PC headless run of each `scenario.txt` must give exactly
//! the committed frames beside it. `UPDATE_GOLDEN=1` rewrites them.
//! `tests/golden` is Chimera Wilds; `tests/golden_scrapyard` is Chimera
//! Scrapyard's battle screen.

use std::collections::BTreeSet;
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::process::Command;

struct Image {
    width: u32,
    height: u32,
    rgb: Vec<u8>,
}

fn host() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

/// A scenario and its frames, and the game it runs.
struct Scenario {
    dir: PathBuf,
    game: &'static str,
    root: PathBuf,
}

fn wilds() -> Scenario {
    Scenario {
        dir: host().join("tests/golden"),
        game: "chimera_wilds",
        root: host().join("../.."),
    }
}

fn scrapyard() -> Scenario {
    Scenario {
        dir: host().join("tests/golden_scrapyard"),
        game: "chimera_scrapyard",
        root: host().join("../.."),
    }
}

fn gallery() -> Scenario {
    Scenario {
        dir: host().join("tests/golden_gallery"),
        game: "chimera_scrapyard",
        root: host().join("../.."),
    }
}

fn beats() -> Scenario {
    Scenario {
        dir: host().join("tests/golden_beats"),
        game: "chimera_scrapyard",
        root: host().join("../.."),
    }
}

/// A new, empty folder under `target/tmp`.
fn scratch(name: &str) -> PathBuf {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join(name);
    if dir.exists() {
        fs::remove_dir_all(&dir).expect("old scratch folder removed");
    }
    fs::create_dir_all(&dir).expect("scratch folder");
    dir
}

/// The saves a scenario starts from: for Scrapyard a fresh copy of the run the
/// build before the story left at the ladder list, which Continue takes up.
fn saves(scenario: &Scenario, frames: &Path) -> Option<PathBuf> {
    if scenario.game != "chimera_scrapyard" {
        return None;
    }
    let dir = frames.with_extension("saves");
    if dir.exists() {
        fs::remove_dir_all(&dir).expect("old saves removed");
    }
    fs::create_dir_all(dir.join(scenario.game)).expect("saves folder");
    let from = host().join(format!("tests/saved_runs/seed-{}", scenario_seed(scenario))).join(scenario.game);
    for name in ["run.save", "record.save"] {
        fs::copy(from.join(name), dir.join(scenario.game).join(name)).expect(name);
    }
    Some(dir)
}

/// The seed `scenario.txt` fixes, so the test follows the file and cannot drift.
fn scenario_seed(scenario: &Scenario) -> String {
    let text = fs::read_to_string(scenario.dir.join("scenario.txt")).expect("scenario file");
    text.lines()
        .find_map(|line| line.trim().strip_prefix("seed "))
        .expect("the scenario names a seed")
        .trim()
        .to_string()
}

fn render(scenario: &Scenario, frames: &Path) -> String {
    let mut command = Command::new(env!("CARGO_BIN_EXE_miyoo-host"));
    if let Some(saves) = saves(scenario, frames) {
        command.arg("--saves").arg(saves);
    }
    let out = command
        .arg("--headless")
        .arg("--root")
        .arg(&scenario.root)
        .args(["--game", scenario.game])
        .arg("--screens")
        .arg(host().join("screens"))
        .arg("--sprites")
        .arg(host().join("sprites"))
        .arg("--harness")
        .arg(scenario.dir.join("scenario.txt"))
        .arg("--frames")
        .arg(frames)
        .output()
        .expect("host starts");
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).expect("utf-8 output")
}

fn step_names(dir: &Path) -> BTreeSet<String> {
    fs::read_dir(dir)
        .expect("frame folder")
        .map(|entry| {
            entry
                .expect("entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        // `step-NN.png` are the settled screens, `anim-NN-K.png` the reveal steps before one.
        .filter(|name| {
            (name.starts_with("step-") || name.starts_with("anim-")) && name.ends_with(".png")
        })
        .collect()
}

fn decode(path: &Path) -> Image {
    let file = File::open(path).expect("png opens");
    let mut reader = png::Decoder::new(file).read_info().expect("png header");
    let mut rgb = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut rgb).expect("png data");
    assert_eq!(
        (info.color_type, info.bit_depth),
        (png::ColorType::Rgb, png::BitDepth::Eight),
        "{} is not 8-bit RGB",
        path.display()
    );
    rgb.truncate(info.buffer_size());
    Image {
        width: info.width,
        height: info.height,
        rgb,
    }
}

fn encode(path: &Path, image: &Image) {
    let file = File::create(path).expect("png created");
    let mut encoder = png::Encoder::new(file, image.width, image.height);
    encoder.set_color(png::ColorType::Rgb);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header().expect("png header");
    writer.write_image_data(&image.rgb).expect("png data");
}

/// Changed pixels in magenta over a dimmed copy of the expected frame, and how many there are.
fn difference(expected: &Image, actual: &Image) -> (usize, Image) {
    let mut changed = 0;
    let mut rgb = Vec::with_capacity(expected.rgb.len());
    for (e, a) in expected.rgb.chunks_exact(3).zip(actual.rgb.chunks_exact(3)) {
        if e == a {
            rgb.extend(e.iter().map(|c| c / 4));
        } else {
            changed += 1;
            rgb.extend([255, 0, 255]);
        }
    }
    let image = Image {
        width: expected.width,
        height: expected.height,
        rgb,
    };
    (changed, image)
}

/// One line per problem; a diff image is written to `diffs` for each changed frame.
fn compare(golden: &Path, actual: &Path, diffs: &Path) -> Vec<String> {
    let (expected, got) = (step_names(golden), step_names(actual));
    let mut problems = Vec::new();
    if expected.is_empty() {
        problems.push("there are no golden frames".to_string());
    }
    for name in expected.difference(&got) {
        problems.push(format!("{name}: not rendered"));
    }
    for name in got.difference(&expected) {
        problems.push(format!("{name}: has no golden"));
    }
    for name in expected.intersection(&got) {
        let (want, have) = (decode(&golden.join(name)), decode(&actual.join(name)));
        if (want.width, want.height) != (have.width, have.height) {
            problems.push(format!("{name}: size {}x{}", have.width, have.height));
            continue;
        }
        let (changed, image) = difference(&want, &have);
        if changed > 0 {
            let path = diffs.join(name);
            encode(&path, &image);
            problems.push(format!(
                "{name}: {changed} pixels differ, see {}",
                path.display()
            ));
        }
    }
    problems
}

fn copy_steps(from: &Path, to: &Path) {
    for name in step_names(from) {
        fs::copy(from.join(&name), to.join(&name)).expect("frame copied");
    }
}

/// Renders the scenario and compares it with its goldens, or rewrites them.
fn check(scenario: &Scenario, name: &str) {
    let actual = scratch(&format!("{name}-actual"));
    let diffs = scratch(&format!("{name}-diff"));
    let log = render(scenario, &actual);
    let seed = format!("seed {}", scenario_seed(scenario));
    assert!(log.lines().any(|line| line.ends_with(&seed)), "{log}");
    assert!(log.contains("quit"), "the scenario ends by quitting: {log}");
    if std::env::var("UPDATE_GOLDEN").is_ok_and(|v| v == "1") {
        for frame in step_names(&scenario.dir) {
            fs::remove_file(scenario.dir.join(frame)).expect("old golden removed");
        }
        copy_steps(&actual, &scenario.dir);
    }
    let problems = compare(&scenario.dir, &actual, &diffs);
    assert!(problems.is_empty(), "{}", problems.join("\n"));
}

#[test]
fn frames_match_the_goldens() {
    check(&wilds(), "golden");
}

#[test]
fn battle_frames_match_the_goldens() {
    check(&scrapyard(), "golden-scrapyard");
}

#[test]
fn gallery_frames_match_the_goldens() {
    check(&gallery(), "golden-gallery");
}

#[test]
fn story_beat_frames_match_the_goldens() {
    check(&beats(), "golden-beats");
}

#[test]
fn one_changed_pixel_fails_and_writes_a_diff_image() {
    // The frames are rendered here, so this test does not race an update of the goldens.
    let (expected, changed) = (scratch("changed-expected"), scratch("changed-actual"));
    let diffs = scratch("changed-diff");
    render(&wilds(), &expected);
    copy_steps(&expected, &changed);
    let target = changed.join("step-00.png");
    let mut image = decode(&target);
    image.rgb[0] ^= 1;
    encode(&target, &image);

    let problems = compare(&expected, &changed, &diffs);

    assert_eq!(problems.len(), 1, "{problems:?}");
    assert!(
        problems[0].starts_with("step-00.png: 1 pixels differ"),
        "{problems:?}"
    );
    let diff = decode(&diffs.join("step-00.png"));
    assert_eq!(&diff.rgb[..3], &[255, 0, 255]);
}

#[test]
fn a_missing_and_an_extra_frame_fail() {
    let (expected, changed) = (scratch("count-expected"), scratch("count-actual"));
    let diffs = scratch("count-diff");
    render(&wilds(), &expected);
    copy_steps(&expected, &changed);
    fs::rename(changed.join("step-00.png"), changed.join("step-99.png")).expect("renamed");

    let problems = compare(&expected, &changed, &diffs);

    assert_eq!(
        problems,
        ["step-00.png: not rendered", "step-99.png: has no golden"]
    );
}
