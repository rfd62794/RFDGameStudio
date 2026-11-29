//! The whole screen, as the real screen script and the committed sprites give it,
//! for every chimera the game can roll.

use std::fs;
use std::path::{Path, PathBuf};

use yaml_rust2::YamlLoader;

use super::*;
use crate::contract::{self, Session};
use crate::sprites::{Art, Sprites};

const POSES: [&str; 3] = ["idle", "beaten", "triumph"];

fn host() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn session() -> Session {
    contract::load(&host().join("../.."), &host().join("screens"), "chimera_wilds", 1)
        .expect("the game loads")
}

fn sprites() -> Sprites {
    Sprites::load(&host().join("sprites")).expect("the sprites load")
}

/// Every choice of one part for each slot.
fn combinations(data: &Path) -> Vec<Vec<String>> {
    let text = fs::read_to_string(data).expect("game data");
    let data = YamlLoader::load_from_str(&text).expect("parses").remove(0);
    let mut all: Vec<Vec<String>> = vec![Vec::new()];
    for slot in data["part_slots"].as_vec().expect("slots") {
        let options: Vec<&str> = data["parts"]
            .as_vec()
            .expect("parts")
            .iter()
            .filter(|part| part["slot"] == *slot)
            .map(|part| part["id"].as_str().expect("id"))
            .collect();
        all = all
            .iter()
            .flat_map(|chosen| {
                options.iter().map(|id| {
                    let mut next = chosen.clone();
                    next.push(id.to_string());
                    next
                })
            })
            .collect();
    }
    all
}

/// Puts the screen where it would be after a turn that rolled `ids`.
fn show(session: &Session, ids: &[String], pose: &str, record: u32, roll: u32) {
    let set: mlua::Function = session
        ._lua
        .load(
            r#"return function(state, ids, pose, record, roll)
                 local by_id, chosen = {}, {}
                 for _, part in ipairs(state.data.parts) do by_id[part.id] = part end
                 for i, id in ipairs(ids) do chosen[i] = by_id[id] end
                 local player = state.data.baseline_player
                 state.chimera = assert(generate_chimera(chosen))
                 state.result = resolve_encounter(player.power, player.endurance, state.chimera, roll)
                 state.roll, state.pose = roll, pose
                 state.wins, state.losses = record, record
                 state.figure = state.figure + 1
               end"#,
        )
        .eval()
        .expect("test helper");
    set.call::<()>((session.state.clone(), ids.to_vec(), pose, record, roll))
        .expect("state set");
}

pub fn overlap(a: Rect, b: Rect) -> bool {
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

fn inside(inner: Rect, outer: Rect) -> bool {
    inner.x >= outer.x
        && inner.y >= outer.y
        && inner.x + inner.w <= outer.x + outer.w
        && inner.y + inner.h <= outer.y + outer.h
}

const SCREEN: Rect = Rect::new(0, 0, WIDTH, HEIGHT);

/// No text box leaves the screen, touches another or touches the figure, and the
/// bars are apart from one another.
fn check_boxes(plan: &Plan, canvas: (usize, usize), what: &str) {
    let figure = Rect::new(plan.figure.0, plan.figure.1, canvas.0, canvas.1);
    assert!(inside(figure, SCREEN), "{what}: figure {figure:?}");
    for (i, text) in plan.texts.iter().enumerate() {
        let a = text.rect();
        assert!(inside(a, SCREEN), "{what}: {text:?} leaves the screen");
        for other in &plan.texts[i + 1..] {
            assert!(!overlap(a, other.rect()), "{what}: {text:?} over {other:?}");
        }
        for (fill, _) in &plan.fills {
            assert!(
                !overlap(a, *fill) || inside(a, *fill),
                "{what}: {text:?} crosses the edge of {fill:?}"
            );
        }
    }
    for (i, (fill, _)) in plan.fills.iter().enumerate() {
        assert!(inside(*fill, SCREEN), "{what}: {fill:?}");
        assert!(!overlap(*fill, figure), "{what}: {fill:?} over the figure");
        for (other, _) in &plan.fills[i + 1..] {
            assert!(!overlap(*fill, *other), "{what}: {fill:?} over {other:?}");
        }
    }
}

#[test]
fn the_canvas_fills_the_stage() {
    let sprites = sprites();
    assert_eq!((sprites.width, sprites.height), (STAGE.w, STAGE.h));
}

#[test]
fn nothing_overlaps_or_clips_for_any_chimera() {
    let (session, sprites) = (session(), sprites());
    let canvas = (sprites.width, sprites.height);
    let all = combinations(&host().join("../../games/chimera_wilds/data.yaml"));
    assert_eq!(all.len(), 36, "the game's parts changed");
    for ids in &all {
        for pose in POSES {
            // The longest record and roll the title bar and result line are sized for.
            show(&session, ids, pose, 999, 20);
            let view = session.view().expect("view");
            let figure = view.figure.as_ref().expect("figure");
            let art = sprites.art(&figure.parts, pose, sprites.reveal_steps());
            assert_eq!(art.tags.len(), 6, "{ids:?} {pose}");
            let plan = plan(&view, Some(&art), canvas, true);
            let what = format!("{ids:?} {pose}");
            check_boxes(&plan, canvas, &what);
            let mut named: Vec<&String> = plan.leaders.iter().map(|l| &l.part).collect();
            let mut worn: Vec<&String> = figure.parts.iter().collect();
            named.sort();
            worn.sort();
            assert_eq!(named, worn, "{what}: one line to each part");
            // Every word is on the screen, whole and at the full size.
            let written: Vec<&str> = plan.texts.iter().map(|t| t.text.as_str()).collect();
            let mut expected = vec![view.title.clone(), view.status.clone(), view.footer.clone()];
            expected.extend(view.actions.iter().cloned());
            expected.push(view.result.as_ref().expect("result").text.clone());
            for name in &figure.names {
                expected.extend(wrap(name, COLUMN_WIDTH / 16));
            }
            for text in &expected {
                assert!(written.contains(&text.as_str()), "{what}: {text} is missing");
            }
            assert!(plan.texts.iter().all(|t| t.scale == 2), "{what}: shrunk text");
            // Names stay in their columns.
            for name in plan.texts.iter().filter(|t| t.rect().y > TITLE_BAR.h) {
                let r = name.rect();
                if r.y < RESULT_BAR.y {
                    assert!(
                        inside(r, LEFT_COLUMN) || inside(r, RIGHT_COLUMN),
                        "{what}: {name:?}"
                    );
                }
            }
        }
    }
}

#[test]
fn each_name_is_beside_the_stage_on_its_side_of_the_body() {
    let (session, sprites) = (session(), sprites());
    let all = combinations(&host().join("../../games/chimera_wilds/data.yaml"));
    show(&session, &all[0], "idle", 0, 1);
    let view = session.view().expect("view");
    let parts = &view.figure.as_ref().expect("figure").parts;
    let art = sprites.art(parts, "idle", sprites.reveal_steps());
    let left: Vec<bool> = parts
        .iter()
        .map(|id| art.tags.iter().find(|t| &t.id == id).expect("tag").left)
        .collect();
    // In the game's slot order: head, chest, left arm, right arm, left leg, right leg.
    assert_eq!(left, [true, false, true, false, true, false]);
}

#[test]
fn the_empty_screen_and_a_reveal_fit_too() {
    let (session, sprites) = (session(), sprites());
    let canvas = (sprites.width, sprites.height);
    let view = session.view().expect("view");
    let empty = plan(&view, None, canvas, true);
    // The notice stands where the figure will be, so only the text boxes are checked.
    assert!(view.notice.is_some());
    for (i, text) in empty.texts.iter().enumerate() {
        assert!(inside(text.rect(), SCREEN), "{text:?}");
        assert!(empty.texts[i + 1..].iter().all(|o| !overlap(text.rect(), o.rect())));
    }
    let all = combinations(&host().join("../../games/chimera_wilds/data.yaml"));
    show(&session, &all[0], "beaten", 0, 1);
    let view = session.view().expect("view");
    let parts = &view.figure.as_ref().expect("figure").parts;
    for shown in 1..=sprites.reveal_steps() {
        let art = sprites.art(parts, "idle", shown);
        let plan = plan(&view, Some(&art), canvas, false);
        check_boxes(&plan, canvas, &format!("reveal {shown}"));
        // A name appears with its part, and the result waits for the last one.
        assert_eq!(plan.leaders.len(), shown);
        assert!(!plan.texts.iter().any(|t| t.text.starts_with("Roll ")));
    }
}

/// The part whose picture is on top at a screen pixel, if any part is there.
fn seen<'a>(art: &'a Art, figure: (usize, usize), (x, y): (usize, usize)) -> Option<&'a str> {
    // The first layer is the backdrop; the others go with the tags, back to front.
    let parts = art.layers.iter().skip(1).zip(&art.tags);
    parts.rev().find_map(|(layer, tag)| {
        let col = x.checked_sub(figure.0 + layer.x)?;
        let row = y.checked_sub(figure.1 + layer.y)?;
        let at = (col < layer.width).then_some((row * layer.width + col) * 4 + 3)?;
        (*layer.rgba.get(at)? > 128).then_some(tag.id.as_str())
    })
}

#[test]
fn every_line_ends_on_its_own_part_and_crosses_no_other() {
    let (session, sprites) = (session(), sprites());
    let canvas = (sprites.width, sprites.height);
    let mut problems = Vec::new();
    for ids in &combinations(&host().join("../../games/chimera_wilds/data.yaml")) {
        for pose in POSES {
            show(&session, ids, pose, 0, 1);
            let view = session.view().expect("view");
            let figure = view.figure.as_ref().expect("figure");
            let art = sprites.art(&figure.parts, pose, sprites.reveal_steps());
            let plan = plan(&view, Some(&art), canvas, true);
            for leader in &plan.leaders {
                let part = leader.part.as_str();
                let end = seen(&art, plan.figure, leader.to);
                if end != Some(part) {
                    problems.push(format!("{pose} {part}: ends on {end:?} in {ids:?}"));
                }
                let (from, to) = (leader.from, leader.to);
                let steps = from.0.abs_diff(to.0).max(from.1.abs_diff(to.1));
                let between = |a: usize, b: usize, i: usize| {
                    (a as isize + (b as isize - a as isize) * i as isize / steps as isize) as usize
                };
                for i in 0..=steps {
                    let at = (between(from.0, to.0, i), between(from.1, to.1, i));
                    let Some(other) = seen(&art, plan.figure, at).filter(|o| *o != part) else {
                        continue;
                    };
                    // The chest lies behind a shoulder, which its line may pass over.
                    if part.starts_with("chest") && other == figure.parts[3] {
                        continue;
                    }
                    problems.push(format!("{pose} {part}: crosses {other}"));
                    break;
                }
            }
        }
    }
    problems.sort();
    problems.dedup_by_key(|p| p.split(" in ").next().map(str::to_string));
    assert!(problems.is_empty(), "{}", problems.join("
"));
}
