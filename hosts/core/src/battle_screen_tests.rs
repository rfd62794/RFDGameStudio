//! The battle and inspect screens as the Scrapyard screen script gives them,
//! driven by its buttons on the game's own rules, with every part on both sides.

use super::*;
use crate::battle_view::Panel;
use crate::contract::{self, Session, View};
use crate::layout::Mark;
use crate::sprites::Sprites;
use crate::layout::{self, screen_tests as shared};
use yaml_rust2::{Yaml, YamlLoader};

/// Intents that walk the menu, both lists, every target, the events of two
/// turns, and back.
const WALK: &[&str] = &[
    "confirm", "focus_down", "focus_down", "focus_down", "focus_right", "focus_up", "focus_up",
    "focus_up", "focus_left", "confirm", "focus_right", "focus_right", "focus_right",
    "focus_right", "focus_right", "focus_right", "confirm", "focus_right", "confirm", "confirm",
    "confirm", "confirm", "confirm", "confirm", "confirm", "confirm", "confirm", "confirm",
    "confirm", "confirm", "confirm", "focus_right", "confirm", "confirm", "focus_down", "confirm",
    "cancel", "cancel", "cancel", "cancel", "cancel", "cancel", "cancel", "cancel", "cancel",
];

fn session() -> Session {
    contract::load(
        &shared::host().join("../.."),
        &shared::host().join("screens"),
        "chimera_scrapyard",
        1,
    )
    .expect("the game loads")
}

fn yaml(path: &str) -> Yaml {
    let text = std::fs::read_to_string(shared::host().join(path)).expect(path);
    YamlLoader::load_from_str(&text).expect(path).remove(0)
}

/// A bounded sample of creatures from the parts that have both art and rules:
/// enough that every part is worn, and one with the longest name in each slot.
/// The first is the creature a run starts with.
fn mixes() -> Vec<Vec<String>> {
    let data = yaml("../../games/chimera_scrapyard/data.yaml");
    let drawn = yaml("sprites/layout.json");
    let slots: Vec<Vec<(String, usize)>> = data["part_slots"]
        .as_vec()
        .expect("slots")
        .iter()
        .map(|slot| {
            data["parts"]
                .as_vec()
                .expect("parts")
                .iter()
                .filter(|part| part["slot"] == *slot)
                .filter_map(|part| {
                    let id = part["id"].as_str().expect("id");
                    let name = part["name"].as_str().expect("name");
                    (!drawn["parts"][id].is_badvalue()).then(|| (id.to_string(), name.len()))
                })
                .collect()
        })
        .collect();
    let most = slots.iter().map(Vec::len).max().expect("slots");
    let mut all: Vec<Vec<String>> = (0..most)
        .map(|n| slots.iter().map(|options| options[n % options.len()].0.clone()).collect())
        .collect();
    all.push(
        slots
            .iter()
            .map(|options| options.iter().max_by_key(|o| o.1).expect("a part").0.clone())
            .collect(),
    );
    for options in &slots {
        for (id, _) in options {
            assert!(all.iter().any(|mix| mix.contains(id)), "{id} is never worn");
        }
    }
    all
}

/// Puts the screen at the menu of a fight between creatures of these parts, with
/// every part and core at `health` percent. `phase` other than `fight` ends it.
fn show(session: &Session, mine: &[String], theirs: &[String], phase: &str, health: u32) {
    let set: mlua::Function = session
        ._lua
        .load(
            r#"return function(s, mine, theirs, phase, health)
                 local by_id = {}
                 for seed = 1, 400 do
                   for _, part in pairs(generate_foe({ seed = seed, fight_no = 0 }).parts) do
                     by_id[part.id] = part
                   end
                 end
                 for z, r in pairs({ rust_yard = 4, cold_storage = 7, slag_row = 10 }) do
                   for _, p in pairs(rung_foe({ seed = 1 }, z, r).parts) do by_id[p.id] = p end
                 end
                 local function dress(creature, ids)
                   for i, id in ipairs(ids) do
                     local part = {}
                     for k, v in pairs(assert(by_id[id], id)) do part[k] = v end
                     part.uses = {}
                     for k, v in pairs(by_id[id].uses) do part.uses[k] = v end
                     part.health = part.max_health * health // 100
                     part.is_destroyed = part.health <= 0
                     creature.parts[s.slots[i]] = part
                   end
                   creature.core_max = 60 + creature.parts.chest.endurance
                   creature.core = math.max(1, creature.core_max * health // 100)
                 end
                 s.run = enter_zone(new_run(1), "rust_yard").state
                 s.entry = new_run(1)
                 dress(s.run.player, mine)
                 dress(s.run.foe, theirs)
                 s.run.phase = phase
                 s.said, s.last = {}, {}
                 s.mode = ({ fight = "menu", won = "salvage", lost = "lost" })[phase]
                 if phase == "won" and #fight_status(s.run).salvageable == 0 then s.mode = "camp" end
                 s.cursor, s.pick, s.inspect, s.queue = 1, 1, nil, {}
                 s.names, s.refusal, s.offer, s.action = {}, nil, nil, nil
               end"#,
        )
        .eval()
        .expect("test helper");
    set.call::<()>((session.state.clone(), mine.to_vec(), theirs.to_vec(), phase, health))
        .expect("state set");
}

/// Both creatures inside their halves, every word whole, at the full size, on the
/// screen, and clear of the other words and of the creatures.
fn check(session: &Session, sprites: &Sprites, what: &str) {
    let mut view = session.view().unwrap_or_else(|e| panic!("{what}: {e}"));
    if view.battle.as_ref().is_some_and(|b| b.shot.is_some()) {
        shot_fits(&view, what);
    }
    shared::full_size(&mut view);
    let Some(battle) = view.battle.as_ref() else {
        if view.backdrop.is_some() {
            // The title's pages: the yard's picture and its bots at half size.
            let plan = layout::plan(&view, sprites, None);
            assert!(plan.backdrop.is_some(), "{what}");
            assert!(plan.crowd.iter().all(|bot| bot.half), "{what}");
            return;
        }
        // An inspection: the labelled screen.
        let figure = view.figure.as_ref().expect("one creature");
        let plan = layout::plan(&view, sprites, None);
        shared::check_boxes(&plan, (sprites.width, sprites.height), what);
        shared::check_names(&plan, figure, what);
        return;
    };
    let plan = layout::plan(&view, sprites, None);
    assert_eq!(plan.figures.len(), 2, "{what}");
    assert!(!plan.figures[0].art.mirror && plan.figures[1].art.mirror, "{what}");

    let words: Vec<Rect> = plan.texts.iter().map(|t| t.rect()).collect();
    for (n, a) in words.iter().enumerate() {
        assert!(shared::inside(*a, shared::SCREEN), "{what}: {:?}", plan.texts[n]);
        for (m, b) in words.iter().enumerate().skip(n + 1) {
            assert!(
                !shared::overlap(*a, *b),
                "{what}: {:?} over {:?}",
                plan.texts[n],
                plan.texts[m]
            );
        }
    }
    // Nothing but the header's own background comes nearer the top or the bottom
    // than the safe margin.
    let safe = Rect::new(0, layout::MARGIN, WIDTH, layout::HEIGHT - 2 * layout::MARGIN);
    for text in &plan.texts {
        assert!(shared::inside(text.rect(), safe), "{what}: {text:?} in the margin");
    }
    for (fill, _) in &plan.fills {
        assert!(shared::inside(*fill, shared::SCREEN), "{what}: {fill:?}");
        assert!(*fill == HEADER || shared::inside(*fill, safe), "{what}: {fill:?} in the margin");
    }
    for (half, staged) in HALVES.iter().zip(&plan.figures) {
        assert_eq!(staged.art.tags.len(), 6, "{what}");
        for layer in &staged.art.layers {
            let drawn = Rect::new(
                staged.at.0 + layer.x,
                staged.at.1 + layer.y,
                layer.width(),
                layer.height(),
            );
            assert!(shared::inside(drawn, *half), "{what}: {drawn:?} leaves {half:?}");
            for (fill, _) in &plan.fills {
                assert!(!shared::overlap(drawn, *fill), "{what}: {drawn:?} over {fill:?}");
            }
            for (n, word) in words.iter().enumerate() {
                assert!(
                    !shared::overlap(drawn, *word),
                    "{what}: {:?} over a creature",
                    plan.texts[n]
                );
            }
        }
    }

    let written: Vec<&str> = plan.texts.iter().map(|t| t.text.as_str()).collect();
    let mut expected = vec![battle.message.clone()];
    for side in [&battle.mine, &battle.theirs] {
        expected.extend([side.owner.clone(), side.core.text.clone()]);
        expected.extend(side.pips.iter().map(|p| p.label.clone()));
    }
    match &battle.panel {
        Panel::Buttons { items, .. } => expected.extend(items.iter().cloned()),
        Panel::Lines { lines, .. } => expected.extend(lines.iter().cloned()),
        Panel::Grid { cells, .. } => {
            for cell in cells {
                expected.extend([cell.title.clone(), cell.note.clone(), cell.detail.clone()]);
            }
        }
    }
    for text in expected.iter().filter(|t| !t.is_empty()) {
        assert!(written.contains(&text.as_str()), "{what}: {text} is missing");
    }
    assert!(plan.texts.iter().all(|t| t.scale == 2), "{what}: shrunk text {written:?}");
}

/// The words of a shot the screen sends are on the screen, whole where they
/// can be, and clear of each other, drawn on the committed battle art.
fn shot_fits(view: &View, what: &str) {
    use std::sync::Mutex;
    static ART: Mutex<Option<Sprites>> = Mutex::new(None);
    let battle = view.battle.as_ref().expect("a battle");
    let shot = battle.shot.expect("a shot");
    let mut held = ART.lock().unwrap_or_else(|e| e.into_inner());
    let sprites = held.get_or_insert_with(shared::sprites);
    sprites.show_battle(battle).unwrap_or_else(|e| panic!("{what}: {e}"));
    let plan = crate::shots::plan(battle, shot, sprites, view.skin);
    assert!(!plan.placed.is_empty(), "{what}: no creature drawn");
    let rects: Vec<(Rect, &str, u32)> = plan
        .texts
        .iter()
        .filter(|t| !t.text.is_empty())
        .map(|t| (t.rect(), t.text.as_str(), t.colour))
        .collect();
    for (rect, text, _) in &rects {
        assert!(shared::inside(*rect, shared::SCREEN), "{what}: {text:?} runs off the screen: {rect:?}");
    }
    for (n, (a, ta, ca)) in rects.iter().enumerate() {
        for (b, tb, cb) in &rects[n + 1..] {
            if *ca == layout::PROMPT_EDGE || *cb == layout::PROMPT_EDGE {
                continue;
            }
            assert!(!shared::overlap(*a, *b), "{what}: {ta:?} {a:?} overlaps {tb:?} {b:?}");
        }
    }
    let written: Vec<&str> = rects.iter().map(|(_, text, _)| *text).collect();
    if shot != crate::battle_view::Shot::Card {
        for side in [&battle.mine, &battle.theirs] {
            assert!(written.contains(&side.owner.as_str()), "{what}: {} is missing", side.owner);
        }
    }
}

#[test]
fn every_screen_of_a_fight_fits_for_every_mix_on_both_sides() {
    let (session, sprites) = (session(), shared::sprites());
    let mixes = mixes();
    for (i, mine) in mixes.iter().enumerate() {
        // The next mix round, so each is seen on both sides.
        let theirs = &mixes[(i + 1) % mixes.len()];
        show(&session, mine, theirs, "fight", 100);
        for (step, intent) in WALK.iter().enumerate() {
            session.handle(intent).expect("intent");
            check(&session, &sprites, &format!("mix {i} step {step} {intent}"));
        }
        // Standing, in triumph and beaten, hurt and broken.
        for phase in ["fight", "won", "lost"] {
            for health in [100, 40, 0] {
                show(&session, mine, theirs, phase, health);
                check(&session, &sprites, &format!("mix {i} {phase} at {health}"));
            }
        }
    }
}

#[test]
fn each_pip_is_on_the_side_where_its_part_is_drawn() {
    let (session, sprites) = (session(), shared::sprites());
    for ids in &mixes() {
        for phase in ["fight", "won", "lost"] {
            show(&session, ids, ids, phase, 100);
            let mut view = session.view().expect("view");
            shared::full_size(&mut view);
            let battle = view.battle.as_ref().expect("battle");
            let plan = layout::plan(&view, &sprites, None);
            for (at, side) in [&battle.mine, &battle.theirs].into_iter().enumerate() {
                let half = HALVES[at];
                let staged = &plan.figures[at];
                let label_x = |label: &str| {
                    plan.texts
                        .iter()
                        .find(|t| t.text == label && t.y > PIP_Y && t.x / (WIDTH / 2) == at)
                        .unwrap_or_else(|| panic!("{label} is missing"))
                        .x
                };
                for (left, right) in [("left_arm", "right_arm"), ("left_leg", "right_leg")] {
                    let place = |slot: &str| {
                        let n = side.pips.iter().position(|p| p.slot == slot).expect("pip");
                        let id = &side.figure.parts[n];
                        let tag = staged.art.tags.iter().find(|t| &t.id == id).expect("tag");
                        (label_x(&side.pips[n].label), staged.at.0 + tag.anchor.0)
                    };
                    let ((left_pip, left_part), (right_pip, right_part)) =
                        (place(left), place(right));
                    assert_eq!(
                        left_pip < right_pip,
                        left_part < right_part,
                        "{ids:?} {phase} side {at}"
                    );
                    // Yours shows its left arm on the left; the mirrored one does not.
                    assert_eq!(left_part < half.x + half.w / 2, at == 0);
                }
            }
        }
    }
}

#[test]
fn the_mirrored_creature_is_the_front_art_turned_round() {
    let (session, sprites) = (session(), shared::sprites());
    let ids = &mixes()[0];
    show(&session, ids, ids, "fight", 100);
    let mut view = session.view().expect("view");
    shared::full_size(&mut view);
    let plan = layout::plan(&view, &sprites, None);
    let (mine, theirs) = (&plan.figures[0].art, &plan.figures[1].art);
    assert_eq!(mine.layers.len(), theirs.layers.len());
    for (a, b) in mine.layers.iter().zip(&theirs.layers) {
        assert_eq!(a.part, b.part);
        assert_eq!((a.width(), a.height(), a.y), (b.width(), b.height(), b.y));
        assert_eq!(a.x + b.x + a.width(), sprites.width, "{:?}", a.part);
        for row in 0..a.height() {
            for col in 0..a.width() {
                assert_eq!(a.pixel(col, row), b.pixel(a.width() - 1 - col, row));
            }
        }
    }
}

#[test]
fn the_chosen_target_is_marked_on_the_rival_and_the_core_once_it_is_chosen() {
    let (session, sprites) = (session(), shared::sprites());
    let ids = &mixes()[0];
    show(&session, ids, ids, "fight", 100);
    // Fight, the first move, then its first target: the rival's head.
    session.handle("confirm").expect("fight");
    session.handle("confirm").expect("move");
    tweak(&session, "s.aim = 1");
    let mut view = session.view().expect("view");
    shared::full_size(&mut view);
    let battle = view.battle.as_ref().expect("battle");
    assert_eq!(battle.theirs.marked.as_ref(), Some(&ids[0]));
    assert_eq!(battle.mine.marked, None);
    let plan = layout::plan(&view, &sprites, None);
    assert_eq!(
        plan.figures[1].mark,
        Some((Mark::Part(ids[0].clone()), MARKS[1]))
    );
    assert_eq!(plan.figures[0].mark, None);
    // The framed pip is the head's.
    assert_eq!(plan.fills.iter().filter(|(_, c)| *c == MARKS[1]).count(), 1);
    drop(plan);

    // One step back from the first target is the core, refused while covered.
    session.handle("focus_left").expect("core");
    let mut view = session.view().expect("view");
    shared::full_size(&mut view);
    let plan = layout::plan(&view, &sprites, None);
    let (mark, _) = plan.figures[1].mark.as_ref().expect("a mark");
    let Mark::Core((x, y)) = mark else {
        panic!("{mark:?}");
    };
    assert!(shared::inside(Rect::new(*x - 16, *y - 16, 33, 33), HALVES[1]));
    let said: Vec<&str> = plan.texts.iter().map(|t| t.text.as_str()).collect();
    assert!(said.contains(&"CORE is shut. Break the CHEST!"), "{said:?}");
}

#[test]
fn broken_parts_are_greyed() {
    let (session, sprites) = (session(), shared::sprites());
    let ids = &mixes()[0];
    show(&session, ids, ids, "fight", 100);
    let view = session.view().expect("view");
    let plan = layout::plan(&view, &sprites, None);
    assert!(plan.figures.iter().all(|f| f.art.layers.iter().all(|l| !l.broken)));
    drop(plan);
    show(&session, ids, ids, "fight", 0);
    let view = session.view().expect("view");
    let plan = layout::plan(&view, &sprites, None);
    for staged in &plan.figures {
        let parts: Vec<_> = staged.art.layers.iter().filter(|l| l.part.is_some()).collect();
        assert_eq!(parts.len(), 6);
        for layer in parts {
            assert!(layer.broken);
            let row = layer.height() / 2;
            assert!((0..layer.width()).all(|col| {
                let p = layer.pixel(col, row);
                p[0] == p[1] && p[1] == p[2]
            }));
        }
    }
}

#[test]
fn inspecting_either_creature_names_each_part_where_it_is() {
    let (session, sprites) = (session(), shared::sprites());
    let mut problems = Vec::new();
    for ids in &mixes() {
        for (phase, health) in [("fight", 100), ("won", 100), ("lost", 100), ("fight", 0)] {
            show(&session, ids, ids, phase, health);
            session.handle("select").expect("inspect");
            for theirs in [false, true] {
                let view = session.view().expect("view");
                let figure = view.figure.as_ref().expect("one creature");
                assert_eq!(figure.mirror, theirs);
                let plan = layout::plan(&view, &sprites, None);
                let what = format!("{ids:?} {phase} mirrored {theirs}");
                shared::check_boxes(&plan, (sprites.width, sprites.height), &what);
                shared::check_names(&plan, figure, &what);
                // The right arm is named on the right unless the creature is turned.
                let arm = plan
                    .leaders
                    .iter()
                    .find(|l| l.part == figure.parts[3])
                    .expect("right arm");
                assert_eq!(arm.from.0 < WIDTH / 2, theirs, "{what}");
                problems.extend(shared::stray_lines(&plan, figure));
                drop(plan);
                session.handle("tab_next").expect("other side");
            }
            session.handle("select").expect("close");
        }
    }
    problems.sort();
    problems.dedup();
    assert!(problems.is_empty(), "{}", problems.join("\n"));
}

/// Runs a line of Lua on the screen's state, to set a scene.
fn tweak(session: &Session, code: &str) {
    let set: mlua::Function = session
        ._lua
        .load(format!("return function(s) {code} end"))
        .eval()
        .expect("tweak parses");
    set.call::<()>(session.state.clone()).expect("tweak runs");
}

fn press(session: &Session, intents: &[&str]) {
    for intent in intents {
        session.handle(intent).expect("intent");
    }
}

fn message(session: &Session) -> String {
    let view = session.view().expect("view");
    let battle = view.battle.expect("battle");
    // A speaker's words are told in the panel, under their name; in the events
    // queue every readable line is under the Press A count there instead.
    match (&battle.speaker, &battle.panel) {
        (_, crate::battle_view::Panel::Lines { lines, .. })
            if lines.first().is_some_and(|line| line.starts_with("Press A  (")) && lines.len() > 1 =>
        {
            lines[1].clone()
        }
        // An impact frame's press line is its message, and the words alone are the panel's.
        (_, crate::battle_view::Panel::Lines { lines, .. })
            if battle.shot == Some(crate::battle_view::Shot::Impact) =>
        {
            lines[0].clone()
        }
        (Some(_), crate::battle_view::Panel::Lines { lines, .. }) => lines[0].clone(),
        _ => battle.message,
    }
}

/// Reads events until the message starts with `wanted`, taking further turns with
/// the highlighted move on the target `right` steps from the first if one ends
/// first. A miss is only a turn lost, so this ends.
fn read_until(session: &Session, right: usize, wanted: &str) {
    for _ in 0..400 {
        let said = message(session);
        if said.starts_with(wanted) {
            return;
        }
        if said == "What will you do?" || said.starts_with("Foe CORE is open") {
            press(session, &["confirm", "confirm"]);
            tweak(session, "s.aim = 1");
            press(session, &vec!["focus_right"; right]);
        }
        press(session, &["confirm"]);
    }
    panic!("never said {wanted}: {}", message(session));
}

/// Presses only A, which takes the highlighted choice, until the message is the
/// one wanted.
fn only_a(session: &Session, wanted: impl Fn(&str) -> bool) {
    // Enough for a fight that runs to its turn limit.
    for _ in 0..1500 {
        if wanted(&message(session)) {
            return;
        }
        press(session, &["confirm"]);
    }
    panic!("stuck at: {}", message(session));
}

/// Whether someone is speaking.
fn spoken(session: &Session) -> bool {
    session.view().expect("view").battle.is_some_and(|b| b.speaker.is_some())
}

/// A fight in which the rival is one hit from losing, and cannot be missed for long.
fn nearly_won(session: &Session, ids: &[String]) {
    show(session, ids, ids, "fight", 100);
    tweak(session, "s.run.foe.core = 1; s.run.player.core = 999; s.run.player.core_max = 999");
}

#[test]
fn a_win_offers_a_part_and_goes_on_to_the_next_rival() {
    let session = session();
    let ids = &mixes()[0];
    // The first win ever is the Handler's to speak to; the next has the rival's
    // own word.
    let spoken_after: [&[&str]; 2] = [
        &["Good. Take what you need.", "...Did we ask?"],
        &["That's all right."],
    ];
    for (choice, words) in ["confirm", "cancel"].into_iter().zip(spoken_after) {
        nearly_won(&session, ids);
        read_until(&session, 1, "YOU WIN!");
        // The end is read out standing apart: you in triumph, the rival beaten.
        let view = session.view().expect("view");
        let battle = view.battle.expect("battle");
        assert_eq!(
            (battle.mine.figure.pose.as_str(), battle.theirs.figure.pose.as_str()),
            ("triumph", "down")
        );
        assert_eq!(battle.mine.clip.as_deref(), Some("victory"));
        assert_eq!(battle.theirs.clip.as_deref(), Some("faint"));
        for word in words {
            press(&session, &["confirm"]);
            assert_eq!(message(&session), *word);
        }
        press(&session, &["confirm"]);
        assert_eq!(message(&session), "YOU WIN! Take a part?");
        press(&session, &["confirm"]);
        assert!(message(&session).starts_with("New: "), "{}", message(&session));
        press(&session, &[choice]);
        // A parting word, where the rival has one for the choice.
        while spoken(&session) {
            press(&session, &["confirm"]);
        }
        assert_eq!(message(&session), "Fight 1 of 4 won!");
        tweak(&session, "s.cursor = 1");
        press(&session, &["confirm"]);
        let view = session.view().expect("view");
        assert_eq!(view.battle.expect("battle").theirs.owner, "Clank 2/4");
    }
}

#[test]
fn a_loss_offers_to_try_again() {
    let session = session();
    let ids = &mixes()[0];
    show(&session, ids, ids, "fight", 100);
    tweak(&session, "s.run.player.core = 1; s.run.foe.core = 999; s.run.foe.core_max = 999");
    read_until(&session, 0, "Good try!");
    // The winner speaks, then Try again, then its hello.
    press(&session, &["confirm", "confirm", "confirm"]);
    let view = session.view().expect("view");
    assert_eq!(view.battle.expect("battle").theirs.owner, "Wobble 1/4");
    only_a(&session, |said| said == "What will you do?");
    assert_eq!(message(&session), "What will you do?");
}

/// Puts the screen on the help that leads into a fresh ladder run, as New game
/// did before it played the story.
const OLD_HELP: &str = "s.mode, s.page, s.back, s.guided = 'howto', 1, 'new_run', true";

/// Every screen outside a fight, walked by its buttons from the title, as the
/// host would show it.
#[test]
fn every_screen_between_fights_fits() {
    let (session, mut sprites) = (session(), shared::sprites());
    sprites.show("story_01").expect("the first picture");
    let at = |what: &str| check(&session, &sprites, what);
    at("title");
    press(&session, &["confirm"]);
    at("title menu");
    tweak(&session, OLD_HELP);
    for page in 0..3 {
        at(&format!("how to play {page}"));
        press(&session, &["confirm"]);
    }
    assert!(session.view().expect("view").tick, "the ladders ask for time");
    for intent in ["focus_right", "focus_down", "focus_left", "focus_up"] {
        at(&format!("ladders before {intent}"));
        press(&session, &[intent]);
    }
    for _ in 0..200 {
        if !session.view().expect("view").tick {
            break;
        }
        press(&session, &["tick"]);
    }
    assert!(!session.view().expect("view").tick, "the chances are worked out");
    for intent in ["focus_right", "focus_down", "focus_left", "focus_up"] {
        at(&format!("ladders after {intent}"));
        press(&session, &[intent]);
    }
    // Each ladder to its end, winning every fight.
    for (zone, rungs) in [(1, 4), (2, 7), (3, 10)] {
        tweak(&session, &format!("s.pick = {zone}"));
        press(&session, &["confirm"]);
        for rung in 1..=rungs {
            // What is said as the fight opens fits too.
            while message(&session) != "What will you do?" {
                at(&format!("talk {zone} {rung}"));
                press(&session, &["confirm"]);
            }
            tweak(
                &session,
                "s.run.foe.core = 1; s.run.player.core = 999999; s.run.player.core_max = 999999
                 for _, part in pairs(s.run.player.parts) do part.health = part.max_health end",
            );
            only_a(&session, |said| said.starts_with("YOU WIN! Take") || said.ends_with(" won!"));
            if message(&session).starts_with("YOU WIN! Take") {
                at(&format!("salvage {zone} {rung}"));
                press(&session, &["confirm"]);
                at(&format!("new part {zone} {rung}"));
                press(&session, &["cancel"]);
                while spoken(&session) {
                    at(&format!("parting word {zone} {rung}"));
                    press(&session, &["confirm"]);
                }
            }
            assert_eq!(message(&session), format!("Fight {rung} of {rungs} won!"));
            at(&format!("camp {zone} {rung}"));
            tweak(&session, "s.run.player.parts.head.health = 1; s.cursor = 2");
            press(&session, &["confirm"]);
            at(&format!("fix {zone} {rung}"));
            press(&session, &["cancel"]);
            tweak(&session, "s.cursor = 3");
            press(&session, &["confirm"]);
            at(&format!("swap {zone} {rung}"));
            press(&session, &["cancel"]);
            tweak(&session, "s.cursor = 1");
            press(&session, &["confirm"]);
            at(&format!("after {zone} {rung}"));
        }
        while !["LADDER DONE!", "YOU DID IT!"].contains(&message(&session).as_str()) {
            at(&format!("story end {zone}"));
            press(&session, &["confirm"]);
        }
        if zone < 3 {
            assert_eq!(message(&session), "LADDER DONE!");
            press(&session, &["confirm"]);
        }
    }
    assert_eq!(message(&session), "YOU DID IT!");
    // A saved run means Continue is lit; a fresh run asks Start over? first.
    press(&session, &["confirm", "confirm", "focus_up", "confirm"]);
    press(&session, &["focus_right", "confirm"]);
    at("story");
    tweak(&session, OLD_HELP);
    press(&session, &["confirm", "confirm", "confirm", "confirm"]);
    tweak(&session, "s.run.player.core = 1; s.run.foe.core = 999; s.run.foe.core_max = 999");
    only_a(&session, |said| said.starts_with("Good try! You got"));
    at("lost");
}

/// The number of rows the screen's rules offer as moves, read back in Lua.
fn move_count(session: &Session) -> usize {
    let count: mlua::Function = session
        ._lua
        .load("return function(s) return #list_moves(s.run, 'player') end")
        .eval()
        .expect("counter parses");
    count.call(session.state.clone()).expect("count")
}

#[test]
fn a_paged_grid_reports_its_pages_turns_them_and_draws_its_arrows() {
    let (session, sprites) = (session(), shared::sprites());
    let ids = &mixes()[0];
    show(&session, ids, ids, "fight", 100);
    press(&session, &["confirm"]);
    let offered = move_count(&session);
    let pages = offered.div_ceil(4);
    assert!(pages > 1, "the moves list needs a second page");
    tweak(&session, "s.chosen = 1");
    // Page one: the way on to the rest is lit on the right only.
    let view = session.view().expect("view");
    let Panel::Grid { cells, more, .. } = &view.battle.as_ref().expect("battle").panel else {
        panic!("not the moves grid")
    };
    assert_eq!((more.page, more.pages), (Some(1), Some(pages)));
    assert!(more.right && !more.left && !more.up && !more.down);
    let first: Vec<&str> = cells.iter().map(|c| c.title.as_str()).collect();
    let plan = layout::plan(&view, &sprites, None);
    assert_eq!(
        plan.arrows.iter().map(|a| a.way).collect::<Vec<_>>(),
        [crate::layout::Way::Right]
    );
    assert_eq!(plan.counts.len(), 1, "{:?}", plan.counts);
    assert_eq!(plan.counts[0].text, format!("1/{pages}"));
    drop(plan);
    // Moving the cursor past the right edge turns the page.
    press(&session, &["focus_right"; 4]);
    let view = session.view().expect("view");
    let Panel::Grid { cells, focus, more } = &view.battle.as_ref().expect("battle").panel else {
        panic!("not the moves grid")
    };
    assert_eq!((more.page, *focus), (Some(2), 1));
    assert!(more.left && more.right == (more.page < more.pages));
    let second: Vec<&str> = cells.iter().map(|c| c.title.as_str()).collect();
    assert_ne!(first, second);
    assert_eq!(layout::plan(&view, &sprites, None).counts[0].text, format!("2/{pages}"));
    // The last cell turns no further page and lights nothing right.
    tweak(&session, &format!("s.chosen = {offered}"));
    let view = session.view().expect("view");
    let Panel::Grid { more, .. } = &view.battle.as_ref().expect("battle").panel else {
        panic!("not the moves grid")
    };
    assert_eq!((more.page, more.pages), (Some(pages), Some(pages)));
    assert!(more.left && !more.right);
    press(&session, &["focus_right"]);
    let Panel::Grid { more, .. } = &session.view().expect("view").battle.expect("battle").panel
    else {
        panic!("not the moves grid")
    };
    assert_eq!(more.page, Some(pages), "the last page is the last");
}

#[test]
fn a_single_page_panel_reports_no_more_and_draws_nothing() {
    let (session, sprites) = (session(), shared::sprites());
    let ids = &mixes()[0];
    show(&session, ids, ids, "fight", 100);
    // The buttons, then the skills list, which fits its one page.
    let view = session.view().expect("view");
    let plan = layout::plan(&view, &sprites, None);
    let Panel::Buttons { more, .. } = &view.battle.as_ref().expect("battle").panel else {
        panic!("not the fight menu")
    };
    assert_eq!(*more, crate::contract::More::default());
    assert!(plan.arrows.is_empty() && plan.counts.is_empty());
    drop(plan);
    press(&session, &["focus_right", "confirm"]);
    tweak(&session, "s.chosen = 1");
    let count: mlua::Function = session
        ._lua
        .load("return function(s) return #list_skills(s.run) end")
        .eval()
        .expect("counter parses");
    assert!(count.call::<usize>(session.state.clone()).expect("count") <= 4);
    let view = session.view().expect("view");
    let plan = layout::plan(&view, &sprites, None);
    let Panel::Grid { more, .. } = &view.battle.as_ref().expect("battle").panel else {
        panic!("not the skills grid")
    };
    assert_eq!(*more, crate::contract::More::default());
    assert!(plan.arrows.is_empty() && plan.counts.is_empty());
}

#[test]
fn a_list_reports_rows_above_and_below_and_moves_one_at_a_time() {
    let (session, sprites) = (session(), shared::sprites());
    let ids = &mixes()[0];
    show(&session, ids, ids, "fight", 100);
    // Fight, the first move: its targets are the list, up and down the rows.
    press(&session, &["confirm", "confirm"]);
    let rows: mlua::Function = session
        ._lua
        .load("return function(s) return #list_targets(s.run, s.action.id) end")
        .eval()
        .expect("counter parses");
    assert!(rows.call::<usize>(session.state.clone()).expect("rows") > 1);
    let view = session.view().expect("view");
    let Panel::Lines { lines, more } = &view.battle.as_ref().expect("battle").panel else {
        panic!("not the targets list")
    };
    assert!(more.up && more.down && !more.left && !more.right);
    let first = lines[0].clone();
    let plan = layout::plan(&view, &sprites, None);
    let ways: Vec<_> = plan.arrows.iter().map(|a| a.way).collect();
    assert_eq!(ways, [crate::layout::Way::Up, crate::layout::Way::Down]);
    drop(plan);
    // Down moves the window's row; up returns it.
    press(&session, &["focus_down"]);
    let Panel::Lines { lines, .. } = &session.view().expect("view").battle.expect("battle").panel
    else {
        panic!("not the targets list")
    };
    assert_ne!(lines[0], first);
    press(&session, &["focus_up"]);
    let Panel::Lines { lines, .. } = &session.view().expect("view").battle.expect("battle").panel
    else {
        panic!("not the targets list")
    };
    assert_eq!(lines[0], first);
}

#[test]
fn what_is_said_marks_a_next_page_and_down_reads_it() {
    let (session, sprites) = (session(), shared::sprites());
    // From the title's menu: the first run's help, the first ladder and the
    // story line the fight opens with, which has a next page.
    press(&session, &["confirm"]);
    tweak(&session, OLD_HELP);
    press(&session, &["confirm", "confirm", "confirm", "confirm"]);
    let view = session.view().expect("view");
    let Panel::Lines { more, .. } = &view.battle.as_ref().expect("battle").panel else {
        panic!("no one is talking")
    };
    assert!(more.down && !more.up && !more.left && !more.right);
    assert_eq!(
        layout::plan(&view, &sprites, None).arrows,
        [crate::layout::Arrow { at: (313, 468), way: crate::layout::Way::Down }]
    );
    // Down reads each next page, until the last, where no further page is lit.
    for pages in 1.. {
        assert!(pages < 20, "the talk never ends");
        press(&session, &["focus_down"]);
        let Panel::Lines { more, .. } = &session.view().expect("view").battle.expect("battle").panel
        else {
            panic!("no one is talking")
        };
        if !more.down {
            break;
        }
    }
    press(&session, &["confirm"]);
    // The talk ends on the comparison card, which Fight leaves for the menu.
    let card = session.view().expect("view").battle.expect("battle").shot;
    assert_eq!(card, Some(crate::battle_view::Shot::Card));
    press(&session, &["confirm"]);
    assert_eq!(message(&session), "What will you do?");
}

#[test]
fn the_gallery_lists_models_then_reports_a_models_book_and_draws_each_way() {
    let (session, sprites) = (session(), shared::sprites());
    // The title's menu's third row is the gallery: first a list of models over the title.
    press(&session, &["confirm", "focus_down", "confirm"]);
    let view = session.view().expect("view");
    assert!(view.battle.is_none() && view.backdrop.as_deref() == Some("title"));
    let menu = view.menu.as_ref().expect("the models' rows");
    assert!(menu.items.len() >= 4 && menu.items[0].starts_with("Scrap"), "{:?}", menu.items);
    // A opens the first model: its whole figure, then each part, no backdrop.
    press(&session, &["confirm"]);
    let view = session.view().expect("view");
    assert!(view.battle.is_none() && view.backdrop.is_none());
    let more = view.more;
    let pages = more.pages.expect("a count of pages");
    assert!(pages > 1, "{pages}");
    assert_eq!(more.page, Some(1));
    assert!(more.left && more.right && more.up && more.down);
    let plan = layout::plan(&view, &sprites, None);
    for way in [
        crate::layout::Way::Left,
        crate::layout::Way::Right,
        crate::layout::Way::Up,
        crate::layout::Way::Down,
    ] {
        assert!(plan.arrows.iter().any(|a| a.way == way), "{way:?}");
    }
    assert_eq!(plan.counts.len(), 1, "{:?}", plan.counts);
    assert_eq!(plan.counts[0].text, format!("1/{pages}"));
    drop(plan);
    // Down turns to the first part; the count follows. Right only turns the pose.
    press(&session, &["focus_down"]);
    let view = session.view().expect("view");
    assert_eq!(view.more.page, Some(2));
    assert_eq!(layout::plan(&view, &sprites, None).counts[0].text, format!("2/{pages}"));
    press(&session, &["focus_right"]);
    assert_eq!(session.view().expect("view").more.page, Some(2));
}

/// Writes one frame of each state of the battle screen for the visual check, to
/// `out/review/battle-states/`.
#[test]
#[ignore = "writes the review frames: cargo test review_frames -- --ignored"]
fn review_frames() {
    let (session, sprites) = (session(), shared::sprites());
    let mixes = mixes();
    let dir = shared::host().join("out/review/battle-states");
    if dir.exists() {
        std::fs::remove_dir_all(&dir).expect("old frames removed");
    }
    std::fs::create_dir_all(&dir).expect("folder");
    let save = |name: &str, pause: Option<layout::Pause>| {
        let view = session.view().expect("view");
        let mut canvas = crate::render::Canvas::new();
        canvas.draw(&layout::plan(&view, &sprites, None), pause);
        let png = canvas.to_png().expect("png");
        std::fs::write(dir.join(format!("{name}.png")), png).expect("frame written");
    };
    let (mine, theirs) = (&mixes[1], &mixes[mixes.len() - 1]);
    let fresh = || show(&session, mine, theirs, "fight", 100);

    fresh();
    save("01-menu", None);
    press(&session, &["confirm"]);
    save("02-moves", None);
    press(&session, &["focus_down", "focus_down"]);
    save("03-moves-page-2", None);
    fresh();
    press(&session, &["confirm", "confirm"]);
    save("04-target-head", None);
    press(&session, &["focus_right"]);
    save("05-target-chest", None);
    press(&session, &["focus_right"]);
    save("06-target-arm-mirrored", None);
    press(&session, &["focus_left", "focus_left", "focus_left"]);
    save("07-core-covered", None);
    fresh();
    tweak(&session, "local c = s.run.foe.parts.chest; c.health = 0; c.is_destroyed = true; s.run.foe.exposed = true");
    press(&session, &["confirm", "confirm", "focus_left"]);
    save("08-core-exposed", None);
    fresh();
    press(&session, &["confirm", "confirm", "confirm"]);
    save("09-event-move", None);
    read_until(&session, 0, "Foe HEAD takes");
    save("10-event-part-damage", None);
    fresh();
    tweak(&session, "s.run.foe.parts.head.health = 1");
    press(&session, &["confirm", "confirm"]);
    read_until(&session, 0, "Foe HEAD broke!");
    save("11-event-destroyed", None);
    fresh();
    press(&session, &["focus_right", "confirm"]);
    save("12-skills", None);
    tweak(&session, "s.run.player.parts.left_arm.health = 11");
    press(&session, &["confirm"]);
    save("13-skill-target-own-part", None);
    show(&session, mine, theirs, "fight", 40);
    tweak(
        &session,
        "for _, side in ipairs({ s.run.player, s.run.foe }) do
           for _, slot in ipairs({ 'left_arm', 'right_leg' }) do
             side.parts[slot].health, side.parts[slot].is_destroyed = 0, true
           end
         end",
    );
    save("14-hurt-and-broken", None);
    press(&session, &["select"]);
    save("15-inspect-yours", None);
    press(&session, &["tab_next"]);
    save("16-inspect-theirs-mirrored", None);
    nearly_won(&session, mine);
    tweak(&session, "s.run.player.core, s.run.player.core_max = 61, 100");
    read_until(&session, 1, "YOU WIN!");
    save("17-win", None);
    press(&session, &["confirm", "confirm"]);
    save("18-salvage", None);
    press(&session, &["confirm"]);
    save("19-equip", None);
    show(&session, theirs, mine, "fight", 100);
    tweak(&session, "s.run.player.core = 1");
    read_until(&session, 0, "Good try!");
    save("20-lose", None);
    fresh();
    save("21-quit-menu", Some(layout::Pause { focus: 0, asking: false }));
    for (n, (a, b)) in [(0, 3), (2, 0), (3, 2)].into_iter().enumerate() {
        show(&session, &mixes[a], &mixes[b], "fight", 100);
        save(&format!("{}-mix", 22 + n), None);
    }
}

