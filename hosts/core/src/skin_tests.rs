//! The pocket skin: the plain look is what it was, and `pocket` boxes the
//! dialogue and marks the focused choice with a pixel cursor.

use mlua::Function;

use crate::battle::{name_box, PANEL};
use crate::battle_view::Panel;
use crate::contract::{self, Session};
use crate::layout::screen_tests as shared;
use crate::layout::{
    self, Pause, Rect, BOX_FILL, BOX_INNER, BOX_OUTER, CELL_FOCUS, CURSOR, CURSOR_SIZE, WIDTH,
};
use crate::render::Canvas;
use crate::sprites::Sprites;

fn session(game: &str, seed: i64) -> Session {
    contract::load(
        &shared::host().join("../.."),
        &shared::host().join("screens"),
        game,
        seed,
    )
    .expect("the game loads")
}

/// Wraps the screen's `view` so that it sets `view.skin` on what it returns.
fn skin_on(session: &Session, skin: &str) {
    let wrap: Function = session
        ._lua
        .load(
            r#"return function(screen, skin)
                 local real = screen.view
                 screen.view = function(s)
                   local v = real(s)
                   v.skin = skin
                   return v
                 end
               end"#,
        )
        .eval()
        .expect("wrap parses");
    wrap.call::<()>((session.screen.clone(), skin.to_string()))
        .expect("wrap runs");
}

/// A frame of the screen's view at the full size: the Scrapyard screen sends the
/// shots of the battle art in its fights, which `full_size` takes back to the
/// full-size look these tests are about.
fn frame(session: &Session, sprites: &Sprites, pause: Option<Pause>) -> Canvas {
    let mut view = session.view().expect("view");
    shared::full_size(&mut view);
    let mut canvas = Canvas::new();
    canvas.draw(&layout::plan(&view, sprites, None), pause);
    canvas
}

/// A frame of the view exactly as the host draws it, with its shot's art made ready.
fn host_frame(session: &Session, sprites: &mut Sprites) -> Canvas {
    let view = session.view().expect("view");
    if let Some(battle) = view.battle.as_ref().filter(|b| b.shot.is_some()) {
        sprites.show_battle(battle).expect("the battle art");
    }
    let mut canvas = Canvas::new();
    canvas.draw(&layout::plan(&view, sprites, None), None);
    canvas
}

fn press(session: &Session, intents: &[&str]) {
    for intent in intents {
        session.handle(intent).expect("intent");
    }
}

/// Puts Scrapyard's screen on the help that leads into a fresh ladder run, as
/// New game did before it played the story.
fn old_help(session: &Session) {
    let help: Function = session
        ._lua
        .load("return function(s) s.mode, s.page, s.back, s.guided = 'howto', 1, 'new_run', true end")
        .eval()
        .expect("helper parses");
    help.call::<()>(session.state.clone()).expect("helper runs");
}

/// Presses A until a fight offers its buttons: its menu, past the card before it.
fn to_buttons(session: &Session) {
    for _ in 0..40 {
        let view = session.view().expect("view");
        let card = view.battle.as_ref().is_some_and(|b| b.shot == Some(crate::battle_view::Shot::Card));
        if !card && matches!(view.battle.as_ref().map(|b| &b.panel), Some(Panel::Buttons { .. })) {
            return;
        }
        press(session, &["confirm"]);
    }
    panic!("no fight menu was reached");
}

#[test]
fn without_a_skin_the_plain_view_is_pixel_for_pixel_what_it_was() {
    let (session, sprites) = (session("chimera_wilds", 2), shared::sprites());
    let golden =
        std::fs::read(shared::host().join("tests/golden/step-00.png")).expect("golden frame");
    assert_eq!(frame(&session, &sprites, None).to_png().expect("png"), golden);
}

#[test]
fn the_scrapyard_reference_frame_is_what_the_screen_draws() {
    // The saved run the golden scenario continues, which waits at the ladders.
    let folder = shared::host().join("tests/saved_runs/seed-151/chimera_scrapyard");
    let saved: std::collections::BTreeMap<String, Vec<u8>> = ["run", "record"]
        .map(|kind| {
            let text = std::fs::read(folder.join(format!("{kind}.save"))).expect("saved text");
            (kind.to_string(), text)
        })
        .into();
    let (root, screens) = (shared::host().join("../.."), shared::host().join("screens"));
    let session = contract::load_saved(&root, &screens, "chimera_scrapyard", 151, Some(&saved))
        .expect("the game loads");
    let mut sprites = shared::sprites();
    // The golden scenario through the start-over, the story skip and Continue,
    // into the first fixed fight's menu.
    press(
        &session,
        &[
            "confirm", "focus_up", "confirm", "focus_right", "confirm", "confirm", "start",
            "home", "confirm", "confirm", "confirm", "confirm", "confirm",
        ],
    );
    let golden = std::fs::read(shared::host().join("tests/golden_scrapyard/step-13.png"))
        .expect("golden frame");
    assert_eq!(host_frame(&session, &mut sprites).to_png().expect("png"), golden);
}

#[test]
fn an_unknown_skin_is_refused_with_its_name() {
    let session = session("chimera_wilds", 2);
    skin_on(&session, "velvet");
    let error = session.view().err().expect("refused").to_string();
    assert!(error.contains("velvet"), "{error}");
}

/// The edges, fill and notched corners of each box are as the pocket look says.
fn check_box(canvas: &Canvas, area: Rect) {
    let at = |x: usize, y: usize| canvas.pixels[y * WIDTH + x];
    let (mx, my) = (area.x + area.w / 2, area.y + area.h / 2);
    assert_eq!(at(mx, area.y), BOX_OUTER, "top edge of {area:?}");
    assert_eq!(at(mx, area.y + area.h - 1), BOX_OUTER, "bottom edge of {area:?}");
    assert_eq!(at(area.x, my), BOX_OUTER, "left edge of {area:?}");
    assert_eq!(at(area.x + area.w - 1, my), BOX_OUTER, "right edge of {area:?}");
    assert_eq!(at(mx, area.y + 2), BOX_INNER, "inner top of {area:?}");
    assert_eq!(at(mx, area.y + area.h - 3), BOX_INNER, "inner bottom of {area:?}");
    assert_eq!(at(area.x + 2, my), BOX_INNER, "inner left of {area:?}");
    assert_eq!(at(area.x + area.w - 3, my), BOX_INNER, "inner right of {area:?}");
    assert_eq!(at(mx, my), BOX_FILL, "fill of {area:?}");
    for (dx, dy) in [(0, 0), (3, 0), (0, 3), (3, 3)] {
        for (cx, cy) in [(dx, dy), (area.w - 4 + dx, dy), (dx, area.h - 4 + dy)] {
            let pixel = at(area.x + cx, area.y + cy);
            assert!(
                ![BOX_OUTER, BOX_INNER, BOX_FILL].contains(&pixel),
                "notch of {area:?} at {cx},{cy}"
            );
        }
    }
}

/// The bounds of the cursor's pixels, or nothing.
fn cursor_at(canvas: &Canvas) -> Option<(usize, usize, usize, usize)> {
    let mut found = None;
    for (i, pixel) in canvas.pixels.iter().enumerate() {
        if *pixel != CURSOR {
            continue;
        }
        let (x, y) = (i % WIDTH, i / WIDTH);
        let bounds = found.get_or_insert((x, y, x, y));
        bounds.0 = bounds.0.min(x);
        bounds.1 = bounds.1.min(y);
        bounds.2 = bounds.2.max(x);
        bounds.3 = bounds.3.max(y);
    }
    found
}

#[test]
fn pocket_boxes_the_panel_and_marks_the_focus() {
    let sprites = shared::sprites();
    let scrap = session("chimera_scrapyard", 219);
    skin_on(&scrap, "pocket");
    old_help(&scrap);
    to_buttons(&scrap);
    let canvas = frame(&scrap, &sprites, None);
    check_box(&canvas, PANEL);
    // One cursor: 16 blocks of 2x2 px, in the first button's row.
    assert_eq!(canvas.pixels.iter().filter(|p| **p == CURSOR).count(), 64);
    let (x0, y0, x1, y1) = cursor_at(&canvas).expect("a cursor");
    assert_eq!((x1 - x0 + 1, y1 - y0 + 1), CURSOR_SIZE);
    assert!(y0 >= PANEL.y, "cursor at {x0},{y0}");

    press(&scrap, &["focus_down"]);
    let moved = frame(&scrap, &sprites, None);
    let after = cursor_at(&moved).expect("a cursor");
    assert_ne!(after, (x0, y0, x1, y1), "the cursor did not move");
    assert_eq!(moved.pixels.iter().filter(|p| **p == CURSOR).count(), 64);
}

#[test]
fn a_speaker_gets_a_name_box_over_the_panel() {
    let sprites = shared::sprites();
    let scrap = session("chimera_scrapyard", 219);
    old_help(&scrap);
    for _ in 0..40 {
        let view = scrap.view().expect("view");
        if view.battle.as_ref().is_some_and(|b| b.speaker.is_some()) {
            break;
        }
        press(&scrap, &["confirm"]);
    }
    let mut view = scrap.view().expect("view");
    shared::full_size(&mut view);
    let name = view.battle.as_ref().and_then(|b| b.speaker.clone()).expect("someone talks");
    let area = name_box(&name);
    // It rests on the panel, so its lower corners show the panel's edge: only
    // its own edges and fill are checked.
    let canvas = frame(&scrap, &sprites, None);
    let at = |x: usize, y: usize| canvas.pixels[y * WIDTH + x];
    let (mx, my) = (area.x + area.w / 2, area.y + area.h / 2);
    for (x, y) in [(mx, area.y), (mx, area.y + area.h - 1), (area.x, my), (area.x + area.w - 1, my)] {
        assert_eq!(at(x, y), BOX_OUTER, "edge of {area:?} at {x},{y}");
    }
    assert_eq!(at(area.x + 6, area.y + 6), BOX_FILL, "fill of {area:?}");
    let plan = layout::plan(&view, &sprites, None);
    let shown: Vec<_> = plan.texts.iter().filter(|t| t.text == name).collect();
    assert_eq!(shown.len(), 1, "{name}");
    assert_eq!(shown[0].scale, 2, "the name keeps full size");
    assert!(shared::inside(shown[0].rect(), area), "{name} leaves its box");
}

/// No text touches a cursor, and every word in a focused cell stays inside it.
fn check_labels(plan: &layout::Plan, what: &str) {
    for &(cx, cy) in &plan.cursors {
        let cursor = Rect::new(cx, cy, CURSOR_SIZE.0, CURSOR_SIZE.1);
        for text in &plan.texts {
            assert!(
                !shared::overlap(cursor, text.rect()),
                "{what}: {text:?} touches the cursor"
            );
        }
    }
    for (area, colour) in &plan.fills {
        if *colour != CELL_FOCUS {
            continue;
        }
        assert_eq!(plan.cursors.len(), 1, "{what}");
        let (cx, cy) = plan.cursors[0];
        assert!(cx >= area.x && cx + CURSOR_SIZE.0 <= area.x + area.w, "{what}");
        assert!(cy >= area.y && cy + CURSOR_SIZE.1 <= area.y + area.h, "{what}");
        for text in &plan.texts {
            if shared::overlap(text.rect(), *area) {
                assert!(shared::inside(text.rect(), *area), "{what}: {text:?} leaves {area:?}");
            }
        }
    }
}

#[test]
fn the_widest_label_fits_its_cell_without_touching_the_cursor() {
    let sprites = shared::sprites();
    let scrap = session("chimera_scrapyard", 219);
    skin_on(&scrap, "pocket");
    old_help(&scrap);
    to_buttons(&scrap);
    let mut view = scrap.view().expect("view");
    shared::full_size(&mut view);
    check_labels(&layout::plan(&view, &sprites, None), "menu");
    // The moves grid, every cell of both pages.
    press(&scrap, &["confirm"]);
    for step in ["", "focus_right", "focus_down", "focus_down", "focus_right", "focus_up"] {
        if !step.is_empty() {
            press(&scrap, &[step]);
        }
        let mut view = scrap.view().expect("view");
        shared::full_size(&mut view);
        check_labels(&layout::plan(&view, &sprites, None), &format!("grid {step}"));
    }
    // The plain view's actions, widest first.
    let wilds = session("chimera_wilds", 2);
    skin_on(&wilds, "pocket");
    let view = wilds.view().expect("view");
    check_labels(&layout::plan(&view, &sprites, None), "plain actions");
    press(&wilds, &["focus_down"]);
    let view = wilds.view().expect("view");
    check_labels(&layout::plan(&view, &sprites, None), "plain actions 2");
}

/// The red arrows and the `n/m` count on the panel's edges: the first run's
/// help pages are always three and point sideways only, so the arrows light
/// exactly where a page lies and nowhere else.
#[test]
fn the_arrows_and_count_are_lit_only_where_the_page_goes_on() {
    let sprites = shared::sprites();
    let scrap = session("chimera_scrapyard", 219);
    // The first run's help, three pages of it.
    old_help(&scrap);
    let at = |canvas: &Canvas, x: usize, y: usize| canvas.pixels[y * WIDTH + x];
    let strip_has_red =
        |canvas: &Canvas| (464..472).flat_map(|y| (0..WIDTH).map(move |x| (x, y))).any(|(x, y)| at(canvas, x, y) == CURSOR);

    let canvas = frame(&scrap, &sprites, None);
    assert_eq!(at(&canvas, 634, 429), CURSOR, "a page lies right of page 1");
    assert_ne!(at(&canvas, 4, 429), CURSOR, "no page lies left of page 1");
    assert_ne!(at(&canvas, 320, 385), CURSOR, "no rows lie above");
    assert_ne!(at(&canvas, 320, 473), CURSOR, "no rows lie below");
    assert!(strip_has_red(&canvas), "the 1/3 count is drawn");

    press(&scrap, &["confirm"]);
    let canvas = frame(&scrap, &sprites, None);
    assert_eq!(at(&canvas, 4, 429), CURSOR, "a page lies left of page 2");
    assert_eq!(at(&canvas, 634, 429), CURSOR, "a page lies right of page 2");

    press(&scrap, &["confirm"]);
    let canvas = frame(&scrap, &sprites, None);
    assert_eq!(at(&canvas, 4, 429), CURSOR, "a page lies left of page 3");
    assert_ne!(at(&canvas, 634, 429), CURSOR, "the last page turns no further");

    // The fight's buttons are a single page: no arrow and no count anywhere.
    let fight = session("chimera_scrapyard", 219);
    old_help(&fight);
    to_buttons(&fight);
    let canvas = frame(&fight, &sprites, None);
    assert_ne!(at(&canvas, 4, 429), CURSOR);
    assert_ne!(at(&canvas, 634, 429), CURSOR);
    assert_ne!(at(&canvas, 320, 385), CURSOR);
    assert_ne!(at(&canvas, 320, 473), CURSOR);
    assert!(!strip_has_red(&canvas), "a one-page panel draws no count");
}

/// Writes one pocket-skinned frame of each kind of screen for the visual check,
/// to `out/review/skin/`.
#[test]
#[ignore = "writes the review frames: cargo test review -- --ignored"]
fn review_skin_frames() {
    let sprites = shared::sprites();
    let dir = shared::host().join("out/review/skin");
    if dir.exists() {
        std::fs::remove_dir_all(&dir).expect("old frames removed");
    }
    std::fs::create_dir_all(&dir).expect("folder");
    let save = |name: &str, session: &Session, pause: Option<Pause>| {
        let png = frame(session, &sprites, pause).to_png().expect("png");
        std::fs::write(dir.join(format!("{name}.png")), png).expect("frame written");
    };

    // A title-like plain view: the empty record screen, with its notice.
    let wilds = session("chimera_wilds", 2);
    skin_on(&wilds, "pocket");
    save("01-plain-title", &wilds, None);
    // A turn played: figure, result and boxed actions.
    press(&wilds, &["confirm"]);
    save("02-plain-figure", &wilds, None);

    let scrap = session("chimera_scrapyard", 219);
    skin_on(&scrap, "pocket");
    old_help(&scrap);
    to_buttons(&scrap);
    save("03-battle-buttons", &scrap, None);
    press(&scrap, &["confirm"]);
    save("04-battle-grid", &scrap, None);
    press(&scrap, &["confirm", "confirm"]);
    save("05-battle-dialogue", &scrap, None);
    press(&scrap, &["focus_right", "focus_left"]);
    save("06-quit-menu", &scrap, Some(Pause { focus: 0, asking: false }));
}
