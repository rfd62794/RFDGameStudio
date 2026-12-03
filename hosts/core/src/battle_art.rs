//! The pictures of the three battle shots: part pictures by size and stance, the
//! shadows under them, and the scene pictures (backgrounds, foreground figures,
//! bursts). Presentation only: which stance, shot and foreground to show is the
//! screen's choice.
//!
//! `battle/used.json` names the stances each size is packaged with, and nothing
//! else is ever read. Of those, only the parts the two creatures wear are decoded,
//! and only when a view with a `shot` first needs them; parts nobody wears any more
//! are dropped. The backgrounds are held as finished screen pixels, so drawing one
//! is a copy.

use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use yaml_rust2::{Yaml, YamlLoader};

use crate::battle_fallback::{self, Palette};
use crate::battle_view::{Battle, Shot};
use crate::contract::{Figure, Result};
use crate::layout::{HEIGHT, WIDTH};
use crate::sprites::{picture, Art, Layer, Sprite};

/// The size of art the wide shot draws, and the size the other two shots draw.
pub const WIDE: &str = "s55";
pub const NEAR: &str = "s75";
/// The scene layers the shots always use.
const WIDE_BACKDROP: &str = "backdrop-wide";
const PIT_BACKDROP: &str = "backdrop-pit";
const BURST_HIT: &str = "burst-hit";
const BURST_GLANCE: &str = "burst-glance";

/// An opaque picture of the whole screen, in the canvas's own pixel format.
pub struct Backdrop {
    pub pixels: Vec<u32>,
}

impl Backdrop {
    fn from_sprite(sprite: &Sprite) -> Result<Backdrop> {
        let wanted = (WIDTH, HEIGHT);
        let height = sprite.rgba.len() / 4 / sprite.width.max(1);
        if (sprite.width, height) != wanted {
            return Err(format!("a background is {}x{}, not {}x{}", sprite.width, height, wanted.0, wanted.1).into());
        }
        let pixels = sprite
            .rgba
            .chunks_exact(4)
            .map(|p| 0xFF00_0000 | u32::from(p[0]) << 16 | u32::from(p[1]) << 8 | u32::from(p[2]))
            .collect();
        Ok(Backdrop { pixels })
    }

    /// Half the brightness of every pixel: the pit behind the comparison card.
    fn dimmed(&self) -> Backdrop {
        Backdrop {
            pixels: self.pixels.iter().map(|p| 0xFF00_0000 | ((p >> 1) & 0x007F_7F7F)).collect(),
        }
    }

    fn bytes(&self) -> usize {
        self.pixels.len() * 4
    }

    /// `layer` blended over this picture, once: the figure of the foreground.
    fn compose(&mut self, layer: &Sprite) {
        let height = layer.rgba.len() / 4 / layer.width.max(1);
        for row in 0..height {
            let y = layer.y + row;
            if y >= HEIGHT {
                break;
            }
            for col in 0..layer.width {
                let x = layer.x + col;
                let p = &layer.rgba[(row * layer.width + col) * 4..][..4];
                let alpha = u32::from(p[3]);
                if x >= WIDTH || alpha == 0 {
                    continue;
                }
                let under = &mut self.pixels[y * WIDTH + x];
                let mix = |over: u8, shift: u32| {
                    let below = (*under >> shift) & 0xFF;
                    (u32::from(over) * alpha + below * (255 - alpha) + 127) / 255
                };
                *under = 0xFF00_0000 | mix(p[0], 16) << 16 | mix(p[1], 8) << 8 | mix(p[2], 0);
            }
        }
    }
}

/// Where a picture sits inside its canvas, and the points the screen aims at.
struct Entry {
    file: String,
    x: usize,
    y: usize,
    middle: Option<(usize, usize)>,
    hand: Option<(usize, usize)>,
    foot: Option<(usize, usize)>,
}

/// The colours of a stand-in and the size of the slot's own picture in each stance.
type StandIn = (Palette, HashMap<String, (usize, usize)>);

struct PartEntry {
    slot: String,
    /// Set for a part with no art: the colours of its stand-in and the size of
    /// the slot's own picture in each stance. Its entries borrow that picture's
    /// place and anchors, and name no file.
    stand_in: Option<StandIn>,
    /// By stance; only stances `used.json` lists.
    stances: HashMap<String, Entry>,
}

/// Where a strike lands or leaves from, by what the part is.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Aim {
    /// The point a hit on the part is drawn at.
    Middle,
    /// The point a blow leaves from: the hand of an arm, the foot of a leg,
    /// the middle of a head or chest.
    Blow,
}

/// One size of art: its layout and what of it is decoded.
struct Size {
    dir: PathBuf,
    canvas: (usize, usize),
    /// The floor point inside the canvas.
    origin: (usize, usize),
    stances: Vec<String>,
    draw_order: HashMap<String, Vec<String>>,
    shadow_entries: HashMap<String, Entry>,
    parts: HashMap<String, PartEntry>,
    /// Decoded part pictures by part and stance.
    held: HashMap<(String, String), Sprite>,
    shadows: HashMap<String, Sprite>,
}

/// A layer of the scene folder: its file and place, and for a burst its centre.
struct SceneEntry {
    file: String,
    x: usize,
    y: usize,
    origin: Option<(usize, usize)>,
}

/// What one `prepare` decoded.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct LoadReport {
    pub files: usize,
    pub bytes: usize,
    pub ms: u128,
}

pub struct BattleArt {
    dir: PathBuf,
    sizes: HashMap<String, Size>,
    scene_entries: HashMap<String, SceneEntry>,
    wide: Option<Backdrop>,
    /// The wide background with the named foreground figure drawn on it.
    composed: Option<(String, Backdrop)>,
    pit: Option<Backdrop>,
    card: Option<Backdrop>,
    /// The foreground pictures and bursts decoded so far.
    scene: HashMap<String, Sprite>,
    /// How many times a foreground was drawn onto the wide background.
    composes: usize,
    /// The file names read, in order: what was ever decoded.
    opened: Vec<String>,
    /// What has been said of already, so that it is said once.
    said: BTreeSet<String>,
}

fn point(node: &Yaml) -> Option<(usize, usize)> {
    Some((usize::try_from(node[0].as_i64()?).ok()?, usize::try_from(node[1].as_i64()?).ok()?))
}

fn number(node: &Yaml, what: &str) -> Result<usize> {
    let value = node.as_i64().ok_or_else(|| format!("layout.json: no {what}"))?;
    Ok(usize::try_from(value)?)
}

fn entry(node: &Yaml) -> Result<Entry> {
    Ok(Entry {
        file: node["file"].as_str().ok_or("layout.json: a layer has no file")?.to_string(),
        x: number(&node["x"], "x")?,
        y: number(&node["y"], "y")?,
        middle: point(&node["anchors"]["middle"]),
        hand: point(&node["anchors"]["hand"]),
        foot: point(&node["anchors"]["foot"]),
    })
}

fn yaml(path: &Path) -> Result<Yaml> {
    let text = fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?;
    // JSON is a subset of YAML.
    YamlLoader::load_from_str(&text)
        .map_err(|e| format!("{}: {e}", path.display()))?
        .into_iter()
        .next()
        .ok_or_else(|| format!("{} is empty", path.display()).into())
}

fn read_size(dir: PathBuf, stances: Vec<String>) -> Result<Size> {
    let layout = yaml(&dir.join("layout.json"))?;
    let canvas = (number(&layout["canvas"]["width"], "canvas")?, number(&layout["canvas"]["height"], "canvas")?);
    let origin = point(&layout["origin"]).ok_or("layout.json: no origin")?;
    let mut draw_order = HashMap::new();
    let mut shadow_entries = HashMap::new();
    for stance in &stances {
        let order = layout["draw_order"][stance.as_str()]
            .as_vec()
            .ok_or_else(|| format!("layout.json: no draw order for {stance}"))?;
        let slots = order.iter().filter_map(|slot| slot.as_str().map(str::to_string)).collect();
        draw_order.insert(stance.clone(), slots);
        let shadow = &layout["shadow"][stance.as_str()];
        if !shadow.is_badvalue() {
            shadow_entries.insert(stance.clone(), entry(shadow)?);
        }
    }
    let mut parts = HashMap::new();
    for (id, node) in layout["parts"].as_hash().ok_or("layout.json: no parts")? {
        let id = id.as_str().ok_or("layout.json: bad part id")?;
        let slot = node["slot"].as_str().ok_or("layout.json: a part has no slot")?;
        let mut found = HashMap::new();
        for stance in &stances {
            let drawn = &node["views"]["front"][stance.as_str()];
            if !drawn.is_badvalue() {
                found.insert(stance.clone(), entry(drawn)?);
            }
        }
        parts.insert(id.to_string(), PartEntry { slot: slot.to_string(), stand_in: None, stances: found });
    }
    Ok(Size {
        dir,
        canvas,
        origin,
        stances,
        draw_order,
        shadow_entries,
        parts,
        held: HashMap::new(),
        shadows: HashMap::new(),
    })
}

impl Size {
    /// The stand-in for a part with no art: `None` when its id does not say a
    /// brand and a slot. It takes the place, anchors and size of the first
    /// part of that slot by id, in every stance.
    fn stand_in(&self, id: &str) -> Result<Option<PartEntry>> {
        let Some((palette, slot)) = battle_fallback::of_id(id) else {
            return Ok(None);
        };
        let Some(model) = self.parts.iter().filter(|(_, part)| part.slot == slot && part.stand_in.is_none()).min_by_key(|(id, _)| id.as_str()).map(|(_, part)| part)
        else {
            return Ok(None);
        };
        let mut sizes = HashMap::new();
        let mut stances = HashMap::new();
        for (stance, entry) in &model.stances {
            sizes.insert(stance.clone(), battle_fallback::png_size(&self.dir.join(&entry.file))?);
            stances.insert(
                stance.clone(),
                Entry { file: String::new(), x: entry.x, y: entry.y, middle: entry.middle, hand: entry.hand, foot: entry.foot },
            );
        }
        Ok(Some(PartEntry { slot: slot.to_string(), stand_in: Some((palette, sizes)), stances }))
    }
}

impl BattleArt {
    /// The art in `dir` (`<sprites>/battle`); `None` when there is no such
    /// folder, which only matters to a view that asks for a shot.
    pub fn load(dir: &Path) -> Result<Option<BattleArt>> {
        let used_path = dir.join("used.json");
        if !used_path.is_file() {
            return Ok(None);
        }
        let used = yaml(&used_path)?;
        let mut sizes = HashMap::new();
        for (name, list) in used.as_hash().ok_or("used.json: not a table")? {
            let name = name.as_str().ok_or("used.json: bad size")?;
            let stances: Vec<String> = list
                .as_vec()
                .ok_or_else(|| format!("used.json: no list for {name}"))?
                .iter()
                .filter_map(|stance| stance.as_str().map(str::to_string))
                .collect();
            if !stances.is_empty() {
                sizes.insert(name.to_string(), read_size(dir.join(name), stances)?);
            }
        }
        let layout = yaml(&dir.join("scene").join("layout.json"))?;
        let mut scene_entries = HashMap::new();
        for (name, node) in layout["layers"].as_hash().ok_or("scene/layout.json: no layers")? {
            let name = name.as_str().ok_or("scene/layout.json: bad layer name")?;
            scene_entries.insert(
                name.to_string(),
                SceneEntry {
                    file: node["file"].as_str().ok_or("scene/layout.json: a layer has no file")?.to_string(),
                    x: number(&node["x"], "x")?,
                    y: number(&node["y"], "y")?,
                    origin: point(&node["origin"]),
                },
            );
        }
        Ok(Some(BattleArt {
            dir: dir.to_path_buf(),
            sizes,
            scene_entries,
            wide: None,
            composed: None,
            pit: None,
            card: None,
            scene: HashMap::new(),
            composes: 0,
            opened: Vec::new(),
            said: BTreeSet::new(),
        }))
    }

    /// Says `what` once.
    fn report(&mut self, what: String) {
        if self.said.insert(what.clone()) {
            eprintln!("{what}");
        }
    }

    fn scene_sprite(&mut self, name: &str, report: &mut LoadReport) -> Result<()> {
        if self.scene.contains_key(name) {
            return Ok(());
        }
        let entry = self
            .scene_entries
            .get(name)
            .ok_or_else(|| format!("the battle scene has no layer {name:?}"))?;
        let path = self.dir.join("scene").join(&entry.file);
        let mut sprite = picture(&path)?;
        (sprite.x, sprite.y) = (entry.x, entry.y);
        report.files += 1;
        report.bytes += sprite.rgba.len();
        self.opened.push(format!("scene/{}", entry.file));
        self.scene.insert(name.to_string(), sprite);
        Ok(())
    }

    fn backdrop(&mut self, name: &str, report: &mut LoadReport) -> Result<Backdrop> {
        self.scene_sprite(name, report)?;
        // A background is held as screen pixels; the picture is not kept.
        let sprite = self.scene.remove(name).ok_or("a background was not decoded")?;
        Backdrop::from_sprite(&sprite)
    }

    /// Makes everything `battle` needs ready: the parts both creatures wear in
    /// every stance the sizes list, and the pictures of its shot. A shot with no
    /// battle folder, or a foreground the scene has no layer for, is an error.
    pub fn prepare(&mut self, battle: &Battle) -> Result<LoadReport> {
        let started = Instant::now();
        let mut report = LoadReport::default();
        let Some(shot) = battle.shot else {
            return Ok(report);
        };
        if let Some(name) = &battle.foreground {
            if !self.scene_entries.contains_key(name) {
                return Err(format!("the battle scene has no layer {name:?}").into());
            }
        }
        if let Some(impact) = &battle.impact {
            for slot in [&impact.from, &impact.to] {
                if slot != "core" && !self.has_slot(slot) {
                    return Err(format!("the impact names {slot:?}, which is no slot of the art").into());
                }
            }
        }
        let worn: BTreeSet<&String> = battle.mine.figure.parts.iter().chain(&battle.theirs.figure.parts).collect();
        let mut news = Vec::new();
        for (name, size) in &mut self.sizes {
            size.held.retain(|(part, _), _| worn.contains(part));
            for id in &worn {
                if !size.parts.contains_key(*id) {
                    match size.stand_in(id) {
                        Ok(Some(part)) => {
                            news.push(format!("no battle sprite for {id} ({name}): drawing its stand-in"));
                            size.parts.insert((*id).clone(), part);
                        }
                        Ok(None) => {
                            news.push(format!("no battle sprite for {id} ({name})"));
                            continue;
                        }
                        Err(e) => return Err(e),
                    }
                }
                let Some(part) = size.parts.get(*id) else {
                    continue;
                };
                for stance in &size.stances {
                    let key = ((*id).clone(), stance.clone());
                    if size.held.contains_key(&key) {
                        continue;
                    }
                    let Some(entry) = part.stances.get(stance) else {
                        news.push(format!("no battle sprite for {id} ({name} {stance})"));
                        continue;
                    };
                    if let Some((palette, sizes)) = &part.stand_in {
                        let Some(&drawn) = sizes.get(stance) else {
                            continue;
                        };
                        let sprite = battle_fallback::sprite(&part.slot, *palette, (entry.x, entry.y), drawn, entry.hand, entry.foot, entry.middle);
                        report.bytes += sprite.rgba.len();
                        size.held.insert(key, sprite);
                        continue;
                    }
                    let mut sprite = picture(&size.dir.join(&entry.file))?;
                    (sprite.x, sprite.y) = (entry.x, entry.y);
                    report.files += 1;
                    report.bytes += sprite.rgba.len();
                    self.opened.push(format!("{name}/{}", entry.file));
                    size.held.insert(key, sprite);
                }
            }
            for stance in &size.stances {
                let Some(entry) = size.shadow_entries.get(stance) else {
                    continue;
                };
                if !size.shadows.contains_key(stance) {
                    let mut sprite = picture(&size.dir.join(&entry.file))?;
                    (sprite.x, sprite.y) = (entry.x, entry.y);
                    report.files += 1;
                    report.bytes += sprite.rgba.len();
                    self.opened.push(format!("{name}/{}", entry.file));
                    size.shadows.insert(stance.clone(), sprite);
                }
            }
        }
        for line in news {
            self.report(line);
        }
        for (side, figure) in [(0, &battle.mine.figure), (1, &battle.theirs.figure)] {
            let size = if shot == Shot::Wide { WIDE } else { NEAR };
            if !self.sizes.get(size).is_some_and(|s| s.stances.contains(&figure.pose)) {
                self.report(format!("the stance {} is not listed for {size} (side {side})", figure.pose));
            }
        }
        if !self.sizes.contains_key(if shot == Shot::Wide { WIDE } else { NEAR }) {
            return Err("a shot needs battle pictures, and used.json lists none for its size".into());
        }
        match shot {
            Shot::Wide => {
                if self.wide.is_none() {
                    self.wide = Some(self.backdrop(WIDE_BACKDROP, &mut report)?);
                }
                let wanted = battle.foreground.as_deref();
                if self.composed.as_ref().map(|(name, _)| name.as_str()) != wanted {
                    self.composed = None;
                    if let Some(name) = wanted {
                        self.scene_sprite(name, &mut report)?;
                        let layer = self.scene.get(name).ok_or("a foreground was not decoded")?;
                        let mut made = Backdrop { pixels: self.wide.as_ref().map(|w| w.pixels.clone()).unwrap_or_default() };
                        made.compose(layer);
                        self.composed = Some((name.to_string(), made));
                        self.composes += 1;
                    }
                }
            }
            Shot::Card => {
                if self.card.is_none() {
                    let pit = self.backdrop(PIT_BACKDROP, &mut report)?;
                    self.card = Some(pit.dimmed());
                    self.pit = Some(pit);
                }
            }
            Shot::Impact => {
                if self.pit.is_none() {
                    self.pit = Some(self.backdrop(PIT_BACKDROP, &mut report)?);
                }
                let burst = match battle.impact.as_ref().is_some_and(|impact| impact.glancing) {
                    true => BURST_GLANCE,
                    false => BURST_HIT,
                };
                self.scene_sprite(burst, &mut report)?;
                if let Some(sprite) = self.scene.get_mut(burst) {
                    // The picture is placed by its centre, wherever it is drawn.
                    (sprite.x, sprite.y) = (0, 0);
                }
            }
        }
        report.ms = started.elapsed().as_millis();
        Ok(report)
    }

    fn has_slot(&self, slot: &str) -> bool {
        self.sizes.values().any(|size| size.parts.values().any(|part| part.slot == slot))
    }

    /// The slot a part belongs in.
    pub fn slot_of(&self, id: &str) -> Option<&str> {
        self.sizes.values().find_map(|size| size.parts.get(id)).map(|part| part.slot.as_str())
    }

    /// The background of the wide shot, with the foreground figure on it when
    /// the view named one.
    pub fn wide(&self, foreground: Option<&str>) -> Option<&Backdrop> {
        match (&self.composed, foreground) {
            (Some((name, made)), Some(wanted)) if name == wanted => Some(made),
            _ => self.wide.as_ref(),
        }
    }

    /// The pit, undimmed behind the impact and dimmed behind the card.
    pub fn pit(&self, dimmed: bool) -> Option<&Backdrop> {
        if dimmed {
            self.card.as_ref()
        } else {
            self.pit.as_ref()
        }
    }

    /// A burst's picture and its centre inside it.
    pub fn burst(&self, glancing: bool) -> Option<(&Sprite, (usize, usize))> {
        let name = if glancing { BURST_GLANCE } else { BURST_HIT };
        let origin = self.scene_entries.get(name)?.origin?;
        Some((self.scene.get(name)?, origin))
    }

    /// Where the floor point of a figure of `size` is inside its canvas, turned
    /// round if `mirror`.
    fn floor(&self, size: &str, mirror: bool) -> Option<(usize, usize)> {
        let size = self.sizes.get(size)?;
        let x = if mirror { size.canvas.0 - size.origin.0 } else { size.origin.0 };
        Some((x, size.origin.1))
    }

    /// The top-left corner of a canvas of `size` whose floor point is at `origin`.
    pub fn top_left(&self, size: &str, mirror: bool, origin: (isize, isize)) -> Option<(isize, isize)> {
        let floor = self.floor(size, mirror)?;
        Some((origin.0 - floor.0 as isize, origin.1 - floor.1 as isize))
    }

    /// `figure` in `stance`: the shadow, then the worn parts in the stance's own
    /// draw order. A stance the size does not list, or a part with no picture,
    /// leaves that out.
    pub fn art<'a>(&'a self, size: &str, figure: &Figure, stance: &str) -> Art<'a> {
        let mirrored = figure.mirror;
        let mut layers = Vec::new();
        let Some(size) = self.sizes.get(size).filter(|size| size.stances.iter().any(|s| s == stance)) else {
            return Art { layers, tags: Vec::new(), mirror: mirrored };
        };
        let turned = |sprite: &Sprite| {
            if mirrored {
                size.canvas.0.saturating_sub(sprite.x + sprite.width)
            } else {
                sprite.x
            }
        };
        if let Some(shadow) = size.shadows.get(stance) {
            layers.push(Layer::placed(shadow, turned(shadow), shadow.y, None, mirrored, false));
        }
        for slot in size.draw_order.get(stance).into_iter().flatten() {
            for id in &figure.parts {
                if size.parts.get(id).is_none_or(|part| &part.slot != slot) {
                    continue;
                }
                let Some(sprite) = size.held.get(&(id.clone(), stance.to_string())) else {
                    continue;
                };
                let broken = figure.broken.contains(id);
                layers.push(Layer::placed(sprite, turned(sprite), sprite.y, Some(id.clone()), mirrored, broken));
            }
        }
        Art { layers, tags: Vec::new(), mirror: mirrored }
    }

    /// Where `slot` of `figure` in `stance` is, from its floor point, as the
    /// strike or the struck part: `core` is the chest. `None` if the figure has
    /// no picture for it.
    pub fn offset(&self, size: &str, figure: &Figure, stance: &str, slot: &str, aim: Aim) -> Option<(isize, isize)> {
        let art = self.sizes.get(size)?;
        let slot = if slot == "core" { "chest" } else { slot };
        let id = figure.parts.iter().find(|id| art.parts.get(*id).is_some_and(|part| part.slot == slot))?;
        let found = art.parts.get(id)?.stances.get(stance)?;
        let point = match (aim, slot) {
            (Aim::Blow, "left_arm" | "right_arm") => found.hand.or(found.middle),
            (Aim::Blow, "left_leg" | "right_leg") => found.foot.or(found.middle),
            _ => found.middle,
        }?;
        let x = if figure.mirror { art.canvas.0 - 1 - point.0 } else { point.0 };
        let floor = self.floor(size, figure.mirror)?;
        Some((x as isize - floor.0 as isize, point.1 as isize - floor.1 as isize))
    }

    /// The width and height of a canvas of `size`.
    pub fn canvas(&self, size: &str) -> Option<(usize, usize)> {
        self.sizes.get(size).map(|size| size.canvas)
    }

    /// Bytes of decoded part pictures: what the budget for worn parts counts.
    pub fn part_bytes(&self) -> usize {
        self.sizes.values().flat_map(|size| size.held.values()).map(|sprite| sprite.rgba.len()).sum()
    }

    /// Bytes of everything decoded and held for the shots.
    pub fn held_bytes(&self) -> usize {
        let shadows: usize = self.sizes.values().flat_map(|size| size.shadows.values()).map(|s| s.rgba.len()).sum();
        let scene: usize = self.scene.values().map(|sprite| sprite.rgba.len()).sum();
        let screens: usize = [&self.wide, &self.pit, &self.card].into_iter().flatten().map(Backdrop::bytes).sum();
        let composed = self.composed.as_ref().map_or(0, |(_, made)| made.bytes());
        self.part_bytes() + shadows + scene + screens + composed
    }

    /// How many times a foreground was drawn onto the wide background.
    pub fn composes(&self) -> usize {
        self.composes
    }

    /// Every file read so far, by its place under the battle folder.
    pub fn opened(&self) -> &[String] {
        &self.opened
    }
}

/// The log lines for a load: what was decoded, and what is held now. `rss_kb` is
/// the process's resident memory, `-` where it cannot be read.
pub fn log_lines(report: LoadReport, held_bytes: usize) -> [String; 2] {
    [
        format!("battle_load files {} bytes {} ms {}", report.files, report.bytes, report.ms),
        format!("battle_mem held_bytes {held_bytes} rss_kb {}", resident_kb()),
    ]
}

/// The process's resident memory from its status file on Linux.
fn resident_kb() -> String {
    let status = fs::read_to_string("/proc/self/status").unwrap_or_default();
    status
        .lines()
        .find_map(|line| line.strip_prefix("VmRSS:"))
        .and_then(|rest| rest.split_whitespace().next().map(str::to_string))
        .unwrap_or_else(|| "-".to_string())
}
