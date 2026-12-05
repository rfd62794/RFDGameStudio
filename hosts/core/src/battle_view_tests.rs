//! The three battle shots: the wide shot, the comparison card and the impact
//! frame, on the committed battle art and views built here.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use mlua::Lua;
use yaml_rust2::YamlLoader;

use crate::battle_art::{LoadReport, NEAR, WIDE};
use crate::battle_view::{
    self, Battle, Card, Cell, Combatant, Core, Impact, Lead, Panel, Pip, Plate, Row, Shot,
};
use crate::contract::{Figure, More, Skin};
use crate::layout::{screen_tests::host, Plan, Rect, HEIGHT, PROMPT_EDGE, WIDTH};
use crate::render::Canvas;
use crate::shots::{self, Strike};
use crate::sprites::Sprites;

const STARTER: [&str; 6] = ["head_basic", "chest_basic", "arm_basic", "arm_pile", "leg_basic", "leg_sprint"];
const OTHER: [&str; 6] = ["head_iron", "chest_light", "arm_basic", "arm_pile", "leg_basic", "leg_sprint"];
const SLOTS: [&str; 6] = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"];
const LABELS: [&str; 6] = ["HD", "CH", "LA", "RA", "LL", "RL"];
const ATTACKS: [&str; 5] = ["guard", "jab", "cross", "kick", "ram"];
const MIB: usize = 1024 * 1024;

fn sprites_dir() -> PathBuf {
    host().join("sprites")
}

fn load() -> Sprites {
    Sprites::load(&sprites_dir()).expect("the sprites load")
}

fn used(size: &str) -> Vec<String> {
    let text = fs::read_to_string(sprites_dir().join("battle/used.json")).expect("used.json");
    let used = YamlLoader::load_from_str(&text).expect("parses").remove(0);
    used[size].as_vec().expect("a list").iter().map(|s| s.as_str().expect("a name").to_string()).collect()
}

fn figure(parts: &[&str], pose: &str, mirror: bool) -> Figure {
    let ids: Vec<String> = parts.iter().map(|id| id.to_string()).collect();
    Figure { names: ids.clone(), parts: ids, pose: pose.into(), key: None, view: "front".into(), mirror, broken: Vec::new() }
}

fn combatant(parts: &[&str], pose: &str, mirror: bool, long: bool) -> Combatant {
    let (owner, short) = if long { ("W".repeat(24), "W".repeat(12)) } else { ("YOU".to_string(), "82/100".to_string()) };
    Combatant {
        owner,
        core: Core { text: "82/100".into(), short: Some(short), share: 70, exposed: false },
        figure: figure(parts, pose, mirror),
        pips: SLOTS
            .iter()
            .zip(LABELS)
            .enumerate()
            .map(|(i, (slot, label))| Pip { slot: slot.to_string(), label: label.into(), share: (i as u8 * 20) % 101 })
            .collect(),
        marked: None,
        clip: None,
    }
}

fn buttons(items: &[&str]) -> Panel {
    Panel::Buttons { items: items.iter().map(|s| s.to_string()).collect(), focus: 1, more: More::default() }
}

fn lines(items: &[&str]) -> Panel {
    Panel::Lines { lines: items.iter().map(|s| s.to_string()).collect(), more: More::default() }
}

fn grid(long: bool) -> Panel {
    let title = if long { "W".repeat(30) } else { "Rake".to_string() };
    let cells = (0..4)
        .map(|i| Cell { title: title.clone(), note: "12/12".into(), detail: format!("Left arm {i}"), enabled: i != 3 })
        .collect();
    Panel::Grid { cells, focus: 2, more: More::default() }
}

fn card(long: bool) -> Card {
    let word = |n: usize| "W".repeat(n);
    let mine = ["100", "235", "55", "85", "35"];
    let theirs = ["125", "235", "55", "90", "30"];
    Card {
        title: if long { "W".repeat(40) } else { "TALE OF THE TAPE".into() },
        rows: (0..5)
            .map(|i| Row {
                label: if long { "WWWWWWWWWWWW".into() } else { ["CORE", "BODY", "TOP HIT", "SPEED", "AIM"][i].into() },
                mine: if long { word(8) } else { mine[i].into() },
                theirs: if !long { theirs[i].into() } else if i % 2 == 0 { word(1) } else { word(8) },
                mine_share: [100, 55, 0, 70, 30][i],
                theirs_share: [80, 100, 20, 0, 90][i],
                lead: [Lead::Mine, Lead::Theirs, Lead::Both, Lead::Mine, Lead::Theirs][i],
            })
            .collect(),
        mine: Plate { name: if long { "W".repeat(40) } else { "YOU".into() }, line: if long { "W".repeat(60) } else { "PISTON SLAM".into() } },
        theirs: Plate { name: if long { "W".repeat(40) } else { "RIVAL 1".into() }, line: if long { "W".repeat(60) } else { "PISTON SLAM".into() } },
    }
}

fn impact(by_theirs: bool, from: &str, to: &str, glancing: bool, long: bool) -> Impact {
    Impact { by_theirs, from: from.into(), to: to.into(), amount: if long { "-1234567".into() } else { "-12".into() }, glancing }
}

/// A view of `shot` between `mine` and `theirs`, as the screen would send it.
fn battle(shot: Shot, mine: Combatant, theirs: Combatant, long: bool) -> Battle {
    let words = |short: &str| if long { "W".repeat(200) } else { short.to_string() };
    Battle {
        mine,
        theirs,
        message: words("What will you do?"),
        speaker: None,
        panel: match shot {
            Shot::Wide => buttons(&["Fight", "Skill", "Inspect"]),
            Shot::Card => buttons(&["Fight", "Inspect"]),
            Shot::Impact => lines(&["A: next  (2 of 4)"]),
        },
        shot: Some(shot),
        foreground: None,
        impact: (shot == Shot::Impact).then(|| impact(false, "right_arm", "head", false, long)),
        card: (shot == Shot::Card).then(|| card(long)),
    }
}

fn plain_battle(shot: Shot, mine: &[&str], theirs: &[&str], pose: [&str; 2], long: bool) -> Battle {
    battle(shot, combatant(mine, pose[0], false, long), combatant(theirs, pose[1], true, long), long)
}

/// A host's sprites with everything the fight of `STARTER` against `OTHER` can ask
/// for decoded, once for all the tests that only look.
fn shared() -> &'static Sprites {
    static SHARED: OnceLock<Sprites> = OnceLock::new();
    SHARED.get_or_init(|| {
        let mut sprites = load();
        let mut wide = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
        wide.foreground = Some("foreground-a".into());
        let mut glance = plain_battle(Shot::Impact, &STARTER, &OTHER, ["jab", "struck"], false);
        glance.impact = Some(impact(false, "right_arm", "head", true, false));
        for shot in [wide, plain_battle(Shot::Card, &STARTER, &OTHER, ["guard", "guard"], false), glance] {
            sprites.show_battle(&shot).expect("prepared");
        }
        sprites.show_battle(&plain_battle(Shot::Impact, &STARTER, &OTHER, ["jab", "struck"], false)).expect("prepared");
        sprites
    })
}

fn plan<'a>(battle: &Battle, sprites: &'a Sprites, skin: Skin) -> Plan<'a> {
    shots::plan(battle, battle.shot.expect("a shot"), sprites, skin)
}

fn draw(plan: &Plan) -> Canvas {
    let mut canvas = Canvas::new();
    canvas.draw(plan, None);
    canvas
}

fn rgb(canvas: &Canvas) -> Vec<u8> {
    canvas.pixels.iter().flat_map(|p| [(p >> 16) as u8, (p >> 8) as u8, *p as u8]).collect()
}

/// Every text is on the screen and no two overlap, but for a shadow under its word.
fn assert_texts_clear(plan: &Plan, what: &str) {
    let rects: Vec<(Rect, &str, u32)> =
        plan.texts.iter().filter(|t| !t.text.is_empty()).map(|t| (t.rect(), t.text.as_str(), t.colour)).collect();
    for (rect, text, _) in &rects {
        assert!(rect.x + rect.w <= WIDTH && rect.y + rect.h <= HEIGHT, "{what}: {text:?} runs off the screen: {rect:?}");
    }
    let apart = |a: &Rect, b: &Rect| a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    for (i, (a, ta, ca)) in rects.iter().enumerate() {
        for (b, tb, cb) in &rects[i + 1..] {
            if *ca == PROMPT_EDGE || *cb == PROMPT_EDGE {
                continue;
            }
            assert!(apart(a, b), "{what}: {ta:?} {a:?} overlaps {tb:?} {b:?}");
        }
    }
}

const FIGHTS: [(&[&str; 6], &[&str; 6]); 2] = [(&STARTER, &OTHER), (&OTHER, &STARTER)];

#[test]
fn text_is_on_screen_and_apart_in_every_shot_stance_body_and_side() {
    let sprites = shared();
    let mut checked = 0;
    let long_label = "W".repeat(30);
    for (mine, theirs) in FIGHTS {
        for long in [false, true] {
            for skin in [Skin::Pocket, Skin::Plain] {
                for stance in used(WIDE) {
                    for panel in [buttons(&["Fight", "Skill", "Inspect"]), buttons(&[long_label.as_str(); 3]), grid(long), lines(&["a", "b", "c", "d"])] {
                        let mut view = plain_battle(Shot::Wide, mine, theirs, [&stance, &stance], long);
                        view.panel = panel;
                        assert_texts_clear(&plan(&view, sprites, skin), &format!("wide {stance} long={long}"));
                        view.message = "One more thing to say here".into();
                        assert_texts_clear(&plan(&view, sprites, skin), &format!("wide {stance} two lines"));
                        checked += 1;
                    }
                }
                for stance in used(NEAR) {
                    let view = plain_battle(Shot::Card, mine, theirs, [&stance, &stance], long);
                    assert_texts_clear(&plan(&view, sprites, skin), &format!("card {stance} long={long}"));
                    let view = plain_battle(Shot::Impact, mine, theirs, [&stance, "struck"], long);
                    assert_texts_clear(&plan(&view, sprites, skin), &format!("impact {stance} long={long}"));
                    checked += 2;
                }
            }
        }
    }
    println!("{checked} views laid out");
}

#[test]
fn the_amount_is_below_the_header_and_on_screen_for_every_target() {
    let sprites = shared();
    for by_theirs in [false, true] {
        for from in SLOTS.iter().chain(&["core"]) {
            for to in SLOTS.iter().chain(&["core"]) {
                for long in [false, true] {
                    let mut view = plain_battle(Shot::Impact, &STARTER, &OTHER, ["jab", "struck"], long);
                    view.impact = Some(impact(by_theirs, from, to, false, long));
                    let plan = plan(&view, sprites, Skin::Pocket);
                    let amount = plan.texts.iter().find(|t| t.scale >= 3 && t.colour != PROMPT_EDGE).expect("the amount");
                    let rect = amount.rect();
                    assert!(rect.y > shots::HEADER_END, "{rect:?} is in the header");
                    assert!(rect.x + rect.w <= WIDTH && rect.y + rect.h <= HEIGHT, "{rect:?}");
                }
            }
        }
    }
}

fn solid_rows(plan: &Plan) -> Vec<(isize, isize)> {
    let mut points = Vec::new();
    for placed in &plan.placed {
        for layer in &placed.art.layers {
            for row in 0..layer.height() {
                for col in 0..layer.width() {
                    if layer.pixel(col, row)[3] > 0 {
                        points.push((placed.at.0 + (layer.x + col) as isize, placed.at.1 + (layer.y + row) as isize));
                    }
                }
            }
        }
    }
    points
}

#[test]
fn in_the_wide_shot_no_fighter_pixel_falls_in_the_header_or_a_panel() {
    let sprites = shared();
    for (mine, theirs) in FIGHTS {
        for a in used(WIDE) {
            for b in used(WIDE) {
                let view = plain_battle(Shot::Wide, mine, theirs, [&a, &b], false);
                let plan = plan(&view, sprites, Skin::Pocket);
                for (x, y) in solid_rows(&plan) {
                    assert!(y >= shots::HEADER_END as isize, "{a} {b}: a fighter pixel at {x},{y} is in the header");
                    assert!(y < shots::FULL_MESSAGE_Y as isize, "{a} {b}: a fighter pixel at {x},{y} reaches the message and the panels");
                }
            }
        }
    }
}

#[test]
fn negative_origins_clip_without_panic_and_agree_with_the_whole_picture() {
    let sprites = shared();
    let view = plain_battle(Shot::Card, &STARTER, &OTHER, ["guard", "guard"], false);
    let art = sprites.battle_art().expect("art");
    let mine = &view.mine.figure;
    let draw_at = |at: (isize, isize)| {
        let mut canvas = Canvas::new();
        let placed = art.art(NEAR, mine, "guard");
        let moved = Plan { placed: vec![crate::layout::Placed { at, art: placed, mark: None }], ..Plan::default() };
        canvas.draw(&moved, None);
        canvas
    };
    let whole = draw_at((100, 100));
    for shift in [(-120isize, -130isize), (-400, -400), (300, 200), (700, 500), (-30, 150), (500, -20)] {
        let clipped = draw_at((100 + shift.0, 100 + shift.1));
        for y in 0..HEIGHT {
            for x in 0..WIDTH {
                let (sx, sy) = (x as isize - shift.0, y as isize - shift.1);
                let seen = clipped.pixels[y * WIDTH + x];
                if (0..WIDTH as isize).contains(&sx) && (0..HEIGHT as isize).contains(&sy) {
                    assert_eq!(seen, whole.pixels[sy as usize * WIDTH + sx as usize], "{shift:?} at {x},{y}");
                } else {
                    // The figure's canvas lies wholly inside the screen in `whole`: nothing is there.
                    assert_eq!(seen, 0xFF10_1418, "{shift:?} at {x},{y}");
                }
            }
        }
    }
}

#[test]
fn each_stances_draw_order_is_followed_mirrored_too() {
    let sprites = shared();
    for (size, shot) in [(WIDE, Shot::Wide), (NEAR, Shot::Card)] {
        let text = fs::read_to_string(sprites_dir().join("battle").join(size).join("layout.json")).expect("layout");
        let layout = YamlLoader::load_from_str(&text).expect("parses").remove(0);
        for stance in used(size) {
            let order: Vec<&str> = layout["draw_order"][stance.as_str()]
                .as_vec()
                .expect("an order")
                .iter()
                .map(|slot| slot.as_str().expect("a slot"))
                .collect();
            for mirror in [false, true] {
                let mut view = plain_battle(shot, &STARTER, &OTHER, [&stance, &stance], false);
                view.mine.figure.mirror = mirror;
                let plan = plan(&view, sprites, Skin::Plain);
                let seen: Vec<&str> = plan.placed[0]
                    .art
                    .layers
                    .iter()
                    .filter_map(|layer| layer.part.as_deref())
                    .map(|id| sprites.slot_of(id).expect("a slot"))
                    .collect();
                let expected: Vec<&str> = order.iter().copied().filter(|slot| seen.contains(slot)).collect();
                assert_eq!(seen, expected, "{size} {stance} mirror={mirror}");
                assert_eq!(seen.len(), 6, "every worn part has a picture");
                assert!(plan.placed[0].art.layers[0].part.is_none(), "the shadow is under the parts");
            }
        }
    }
}

fn source(name: &str) -> Vec<u32> {
    let sprite = crate::sprites::picture(&sprites_dir().join("battle/scene").join(name)).expect("picture");
    sprite
        .rgba
        .chunks_exact(4)
        .map(|p| 0xFF00_0000 | u32::from(p[0]) << 16 | u32::from(p[1]) << 8 | u32::from(p[2]))
        .collect()
}

#[test]
fn background_pixels_equal_the_source_where_nothing_is_drawn() {
    let sprites = shared();
    let wide = source("backdrop-wide.png");
    for foreground in [None, Some("foreground-a")] {
        let mut view = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
        view.foreground = foreground.map(str::to_string);
        let canvas = draw(&plan(&view, sprites, Skin::Pocket));
        // Between the header and the fighters' heads nothing is drawn.
        for y in 56..170 {
            assert_eq!(canvas.pixels[y * WIDTH..(y + 1) * WIDTH], wide[y * WIDTH..(y + 1) * WIDTH], "row {y} foreground {foreground:?}");
        }
        if foreground.is_some() {
            let clean = draw(&plan(&plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false), sprites, Skin::Pocket));
            let changed = canvas.pixels.iter().zip(&clean.pixels).filter(|(a, b)| a != b).count();
            assert!(changed > 3_000, "the foreground figure is drawn: {changed} pixels differ");
        }
    }
    // The picture alone, with nothing over it, is the source in every row.
    let art = sprites.battle_art().expect("art");
    let alone = Plan { scene: art.wide(None), ..Plan::default() };
    assert_eq!(draw(&alone).pixels, wide);
    let pit = source("backdrop-pit.png");
    let impact = Plan { scene: art.pit(false), ..Plan::default() };
    assert_eq!(draw(&impact).pixels, pit);
    let dimmed = Plan { scene: art.pit(true), ..Plan::default() };
    let expected: Vec<u32> = pit.iter().map(|p| 0xFF00_0000 | ((p >> 1) & 0x007F_7F7F)).collect();
    assert_eq!(draw(&dimmed).pixels, expected, "the pit is dimmed once, at load");
}

#[test]
fn composing_happens_once_per_foreground_change() {
    let mut sprites = load();
    let mut view = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
    let composes = |sprites: &Sprites| sprites.battle_art().expect("art").composes();
    sprites.show_battle(&view).expect("no foreground");
    assert_eq!(composes(&sprites), 0);
    view.foreground = Some("foreground-a".into());
    for _ in 0..3 {
        sprites.show_battle(&view).expect("foreground");
    }
    assert_eq!(composes(&sprites), 1);
    view.foreground = None;
    sprites.show_battle(&view).expect("absent again");
    assert_eq!(composes(&sprites), 1);
    view.foreground = Some("foreground-a".into());
    sprites.show_battle(&view).expect("back");
    assert_eq!(composes(&sprites), 2);
    // Other shots leave the composed picture alone.
    sprites.show_battle(&plain_battle(Shot::Card, &STARTER, &OTHER, ["guard", "guard"], false)).expect("card");
    sprites.show_battle(&view).expect("wide");
    assert_eq!(composes(&sprites), 2);
}

#[test]
fn a_shot_with_no_battle_folder_or_an_unknown_layer_is_an_error() {
    let mut sprites = load();
    let mut view = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
    view.foreground = Some("no-such-layer".into());
    let error = sprites.show_battle(&view).expect_err("an unknown layer").to_string();
    assert!(error.contains("no-such-layer"), "{error}");
    let mut view = plain_battle(Shot::Impact, &STARTER, &OTHER, ["jab", "struck"], false);
    view.impact = Some(impact(false, "tail", "head", false, false));
    let error = sprites.show_battle(&view).expect_err("an unknown slot").to_string();
    assert!(error.contains("tail"), "{error}");

    let dir = std::env::temp_dir().join(format!("battle-shot-no-folder-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    copy_without_battle(&sprites_dir(), &dir);
    let mut bare = Sprites::load(&dir).expect("sprites without a battle folder load");
    let view = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
    let error = bare.show_battle(&view).expect_err("no folder").to_string();
    assert!(error.contains("battle folder"), "{error}");
    // A view with no shot needs nothing from it.
    let mut plain = view;
    plain.shot = None;
    assert_eq!(bare.show_battle(&plain).expect("no shot"), None);
    let _ = fs::remove_dir_all(&dir);
}

fn copy_without_battle(from: &Path, to: &Path) {
    fs::create_dir_all(to).expect("folder");
    for entry in fs::read_dir(from).expect("source folder") {
        let path = entry.expect("entry").path();
        let name = path.file_name().expect("name");
        if name == "battle" {
            continue;
        }
        if path.is_dir() {
            copy_without_battle(&path, &to.join(name));
        } else {
            fs::copy(&path, to.join(name)).expect("copied");
        }
    }
}

#[test]
fn held_bytes_stay_inside_the_budgets_and_the_logs_say_what_was_loaded() {
    let mut sprites = load();
    let first = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
    let report = sprites.show_battle(&first).expect("loads").expect("a report");
    // Twelve worn parts in the listed stances of two sizes, their shadows and the wide picture.
    let listed = used(WIDE).len() + used(NEAR).len();
    let worn = {
        let mut ids: Vec<&str> = STARTER.iter().chain(&OTHER).copied().collect();
        ids.sort_unstable();
        ids.dedup();
        ids.len()
    };
    assert_eq!(report.files, worn * listed + listed + 1, "{report:?}");
    let lines = sprites.battle_log(report);
    assert_eq!(lines.len(), 2);
    assert!(lines[0].starts_with(&format!("battle_load files {} bytes {} ms ", report.files, report.bytes)), "{}", lines[0]);
    let (held, rss) = lines[1].strip_prefix("battle_mem held_bytes ").and_then(|rest| rest.split_once(" rss_kb ")).expect("battle_mem");
    assert_eq!(held.parse::<usize>().expect("a number"), sprites.held_bytes());
    assert!(rss == "-" || rss.parse::<usize>().is_ok(), "{rss}");
    println!("{}\n{}", lines[0], lines[1]);

    // The whole fight: every shot's pictures, the foreground and the glancing burst.
    let mut wide = first;
    wide.foreground = Some("foreground-a".into());
    let mut glance = plain_battle(Shot::Impact, &STARTER, &OTHER, ["jab", "struck"], false);
    glance.impact = Some(impact(false, "right_arm", "head", true, false));
    let all = [wide, plain_battle(Shot::Card, &STARTER, &OTHER, ["guard", "guard"], false), glance, plain_battle(Shot::Impact, &STARTER, &OTHER, ["jab", "struck"], false)];
    for view in &all {
        sprites.show_battle(view).expect("loads");
    }
    let art = sprites.battle_art().expect("art");
    println!("battle part layers {} bytes, all held {} bytes, with the full-size art {} bytes", art.part_bytes(), art.held_bytes(), sprites.held_bytes());
    assert!(art.part_bytes() <= 4 * MIB + MIB / 2, "{}", art.part_bytes());
    assert!(sprites.held_bytes() <= 16 * MIB, "{}", sprites.held_bytes());

    // Nothing more is decoded for the same fight, and a different body drops the old parts.
    let again = sprites.show_battle(&all[0]).expect("loads").expect("a report");
    assert_eq!(again, LoadReport { ms: again.ms, ..LoadReport::default() });
    assert!(sprites.battle_log(again).is_empty());
    let other = plain_battle(Shot::Wide, &["head_tactical", "chest_heavy", "arm_grab", "arm_pile", "leg_stomp", "leg_sprint"], &["head_tactical", "chest_heavy", "arm_grab", "arm_pile", "leg_stomp", "leg_sprint"], ["guard", "guard"], false);
    sprites.show_battle(&other).expect("loads");
    let art = sprites.battle_art().expect("art");
    assert!(art.part_bytes() <= 4 * MIB + MIB / 2, "{}", art.part_bytes());
    let drawn = art.art(WIDE, &other.mine.figure, "guard");
    assert_eq!(drawn.layers.len(), 7, "six parts and a shadow");
    // Of the first fight's bodies only the two parts the new one shares are still held.
    let old = art.art(WIDE, &all[0].mine.figure, "guard");
    assert_eq!(old.layers.len(), 3, "the shadow and the shared arm_pile and leg_sprint");
}

#[test]
fn the_worst_case_of_every_part_worn_stays_inside_the_part_layer_budget() {
    let mut sprites = load();
    let every = ["head_basic", "head_iron", "head_tactical", "chest_basic", "chest_heavy", "chest_light", "arm_basic", "arm_grab", "arm_pile", "leg_basic", "leg_stomp", "leg_sprint"];
    let view = plain_battle(Shot::Wide, &every, &every, ["guard", "guard"], false);
    sprites.show_battle(&view).expect("loads");
    let art = sprites.battle_art().expect("art");
    println!("all twelve parts in every listed stance: {} bytes", art.part_bytes());
    assert!(art.part_bytes() <= 4 * MIB + MIB / 2, "{}", art.part_bytes());
    assert!(sprites.held_bytes() <= 16 * MIB, "{}", sprites.held_bytes());
}

#[test]
fn a_stance_outside_used_json_is_never_loaded() {
    let mut sprites = load();
    // Stances the art can draw but the game does not use.
    let mut view = plain_battle(Shot::Card, &STARTER, &OTHER, ["down", "triumph"], false);
    sprites.show_battle(&view).expect("loads");
    view.shot = Some(Shot::Wide);
    view.mine.figure.pose = "struck".into();
    sprites.show_battle(&view).expect("loads");
    let art = sprites.battle_art().expect("art");
    let wide_used = used(WIDE);
    let near_used = used(NEAR);
    for file in art.opened() {
        let Some((size, name)) = file.split_once('/') else { continue };
        if size != WIDE && size != NEAR {
            continue;
        }
        let stance = name.trim_end_matches(".png").rsplit('-').next().expect("a stance");
        let listed = if size == WIDE { &wide_used } else { &near_used };
        assert!(listed.iter().any(|s| s == stance), "{file} is of a stance used.json does not list for {size}");
    }
    assert!(!art.opened().iter().any(|f| f.starts_with("s75/") && ["-down", "-triumph", "-duck", "-hit"].iter().any(|s| f.contains(s))), "{:?}", art.opened());
    assert!(!art.opened().iter().any(|f| f.starts_with("s55/") && f.contains("-struck")), "{:?}", art.opened());
    // Asked for in a size that does not list it, a stance draws nothing.
    assert!(art.art(NEAR, &view.theirs.figure, "triumph").layers.is_empty());
    assert!(art.art(WIDE, &view.mine.figure, "struck").layers.is_empty());
    // And the sizes' own listing is all there is: s100 lists none, so it has no art at all.
    assert!(art.canvas("s100").is_none());
}

#[test]
fn blended_fighter_pixels_stay_inside_design_10_2() {
    let sprites = shared();
    let blended = |plan: &Plan, take: usize| -> usize {
        plan.placed.iter().take(take).flat_map(|p| &p.art.layers).map(|l| l.width() * l.height()).sum()
    };
    let (mut wide, mut card, mut hit) = (0, 0, 0);
    for (mine, theirs) in FIGHTS {
        for a in used(WIDE) {
            for b in used(WIDE) {
                let view = plain_battle(Shot::Wide, mine, theirs, [&a, &b], false);
                wide = wide.max(blended(&plan(&view, sprites, Skin::Plain), 2));
            }
        }
        let view = plain_battle(Shot::Card, mine, theirs, ["guard", "guard"], false);
        card = card.max(blended(&plan(&view, sprites, Skin::Plain), 2));
        for stance in ATTACKS {
            for by_theirs in [false, true] {
                let poses = if by_theirs { ["struck", stance] } else { [stance, "struck"] };
                let mut view = plain_battle(Shot::Impact, mine, theirs, poses, false);
                view.impact = Some(impact(by_theirs, "right_arm", "head", false, false));
                let plan = plan(&view, sprites, Skin::Plain);
                assert_eq!(plan.placed.len(), 3, "two fighters and the burst");
                hit = hit.max(blended(&plan, 2));
                let burst = &plan.placed[2].art.layers[0];
                assert!(burst.width() * burst.height() <= 45_000, "{}x{}", burst.width(), burst.height());
                assert!(burst.width() <= 210 && burst.height() <= 210);
            }
        }
    }
    println!("blended fighter pixels, worst pair: wide {wide}, card {card}, impact {hit}");
    assert!(wide <= 70_000, "{wide}");
    assert!(card <= 110_000, "{card}");
    assert!(hit <= 120_000, "{hit}");
}

#[test]
fn a_blow_lands_eighteen_pixels_past_its_strike_unless_the_limits_stop_it() {
    let sprites = shared();
    let art = sprites.battle_art().expect("art");
    let (mut exact, mut stopped) = (0, Vec::new());
    for (mine, theirs) in FIGHTS {
        for stance in ATTACKS {
            for by_theirs in [false, true] {
                for from in SLOTS.iter().chain(&["core"]) {
                    for to in SLOTS.iter().chain(&["core"]) {
                        let poses = if by_theirs { ["struck", stance] } else { [stance, "struck"] };
                        let mut view = plain_battle(Shot::Impact, mine, theirs, poses, false);
                        let blow = impact(by_theirs, from, to, false, false);
                        view.impact = Some(impact(by_theirs, from, to, false, false));
                        let at: Strike = shots::strike(art, &view, &blow);
                        let (attacker, defender) = (at.origins[at.attacker], at.origins[1 - at.attacker]);
                        assert_eq!(defender.1, attacker.1, "only the sideways position moves");
                        let gap = (defender.0 - attacker.0).abs();
                        assert!(gap >= shots::APART, "{gap} apart");
                        if by_theirs {
                            assert!(defender.0 >= shots::FAR_LEFT);
                        } else {
                            assert!(defender.0 <= shots::FAR_RIGHT);
                        }
                        let past = if by_theirs { at.from.0 - at.target.0 } else { at.target.0 - at.from.0 };
                        if at.stopped {
                            stopped.push(format!("{} {stance} {from} -> {to}: {past}", if by_theirs { "theirs" } else { "mine" }));
                        } else {
                            assert!((past - shots::STRIKE_PAST).abs() <= 1, "{stance} {from} -> {to}: {past}");
                            exact += 1;
                        }
                    }
                }
            }
        }
    }
    println!("{exact} blows land 18 pixels past their strike; {} are stopped by the limits:", stopped.len());
    for line in &stopped {
        println!("  stopped {line}");
    }
    assert!(exact > 0);
}

#[test]
fn the_impact_frame_draws_the_defender_then_the_attacker_then_the_burst() {
    let sprites = shared();
    for by_theirs in [false, true] {
        for glancing in [false, true] {
            let poses = if by_theirs { ["struck", "jab"] } else { ["jab", "struck"] };
            let mut view = plain_battle(Shot::Impact, &STARTER, &OTHER, poses, false);
            view.impact = Some(impact(by_theirs, "right_arm", "head", glancing, false));
            let plan = plan(&view, sprites, Skin::Pocket);
            let owners: Vec<bool> = plan.placed.iter().take(2).map(|p| p.art.mirror).collect();
            // The mirrored creature is theirs; it is drawn first when yours strikes.
            assert_eq!(owners, if by_theirs { [false, true] } else { [true, false] });
            let burst = &plan.placed[2];
            let (sprite_w, sprite_h) = (burst.art.layers[0].width(), burst.art.layers[0].height());
            let (centre_x, centre_y) = (burst.at.0 + sprite_w as isize / 2, burst.at.1 + sprite_h as isize / 2);
            let at = shots::strike(sprites.battle_art().expect("art"), &view, view.impact.as_ref().expect("impact"));
            assert!((centre_x - at.target.0).abs() <= 2 && (centre_y - at.target.1).abs() <= 2, "burst {centre_x},{centre_y} target {:?}", at.target);
            let wanted = if glancing { 102 } else { 152 };
            assert_eq!(sprite_w, wanted, "a glancing blow has the smaller burst");
            let canvas = draw(&plan);
            assert_eq!(canvas.pixels.len(), WIDTH * HEIGHT);
        }
    }
}

#[test]
fn marks_and_broken_parts_work_at_every_size() {
    let sprites = shared();
    for (shot, pose) in [(Shot::Wide, "guard"), (Shot::Card, "guard")] {
        let mut marked = plain_battle(shot, &STARTER, &OTHER, [pose, pose], false);
        marked.mine.marked = Some("head_basic".into());
        marked.theirs.marked = Some("core".into());
        marked.mine.figure.broken = vec!["arm_pile".into()];
        let plain = plain_battle(shot, &STARTER, &OTHER, [pose, pose], false);
        let (with, without) = (draw(&plan(&marked, sprites, Skin::Plain)), draw(&plan(&plain, sprites, Skin::Plain)));
        assert_ne!(with.pixels, without.pixels, "{shot:?}: the ring, the diamond and the grey part show");
        let colours: Vec<u32> = with.pixels.iter().copied().filter(|p| *p == crate::battle::MARKS[0] || *p == crate::battle::MARKS[1]).collect();
        assert!(!colours.is_empty(), "{shot:?}: the marks are drawn in their colours");
    }
}

fn golden_dir() -> PathBuf {
    host().join("tests/golden_battle_view")
}

fn decode(png_bytes: &[u8]) -> (u32, u32, Vec<u8>) {
    let mut reader = png::Decoder::new(png_bytes).read_info().expect("png header");
    let mut data = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut data).expect("png data");
    data.truncate(info.buffer_size());
    (info.width, info.height, data)
}

/// The frame against `<name>.png` in the golden folder; `UPDATE_GOLDEN=1` rewrites it.
fn golden(name: &str, canvas: &Canvas) {
    let path = golden_dir().join(format!("{name}.png"));
    let png = canvas.to_png().expect("encodes");
    if std::env::var("UPDATE_GOLDEN").is_ok_and(|v| v == "1") {
        fs::create_dir_all(golden_dir()).expect("folder");
        fs::write(&path, &png).expect("written");
    }
    let expected = fs::read(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    let (want, have) = (decode(&expected), decode(&png));
    assert_eq!((want.0, want.1), (have.0, have.1), "{name}: size");
    let changed = want.2.chunks_exact(3).zip(have.2.chunks_exact(3)).filter(|(a, b)| a != b).count();
    assert_eq!(changed, 0, "{name}: {changed} pixels differ from {}", path.display());
    assert_eq!(rgb(canvas), have.2, "{name}");
}

fn marked(mut view: Battle) -> Battle {
    view.mine.marked = Some("arm_pile".into());
    view.theirs.marked = Some("core".into());
    view
}

#[test]
fn the_shots_match_their_golden_frames() {
    let sprites = shared();
    let frame = |view: &Battle| draw(&plan(view, sprites, Skin::Pocket));
    let wide = |panel: Panel, message: &str, foreground: Option<&str>| {
        let mut view = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
        view.panel = panel;
        view.message = message.into();
        view.foreground = foreground.map(str::to_string);
        view
    };
    golden("wide-compact", &frame(&wide(buttons(&["Fight", "Skill", "Inspect"]), "What will you do?", Some("foreground-a"))));
    golden("wide-full-panel", &frame(&wide(grid(false), "Pick a move.", Some("foreground-a"))));
    golden("wide-foreground", &frame(&marked(wide(lines(&["A: next  (2 of 4)"]), "Piston Slam hits the head and then some more words here", Some("foreground-a")))));
    golden("wide-no-foreground", &frame(&wide(buttons(&["Fight", "Skill", "Inspect"]), "What will you do?", None)));
    golden("card", &frame(&plain_battle(Shot::Card, &STARTER, &OTHER, ["guard", "guard"], false)));
    let hit = |by_theirs: bool, glancing: bool| {
        let poses = if by_theirs { ["struck", "jab"] } else { ["jab", "struck"] };
        let mut view = plain_battle(Shot::Impact, &STARTER, &OTHER, poses, false);
        view.impact = Some(impact(by_theirs, "right_arm", "head", glancing, false));
        view.message = "Pile Driver! Foe HEAD takes 12.".into();
        view
    };
    golden("impact-mine", &frame(&hit(false, false)));
    golden("impact-theirs", &frame(&hit(true, false)));
    golden("impact-glancing", &frame(&hit(false, true)));
}

/// A screen script that shows each shot in turn, as the Lua of a real screen would.
const FIXTURE: &str = r#"
local function figure(parts, pose, mirror)
  return { parts = parts, names = parts, pose = pose, mirror = mirror, broken = {} }
end
local function side(owner, parts, pose, mirror)
  local pips = {}
  for i, slot in ipairs({ "head", "chest", "left_arm", "right_arm", "left_leg", "right_leg" }) do
    pips[i] = { slot = slot, label = slot:sub(1, 2), share = 80 }
  end
  return { owner = owner, core = { text = "82/100", short = "82/100", share = 80, exposed = false },
           figure = figure(parts, pose, mirror), pips = pips }
end
local body = { "head_basic", "chest_basic", "arm_basic", "arm_pile", "leg_basic", "leg_sprint" }
local function battle(shot, extra)
  local view = { shot = shot, mine = side("YOU", body, "guard", false), theirs = side("RIVAL", body, "guard", true),
                 message = "What will you do?", panel = { kind = "buttons", items = { "Fight", "Inspect" }, focus = 1 } }
  for k, v in pairs(extra or {}) do view[k] = v end
  return view
end
local views = {
  function() return battle("wide", { foreground = FOREGROUND }) end,
  function() return battle("card", { card = { title = "TALE OF THE TAPE",
      rows = { { label = "CORE", mine = "100", theirs = "125", mine_share = 80, theirs_share = 100, lead = "theirs" } },
      mine = { name = "YOU", line = "PISTON SLAM" }, theirs = { name = "RIVAL", line = "PISTON SLAM" } } }) end,
  function() local v = battle("impact", { impact = { by = "mine", from = "right_arm", to = "head", amount = "-12", glancing = false },
      panel = { kind = "lines", items = { "A: next" } } })
    v.mine.figure.pose = "jab"; v.theirs.figure.pose = "struck"; return v end,
}
return {
  new = function() return { step = 1 } end,
  handle = function(state, intent) if intent == "confirm" then state.step = state.step % #views + 1 end end,
  view = function(state)
    local view = { battle = views[state.step]() }
    view.title, view.status, view.footer, view.actions, view.focus = "t", "s", "f", {}, 1
    view.skin = "pocket"
    return view
  end,
}
"#;

fn fixture(foreground: &str) -> (PathBuf, PathBuf) {
    let dir = std::env::temp_dir().join(format!("battle-shots-screens-{}-{}", std::process::id(), foreground.len()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).expect("folder");
    let source = FIXTURE.replace("FOREGROUND", foreground);
    fs::write(dir.join("chimera_scrapyard.lua"), source).expect("fixture");
    (dir.clone(), dir.join("reload"))
}

fn start(screens: &Path, dev: bool) -> crate::host::Host {
    let content = crate::host::Content {
        root: host().join("../.."),
        screens: screens.to_path_buf(),
        sprites: sprites_dir(),
        game: "chimera_scrapyard".into(),
        seed: 1,
        saves: None,
    };
    crate::host::Host::start(content, dev).expect("starts")
}

#[test]
fn the_host_runs_the_three_shots_from_a_screen_script_and_dev_reload_rebuilds_the_store() {
    let (screens, marker) = fixture("\"foreground-a\"");
    let mut host = start(&screens, true);
    host.watch(marker.clone());
    let mut seen = Vec::new();
    for _ in 0..3 {
        let shot = host.view().battle.as_ref().and_then(|b| b.shot).expect("a shot");
        seen.push(shot);
        let mut canvas = Canvas::new();
        host.draw(&mut canvas, None);
        assert!(canvas.pixels.iter().any(|p| *p != 0xFF10_1418), "something is drawn");
        host.apply(crate::intent::Intent::Confirm).expect("press");
    }
    assert_eq!(seen, [Shot::Wide, Shot::Card, Shot::Impact]);
    let art = host.sprites().battle_art().expect("art");
    let opened = art.opened().len();
    assert!(opened > 100, "{opened}");
    assert_eq!(art.composes(), 1);

    // A reload builds the picture store afresh: the same files are decoded again, not added to.
    fs::write(&marker, "1").expect("marker");
    assert!(host.poll());
    assert!(host.error().is_none(), "{:?}", host.error());
    let art = host.sprites().battle_art().expect("art");
    assert!(!art.opened().is_empty() && art.opened().len() < opened, "{} after, {opened} before", art.opened().len());
    assert_eq!(art.composes(), 1);
    let _ = fs::remove_dir_all(&screens);
}

#[test]
fn an_unknown_foreground_or_shot_is_a_view_error() {
    let (screens, _) = fixture("\"no-such-layer\"");
    let content = crate::host::Content {
        root: host().join("../.."),
        screens: screens.clone(),
        sprites: sprites_dir(),
        game: "chimera_scrapyard".into(),
        seed: 1,
        saves: None,
    };
    let error = crate::host::Host::start(content, false).err().expect("refused").to_string();
    assert!(error.contains("no-such-layer"), "{error}");
    let _ = fs::remove_dir_all(&screens);

    let lua = Lua::new();
    let table: mlua::Table = lua
        .load("return { shot = 'sideways', mine = {}, theirs = {}, panel = {}, message = '' }")
        .eval()
        .expect("a table");
    let error = battle_view::battle(&table).err().expect("unknown shot").to_string();
    assert!(error.contains("sideways"), "{error}");
}

const BRAND_SETS: [[&str; 6]; 3] = [
    ["Trueflame_head", "Trueflame_chest", "Trueflame_left_arm", "Trueflame_right_arm", "Trueflame_left_leg", "Trueflame_right_leg"],
    ["Icevault_head", "Icevault_chest", "Icevault_left_arm", "Icevault_right_arm", "Icevault_left_leg", "Icevault_right_leg"],
    ["Quicksilver_head", "Quicksilver_chest", "Quicksilver_left_arm", "Quicksilver_right_arm", "Quicksilver_left_leg", "Quicksilver_right_leg"],
];

/// Every part id the game data names.
fn game_part_ids() -> Vec<String> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../games/chimera_scrapyard/data.yaml");
    let text = fs::read_to_string(&path).expect("data.yaml");
    let data = YamlLoader::load_from_str(&text).expect("parses").remove(0);
    data["parts"].as_vec().expect("parts").iter().map(|part| part["id"].as_str().expect("an id").to_string()).collect()
}

/// The layers `figure` draws, as (part id, whether any pixel is opaque).
fn drawn(sprites: &Sprites, size: &str, figure: &Figure, stance: &str) -> Vec<(String, bool)> {
    let art = sprites.battle_art().expect("art").art(size, figure, stance);
    art.layers
        .iter()
        .filter_map(|layer| {
            let id = layer.part.clone()?;
            let solid = (0..layer.height()).any(|row| (0..layer.width()).any(|col| layer.pixel(col, row)[3] == 255));
            Some((id, solid))
        })
        .collect()
}

#[test]
fn every_part_id_of_the_game_resolves_to_a_sprite_or_a_stand_in_in_every_stance() {
    let ids = game_part_ids();
    assert_eq!(ids.len(), 30, "{ids:?}");
    let mut sprites = load();
    for chunk in ids.chunks(6) {
        let parts: Vec<&str> = chunk.iter().map(String::as_str).collect();
        let view = plain_battle(Shot::Wide, &parts, &parts, ["guard", "guard"], false);
        sprites.show_battle(&view).expect("loads");
        for (size, name) in [(WIDE, WIDE), (NEAR, NEAR)] {
            for stance in used(name) {
                let figure = figure(&parts, &stance, false);
                let layers = drawn(&sprites, size, &figure, &stance);
                for id in &parts {
                    let found = layers.iter().find(|(layer, _)| layer == id);
                    assert!(matches!(found, Some((_, true))), "{id} is not drawn at {size} in {stance}");
                }
                for slot in SLOTS {
                    for id in &parts {
                        if sprites.battle_art().expect("art").slot_of(id) == Some(slot) {
                            assert!(sprites.battle_art().expect("art").offset(size, &figure, &stance, slot, crate::battle_art::Aim::Middle).is_some(), "{id} has no aim point at {size} in {stance}");
                        }
                    }
                }
            }
        }
    }
}

#[test]
fn a_fight_with_every_rival_set_draws_all_six_slots_and_never_loses_a_part() {
    let mut sprites = load();
    for set in BRAND_SETS {
        for pose in ["guard", "jab", "hit"] {
            let view = plain_battle(Shot::Wide, &STARTER, &set, ["guard", pose], false);
            sprites.show_battle(&view).expect("loads");
            let rival = figure(&set, pose, true);
            let layers = drawn(&sprites, WIDE, &rival, pose);
            assert_eq!(layers.len(), 6, "{set:?} in {pose}");
            assert!(layers.iter().all(|(_, solid)| *solid), "{set:?} in {pose}");
            let slots: Vec<&str> = set.iter().map(|id| sprites.battle_art().expect("art").slot_of(id).expect("a slot")).collect();
            assert_eq!(slots, SLOTS);
            let mine = drawn(&sprites, WIDE, &figure(&STARTER, "guard", false), "guard");
            assert_eq!(mine.len(), 6);
        }
    }
}

#[test]
fn a_stand_in_frame_is_the_same_every_time_and_differs_from_the_figure_without_it() {
    let set = BRAND_SETS[0];
    let mut sprites = load();
    let view = plain_battle(Shot::Wide, &STARTER, &set, ["guard", "guard"], false);
    sprites.show_battle(&view).expect("loads");
    let first = rgb(&draw(&plan(&view, &sprites, Skin::Pocket)));
    let mut again = load();
    again.show_battle(&view).expect("loads");
    assert_eq!(first, rgb(&draw(&plan(&view, &again, Skin::Pocket))));
    // Each of the six parts changes the frame: take it off and some pixel differs.
    for (at, slot) in SLOTS.iter().enumerate() {
        let mut fewer: Vec<&str> = set.to_vec();
        fewer.remove(at);
        let view = plain_battle(Shot::Wide, &STARTER, &fewer, ["guard", "guard"], false);
        sprites.show_battle(&view).expect("loads");
        assert_ne!(first, rgb(&draw(&plan(&view, &sprites, Skin::Pocket))), "the {slot} stand-in is not drawn");
    }
}

#[test]
fn twelve_stand_in_parts_worn_at_once_stay_inside_the_part_layer_budget() {
    let mut sprites = load();
    let view = plain_battle(Shot::Wide, &BRAND_SETS[0], &BRAND_SETS[1], ["guard", "guard"], false);
    sprites.show_battle(&view).expect("loads");
    sprites.show_battle(&plain_battle(Shot::Impact, &BRAND_SETS[1], &BRAND_SETS[2], ["jab", "struck"], false)).expect("loads");
    let art = sprites.battle_art().expect("art");
    println!("twelve stand-in parts in every listed stance: {} bytes", art.part_bytes());
    assert!(art.part_bytes() <= 4 * MIB + MIB / 2, "{}", art.part_bytes());
    assert!(sprites.held_bytes() <= 16 * MIB, "{}", sprites.held_bytes());
}

#[test]
fn a_part_that_is_not_a_brand_slot_id_stays_missing_without_an_error() {
    let mut sprites = load();
    let view = plain_battle(Shot::Wide, &["head_basic", "Nobody_head"], &OTHER, ["guard", "guard"], false);
    sprites.show_battle(&view).expect("loads");
    let layers = drawn(&sprites, WIDE, &figure(&["head_basic", "Nobody_head"], "guard", false), "guard");
    assert_eq!(layers.len(), 1);
}

#[test]
fn the_stand_in_rivals_match_their_golden_frames() {
    let mut sprites = load();
    for (name, set) in ["trueflame", "icevault", "quicksilver"].into_iter().zip(BRAND_SETS) {
        let mut view = plain_battle(Shot::Wide, &STARTER, &set, ["guard", "guard"], false);
        view.panel = buttons(&["Fight", "Skill", "Inspect"]);
        view.message = "What will you do?".into();
        sprites.show_battle(&view).expect("loads");
        golden(&format!("wide-stand-in-{name}"), &draw(&plan(&view, &sprites, Skin::Pocket)));
    }
    let mut view = plain_battle(Shot::Impact, &STARTER, &BRAND_SETS[1], ["jab", "struck"], false);
    view.impact = Some(impact(false, "right_arm", "head", false, false));
    view.message = "Pile Driver! Foe HEAD takes 12.".into();
    sprites.show_battle(&view).expect("loads");
    golden("impact-stand-in-icevault", &draw(&plan(&view, &sprites, Skin::Pocket)));
}

#[test]
fn the_page_count_sits_above_the_wide_panel_and_the_grid_ends_inside_its_edge() {
    let mut view = plain_battle(Shot::Wide, &STARTER, &OTHER, ["guard", "guard"], false);
    view.panel = match grid(false) {
        Panel::Grid { cells, focus, .. } => Panel::Grid { cells, focus, more: More { down: true, page: Some(1), pages: Some(2), ..More::default() } },
        _ => unreachable!(),
    };
    let sprites = shared();
    let plan = plan(&view, sprites, Skin::Pocket);
    assert_eq!(plan.counts.len(), 1);
    let at = plan.counts[0].at;
    assert!(at.1 + crate::layout::GLYPH < crate::shots::FULL.y, "{at:?}");
    assert!(at.0 + 3 * crate::layout::GLYPH <= crate::shots::FULL.x + crate::shots::FULL.w, "{at:?}");
    let floor = crate::shots::FULL.y + crate::shots::FULL.h - crate::layout::BOX_EDGE;
    for text in plan.texts.iter().filter(|t| t.y + 16 > crate::shots::FULL.y && t.y < floor + 16 && t.scale == 2) {
        assert!(text.y + 16 <= floor, "{} ends at {}", text.text, text.y + 16);
    }
}
