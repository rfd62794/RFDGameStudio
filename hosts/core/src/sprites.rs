//! Paper-doll layers: pre-rendered RGBA pictures, one per part and pose, and
//! `layout.json` saying where each sits, in what order, and where the line from
//! a part's name ends. Presentation only: which parts and which pose to show is
//! the screen's choice.

use std::collections::HashMap;
use std::fs::{self, File};
use std::path::{Path, PathBuf};

use yaml_rust2::{Yaml, YamlLoader};

use crate::battle_art::{self, BattleArt, LoadReport};
use crate::battle_view::Battle;
use crate::contract::{Figure, Result};

/// How many backdrops stay decoded: the one on screen and the last few before
/// it. One of 640x480 takes 1.2 MB, and the handheld has little to spare.
const KEPT: usize = 4;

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
    /// The poses of each drawing of the part, by view: `front`, and any added later.
    views: HashMap<String, HashMap<String, Pose>>,
}

/// How to name a part that is on screen.
pub struct Tag {
    pub id: String,
    /// Whether its name goes in the left column.
    pub left: bool,
    pub anchor: (usize, usize),
    pub label_y: usize,
}

/// A sprite as it is to be shown: where in the canvas, which way round, and
/// whether its part is broken.
pub struct Layer<'a> {
    sprite: &'a Sprite,
    pub x: usize,
    pub y: usize,
    /// The part it draws; the backdrop draws none.
    pub part: Option<String>,
    mirrored: bool,
    pub broken: bool,
}

impl<'a> Layer<'a> {
    /// A layer of a battle figure: `x` is where its picture sits in the
    /// canvas as drawn, which a mirrored figure has already turned.
    pub fn placed(
        sprite: &'a Sprite,
        x: usize,
        y: usize,
        part: Option<String>,
        mirrored: bool,
        broken: bool,
    ) -> Layer<'a> {
        Layer { sprite, x, y, part, mirrored, broken }
    }

    pub fn plain(sprite: &'a Sprite) -> Layer<'a> {
        Layer {
            sprite,
            x: sprite.x,
            y: sprite.y,
            part: None,
            mirrored: false,
            broken: false,
        }
    }

    pub fn width(&self) -> usize {
        self.sprite.width
    }

    pub fn height(&self) -> usize {
        self.sprite.rgba.len() / 4 / self.sprite.width
    }

    /// The straight RGBA of a pixel, as shown: turned round if mirrored, grey
    /// and dim if broken.
    pub fn pixel(&self, col: usize, row: usize) -> [u8; 4] {
        let col = if self.mirrored { self.sprite.width - 1 - col } else { col };
        let at = (row * self.sprite.width + col) * 4;
        let p = &self.sprite.rgba[at..at + 4];
        if !self.broken {
            return [p[0], p[1], p[2], p[3]];
        }
        // Its brightness, dimmed but lifted so that it still reads on the dark screen.
        let light = (u32::from(p[0]) * 3 + u32::from(p[1]) * 6 + u32::from(p[2])) / 10;
        let grey = if light < 24 { light } else { 40 + light * 2 / 5 } as u8;
        [grey, grey, grey, p[3]]
    }
}

/// What to put on the screen for one figure, back to front.
pub struct Art<'a> {
    pub layers: Vec<Layer<'a>>,
    /// One for each part among the layers, in the same order.
    pub tags: Vec<Tag>,
    #[cfg_attr(not(test), allow(dead_code))]
    pub mirror: bool,
}

pub struct Sprites {
    pub width: usize,
    #[cfg_attr(not(test), allow(dead_code))]
    pub height: usize,
    draw_order: Vec<String>,
    reveal_order: Vec<String>,
    /// The slots whose names go in the left column.
    left_slots: Vec<String>,
    shadows: HashMap<String, Sprite>,
    parts: HashMap<String, Part>,
    /// Where the `backdrop.png` of each picture folder is, by folder name.
    backdrop_files: HashMap<String, PathBuf>,
    /// The backdrops decoded now, the last shown last: at most `KEPT`.
    backdrops: Vec<(String, Sprite)>,
    /// The pictures of the battle shots, from the `battle` folder if there is one.
    battle: Option<BattleArt>,
}

/// One PNG, decoded whole. `x`/`y` stay 0 unless the layout gives them.
pub(crate) fn picture(path: &Path) -> Result<Sprite> {
    let named = |e: String| format!("{}: {e}", path.display());
    let file = File::open(path).map_err(|e| named(e.to_string()))?;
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
    Ok(Sprite {
        x: 0,
        y: 0,
        width: info.width as usize,
        rgba,
    })
}

fn decode(dir: &Path, entry: &Yaml) -> Result<Sprite> {
    let name = entry["file"]
        .as_str()
        .ok_or("layout.json: a layer has no file")?;
    let path = dir.join(name);
    let named = |e: String| format!("{}: {e}", path.display());
    let place = |key: &str| -> Result<usize> {
        let value = entry[key]
            .as_i64()
            .ok_or_else(|| named(format!("no {key}")))?;
        Ok(usize::try_from(value)?)
    };
    let mut sprite = picture(&path)?;
    sprite.x = place("x")?;
    sprite.y = place("y")?;
    Ok(sprite)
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
                    views: poses(&node["views"], |view| poses(view, |entry| pose(dir, entry)))?,
                },
            );
        }
        // Each folder beside the sprites may hold a backdrop.png, a picture a
        // screen names to cover the whole screen. Only its place is noted here:
        // it is decoded when first shown.
        let mut backdrop_files = HashMap::new();
        for entry in fs::read_dir(dir)? {
            let path = entry?.path();
            let file = path.join("backdrop.png");
            if path.is_dir() && file.is_file() {
                let name = path.file_name().and_then(|name| name.to_str());
                if let Some(name) = name {
                    backdrop_files.insert(name.to_string(), file);
                }
            }
        }
        Ok(Sprites {
            width: size("width")?,
            height: size("height")?,
            draw_order: names(&layout, "draw_order")?,
            reveal_order: names(&layout, "reveal_order")?,
            left_slots: names(&layout, "left_column")?,
            shadows: poses(&layout["shadow"], |entry| decode(dir, entry))?,
            parts,
            backdrop_files,
            backdrops: Vec::new(),
            battle: BattleArt::load(&dir.join("battle"))?,
        })
    }

    /// Makes the pictures of `battle`'s shot ready to draw, decoding what is not
    /// held. What was decoded is returned, to be logged; a view with no shot
    /// changes nothing. A shot with no battle folder is an error.
    pub fn show_battle(&mut self, battle: &Battle) -> Result<Option<LoadReport>> {
        if battle.shot.is_none() {
            return Ok(None);
        }
        let art = self
            .battle
            .as_mut()
            .ok_or("the sprites have no battle folder, which a shot needs")?;
        let report = art.prepare(battle)?;
        Ok(Some(report))
    }

    /// The log lines for a load that decoded something, with what is held now.
    pub fn battle_log(&self, report: LoadReport) -> Vec<String> {
        if report.files == 0 {
            return Vec::new();
        }
        battle_art::log_lines(report, self.held_bytes()).to_vec()
    }

    /// The battle shots' pictures, if the sprites have a battle folder.
    pub fn battle_art(&self) -> Option<&BattleArt> {
        self.battle.as_ref()
    }

    /// Bytes of every picture held decoded: the full-size art, the backdrops and
    /// the battle shots'.
    pub fn held_bytes(&self) -> usize {
        let shadows = self.shadows.values().map(|s| s.rgba.len()).sum::<usize>();
        let parts = self
            .parts
            .values()
            .flat_map(|part| part.views.values())
            .flat_map(|poses| poses.values())
            .map(|pose| pose.sprite.rgba.len())
            .sum::<usize>();
        let backdrops = self.backdrops.iter().map(|(_, s)| s.rgba.len()).sum::<usize>();
        shadows + parts + backdrops + self.battle.as_ref().map_or(0, BattleArt::held_bytes)
    }

    /// Makes the backdrop `name` ready to draw, decoding it if it is not held,
    /// and lets go of the one longest unshown beyond `KEPT`. A name no folder
    /// has, or a picture that cannot be read, is an error naming it.
    pub fn show(&mut self, name: &str) -> Result<()> {
        if let Some(at) = self.backdrops.iter().position(|(held, _)| held == name) {
            let shown = self.backdrops.remove(at);
            self.backdrops.push(shown);
            return Ok(());
        }
        let file = self
            .backdrop_files
            .get(name)
            .ok_or_else(|| format!("the sprites have no backdrop {name:?}"))?;
        // Room is made first, so no more than `KEPT` are ever held. The last
        // shown stays, which is the one on screen if this one cannot be read.
        if self.backdrops.len() >= KEPT {
            self.backdrops.remove(0);
        }
        let decoded = picture(file)?;
        self.backdrops.push((name.to_string(), decoded));
        Ok(())
    }

    /// The picture folder `name` holds, to cover the screen, once `show` has
    /// made it ready.
    pub fn backdrop(&self, name: &str) -> Option<&Sprite> {
        let held = self.backdrops.iter().find(|(held, _)| held == name);
        held.map(|(_, sprite)| sprite)
    }

    /// How many steps a reveal of the whole figure takes.
    pub fn reveal_steps(&self) -> usize {
        self.reveal_order.len()
    }

    /// Whether the names of a slot go left of the figure, and its row from the
    /// top: head and chest, then arms, then legs.
    pub fn place_of(&self, slot: &str) -> (bool, usize) {
        let row = self.reveal_order.iter().position(|s| s == slot).unwrap_or(0) / 2;
        (self.left_slots.iter().any(|s| s == slot), row)
    }

    /// The slot a part belongs in.
    pub fn slot_of(&self, id: &str) -> Option<&str> {
        let own = self.parts.get(id).map(|part| part.slot.as_str());
        own.or_else(|| self.battle.as_ref()?.slot_of(id))
    }

    fn layer<'a>(&self, figure: &Figure, sprite: &'a Sprite, part: Option<&String>) -> Layer<'a> {
        let x = if figure.mirror {
            self.width.saturating_sub(sprite.x + sprite.width)
        } else {
            sprite.x
        };
        Layer {
            x,
            part: part.cloned(),
            mirrored: figure.mirror,
            broken: part.is_some_and(|id| figure.broken.contains(id)),
            ..Layer::plain(sprite)
        }
    }

    /// `figure` in `pose`, showing the first `shown` slots of the reveal order. A
    /// part without a picture is reported and left out. A view a part has no
    /// drawing for falls back to the front.
    pub fn art(&self, figure: &Figure, pose: &str, shown: usize) -> Art<'_> {
        let visible = &self.reveal_order[..shown.min(self.reveal_order.len())];
        let mirrored = figure.mirror;
        // Where a point or a rectangle `width` wide at `x` lands once turned round.
        let turned = |x: usize, width: usize| {
            if mirrored {
                self.width.saturating_sub(x + width)
            } else {
                x
            }
        };
        let drawing = |id: &String| {
            let part = self.parts.get(id)?;
            let poses = part.views.get(&figure.view).or_else(|| part.views.get("front"))?;
            Some((part, poses.get(pose)?))
        };
        let mut layers: Vec<Layer> = self
            .shadows
            .get(pose)
            .map(|shadow| self.layer(figure, shadow, None))
            .into_iter()
            .collect();
        for id in &figure.parts {
            if drawing(id).is_none() {
                eprintln!("no sprite for {id} ({pose})");
            }
        }
        let mut tags = Vec::new();
        for slot in &self.draw_order {
            if !visible.contains(slot) {
                continue;
            }
            for id in &figure.parts {
                let Some((part, worn)) = drawing(id).filter(|(part, _)| &part.slot == slot) else {
                    continue;
                };
                layers.push(self.layer(figure, &worn.sprite, Some(id)));
                tags.push(Tag {
                    id: id.clone(),
                    left: self.left_slots.contains(&part.slot) != mirrored,
                    anchor: (turned(worn.anchor.0, 1), worn.anchor.1),
                    label_y: worn.label_y,
                });
            }
        }
        Art {
            layers,
            tags,
            mirror: mirrored,
        }
    }
}

#[cfg(test)]
#[path = "sprites_tests.rs"]
mod tests;
