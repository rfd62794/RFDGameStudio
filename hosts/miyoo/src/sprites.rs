//! Paper-doll layers: pre-rendered RGBA pictures, one per part and pose, and
//! `layout.json` saying where each sits and in what order. Presentation only:
//! which parts and which pose to show is the screen's choice.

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

struct Part {
    slot: String,
    poses: HashMap<String, Sprite>,
}

/// What to put on the screen for one frame, back to front.
pub struct Art<'a> {
    pub layers: Vec<&'a Sprite>,
    /// Border colour of the figure's panel, if the pose has one.
    pub frame: Option<u32>,
}

pub struct Sprites {
    pub width: usize,
    pub height: usize,
    draw_order: Vec<String>,
    reveal_order: Vec<String>,
    frames: HashMap<String, u32>,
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

fn poses(dir: &Path, node: &Yaml) -> Result<HashMap<String, Sprite>> {
    let mut found = HashMap::new();
    for (pose, entry) in node.as_hash().ok_or("layout.json: poses missing")? {
        let pose = pose.as_str().ok_or("layout.json: bad pose name")?;
        found.insert(pose.to_string(), decode(dir, entry)?);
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

/// `#RRGGBB` as an opaque canvas colour.
fn colour(text: &str) -> Option<u32> {
    let hex = text.strip_prefix('#').filter(|h| h.len() == 6)?;
    u32::from_str_radix(hex, 16)
        .ok()
        .map(|rgb| 0xFF00_0000 | rgb)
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
                    poses: poses(dir, &node["poses"])?,
                },
            );
        }
        let frames = layout["frames"]
            .as_hash()
            .into_iter()
            .flatten()
            .filter_map(|(pose, value)| {
                Some((pose.as_str()?.to_string(), colour(value.as_str()?)?))
            })
            .collect();
        Ok(Sprites {
            width: size("width")?,
            height: size("height")?,
            draw_order: names(&layout, "draw_order")?,
            reveal_order: names(&layout, "reveal_order")?,
            frames,
            shadows: poses(dir, &layout["shadow"])?,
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
        for slot in &self.draw_order {
            if !visible.contains(slot) {
                continue;
            }
            let worn = ids
                .iter()
                .filter_map(|id| self.parts.get(id))
                .filter(|part| &part.slot == slot);
            layers.extend(worn.filter_map(|part| part.poses.get(pose)));
        }
        Art {
            layers,
            frame: self.frames.get(pose).copied(),
        }
    }
}
