//! The stand-in picture of a battle part that has no art: a code-drawn shape for
//! its slot in its brand's colours, as big as the slot's own picture is in that
//! stance, so a fighter never visibly loses a part. Shapes only: ellipses, rounded
//! boxes and capsules from numbers; the same inputs give the same pixels.

use crate::contract::Result;
use crate::sprites::Sprite;

/// One brand's four colours, as `light`, `mid`, `dark` and `glow`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Palette {
    pub light: [u8; 3],
    pub mid: [u8; 3],
    pub dark: [u8; 3],
    pub glow: [u8; 3],
}

const fn hex(rgb: u32) -> [u8; 3] {
    [(rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8]
}

/// The studio's six brand palettes, the same values as `ts/tools/miyoo-art/palettes.ts`.
pub const BRANDS: [(&str, Palette); 6] = [
    ("Trueflame", Palette { light: hex(0xffb259), mid: hex(0xe8542a), dark: hex(0x7a1d18), glow: hex(0xffe36e) }),
    ("Icevault", Palette { light: hex(0xe6f8ff), mid: hex(0x5fb6e8), dark: hex(0x1f5a86), glow: hex(0x9dfcff) }),
    ("Quicksilver", Palette { light: hex(0xf4f7fb), mid: hex(0x9fb0c4), dark: hex(0x44546b), glow: hex(0x52ffd0) }),
    ("Prismworks", Palette { light: hex(0xffd9fb), mid: hex(0xc25fe0), dark: hex(0x4d2280), glow: hex(0x7ef3ff) }),
    ("Mirefaith", Palette { light: hex(0xe2f7a1), mid: hex(0x74b544), dark: hex(0x2a5527), glow: hex(0xf2ff5a) }),
    ("Tidalcapital", Palette { light: hex(0xb9fff0), mid: hex(0x22a9a0), dark: hex(0x0d4a5c), glow: hex(0xffc857) }),
];

/// The six slots of a body.
pub const SLOTS: [&str; 6] = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"];

/// The line round every shape.
const INK: [u8; 3] = [0x14, 0x12, 0x1c];

/// The brand palette and the slot a part id of the form `<Brand>_<slot>` names.
pub fn of_id(id: &str) -> Option<(Palette, &'static str)> {
    let (brand, slot) = id.split_once('_')?;
    let palette = BRANDS.iter().find(|(name, _)| *name == brand)?.1;
    let slot = SLOTS.iter().find(|name| **name == slot)?;
    Some((palette, slot))
}

/// The width and height a PNG file says it is, from its header alone.
pub fn png_size(path: &std::path::Path) -> Result<(usize, usize)> {
    use std::io::Read;
    let mut head = [0u8; 24];
    std::fs::File::open(path)
        .and_then(|mut file| file.read_exact(&mut head))
        .map_err(|e| format!("{}: {e}", path.display()))?;
    if &head[1..4] != b"PNG" {
        return Err(format!("{} is not a PNG", path.display()).into());
    }
    let word = |at: usize| u32::from_be_bytes([head[at], head[at + 1], head[at + 2], head[at + 3]]) as usize;
    Ok((word(16), word(20)))
}

type Pt = (f32, f32);

/// A distance to a shape's edge: below zero inside.
fn ellipse(p: Pt, c: Pt, rx: f32, ry: f32) -> f32 {
    let (dx, dy) = ((p.0 - c.0) / rx.max(0.5), (p.1 - c.1) / ry.max(0.5));
    ((dx * dx + dy * dy).sqrt() - 1.0) * rx.min(ry).max(0.5)
}

fn rounded_box(p: Pt, c: Pt, hx: f32, hy: f32, r: f32) -> f32 {
    let r = r.min(hx).min(hy);
    let (qx, qy) = ((p.0 - c.0).abs() - hx + r, (p.1 - c.1).abs() - hy + r);
    let (ox, oy) = (qx.max(0.0), qy.max(0.0));
    (ox * ox + oy * oy).sqrt() + qx.max(qy).min(0.0) - r
}

fn capsule(p: Pt, a: Pt, b: Pt, r: f32) -> f32 {
    let (ex, ey) = (b.0 - a.0, b.1 - a.1);
    let (px, py) = (p.0 - a.0, p.1 - a.1);
    let along = (ex * ex + ey * ey).max(1e-6);
    let t = ((px * ex + py * ey) / along).clamp(0.0, 1.0);
    let (dx, dy) = (px - ex * t, py - ey * t);
    (dx * dx + dy * dy).sqrt() - r
}

/// The shape of a slot in a `w` x `h` picture, and the marks drawn on it.
struct Form {
    body: Box<dyn Fn(Pt) -> f32>,
    /// A darker shape over the body, with the colour it takes.
    mark: Box<dyn Fn(Pt) -> f32>,
    /// The glowing point.
    glow: Box<dyn Fn(Pt) -> f32>,
    centre: Pt,
}

fn inside(point: Option<(usize, usize)>, w: f32, h: f32, margin: f32) -> Option<Pt> {
    let (x, y) = point?;
    Some(((x as f32).clamp(margin, (w - margin).max(margin)), (y as f32).clamp(margin, (h - margin).max(margin))))
}

/// What a slot's stand-in is made of, with the anchor points of the slot's own
/// picture, given relative to that picture's corner.
fn form(slot: &str, w: usize, h: usize, hand: Option<(usize, usize)>, foot: Option<(usize, usize)>, middle: Option<(usize, usize)>) -> Form {
    let (wf, hf) = (w as f32, h as f32);
    let centre = (wf / 2.0, hf / 2.0);
    let small = wf.min(hf);
    let none = |_: Pt| 1e3;
    match slot {
        "head" => {
            let (rx, ry) = (wf / 2.0 - 1.0, hf / 2.0 - 1.0);
            Form {
                body: Box::new(move |p| ellipse(p, centre, rx, ry)),
                mark: Box::new(move |p| rounded_box(p, (centre.0, centre.1 + ry * 0.1), rx * 0.78, ry * 0.26, 2.0)),
                glow: Box::new(move |p| ellipse(p, (centre.0, centre.1 + ry * 0.1), small * 0.1, small * 0.1)),
                centre,
            }
        }
        "chest" => {
            let (hx, hy) = (wf / 2.0 - 1.0, hf / 2.0 - 1.0);
            let heart = inside(middle, wf, hf, 4.0).unwrap_or(centre);
            Form {
                body: Box::new(move |p| rounded_box(p, centre, hx, hy, small * 0.28)),
                mark: Box::new(move |p| rounded_box(p, heart, hx * 0.5, hy * 0.42, 3.0)),
                glow: Box::new(move |p| ellipse(p, heart, small * 0.09, small * 0.09)),
                centre,
            }
        }
        "left_arm" | "right_arm" => {
            let r = (small * 0.2).clamp(3.0, 10.0);
            let fist = inside(hand.or(middle), wf, hf, r + 1.0).unwrap_or((wf - r - 1.0, centre.1));
            let mut shoulder = (2.0 * centre.0 - fist.0, 2.0 * centre.1 - fist.1);
            shoulder = (shoulder.0.clamp(r + 1.0, (wf - r - 1.0).max(r + 1.0)), shoulder.1.clamp(r + 1.0, (hf - r - 1.0).max(r + 1.0)));
            if (shoulder.0 - fist.0).abs() + (shoulder.1 - fist.1).abs() < r {
                shoulder = (centre.0, centre.1 + r * 1.5);
            }
            Form {
                body: Box::new(move |p| capsule(p, shoulder, fist, r)),
                mark: Box::new(move |p| ellipse(p, fist, r * 0.95, r * 0.95)),
                glow: Box::new(move |p| ellipse(p, fist, r * 0.4, r * 0.4)),
                centre: ((shoulder.0 + fist.0) / 2.0, (shoulder.1 + fist.1) / 2.0),
            }
        }
        _ => {
            let r = (small * 0.2).clamp(3.0, 10.0);
            let top = (inside(middle, wf, hf, r + 1.0).map_or(centre.0, |m| m.0), r + 1.0);
            let ground = inside(foot, wf, hf, r + 1.0).unwrap_or((centre.0, hf - r - 1.0));
            Form {
                body: Box::new(move |p| capsule(p, top, ground, r).min(ellipse(p, (ground.0, ground.1 + r * 0.2), r * 1.5, r * 0.8))),
                mark: Box::new(move |p| ellipse(p, (ground.0, ground.1 + r * 0.2), r * 1.4, r * 0.7)),
                glow: Box::new(none),
                centre: ((top.0 + ground.0) / 2.0, (top.1 + ground.1) / 2.0),
            }
        }
    }
}

/// The stand-in picture of `slot` in `palette`, `w` x `h` pixels, placed as
/// `x`, `y` in the figure's canvas. `hand`, `foot` and `middle` are the slot
/// picture's anchors in canvas coordinates.
#[allow(clippy::too_many_arguments)]
pub fn sprite(
    slot: &str,
    palette: Palette,
    (x, y): (usize, usize),
    (w, h): (usize, usize),
    hand: Option<(usize, usize)>,
    foot: Option<(usize, usize)>,
    middle: Option<(usize, usize)>,
) -> Sprite {
    let local = |point: Option<(usize, usize)>| point.map(|(px, py)| (px.saturating_sub(x), py.saturating_sub(y)));
    let form = form(slot, w, h, local(hand), local(foot), local(middle));
    let mut rgba = vec![0u8; w * h * 4];
    for row in 0..h {
        for col in 0..w {
            let p = (col as f32 + 0.5, row as f32 + 0.5);
            let d = (form.body)(p);
            let cover = (0.5 - d).clamp(0.0, 1.0);
            if cover <= 0.0 {
                continue;
            }
            let colour = if d > -1.6 {
                INK
            } else if (form.glow)(p) < 0.0 {
                palette.glow
            } else if (form.mark)(p) < 0.0 {
                palette.dark
            } else if d > -4.4 && (p.0 - form.centre.0) + (p.1 - form.centre.1) < 0.0 {
                palette.light
            } else {
                palette.mid
            };
            let at = (row * w + col) * 4;
            rgba[at..at + 3].copy_from_slice(&colour);
            rgba[at + 3] = (cover * 255.0).round() as u8;
        }
    }
    Sprite { x, y, width: w, rgba }
}
