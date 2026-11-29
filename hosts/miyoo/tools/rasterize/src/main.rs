//! Turns the SVG layers from `ts/tools/miyoo-sprites.tsx` into cropped RGBA
//! PNGs and writes `layout.json`: where each layer sits and the draw order.
//!
//!   miyoo-rasterize <svg folder> <sprite folder>

use std::collections::BTreeMap;
use std::error::Error;
use std::fs;
use std::path::Path;

use resvg::{tiny_skia, usvg};
use yaml_rust2::{Yaml, YamlLoader};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

struct Layer {
    x: u32,
    y: u32,
    width: u32,
    height: u32,
    /// Straight (not premultiplied) RGBA.
    rgba: Vec<u8>,
}

fn render(svg: &[u8], width: u32, height: u32) -> Result<tiny_skia::Pixmap> {
    let tree = usvg::Tree::from_data(svg, &usvg::Options::default())?;
    let size = tree.size();
    if (size.width().round() as u32, size.height().round() as u32) != (width, height) {
        return Err(format!("expected {width}x{height}, the SVG is {size:?}").into());
    }
    let mut pixmap = tiny_skia::Pixmap::new(width, height).ok_or("empty canvas")?;
    resvg::render(
        &tree,
        tiny_skia::Transform::identity(),
        &mut pixmap.as_mut(),
    );
    Ok(pixmap)
}

/// The smallest rectangle holding every pixel that is not fully transparent.
fn crop(pixmap: &tiny_skia::Pixmap) -> Result<Layer> {
    let (full_width, full_height) = (pixmap.width(), pixmap.height());
    let pixels = pixmap.pixels();
    let (mut left, mut top, mut right, mut bottom) = (full_width, full_height, 0, 0);
    for y in 0..full_height {
        for x in 0..full_width {
            if pixels[(y * full_width + x) as usize].alpha() > 0 {
                left = left.min(x);
                top = top.min(y);
                right = right.max(x + 1);
                bottom = bottom.max(y + 1);
            }
        }
    }
    if right == 0 {
        return Err("nothing was drawn".into());
    }
    if left == 0 || top == 0 || right == full_width || bottom == full_height {
        return Err("the drawing touches the edge of the canvas; widen the viewBox".into());
    }
    let (width, height) = (right - left, bottom - top);
    let mut rgba = Vec::with_capacity((width * height * 4) as usize);
    for y in top..bottom {
        for x in left..right {
            let p = pixels[(y * full_width + x) as usize].demultiply();
            rgba.extend([p.red(), p.green(), p.blue(), p.alpha()]);
        }
    }
    Ok(Layer {
        x: left,
        y: top,
        width,
        height,
        rgba,
    })
}

/// A point just inside the layer's left or right edge, a quarter or half way
/// down: where the line from the part's name ends.
fn edge(layer: &Layer, left: bool, upper: bool) -> Result<(u32, u32)> {
    let row = layer.height / if upper { 4 } else { 2 };
    let solid = |x: &u32| layer.rgba[((row * layer.width + x) * 4 + 3) as usize] > 200;
    let found = if left {
        (0..layer.width).find(solid)
    } else {
        (0..layer.width).rev().find(solid)
    };
    let x = found.ok_or("a row of the layer is empty")?;
    let x = if left { x + 4 } else { x.saturating_sub(4) };
    Ok((layer.x + x, layer.y + row))
}

/// A magenta question mark on a black tile in the middle of a placeholder layer.
fn stamp(layer: &mut Layer) {
    const GLYPH: [&str; 7] = [
        ".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#..",
    ];
    const SCALE: u32 = 3;
    let (w, h) = (7 * SCALE, 9 * SCALE);
    let left = layer.width.saturating_sub(w) / 2;
    let top = layer.height.saturating_sub(h) / 2;
    for y in 0..h.min(layer.height) {
        for x in 0..w.min(layer.width) {
            let (gx, gy) = ((x / SCALE) as usize, (y / SCALE) as usize);
            let lit = (1..6).contains(&gx)
                && (1..8).contains(&gy)
                && GLYPH[gy - 1].as_bytes()[gx - 1] == b'#';
            let colour = if lit {
                [255, 0, 255, 255]
            } else {
                [0, 0, 0, 255]
            };
            let at = (((top + y) * layer.width + left + x) * 4) as usize;
            layer.rgba[at..at + 4].copy_from_slice(&colour);
        }
    }
}

fn write_png(path: &Path, layer: &Layer) -> Result<()> {
    let file = fs::File::create(path)?;
    let mut encoder = png::Encoder::new(file, layer.width, layer.height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header()?;
    writer.write_image_data(&layer.rgba)?;
    writer.finish()?;
    Ok(())
}

fn text<'a>(node: &'a Yaml, key: &str) -> Result<&'a str> {
    node[key]
        .as_str()
        .ok_or_else(|| format!("jobs.json: no {key}").into())
}

fn list(node: &Yaml) -> Vec<String> {
    node.as_vec()
        .into_iter()
        .flatten()
        .filter_map(|item| item.as_str().map(|s| format!("\"{s}\"")))
        .collect()
}

fn run(source: &Path, target: &Path) -> Result<()> {
    let jobs = fs::read_to_string(source.join("jobs.json"))?;
    let jobs = YamlLoader::load_from_str(&jobs)?.remove(0);
    let width = jobs["canvas"]["width"].as_i64().ok_or("no canvas width")? as u32;
    let height = jobs["canvas"]["height"]
        .as_i64()
        .ok_or("no canvas height")? as u32;
    fs::create_dir_all(target)?;
    for entry in fs::read_dir(target)? {
        let path = entry?.path();
        if path.extension().is_some_and(|e| e == "png") {
            fs::remove_file(path)?;
        }
    }
    // Part id to (slot, pose lines), and the shadow's pose lines, all sorted.
    let mut parts: BTreeMap<String, (String, BTreeMap<String, String>)> = BTreeMap::new();
    let mut shadows = BTreeMap::new();
    for job in jobs["jobs"].as_vec().ok_or("no jobs")? {
        let name = text(job, "file")?;
        let pose = text(job, "pose")?.to_string();
        let svg = fs::read(source.join(format!("{name}.svg")))?;
        let mut layer = render(&svg, width, height)
            .and_then(|pixmap| crop(&pixmap))
            .map_err(|e| format!("{name}: {e}"))?;
        if job["placeholder"].as_bool() == Some(true) {
            stamp(&mut layer);
        }
        write_png(&target.join(format!("{name}.png")), &layer)?;
        let naming = match job["side"].as_str() {
            Some(side) => {
                let (x, y) = edge(&layer, side == "left", job["upper"].as_bool() == Some(true))?;
                format!(",\"anchor\":[{x},{y}],\"label_y\":{y}")
            }
            None => String::new(),
        };
        let line = format!(
            "{{\"file\":\"{name}.png\",\"x\":{},\"y\":{}{naming}}}",
            layer.x, layer.y
        );
        match job["part"].as_str() {
            Some(id) => {
                let slot = text(job, "slot")?.to_string();
                parts
                    .entry(id.to_string())
                    .or_insert_with(|| (slot, BTreeMap::new()))
                    .1
                    .insert(pose, line);
            }
            None => {
                shadows.insert(pose, line);
            }
        }
    }
    let poses = |lines: &BTreeMap<String, String>| {
        let items: Vec<String> = lines.iter().map(|(p, l)| format!("\"{p}\":{l}")).collect();
        format!("{{{}}}", items.join(","))
    };
    let part_lines: Vec<String> = parts
        .iter()
        .map(|(id, (slot, lines))| {
            format!(
                "  \"{id}\":{{\"slot\":\"{slot}\",\"poses\":{}}}",
                poses(lines)
            )
        })
        .collect();
    let layout = format!(
        "{{\n \"canvas\":{{\"width\":{width},\"height\":{height}}},\n \"draw_order\":[{}],\n \"reveal_order\":[{}],\n \"left_column\":[{}],\n \"shadow\":{},\n \"parts\":{{\n{}\n }}\n}}\n",
        list(&jobs["draw_order"]).join(","),
        list(&jobs["reveal_order"]).join(","),
        list(&jobs["left_column"]).join(","),
        poses(&shadows),
        part_lines.join(",\n"),
    );
    fs::write(target.join("layout.json"), layout)?;
    println!("{} parts rasterised into {}", parts.len(), target.display());
    Ok(())
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let result = match args.as_slice() {
        [_, source, target] => run(Path::new(source), Path::new(target)),
        _ => Err("usage: miyoo-rasterize <svg folder> <sprite folder>".into()),
    };
    if let Err(e) = result {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}
