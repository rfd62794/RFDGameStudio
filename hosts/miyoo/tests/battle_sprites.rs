//! The wide battle view art: every part in every stance at three sizes stays
//! inside its canvas, names the anchors the game needs, and the scene layers
//! leave the fighters clear.

use std::collections::BTreeSet;
use std::fs::{self, File};
use std::path::{Path, PathBuf};

use yaml_rust2::{Yaml, YamlLoader};

const SIZES: [&str; 3] = ["s65", "s75", "s100"];
const STANCES: [&str; 10] = [
    "guard", "jab", "cross", "kick", "ram", "duck", "hit", "struck", "down", "triumph",
];
const SCREEN: (i64, i64) = (640, 480);

fn battle() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("sprites/battle")
}

fn yaml(path: &Path) -> Yaml {
    let text = fs::read_to_string(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    YamlLoader::load_from_str(&text).expect("parses").remove(0)
}

fn pair(node: &Yaml) -> (i64, i64) {
    (
        node[0].as_i64().expect("x of a point"),
        node[1].as_i64().expect("y of a point"),
    )
}

/// A decoded layer: its place on its canvas and the pixels' alpha.
struct Picture {
    x: i64,
    y: i64,
    width: i64,
    height: i64,
    alpha: Vec<u8>,
}

impl Picture {
    fn read(folder: &Path, entry: &Yaml) -> Picture {
        let name = entry["file"].as_str().expect("file");
        let file = File::open(folder.join(name)).unwrap_or_else(|e| panic!("{name}: {e}"));
        let mut reader = png::Decoder::new(file).read_info().expect(name);
        let mut data = vec![0; reader.output_buffer_size()];
        let info = reader.next_frame(&mut data).expect(name);
        assert_eq!(info.color_type, png::ColorType::Rgba, "{name}");
        let alpha = data.chunks_exact(4).map(|p| p[3]).collect();
        Picture {
            x: entry["x"].as_i64().expect("x"),
            y: entry["y"].as_i64().expect("y"),
            width: i64::from(info.width),
            height: i64::from(info.height),
            alpha,
        }
    }

    /// The canvas points that are solid (alpha 128 or more).
    fn solid(&self) -> impl Iterator<Item = (i64, i64)> + '_ {
        self.alpha
            .iter()
            .enumerate()
            .filter(|(_, a)| **a >= 128)
            .map(|(i, _)| (self.x + i as i64 % self.width, self.y + i as i64 / self.width))
    }

    fn covers(&self, (px, py): (i64, i64), reach: i64) -> bool {
        self.solid()
            .any(|(x, y)| (x - px).abs() <= reach && (y - py).abs() <= reach)
    }
}

fn layers(size: &str) -> (Yaml, PathBuf) {
    let folder = battle().join(size);
    (yaml(&folder.join("layout.json")), folder)
}

/// Every layer of a size and stance, parts and shadow, with its name.
fn stance_layers(layout: &Yaml, stance: &str) -> Vec<(String, Yaml)> {
    let mut found = vec![(format!("shadow-{stance}"), layout["shadow"][stance].clone())];
    for (id, part) in layout["parts"].as_hash().expect("parts") {
        found.push((
            format!("{}-{stance}", id.as_str().expect("id")),
            part["views"]["front"][stance].clone(),
        ));
    }
    found
}

fn used() -> Yaml {
    yaml(&battle().join("used.json"))
}

#[test]
fn every_layer_is_inside_its_canvas_and_clear_of_the_edge() {
    for size in SIZES {
        let (layout, folder) = layers(size);
        let canvas = (
            layout["canvas"]["width"].as_i64().expect("width"),
            layout["canvas"]["height"].as_i64().expect("height"),
        );
        for stance in STANCES {
            for (name, entry) in stance_layers(&layout, stance) {
                let picture = Picture::read(&folder, &entry);
                let what = format!("{size} {name}");
                assert!(picture.alpha.iter().any(|a| *a > 0), "{what} is empty");
                assert!(
                    picture.x > 0 && picture.y > 0,
                    "{what} touches the canvas edge"
                );
                assert!(
                    picture.x + picture.width < canvas.0 && picture.y + picture.height < canvas.1,
                    "{what} touches the canvas edge"
                );
            }
        }
    }
}

#[test]
fn the_anchors_sit_on_their_layers() {
    for size in SIZES {
        let (layout, folder) = layers(size);
        let canvas = (
            layout["canvas"]["width"].as_i64().expect("width"),
            layout["canvas"]["height"].as_i64().expect("height"),
        );
        let origin = pair(&layout["origin"]);
        assert!(origin.0 < canvas.0 && origin.1 < canvas.1, "{size}");
        for (id, part) in layout["parts"].as_hash().expect("parts") {
            let id = id.as_str().expect("id");
            let slot = part["slot"].as_str().expect("slot");
            for stance in STANCES {
                let entry = &part["views"]["front"][stance];
                let picture = Picture::read(&folder, entry);
                let mut wanted = vec!["middle"];
                if slot.ends_with("arm") {
                    wanted.push("hand");
                }
                if slot.ends_with("leg") {
                    wanted.push("foot");
                }
                for name in wanted {
                    let point = pair(&entry["anchors"][name]);
                    let what = format!("{size} {id} {stance} {name}");
                    assert!(
                        (0..canvas.0).contains(&point.0) && (0..canvas.1).contains(&point.1),
                        "{what} is off the canvas"
                    );
                    // The middle of a part, the hand and the foot are on the
                    // part or just beside it.
                    let reach = if name == "middle" { 40 } else { 14 };
                    assert!(picture.covers(point, reach), "{what} is far from its layer");
                }
            }
        }
    }
}

#[test]
fn the_used_stances_stand_on_the_floor_point() {
    let used = used();
    for size in ["s65", "s75"] {
        let (layout, folder) = layers(size);
        let origin = pair(&layout["origin"]);
        for stance in used[size].as_vec().expect("stances") {
            let stance = stance.as_str().expect("stance");
            // Whatever the stance, a foot is near the floor line, except the kick,
            // which lifts one.
            let mut lowest = 0;
            for part in layout["parts"].as_hash().expect("parts").values() {
                if part["slot"].as_str().is_some_and(|slot| slot.ends_with("leg")) {
                    let picture = Picture::read(&folder, &part["views"]["front"][stance]);
                    lowest = lowest.max(picture.y + picture.height);
                }
            }
            assert!(
                (lowest - origin.1).abs() <= 14,
                "{size} {stance}: legs end at {lowest}, floor point {}",
                origin.1
            );
        }
    }
}

/// Screen pixels of a figure on a 640 x 480 screen, `origin` being the floor
/// point of the figure's canvas, optionally mirrored left to right.
fn placed(size: &str, stance: &str, at: (i64, i64), mirrored: bool) -> Vec<(String, BTreeSet<(i64, i64)>)> {
    let (layout, folder) = layers(size);
    let origin = pair(&layout["origin"]);
    let width = layout["canvas"]["width"].as_i64().expect("width");
    stance_layers(&layout, stance)
        .into_iter()
        .map(|(name, entry)| {
            let picture = Picture::read(&folder, &entry);
            let set = picture
                .solid()
                .map(|(x, y)| {
                    let x = if mirrored { width - 1 - x } else { x };
                    let ox = if mirrored { width - 1 - origin.0 } else { origin.0 };
                    (at.0 + x - ox, at.1 + y - origin.1)
                })
                .collect();
            (name, set)
        })
        .collect()
}

#[test]
fn the_foreground_figure_never_covers_a_fighter() {
    let scene = yaml(&battle().join("scene/layout.json"));
    let entry = &scene["layers"]["foreground-a"];
    let foreground = Picture::read(&battle().join("scene"), entry);
    let solid: BTreeSet<(i64, i64)> = foreground.solid().collect();
    assert!(
        solid.iter().filter(|(_, y)| *y > 388).count() >= 3_000,
        "the foreground figure is too small"
    );
    let used = used();
    for stance in used["s65"].as_vec().expect("stances") {
        let stance = stance.as_str().expect("stance");
        for (at, mirrored) in [((300, 362), false), ((480, 362), true)] {
            for (name, set) in placed("s65", stance, at, mirrored) {
                if name.starts_with("shadow") {
                    continue;
                }
                for (x, y) in &set {
                    assert!(
                        (52..=369).contains(y),
                        "{name} at {at:?}: a pixel at y {y} is outside 52..369"
                    );
                    assert!(
                        !solid.contains(&(*x, *y)),
                        "{name} at {at:?}: the foreground covers a fighter pixel at {x},{y}"
                    );
                }
            }
        }
    }
}

#[test]
fn the_card_figures_stay_on_the_screen() {
    for (at, mirrored) in [((98, 356), false), ((542, 356), true)] {
        for (name, set) in placed("s75", "guard", at, mirrored) {
            for (x, y) in set {
                assert!(
                    (0..SCREEN.0).contains(&x) && (0..SCREEN.1).contains(&y),
                    "{name} at {at:?}: a pixel at {x},{y} is off screen"
                );
            }
        }
    }
}

#[test]
fn the_scene_pictures_have_their_sizes() {
    let folder = battle().join("scene");
    let scene = yaml(&folder.join("layout.json"));
    for name in ["backdrop-wide", "backdrop-pit"] {
        let picture = Picture::read(&folder, &scene["layers"][name]);
        assert_eq!((picture.width, picture.height), SCREEN, "{name}");
        assert!(picture.alpha.iter().all(|a| *a == 255), "{name} is not opaque");
    }
    for name in ["burst-hit", "burst-glance"] {
        let picture = Picture::read(&folder, &scene["layers"][name]);
        assert!(picture.width <= 210 && picture.height <= 210, "{name}");
        assert!(picture.width * picture.height <= 45_000, "{name}");
        let origin = pair(&scene["layers"][name]["origin"]);
        assert!(origin.0 < picture.width && origin.1 < picture.height, "{name}");
    }
}
