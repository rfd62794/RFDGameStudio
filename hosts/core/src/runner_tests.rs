//! The run loop on a screen and buttons that only write down what was asked.

use std::collections::VecDeque;
use std::path::PathBuf;

use super::*;
use crate::host::Content;
use crate::layout::screen_tests::host as miyoo;

/// One thing the loop asked for.
#[derive(Debug, PartialEq)]
enum Did {
    /// A frame, named by its pixels.
    Show(u64),
    Hold(Duration),
    Wait(Option<Duration>),
}

/// What a wait is answered with.
enum Answer {
    Say(Event),
    /// Writes the reload file, then says nothing happened.
    Touch(PathBuf),
}

use Answer::{Say, Touch};

#[derive(Default)]
struct Fake {
    answers: VecDeque<Answer>,
    did: Vec<Did>,
    /// Whether A is down.
    held: bool,
}

impl Fake {
    fn answering(answers: impl IntoIterator<Item = Answer>) -> Fake {
        Fake {
            answers: answers.into_iter().collect(),
            did: Vec::new(),
            held: false,
        }
    }

    /// What was asked, with every frame alike.
    fn shape(&self) -> Vec<Did> {
        self.did
            .iter()
            .map(|did| match did {
                Did::Show(_) => Did::Show(0),
                Did::Hold(time) => Did::Hold(*time),
                Did::Wait(wait) => Did::Wait(*wait),
            })
            .collect()
    }
}

fn mark(canvas: &Canvas) -> u64 {
    canvas
        .pixels
        .iter()
        .fold(0, |sum: u64, p| sum.wrapping_mul(31).wrapping_add(u64::from(*p)))
}

impl Front for Fake {
    fn present(&mut self, canvas: &Canvas) -> io::Result<Times> {
        self.did.push(Did::Show(mark(canvas)));
        Ok(Times::default())
    }

    fn hold(&mut self, time: Duration) -> io::Result<()> {
        self.did.push(Did::Hold(time));
        Ok(())
    }

    fn confirm_held(&mut self) -> bool {
        self.held
    }

    fn next(&mut self, wait: Option<Duration>) -> io::Result<Event> {
        self.did.push(Did::Wait(wait));
        match self.answers.pop_front() {
            // While A is down, a quiet wait lasts as long as was asked.
            Some(Say(Event::Idle)) if self.held => {
                std::thread::sleep(wait.expect("a limit while A is held"));
                Ok(Event::Idle)
            }
            Some(Say(event)) => Ok(event),
            Some(Touch(path)) => {
                std::fs::write(path, "again")?;
                Ok(Event::Idle)
            }
            None => Err(io::Error::other("the loop asked for more than the test gives")),
        }
    }
}

fn start(dev: bool) -> Host {
    let content = Content {
        root: miyoo().join("../.."),
        screens: miyoo().join("screens"),
        sprites: miyoo().join("sprites"),
        game: "chimera_wilds".into(),
        seed: 2,
        saves: None,
    };
    Host::start(content, dev).expect("starts")
}

fn run(host: &mut Host, front: &mut Fake) -> FrameTimes {
    let mut times = FrameTimes::default();
    play(host, front, &mut Canvas::new(), &mut times).expect("plays");
    assert!(front.answers.is_empty(), "the loop stopped early");
    times
}

fn press(intent: Intent) -> Answer {
    Say(Event::Pressed(intent))
}

const CLOSE: Answer = Say(Event::Closed);
const SHOW: Did = Did::Show(0);
const BLOCK: Did = Did::Wait(None);

#[test]
fn the_screen_is_shown_then_a_press_is_awaited_without_a_limit() {
    let mut front = Fake::answering([CLOSE]);
    let times = run(&mut start(false), &mut front);
    assert_eq!(front.shape(), [SHOW, BLOCK]);
    assert_eq!(times.count, 1);
}

#[test]
fn a_new_figure_is_revealed_a_step_at_a_time_before_the_screen_settles() {
    let mut front = Fake::answering([press(Intent::Confirm), CLOSE]);
    let times = run(&mut start(false), &mut front);
    let step = || [SHOW, Did::Hold(REVEAL_HOLD)];
    let mut expected = vec![SHOW, BLOCK];
    for _ in 0..6 {
        expected.extend(step());
    }
    expected.extend([SHOW, BLOCK]);
    assert_eq!(front.shape(), expected);
    assert_eq!(times.count, 2, "reveal steps are not settled screens");
}

#[test]
fn a_press_changes_the_picture_and_the_same_figure_is_not_revealed_again() {
    let mut front = Fake::answering([press(Intent::Confirm), press(Intent::FocusRight), CLOSE]);
    run(&mut start(false), &mut front);
    let tail = &front.did[front.did.len() - 4..];
    let [Did::Show(before), Did::Wait(None), Did::Show(after), Did::Wait(None)] = tail else {
        panic!("{tail:?}");
    };
    assert_ne!(before, after);
}

#[test]
fn quitting_from_the_menu_ends_the_run() {
    let mut front = Fake::answering([
        press(Intent::OpenMenu),
        press(Intent::FocusDown),
        press(Intent::Confirm),
    ]);
    let times = run(&mut start(false), &mut front);
    assert_eq!(times.count, 3);
}

#[test]
fn a_screen_that_raises_quit_ends_the_run_loop() {
    let dir = std::env::temp_dir().join(format!("runner-quit-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("folder");
    let real = miyoo().join("screens/chimera_wilds.lua");
    let text = std::fs::read_to_string(&real).expect("the screen");
    let text = text
        .replacen(
            "    actions = s.actions,",
            "    actions = s.actions,\n    quit = s.footer == \"quitting\",",
            1,
        )
        .replacen(
            "  elseif intent == \"confirm\" then",
            "  elseif intent == \"cancel\" then s.footer = \"quitting\"\n  elseif intent == \"confirm\" then",
            1,
        );
    assert!(text.contains("quitting"));
    std::fs::write(dir.join("chimera_wilds.lua"), text).expect("written");
    let content = Content {
        root: miyoo().join("../.."),
        screens: dir.clone(),
        sprites: miyoo().join("sprites"),
        game: "chimera_wilds".into(),
        seed: 2,
        saves: None,
    };
    let mut host = Host::start(content, false).expect("starts");
    // The press that raises quit is the last the loop asks for: the answer
    // after it would be an error if the loop went on.
    let mut front = Fake::answering([press(Intent::FocusDown), press(Intent::Cancel)]);
    let times = run(&mut host, &mut front);
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(times.count, 2);
    assert!(host.view().quit);
}

#[test]
fn dev_mode_wakes_for_a_changed_reload_file_and_draws_again() {
    let marker = std::env::temp_dir().join(format!("host-core-runner-{}", std::process::id()));
    let _ = std::fs::remove_file(&marker);
    let mut host = start(true);
    host.watch(marker.clone());
    let mut front = Fake::answering([Say(Event::Idle), Touch(marker.clone()), CLOSE]);
    run(&mut host, &mut front);
    let _ = std::fs::remove_file(&marker);
    let poll = Did::Wait(Some(RELOAD_POLL));
    // Nothing is drawn after a wait that found nothing new.
    assert_eq!(
        front.shape(),
        [
            SHOW,
            poll,
            Did::Wait(Some(RELOAD_POLL)),
            SHOW,
            Did::Wait(Some(RELOAD_POLL))
        ]
    );
}

#[test]
fn a_failing_screen_ends_the_run_with_its_error() {
    struct Broken;
    impl Front for Broken {
        fn present(&mut self, _: &Canvas) -> io::Result<Times> {
            Err(io::Error::other("no screen"))
        }
        fn hold(&mut self, _: Duration) -> io::Result<()> {
            Ok(())
        }
        fn next(&mut self, _: Option<Duration>) -> io::Result<Event> {
            Ok(Event::Closed)
        }
    }
    let mut times = FrameTimes::default();
    let error = play(&mut start(false), &mut Broken, &mut Canvas::new(), &mut times)
        .expect_err("fails");
    assert!(error.to_string().contains("no screen"), "{error}");
}

/// A screen that counts presses of A and asks for `hold` below four of them.
fn counting(name: &str) -> Host {
    let folder = std::env::temp_dir().join(format!("rfd-hold-{name}-{}", std::process::id()));
    std::fs::create_dir_all(&folder).expect("folder");
    let screen = r#"
        local screen = { version = 1 }
        function screen.new() return { n = 0 } end
        function screen.handle(s, intent) if intent == "confirm" then s.n = s.n + 1 end end
        function screen.view(s)
          return { title = tostring(s.n), status = "", footer = "", actions = {}, focus = 0,
                   hold = s.n < 4 }
        end
        return screen
    "#;
    std::fs::write(folder.join("chimera_wilds.lua"), screen).expect("screen");
    let content = Content {
        root: miyoo().join("../.."),
        screens: folder,
        sprites: miyoo().join("sprites"),
        game: "chimera_wilds".into(),
        seed: 2,
        saves: None,
    };
    Host::start(content, false).expect("starts")
}

#[test]
fn holding_a_repeats_it_until_a_screen_stops_asking() {
    let mut host = counting("repeats");
    let idle = || Say(Event::Idle);
    let mut front = Fake::answering([press(Intent::Confirm), idle(), idle(), idle(), CLOSE]);
    front.held = true;
    run(&mut host, &mut front);
    assert_eq!(host.view().title, "4");
    let waits: Vec<Option<Duration>> = front
        .did
        .iter()
        .filter_map(|did| match did {
            Did::Wait(wait) => Some(*wait),
            _ => None,
        })
        .collect();
    assert_eq!(waits.len(), 5, "{waits:?}");
    assert_eq!((waits[0], waits[4]), (None, None), "{waits:?}");
    assert!(waits[1].expect("limit") <= HOLD_DELAY && waits[1] > Some(HOLD_EVERY), "{waits:?}");
    assert!(waits[2..4].iter().all(|w| w.expect("limit") <= HOLD_EVERY), "{waits:?}");
}

#[test]
fn a_press_let_go_is_not_repeated() {
    let mut host = counting("released");
    let mut front = Fake::answering([press(Intent::Confirm), CLOSE]);
    run(&mut host, &mut front);
    assert_eq!(host.view().title, "1");
    assert_eq!(front.shape().last(), Some(&BLOCK));
}
