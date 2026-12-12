//! Turns the SVG layers from the Miyoo sprite generators into cropped RGBA
//! PNGs and writes `layout.json`: where each layer sits, its pivot, anchors and
//! provenance, and the draw order.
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

/// The default heavy line round a part, in pixels.
const DEFAULT_LINE: f32 = 2.5;
/// The line's colour.
const INK: [u8; 3] = [5, 7, 12];

/// Lays the line behind everything drawn: a pixel takes more of it the nearer it
/// is to a solid pixel of the part.
fn ring(pixmap: &mut tiny_skia::Pixmap, line_width: f32) {
    let (width, height) = (pixmap.width() as i32, pixmap.height() as i32);
    let solid: Vec<bool> = pixmap.pixels().iter().map(|p| p.alpha() >= 128).collect();
    let reach = line_width.ceil() as i32;
    let pixels = pixmap.pixels_mut();
    for y in 0..height {
        for x in 0..width {
            let at = (y * width + x) as usize;
            let under = pixels[at];
            if under.alpha() == 255 {
                continue;
            }
            let mut nearest = f32::MAX;
            for dy in -reach..=reach {
                for dx in -reach..=reach {
                    let (u, v) = (x + dx, y + dy);
                    if u >= 0 && v >= 0 && u < width && v < height && solid[(v * width + u) as usize]
                    {
                        nearest = nearest.min(((dx * dx + dy * dy) as f32).sqrt());
                    }
                }
            }
            let cover = ((line_width + 0.5 - nearest).clamp(0.0, 1.0) * 255.0).round() as u32;
            if cover == 0 {
                continue;
            }
            // Premultiplied: the pixel over the line.
            let rest = 255 - u32::from(under.alpha());
            let behind = |c: u8| (u32::from(c) * cover / 255 * rest / 255) as u8;
            let alpha = u32::from(under.alpha()) + cover * rest / 255;
            if let Some(mixed) = tiny_skia::PremultipliedColorU8::from_rgba(
                under.red() + behind(INK[0]),
                under.green() + behind(INK[1]),
                under.blue() + behind(INK[2]),
                alpha as u8,
            ) {
                pixels[at] = mixed;
            }
        }
    }
}

/// The smallest rectangle holding every pixel that is not fully transparent.
fn crop(pixmap: &tiny_skia::Pixmap, allow_edges: bool) -> Result<Layer> {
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
    if !allow_edges && (left == 0 || top == 0 || right == full_width || bottom == full_height) {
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

/// How every sprite here was made.
const PROVENANCE: &str = r#"{"method":"code","ai_image_model":false}"#;

fn point_values(node: &Yaml) -> Result<(i64, i64)> {
    match (node[0].as_i64(), node[1].as_i64()) {
        (Some(x), Some(y)) => Ok((x, y)),
        _ => Err("jobs.json: not a point".into()),
    }
}

fn point(node: &Yaml) -> Result<String> {
    let (x, y) = point_values(node)?;
    Ok(format!("[{x},{y}]"))
}

/// The named points, in the order the generator gave them.
fn anchors(node: &Yaml) -> Result<String> {
    let mut items = Vec::new();
    for (name, value) in node.as_hash().ok_or("jobs.json: no anchors")? {
        let name = name.as_str().ok_or("jobs.json: bad anchor name")?;
        items.push(format!("\"{name}\":{}", point(value)?));
    }
    Ok(format!("{{{}}}", items.join(",")))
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
    let scene = jobs["scene"].as_bool().unwrap_or(false);
    let battle = !jobs["origin"].is_badvalue();
    let outline = jobs["outline"].as_f64().unwrap_or(f64::from(DEFAULT_LINE)) as f32;
    fs::create_dir_all(target)?;
    for entry in fs::read_dir(target)? {
        let path = entry?.path();
        if path.extension().is_some_and(|e| e == "png") {
            fs::remove_file(path)?;
        }
    }
    // Part id to its slot and, by view, its pose lines; and the shadow's pose
    // lines. All sorted. Scene layers are keyed by file name instead.
    type Poses = BTreeMap<String, String>;
    let mut parts: BTreeMap<String, (String, BTreeMap<String, Poses>)> = BTreeMap::new();
    let mut shadows = BTreeMap::new();
    let mut scene_layers = BTreeMap::new();
    for job in jobs["jobs"].as_vec().ok_or("no jobs")? {
        let name = text(job, "file")?;
        let pose = if scene { String::new() } else { text(job, "pose")?.to_string() };
        let svg = fs::read(source.join(format!("{name}.svg")))?;
        let part = job["part"].as_str().is_some();
        let layer = render(&svg, width, height)
            .map(|mut pixmap| {
                if part {
                    ring(&mut pixmap, outline);
                }
                pixmap
            })
            .and_then(|pixmap| crop(&pixmap, scene))
            .map_err(|e| format!("{name}: {e}"))?;
        write_png(&target.join(format!("{name}.png")), &layer)?;
        // A battle part has anchors only; the legacy paper doll also has its
        // pivot and label. A scene burst's origin is inside its cropped file.
        let named = match job["part"].as_str() {
            Some(_) if !job["pivot"].is_badvalue() => format!(
                ",\"pivot\":{},\"anchors\":{},\"label_y\":{}",
                point(&job["pivot"])?,
                anchors(&job["anchors"])?,
                job["label_y"].as_i64().ok_or("jobs.json: no label_y")?
            ),
            Some(_) => format!(",\"anchors\":{}", anchors(&job["anchors"])?),
            None => String::new(),
        };
        let origin = if scene && !job["origin"].is_badvalue() {
            let (x, y) = point_values(&job["origin"])?;
            format!(",\"origin\":[{},{}]", x - i64::from(layer.x), y - i64::from(layer.y))
        } else {
            String::new()
        };
        let line = format!(
            "{{\"file\":\"{name}.png\",\"x\":{},\"y\":{}{named}{origin},\"provenance\":{PROVENANCE}}}",
            layer.x, layer.y
        );
        if scene {
            scene_layers.insert(name.to_string(), line);
            continue;
        }
        match job["part"].as_str() {
            Some(id) => {
                let slot = text(job, "slot")?.to_string();
                let view = text(job, "view")?.to_string();
                parts
                    .entry(id.to_string())
                    .or_insert_with(|| (slot, BTreeMap::new()))
                    .1
                    .entry(view)
                    .or_default()
                    .insert(pose, line);
            }
            None => {
                shadows.insert(pose, line);
            }
        }
    }
    if scene {
        let layer_lines: Vec<String> = scene_layers
            .iter()
            .map(|(name, line)| format!("  \"{name}\":{line}"))
            .collect();
        fs::write(
            target.join("layout.json"),
            format!("{{\n \"layers\":{{\n{}\n }}\n}}\n", layer_lines.join(",\n")),
        )?;
        println!("{} scene layers rasterised into {}", scene_layers.len(), target.display());
        return Ok(());
    }
    let poses = |lines: &BTreeMap<String, String>| {
        let items: Vec<String> = lines.iter().map(|(p, l)| format!("\"{p}\":{l}")).collect();
        format!("{{{}}}", items.join(","))
    };
    let part_lines: Vec<String> = parts
        .iter()
        .map(|(id, (slot, views))| {
            let views: Vec<String> = views
                .iter()
                .map(|(view, lines)| format!("\"{view}\":{}", poses(lines)))
                .collect();
            format!(
                "  \"{id}\":{{\"slot\":\"{slot}\",\"views\":{{{}}}}}",
                views.join(",")
            )
        })
        .collect();
    let layout = if battle {
        let mut orders = BTreeMap::new();
        for (stance, slots) in jobs["draw_order"].as_hash().ok_or("no draw_order")? {
            let stance = stance.as_str().ok_or("bad stance in draw_order")?;
            orders.insert(stance.to_string(), format!("[{}]", list(slots).join(",")));
        }
        let order_lines: Vec<String> = orders
            .iter()
            .map(|(stance, slots)| format!("\"{stance}\":{slots}"))
            .collect();
        format!(
            "{{\n \"canvas\":{{\"width\":{width},\"height\":{height}}},\n \"origin\":{},\n \"draw_order\":{{{}}},\n \"shadow\":{},\n \"parts\":{{\n{}\n }}\n}}\n",
            point(&jobs["origin"])?,
            order_lines.join(","),
            poses(&shadows),
            part_lines.join(",\n"),
        )
    } else {
        format!(
            "{{\n \"canvas\":{{\"width\":{width},\"height\":{height}}},\n \"draw_order\":[{}],\n \"reveal_order\":[{}],\n \"left_column\":[{}],\n \"ground\":{},\n \"margin\":{},\n \"shadow\":{},\n \"parts\":{{\n{}\n }}\n}}\n",
            list(&jobs["draw_order"]).join(","),
            list(&jobs["reveal_order"]).join(","),
            list(&jobs["left_column"]).join(","),
            jobs["ground"].as_i64().ok_or("no ground")?,
            jobs["margin"].as_i64().ok_or("no margin")?,
            poses(&shadows),
            part_lines.join(",\n"),
        )
    };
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
