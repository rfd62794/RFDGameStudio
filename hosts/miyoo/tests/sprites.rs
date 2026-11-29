//! Every part the game can roll must resolve to a picture for every pose.

use std::collections::BTreeSet;
use std::fs::{self, File};
use std::path::{Path, PathBuf};

use yaml_rust2::{Yaml, YamlLoader};

fn host() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn yaml(path: &Path) -> Yaml {
    let text = fs::read_to_string(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    YamlLoader::load_from_str(&text).expect("parses").remove(0)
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

/// Checks that the layer's file is RGBA and lies inside the figure's canvas.
fn check_layer(entry: &Yaml, canvas: (i64, i64)) {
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
    assert!(x >= 0 && y >= 0, "{name}");
    assert!(x + i64::from(info.width) <= canvas.0, "{name}");
    assert!(y + i64::from(info.height) <= canvas.1, "{name}");
    assert!(
        data.chunks_exact(4).any(|p| p[3] > 0),
        "{name} is fully transparent"
    );
}

#[test]
fn every_part_id_resolves_to_a_sprite_for_every_pose() {
    let data = yaml(&host().join("../../games/chimera_wilds/data.yaml"));
    let layout = yaml(&host().join("sprites/layout.json"));
    let mapping = yaml(&host().join("sprites/mapping.json"));
    let canvas = (
        layout["canvas"]["width"].as_i64().expect("width"),
        layout["canvas"]["height"].as_i64().expect("height"),
    );
    let poses = keys(&mapping["poses"]);
    assert_eq!(
        poses,
        BTreeSet::from(["beaten", "idle", "triumph"].map(String::from))
    );

    let parts = data["parts"].as_vec().expect("parts");
    assert!(!parts.is_empty());
    for part in parts {
        let id = part["id"].as_str().expect("id");
        let entry = &layout["parts"][id];
        assert!(!entry.is_badvalue(), "{id} has no sprite");
        assert_eq!(entry["slot"].as_str(), part["slot"].as_str(), "{id}");
        assert_eq!(keys(&entry["poses"]), poses, "{id}");
        for pose in &poses {
            check_layer(&entry["poses"][pose.as_str()], canvas);
        }
        let how = mapping["parts"][id]["match"].as_str();
        assert!(
            matches!(how, Some("good" | "approximate" | "placeholder")),
            "{id} does not say how well its picture matches"
        );
    }
    for pose in &poses {
        check_layer(&layout["shadow"][pose.as_str()], canvas);
    }
    let slots = strings(&data["part_slots"]);
    assert_eq!(strings(&layout["draw_order"]), slots);
    assert_eq!(strings(&layout["reveal_order"]), slots);
}
