//! Backdrops are decoded when first shown and only a few are held, so a game
//! with many pictures does not fill the handheld's memory.

use std::fs::{self, File};
use std::path::{Path, PathBuf};

use super::*;

/// A new sprites folder under the temp dir with an empty layout and one 2x1
/// backdrop in a folder for each name.
fn folder(test: &str, names: &[&str]) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("rfd-backdrops-{test}-{}", std::process::id()));
    if dir.exists() {
        fs::remove_dir_all(&dir).expect("old folder removed");
    }
    fs::create_dir_all(&dir).expect("folder");
    let layout = concat!(
        r#"{"canvas":{"width":2,"height":1},"draw_order":[],"reveal_order":[],"#,
        r#""left_column":[],"shadow":{},"parts":{}}"#,
    );
    fs::write(dir.join("layout.json"), layout).expect("layout");
    for name in names {
        fs::create_dir_all(dir.join(name)).expect("picture folder");
        draw(&dir.join(name).join("backdrop.png"));
    }
    dir
}

fn draw(path: &Path) {
    let file = File::create(path).expect("png created");
    let mut encoder = png::Encoder::new(file, 2, 1);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header().expect("png header");
    writer.write_image_data(&[255; 8]).expect("png data");
}

fn held(sprites: &Sprites, names: &[&str]) -> Vec<bool> {
    names.iter().map(|name| sprites.backdrop(name).is_some()).collect()
}

#[test]
fn nothing_is_decoded_until_it_is_shown() {
    let dir = folder("lazy", &["a", "broken"]);
    fs::write(dir.join("broken/backdrop.png"), "not a picture").expect("broken");
    // A picture that cannot be read does not stop the start: it is not read yet.
    let mut sprites = Sprites::load(&dir).expect("loads");
    assert_eq!(held(&sprites, &["a", "broken"]), [false, false]);
    sprites.show("a").expect("shows");
    let shown = sprites.backdrop("a").map(|s| (s.width, s.rgba.len()));
    assert_eq!(shown, Some((2, 8)));
}

#[test]
fn only_the_last_few_shown_are_held() {
    let names = ["a", "b", "c", "d", "e", "f"];
    let mut sprites = Sprites::load(&folder("kept", &names)).expect("loads");
    for name in &names[..KEPT] {
        sprites.show(name).expect("shows");
    }
    // Shown again, `a` is now the newest, so `b` is the first to go.
    sprites.show("a").expect("shows");
    sprites.show("e").expect("shows");
    assert_eq!(held(&sprites, &names), [true, false, true, true, true, false]);
    sprites.show("f").expect("shows");
    assert_eq!(held(&sprites, &names), [true, false, false, true, true, true]);
    assert_eq!(sprites.backdrops.len(), KEPT);
    // One let go is read again when it is wanted.
    sprites.show("b").expect("shows again");
    assert!(sprites.backdrop("b").is_some());
}

#[test]
fn a_missing_or_unreadable_backdrop_is_an_error_naming_it() {
    let dir = folder("missing", &["a", "gone", "broken"]);
    fs::write(dir.join("broken/backdrop.png"), "not a picture").expect("broken");
    let mut sprites = Sprites::load(&dir).expect("loads");
    sprites.show("a").expect("shows");
    let mut said = |name: &str| sprites.show(name).expect_err("refused").to_string();
    assert!(said("never").contains("no backdrop \"never\""));
    fs::remove_file(dir.join("gone/backdrop.png")).expect("removed");
    assert!(said("gone").contains("gone"));
    assert!(said("broken").contains("broken"));
    // What was on the screen is still held.
    assert!(sprites.backdrop("a").is_some());
}
