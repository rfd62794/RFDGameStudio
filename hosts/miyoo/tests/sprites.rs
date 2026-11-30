//! Every part the game can roll must resolve to a picture for every pose, with
//! the joints and provenance a sprite needs, standing on one floor and joined to
//! any torso.

use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File};
use std::path::{Path, PathBuf};

use yaml_rust2::{Yaml, YamlLoader};

const POSES: [&str; 3] = ["beaten", "idle", "triumph"];

fn host() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn yaml(path: &Path) -> Yaml {
    let text = fs::read_to_string(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    YamlLoader::load_from_str(&text).expect("parses").remove(0)
}

fn layout() -> Yaml {
    yaml(&host().join("sprites/layout.json"))
}

/// The parts of both games that use these sprites, as `(id, slot)`.
fn parts() -> BTreeSet<(String, String)> {
    let text = |node: &Yaml| node.as_str().expect("text").to_string();
    ["chimera_wilds", "chimera_scrapyard"]
        .iter()
        .flat_map(|game| {
            let data = yaml(&host().join(format!("../../games/{game}/data.yaml")));
            data["parts"]
                .as_vec()
                .expect("parts")
                .iter()
                .map(|part| (text(&part["id"]), text(&part["slot"])))
                .collect::<Vec<_>>()
        })
        .collect()
}

fn keys(node: &Yaml) -> BTreeSet<String> {
    node.as_hash()
        .expect("a map")
        .keys()
        .map(|k| k.as_str().expect("text key").to_string())
        .collect()
}

fn strings(node: &Yaml) -> BTreeSet<String> {
    node.as_vec()
        .expect("a list")
        .iter()
        .map(|v| v.as_str().expect("text").to_string())
        .collect()
}

fn pair(node: &Yaml) -> (i64, i64) {
    (
        node[0].as_i64().expect("x of a point"),
        node[1].as_i64().expect("y of a point"),
    )
}

/// The canvas pixels a layer covers solidly.
struct Layer {
    solid: BTreeSet<(i64, i64)>,
    /// Its rectangle: first column and row, and one past the last.
    left: i64,
    top: i64,
    right: i64,
    bottom: i64,
}

/// Reads a layer, checking that it is RGBA, lies inside the canvas, draws
/// something and records how it was made.
fn layer(entry: &Yaml, canvas: (i64, i64)) -> Layer {
    let name = entry["file"].as_str().expect("file");
    let file =
        File::open(host().join("sprites").join(name)).unwrap_or_else(|e| panic!("{name}: {e}"));
    let mut reader = png::Decoder::new(file).read_info().expect(name);
    let mut data = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut data).expect(name);
    assert_eq!(info.color_type, png::ColorType::Rgba, "{name}");
    let (x, y) = (
        entry["x"].as_i64().expect("x"),
        entry["y"].as_i64().expect("y"),
    );
    let (width, height) = (i64::from(info.width), i64::from(info.height));
    assert!(x >= 0 && y >= 0, "{name}");
    assert!(x + width <= canvas.0 && y + height <= canvas.1, "{name}");
    assert_eq!(entry["provenance"]["method"].as_str(), Some("code"), "{name}");
    assert_eq!(
        entry["provenance"]["ai_image_model"].as_bool(),
        Some(false),
        "{name}"
    );
    let solid: BTreeSet<(i64, i64)> = data
        .chunks_exact(4)
        .take((width * height) as usize)
        .enumerate()
        .filter(|(_, p)| p[3] > 200)
        .map(|(i, _)| (x + i as i64 % width, y + i as i64 / width))
        .collect();
    assert!(data.chunks_exact(4).any(|p| p[3] > 0), "{name} is empty");
    Layer {
        solid,
        left: x,
        top: y,
        right: x + width,
        bottom: y + height,
    }
}

fn canvas(layout: &Yaml) -> (i64, i64) {
    (
        layout["canvas"]["width"].as_i64().expect("width"),
        layout["canvas"]["height"].as_i64().expect("height"),
    )
}

/// The points every part of a slot must name.
fn wanted(slot: &str) -> &'static [&'static str] {
    match slot {
        "head" => &["label", "neck"],
        "chest" => &[
            "label",
            "neck",
            "shoulder_left",
            "shoulder_right",
            "hip_left",
            "hip_right",
        ],
        "left_arm" | "right_arm" => &["label", "shoulder", "elbow", "wrist", "hand"],
        "left_leg" | "right_leg" => &["label", "hip", "knee", "foot", "ground"],
        other => panic!("unknown slot {other}"),
    }
}

#[test]
fn every_part_id_resolves_to_a_sprite_for_every_pose() {
    let layout = layout();
    let canvas = canvas(&layout);
    assert_eq!(canvas, (256, 320), "the studio's hero size");
    let parts = parts();
    assert!(!parts.is_empty());
    for (id, slot) in &parts {
        let entry = &layout["parts"][id.as_str()];
        assert!(!entry.is_badvalue(), "{id} has no sprite");
        assert_eq!(entry["slot"].as_str(), Some(slot.as_str()), "{id}");
        assert!(keys(&entry["views"]).contains("front"), "{id}");
        assert_eq!(keys(&entry["views"]["front"]), POSES.map(String::from).into(), "{id}");
        for pose in POSES {
            let picture = &entry["views"]["front"][pose];
            layer(picture, canvas);
            for name in wanted(slot) {
                let (x, y) = pair(&picture["anchors"][*name]);
                assert!(
                    (0..canvas.0).contains(&x) && (0..canvas.1).contains(&y),
                    "{id} {pose} {name}"
                );
            }
            pair(&picture["pivot"]);
        }
    }
    for pose in POSES {
        layer(&layout["shadow"][pose], canvas);
    }
    let slots: BTreeSet<String> = parts.iter().map(|(_, slot)| slot.clone()).collect();
    assert_eq!(strings(&layout["draw_order"]), slots);
    assert_eq!(strings(&layout["reveal_order"]), slots);
}

#[test]
fn the_three_poses_look_different() {
    let layout = layout();
    for (id, _) in parts() {
        let at = |pose: &str| {
            let picture = &layout["parts"][id.as_str()]["views"]["front"][pose];
            let found = layer(picture, canvas(&layout));
            (found.top, found.solid)
        };
        let (idle, beaten) = (at("idle"), at("beaten"));
        let moved = idle.1.symmetric_difference(&beaten.1).count();
        assert!(moved * 2 > idle.1.len(), "{id}: beaten looks like standing");
        // Triumph keeps some parts where they stand, but never all of them.
        if id == "arm_pile" {
            assert!(at("triumph").0 + 60 < idle.0, "the right arm is raised");
        }
    }
}

#[test]
fn every_part_keeps_clear_of_the_canvas_edge_in_every_pose() {
    let layout = layout();
    let size = canvas(&layout);
    let margin = layout["margin"].as_i64().expect("margin");
    assert!(margin >= 8, "{margin}");
    let mut problems = Vec::new();
    for (id, _) in parts() {
        for pose in POSES {
            let found = layer(&layout["parts"][id.as_str()]["views"]["front"][pose], size);
            let clear = found.left.min(found.top)
                .min(size.0 - found.right)
                .min(size.1 - found.bottom);
            if clear < margin {
                problems.push(format!("{id} {pose}: {clear} pixels from the edge"));
            }
        }
    }
    assert!(problems.is_empty(), "{}", problems.join("\n"));
}

#[test]
fn every_foot_is_flat_on_one_ground_line() {
    let layout = layout();
    let ground = layout["ground"].as_i64().expect("ground");
    let mut bottoms = Vec::new();
    for (id, slot) in parts() {
        if !slot.ends_with("leg") {
            continue;
        }
        for pose in POSES {
            let picture = &layout["parts"][id.as_str()]["views"]["front"][pose];
            bottoms.push((layer(picture, canvas(&layout)).bottom, format!("{id} {pose}")));
        }
    }
    let lowest = bottoms.iter().map(|b| b.0).max().expect("legs");
    let highest = bottoms.iter().map(|b| b.0).min().expect("legs");
    // The foot and its heavy line end just below the ground; nothing hangs lower
    // and no foot floats.
    assert!(
        highest > ground && lowest <= ground + 6 && lowest - highest <= 2,
        "the ground is {ground}: {bottoms:?}"
    );
}

#[test]
fn every_head_stands_over_the_middle() {
    let layout = layout();
    let size = canvas(&layout);
    for (id, slot) in parts() {
        if slot == "head" {
            let found = layer(&layout["parts"][id.as_str()]["views"]["front"]["idle"], size);
            let off = found.left + found.right - size.0;
            assert!(off.abs() <= 4, "{id}: {off} half pixels off centre");
        }
    }
}

/// Whether the layer is solid at `point` or within two pixels of it.
fn covers(layer: &Layer, (x, y): (i64, i64)) -> bool {
    (-2..=2).any(|dx| (-2..=2).any(|dy| layer.solid.contains(&(x + dx, y + dy))))
}

#[test]
fn nothing_floats_whatever_the_parts() {
    let layout = layout();
    let size = canvas(&layout);
    for pose in POSES {
        let found: BTreeMap<String, (String, Layer, Yaml)> = parts()
            .into_iter()
            .map(|(id, slot)| {
                let picture = layout["parts"][id.as_str()]["views"]["front"][pose].clone();
                (id, (slot, layer(&picture, size), picture))
            })
            .collect();
        for (chest, (_, torso, joints)) in found.iter().filter(|(_, p)| p.0 == "chest") {
            for (id, (slot, part, picture)) in &found {
                let what = format!("{id} on {chest}, {pose}");
                if slot != "chest" {
                    // Enough of the two lies together to read as one body.
                    let shared = part.solid.intersection(&torso.solid).count();
                    assert!(shared >= 120, "{what}: only {shared} pixels join them");
                }
                if slot != "chest" && slot != "head" {
                    let (end, side) = if slot.ends_with("arm") {
                        ("shoulder", slot.trim_end_matches("_arm"))
                    } else {
                        ("hip", slot.trim_end_matches("_leg"))
                    };
                    let joint = pair(&picture["anchors"][end]);
                    assert_eq!(
                        joint,
                        pair(&joints["anchors"][format!("{end}_{side}").as_str()]),
                        "{what}: the joints are apart"
                    );
                    assert!(covers(part, joint), "{what}: the limb misses its joint");
                    assert!(covers(torso, joint), "{what}: the torso misses the joint");
                }
            }
        }
    }
}
