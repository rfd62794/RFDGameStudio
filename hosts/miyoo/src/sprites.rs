//! Paper-doll layers: pre-rendered RGBA pictures, one per part and pose, and
//! `layout.json` saying where each sits, in what order, and where the line from
//! a part's name ends. Presentation only: which parts and which pose to show is
//! the screen's choice.

use std::collections::HashMap;
use std::fs::{self, File};
use std::path::Path;

use yaml_rust2::{Yaml, YamlLoader};

use crate::contract::Result;

pub struct Sprite {
    /// Where the picture sits inside the figure's canvas.
    pub x: usize,
    pub y: usize,
    pub width: usize,
    /// Straight (not premultiplied) RGBA, row by row.
    pub rgba: Vec<u8>,
}

/// One part's picture in one pose, with what the layout needs to name it.
struct Pose {
    sprite: Sprite,
    /// Where the line from the name ends, inside the canvas.
    anchor: (usize, usize),
    /// The height inside the canvas the name would like to be at.
    label_y: usize,
}

struct Part {
    slot: String,
    poses: HashMap<String, Pose>,
}

/// How to name a part that is on screen.
pub struct Tag {
    pub id: String,
    /// Whether its name goes in the left column.
    pub left: bool,
    pub anchor: (usize, usize),
    pub label_y: usize,
}

/// What to put on the screen for one frame, back to front.
pub struct Art<'a> {
    pub layers: Vec<&'a Sprite>,
    /// One for each part among the layers, in the same order.
    pub tags: Vec<Tag>,
}

pub struct Sprites {
    pub width: usize,
    pub height: usize,
    draw_order: Vec<String>,
    reveal_order: Vec<String>,
    /// The slots whose names go in the left column.
    left_slots: Vec<String>,
    shadows: HashMap<String, Sprite>,
    parts: HashMap<String, Part>,
}

fn decode(dir: &Path, entry: &Yaml) -> Result<Sprite> {
    let name = entry["file"]
        .as_str()
        .ok_or("layout.json: a layer has no file")?;
    let path = dir.join(name);
    let named = |e: String| format!("{}: {e}", path.display());
    let file = File::open(&path).map_err(|e| named(e.to_string()))?;
    let mut reader = png::Decoder::new(file)
        .read_info()
        .map_err(|e| named(e.to_string()))?;
    let mut rgba = vec![0; reader.output_buffer_size()];
    let info = reader
        .next_frame(&mut rgba)
        .map_err(|e| named(e.to_string()))?;
    if (info.color_type, info.bit_depth) != (png::ColorType::Rgba, png::BitDepth::Eight) {
        return Err(named("not 8-bit RGBA".into()).into());
    }
    rgba.truncate(info.buffer_size());
    let place = |key: &str| -> Result<usize> {
        let value = entry[key]
            .as_i64()
            .ok_or_else(|| named(format!("no {key}")))?;
        Ok(usize::try_from(value)?)
    };
    Ok(Sprite {
        x: place("x")?,
        y: place("y")?,
        width: info.width as usize,
        rgba,
    })
}

fn pose(dir: &Path, entry: &Yaml) -> Result<Pose> {
    let number = |node: &Yaml| -> Result<usize> {
        let value = node
            .as_i64()
            .ok_or("layout.json: a part's pose lacks its anchor or label_y")?;
        Ok(usize::try_from(value)?)
    };
    Ok(Pose {
        sprite: decode(dir, entry)?,
        anchor: (
            number(&entry["anchors"]["label"][0])?,
            number(&entry["anchors"]["label"][1])?,
        ),
        label_y: number(&entry["label_y"])?,
    })
}

/// The map from pose name to whatever `read` makes of its entry.
fn poses<T>(node: &Yaml, read: impl Fn(&Yaml) -> Result<T>) -> Result<HashMap<String, T>> {
    let mut found = HashMap::new();
    for (name, entry) in node.as_hash().ok_or("layout.json: poses missing")? {
        let name = name.as_str().ok_or("layout.json: bad pose name")?;
        found.insert(name.to_string(), read(entry)?);
    }
    Ok(found)
}

fn names(node: &Yaml, key: &str) -> Result<Vec<String>> {
    node[key]
        .as_vec()
        .ok_or_else(|| format!("layout.json: no {key}"))?
        .iter()
        .map(|item| {
            item.as_str()
                .map(str::to_string)
                .ok_or_else(|| format!("layout.json: bad {key}").into())
        })
        .collect()
}

impl Sprites {
    pub fn load(dir: &Path) -> Result<Sprites> {
        let path = dir.join("layout.json");
        let text = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        // JSON is a subset of YAML.
        let layout = YamlLoader::load_from_str(&text)
            .map_err(|e| format!("{}: {e}", path.display()))?
            .into_iter()
            .next()
            .ok_or("layout.json is empty")?;
        let size = |key: &str| -> Result<usize> {
            let value = layout["canvas"][key]
                .as_i64()
                .ok_or("layout.json: no canvas")?;
            Ok(usize::try_from(value)?)
        };
        let mut parts = HashMap::new();
        for (id, node) in layout["parts"].as_hash().ok_or("layout.json: no parts")? {
            let id = id.as_str().ok_or("layout.json: bad part id")?;
            let slot = node["slot"]
                .as_str()
                .ok_or("layout.json: a part has no slot")?;
            parts.insert(
                id.to_string(),
                Part {
                    slot: slot.to_string(),
                    poses: poses(&node["poses"], |entry| pose(dir, entry))?,
                },
            );
        }
        Ok(Sprites {
            width: size("width")?,
            height: size("height")?,
            draw_order: names(&layout, "draw_order")?,
            reveal_order: names(&layout, "reveal_order")?,
            left_slots: names(&layout, "left_column")?,
            shadows: poses(&layout["shadow"], |entry| decode(dir, entry))?,
            parts,
        })
    }

    /// How many steps a reveal of the whole figure takes.
    pub fn reveal_steps(&self) -> usize {
        self.reveal_order.len()
    }

    /// The figure made of `ids` in `pose`, showing the first `shown` slots of the
    /// reveal order. A part without a picture is reported and left out.
    pub fn art(&self, ids: &[String], pose: &str, shown: usize) -> Art<'_> {
        let visible = &self.reveal_order[..shown.min(self.reveal_order.len())];
        let mut layers: Vec<&Sprite> = self.shadows.get(pose).into_iter().collect();
        for id in ids {
            if self
                .parts
                .get(id)
                .is_none_or(|p| !p.poses.contains_key(pose))
            {
                eprintln!("no sprite for {id} ({pose})");
            }
        }
        let mut tags = Vec::new();
        for slot in &self.draw_order {
            if !visible.contains(slot) {
                continue;
            }
            for id in ids {
                let Some(part) = self.parts.get(id).filter(|part| &part.slot == slot) else {
                    continue;
                };
                let Some(worn) = part.poses.get(pose) else {
                    continue;
                };
                layers.push(&worn.sprite);
                tags.push(Tag {
                    id: id.clone(),
                    left: self.left_slots.contains(slot),
                    anchor: worn.anchor,
                    label_y: worn.label_y,
                });
            }
        }
        Art { layers, tags }
    }
}
