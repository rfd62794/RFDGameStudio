"""Release three: one automatic save. Run from the worktree root."""
from pathlib import Path


def edit(path, pairs):
    p = Path(path)
    raw = p.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in raw else "\n"
    t = raw.replace("\r\n", "\n")
    for pair in pairs:
        a, b = pair[0], pair[1]
        n = pair[2] if len(pair) > 2 else 1
        assert t.count(a) == n, (path, a, t.count(a))
        t = t.replace(a, b)
    p.write_bytes(t.replace("\n", nl).encode("utf-8"))


# ---- the screen -------------------------------------------------------------

edit("hosts/miyoo/screens/chimera_scrapyard.lua", [
    ('''-- A run keeps `ladder = { zone_id, rung, rungs, final }` and the spare parts in
-- `bag.items`.
''', '''-- A run keeps `ladder = { zone_id, rung, rungs, final }` and the spare parts in
-- `bag.items`.
--
-- Saving: where the host has loaded engine/framework/json.lua and save.lua, the
-- game is packed after each change and handed to the host as the view's `save`
-- text; `new` is given the text the host read back. A save that will not load is
-- said so, and nothing replaces it until the player chooses a new game.
'''),
    ('''local PAGE = 4
''', '''local PAGE = 4
-- Change it when what is saved changes shape.
local SAVE_VERSION = 1
'''),
    ('''local function to_title(s)
  s.mode, s.cursor, s.refusal, s.inspect = "title", 1, nil, nil
end''', '''local function to_title(s)
  s.mode, s.cursor, s.refusal, s.inspect = "title", 1, nil, nil
end

local function title_menu(s)
  if s.save then return { "Continue", "New game", "How to play" } end
  if s.broken then return { "New game", "How to play" } end
  return { "Play", "How to play" }
end'''),
    ('local TITLE_MENU = { "Play", "How to play" }\n', ''),
    # Resuming needs settle, so it comes after it.
    ('''-- Brings one side of the picture up to date with one event, from the numbers the
-- event itself reports.''', '''-- Numbers come back from a save as fractions; the rules count in whole numbers.
local function whole(value)
  if type(value) == "table" then
    for key, inside in pairs(value) do value[key] = whole(inside) end
    return value
  end
  if math.type(value) == "float" then return math.tointeger(value) or value end
  return value
end

-- Takes up a saved game where it was left. Raises if the text is not one.
local function resume(s, text)
  local ok, saved = Framework.save.unpack(text, SAVE_VERSION)
  assert(ok, saved)
  saved = whole(saved)
  assert(saved.place == "run" or saved.place == "ladders", "no place")
  assert(type(saved.run) == "table" and type(saved.cleared) == "table", "no run")
  assert(saved.place == "ladders" or type(saved.entry) == "table", "no start")
  s.run, s.entry, s.cleared = saved.run, saved.entry, saved.cleared
  s.queue, s.names, s.jobs = {}, {}, {}
  s.offer, s.action, s.inspect, s.refusal = nil, nil, nil, nil
  if saved.place == "run" and s.run.phase ~= "idle" then
    settle(s)
  else
    to_ladders(s)
  end
end

-- Whether a saved text can be taken up and shown, tried on a copy of the screen.
local function loads(s, text)
  if not (Framework and Framework.save) then return false end
  local trial = {}
  for key, value in pairs(s) do trial[key] = value end
  return (pcall(function()
    resume(trial, text)
    screen.view(trial)
  end))
end

-- Where each mode takes up again; the others change nothing that is saved.
local PLACE = {
  ladders = "ladders", cleared = "ladders", champion = "ladders",
  menu = "run", list = "run", targets = "run", events = "run", salvage = "run",
  equip = "run", camp = "run", fix = "run", swap = "run", lost = "run",
}

-- Packs the game if something worth saving has changed.
local function keep(s)
  local place = PLACE[s.mode]
  if not place or not (Framework and Framework.save) then return end
  local done = cleared_count(s)
  if s.run == s.kept_run and place == s.kept_place and done == s.kept_done then return end
  s.kept_run, s.kept_place, s.kept_done = s.run, place, done
  s.save = Framework.save.pack(SAVE_VERSION,
    { run = s.run, entry = s.entry, cleared = s.cleared, place = place })
end

-- Brings one side of the picture up to date with one event, from the numbers the
-- event itself reports.'''),
    ('''function handlers.title(s, intent)
  if STEP[intent] then
    s.cursor = turned(s.cursor, intent, #TITLE_MENU)
  elseif intent == "confirm" then
    if s.cursor == 1 then
      s.cleared = {}
      new_robot(s)
    else
      s.mode, s.page, s.back = "howto", 1, "title"
    end
  end
end''', '''local function new_game(s)
  s.save, s.broken, s.entry, s.cleared = nil, nil, nil, {}
  new_robot(s)
end

function handlers.title(s, intent)
  local menu = title_menu(s)
  if STEP[intent] then
    s.cursor = turned(s.cursor, intent, #menu)
  elseif intent == "confirm" then
    local choice = menu[s.cursor]
    if choice == "Play" then
      new_game(s)
    elseif choice == "Continue" then
      resume(s, s.save)
    elseif choice == "New game" then
      -- Asked once, with going back highlighted.
      s.mode, s.cursor = "sure", 1
    else
      s.mode, s.page, s.back = "howto", 1, "title"
    end
  end
end

function handlers.sure(s, intent)
  if STEP[intent] then
    s.cursor = turned(s.cursor, intent, 2)
  elseif intent == "confirm" and s.cursor == 2 then
    new_game(s)
  elseif intent == "confirm" or intent == "cancel" then
    to_title(s)
  end
end'''),
    ('screen.version = 4', 'screen.version = 5'),
    ('''  "inspect", "names", "shown",
}''', '''  "inspect", "names", "shown", "save", "broken",
}'''),
    ('function screen.new(data, ui)', 'function screen.new(data, ui, saved)'),
    ('''    names = {},
  }
  to_title(s)
  return s''', '''    names = {},
  }
  to_title(s)
  if saved then
    if loads(s, saved) then s.save = saved else s.broken = true end
  end
  return s'''),
    ('''  else
    handlers[s.mode](s, intent)
  end
end''', '''  else
    handlers[s.mode](s, intent)
  end
  keep(s)
end'''),
    ('''    footer = "Press A",
    actions = TITLE_MENU,
    focus = s.cursor,
    figure = figure(s, "player", status(s.demo, "player"), "triumph"),
  }
end''', '''    footer = s.broken and "Saved game is broken." or "Press A",
    actions = title_menu(s),
    focus = s.cursor,
    figure = figure(s, "player", status(s.demo, "player"), "triumph"),
  }
end

local function sure_view(s)
  return {
    title = "Start over?",
    status = "",
    footer = s.broken and "The broken save will be replaced."
      or "Your saved game will be lost.",
    actions = { "No, go back", "Yes" },
    focus = s.cursor,
    figure = figure(s, "player", status(s.demo, "player"), "idle"),
  }
end'''),
    ('''function screen.view(s)
  if s.mode == "title" then return title_view(s) end
  if s.inspect then return inspect_view(s) end''', '''local function shown_view(s)
  if s.mode == "title" then return title_view(s) end
  if s.mode == "sure" then return sure_view(s) end
  if s.inspect then return inspect_view(s) end'''),
    ('''      panel = panel,
    },
  }
end

return screen''', '''      panel = panel,
    },
  }
end

function screen.view(s)
  local view = shown_view(s)
  -- The host writes this when it changes.
  view.save = s.save
  return view
end

return screen'''),
])

# ---- the host ---------------------------------------------------------------

edit("hosts/core/src/contract.rs", [
    ('''pub struct Session {''', '''/// The framework libraries a screen that saves uses, loaded when the content
/// has them.
const FRAMEWORK: [&str; 2] = ["json", "save"];

pub struct Session {'''),
    ('''/// `root` holds `games/`, `engine/` and `screens/`.
pub fn load(root: &Path, screens: &Path, game_id: &str, seed: i64) -> Result<Session> {''', '''/// `root` holds `games/`, `engine/` and `screens/`.
pub fn load(root: &Path, screens: &Path, game_id: &str, seed: i64) -> Result<Session> {
    load_saved(root, screens, game_id, seed, None)
}

/// As `load`, handing the screen the saved text the host read, if there is one.
pub fn load_saved(
    root: &Path,
    screens: &Path,
    game_id: &str,
    seed: i64,
    saved: Option<&[u8]>,
) -> Result<Session> {'''),
    ('''    let screen_path = screens.join(format!("{game_id}.lua"));''', '''    for name in FRAMEWORK {
        let path = engine.join("framework").join(format!("{name}.lua"));
        if path.exists() {
            lua.load(read(&path)?)
                .set_name(format!("=engine/framework/{name}.lua"))
                .exec()?;
        }
    }

    let screen_path = screens.join(format!("{game_id}.lua"));'''),
    ('''    let state: Table = new.call((to_lua(&lua, &data)?, to_lua(&lua, &ui)?))?;''', '''    let saved = saved.map(|text| lua.create_string(text)).transpose()?;
    let state: Table = new.call((to_lua(&lua, &data)?, to_lua(&lua, &ui)?, saved))?;'''),
    ('''    pub tick: bool,
}''', '''    pub tick: bool,
    /// The game as the screen wants it kept: the host writes it when it changes.
    pub save: Option<Vec<u8>>,
}'''),
    ('''            tick: t.get::<Option<bool>>("tick")?.unwrap_or(false),
        })''', '''            tick: t.get::<Option<bool>>("tick")?.unwrap_or(false),
            save: t
                .get::<Option<mlua::String>>("save")?
                .map(|text| text.as_bytes().to_vec()),
        })'''),
])

edit("hosts/core/src/host.rs", [
    ('''use std::fs;
use std::path::PathBuf;''', '''use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};'''),
    ('''    pub seed: i64,
}''', '''    pub seed: i64,
    /// The file the game is saved in; without one nothing is saved or read.
    pub save: Option<PathBuf>,
}'''),
    ('''impl Content {
    fn load(&self, seed: i64) -> Result<(Session, Sprites)> {
        let session = contract::load(&self.root, &self.screens, &self.game, seed)?;''', '''/// Writes beside `path` and renames over it, so that a power cut leaves either
/// the old save or the new one.
fn write_save(path: &Path, text: &[u8]) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let mut part = path.as_os_str().to_owned();
    part.push(".tmp");
    let mut file = fs::File::create(&part)?;
    file.write_all(text)?;
    file.sync_all()?;
    drop(file);
    fs::rename(part, path)
}

impl Content {
    /// What the save file holds. A file that is there and cannot be read counts
    /// as an empty one, which the screen reports as damaged.
    fn saved(&self) -> Option<Vec<u8>> {
        match fs::read(self.save.as_ref()?) {
            Ok(text) => Some(text),
            Err(e) if e.kind() == io::ErrorKind::NotFound => None,
            Err(e) => {
                println!("save unreadable: {e}");
                Some(Vec::new())
            }
        }
    }

    fn load(&self, seed: i64) -> Result<(Session, Sprites)> {
        let saved = self.saved();
        let session = contract::load_saved(
            &self.root,
            &self.screens,
            &self.game,
            seed,
            saved.as_deref(),
        )?;'''),
    ('''    menu: Option<usize>,
    dev: Option<Dev>,
}''', '''    menu: Option<usize>,
    dev: Option<Dev>,
    /// What the save file holds, as far as this host knows.
    written: Option<Vec<u8>>,
}'''),
    ('''        Ok(Host {
            content,''', '''        let written = content.saved();
        Ok(Host {
            written,
            content,'''),
    ('''    /// Asks the game for its screen again.
    pub fn refresh(&mut self) -> Result<()> {
        let done = self.session.view().map(|view| self.view = view);
        self.survive(done)
    }''', '''    /// Asks the game for its screen again, and keeps what it wants saved.
    pub fn refresh(&mut self) -> Result<()> {
        let done = self.session.view().map(|view| self.view = view);
        self.store();
        self.survive(done)
    }

    /// Writes the view's save if it differs from the file. A failure is logged
    /// and tried again: it never stops the game.
    fn store(&mut self) {
        let (Some(path), Some(text)) = (&self.content.save, &self.view.save) else {
            return;
        };
        if self.written.as_ref() == Some(text) {
            return;
        }
        match write_save(path, text) {
            Ok(()) => self.written = Some(text.clone()),
            Err(e) => println!("save failed: {e}"),
        }
    }'''),
])

edit("hosts/core/src/app.rs", [
    ('''//!   HOST ... --dev
//!''', '''//!   HOST ... --dev
//!   HOST ... --saves DIR
//!
//! `--saves` keeps the game in `DIR/<game>.sav`: read at the start, written when
//! the screen's `save` changes. Without it nothing is saved.
//!'''),
    ('''    pub bench: Option<u32>,
}

/// What a host uses''', '''    pub bench: Option<u32>,
    /// The folder saves are kept in.
    pub saves: Option<PathBuf>,
}

/// What a host uses'''),
    ('''            "--bench" => flags.bench = Some(value(&flag, &mut it)?.parse()?),''', '''            "--bench" => flags.bench = Some(value(&flag, &mut it)?.parse()?),
            "--saves" => flags.saves = Some(value(&flag, &mut it)?.into()),'''),
    ('''        Ok(Options {
            content: Content {''', '''        let game = self.game.unwrap_or(defaults.game);
        let save = self.saves.map(|dir| dir.join(format!("{game}.sav")));
        Ok(Options {
            content: Content {
                save,'''),
    ('''                game: self.game.unwrap_or(defaults.game),''', '''                game,'''),
    ('''    let content = Content {
        root: options.content.root.clone(),''', '''    let content = Content {
        save: options.content.save.clone(),
        root: options.content.root.clone(),'''),
])

for path in ["hosts/core/src/host_tests.rs", "hosts/core/src/runner_tests.rs"]:
    p = Path(path)
    raw = p.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in raw else "\n"
    t = raw.replace("\r\n", "\n")
    old = '            seed: 2,\n        };' if "host_tests" in path else '        seed: 2,\n    };'
    assert t.count(old) == 1, path
    pad = old.split("seed")[0]
    t = t.replace(old, old.replace("seed: 2,\n", "seed: 2,\n" + pad + "save: None,\n"))
    p.write_bytes(t.replace("\n", nl).encode("utf-8"))

edit("hosts/pc/src/main.rs", [
    ('''    options.marker = Some(root.join(MARKER));''', '''    options.marker = Some(root.join(MARKER));'''),
    ('''    let mut options = flags.options(Defaults {''', '''    let mut flags = flags;
    // Play in a window keeps its save; headless runs and benches only when told.
    if flags.saves.is_none() && !flags.headless && flags.bench.is_none() {
        flags.saves = Some(root.join(SAVES));
    }
    let mut options = flags.options(Defaults {'''),
    ('''/// The flags only this host has.''', '''/// Where a window's saves go, from the repository root, in a folder git ignores.
const SAVES: &str = "hosts/pc/out/saves";

/// The flags only this host has.'''),
])

edit("hosts/miyoo/package/App/RFDStudio/launch.sh", [
    ('--game chimera_wilds --harness harness.txt', '--game chimera_wilds --saves save --harness harness.txt'),
])

edit("hosts/miyoo/scripts/build.ps1", [
    ('''    Copy-Item "$HostDir/screens/$Game.lua" "$App/content/screens/"''', '''    # The save libraries a screen that saves loads. The save itself is made on
    # the device in save/ beside the host, outside content, and is never packaged.
    New-Item -ItemType Directory -Force "$App/content/engine/framework" | Out-Null
    Copy-Item "$Repo/engine/framework/json.lua", "$Repo/engine/framework/save.lua" "$App/content/engine/framework/"
    Copy-Item "$HostDir/screens/$Game.lua" "$App/content/screens/"'''),
])

edit("hosts/miyoo/README.md", [
    ("Nothing is saved: quitting ends the run.",
     "The game saves itself after each change to `save/chimera_scrapyard.sav` in the app folder, outside `content/`, so a new package leaves it alone: the host writes a temporary file and renames it. The title then offers Continue, and New game asks once. A save that will not load is reported and kept until a new game is chosen. The envelope is `engine/framework/save.lua`."),
])

# ---- the screen's tests -----------------------------------------------------

edit("tests/test_miyoo_scrapyard_screen.py", [
    ('''SCREEN = Path(__file__).parent.parent / "hosts" / "miyoo" / "screens" / "chimera_scrapyard.lua"''',
     '''ROOT = Path(__file__).parent.parent
SCREEN = ROOT / "hosts" / "miyoo" / "screens" / "chimera_scrapyard.lua"
FRAMEWORK = [ROOT / "engine" / "framework" / f"{name}.lua" for name in ("json", "save")]'''),
    ('''    def __init__(self, runtime_name="lua54", seed=7, at="fight"):''',
     '''    def __init__(self, runtime_name="lua54", seed=7, at="fight", saved=None):'''),
    ('''        self.screen = self.lua.execute(SCREEN.read_text(encoding="utf-8"))
        table = self.lua.table_from
        self.state = self.screen.new(table(files.data, recursive=True), table(files.ui, recursive=True))''',
     '''        for library in FRAMEWORK:
            self.lua.execute(library.read_text(encoding="utf-8"))
        self.screen = self.lua.execute(SCREEN.read_text(encoding="utf-8"))
        table = self.lua.table_from
        self.state = self.screen.new(
            table(files.data, recursive=True), table(files.ui, recursive=True), saved
        )'''),
    ('assert s.screen.version == 4', 'assert s.screen.version == 5'),
    ('''    files = load_game_files("chimera_scrapyard")
    table = old.lua.table_from''', '''    files = load_game_files("chimera_scrapyard")
    table = old.lua.table_from
    assert old.view().save'''),
    # After the champion the title offers the finished game and a new one.
    ('''    s.press("confirm")
    assert s.mode == "title"
    s.press("confirm")
    cells = list(s.view().battle.panel.cells.values())''', '''    s.press("confirm")
    assert s.mode == "title"
    s.press("focus_right", "confirm", "focus_right", "confirm")
    cells = list(s.view().battle.panel.cells.values())'''),
    ('''        "camp", "fix", "swap", "lost",
    } <= reached''', '''        "camp", "fix", "swap", "lost", "sure",
    } <= reached'''),
])

with Path("tests/test_miyoo_scrapyard_screen.py").open("ab") as out:
    block = '''

# ---- the save -------------------------------------------------------------------------


def _again(s, **kept):
    """The game quit and started once more, from what the host had written."""
    return Screen(seed=99, at="title", saved=s.view().save, **kept)


def _facts(s):
    return s.run(
        """local r = s.run
        local out = { r.phase, r.seed, r.fight_no, r.turn_no, r.wins, #(r.bag.items or {}) }
        for _, side in ipairs({ r.player, r.foe }) do
          out[#out + 1] = side.core
          for _, slot in ipairs(s.slots) do
            out[#out + 1] = side.parts[slot].id .. ':' .. side.parts[slot].health
          end
        end
        return table.concat(out, ' ')"""
    )


def test_a_new_player_sees_play_and_nothing_is_saved_before_it():
    s = Screen(at="title")
    assert list(s.view().actions.values()) == ["Play", "How to play"]
    assert s.view().save is None
    s.press("focus_right", "confirm", "cancel")
    assert s.view().save is None
    s.press("focus_left", "confirm")
    assert s.view().save


def test_continue_is_highlighted_and_returns_to_the_fight_that_was_left(runtime_name):
    s = Screen(runtime_name)
    for _ in range(25):
        s.press("confirm")
    while s.mode != "menu":
        s.press("confirm")
    new = _again(s)
    view = new.view()
    assert list(view.actions.values()) == ["Continue", "New game", "How to play"]
    assert view.focus == 1 and view.save
    new.press("confirm")
    assert new.mode == "menu"
    assert _facts(new) == _facts(s)
    assert new.run("return math.type(s.run.seed)") == "integer"
    # The same buttons play the same turn on the restored game.
    for _ in range(30):
        s.press("confirm")
        new.press("confirm")
        assert new.message == s.message
    assert _facts(new) == _facts(s)


@pytest.mark.parametrize("seed", [1, 2])
def test_quitting_anywhere_loses_nothing(seed):
    """Quit after each of the first presses of a whole climb: Continue is there."""
    s = Screen("lua54", seed, at="title")
    s.press("confirm")
    seen = set()
    for step in range(900):
        s.press("confirm")
        if step % 7 and s.mode in seen:
            continue
        seen.add(s.mode)
        new = _again(s)
        new.press("confirm")
        _check(new, f"resumed from {s.mode}")
        assert new.run("return s.run.wins") == s.run("return s.run.wins")
        expected = {
            "list": "menu", "targets": "menu", "equip": "camp", "fix": "camp", "swap": "camp",
            "cleared": "ladders",
        }.get(s.mode, s.mode)
        if s.mode == "events":
            assert new.mode in ("menu", "salvage", "camp", "lost"), new.mode
        else:
            assert new.mode == expected, (step, s.mode)
        if s.mode in ("lost", "cleared"):
            break
    assert {"menu", "events", "salvage", "camp"} <= seen


def test_a_loss_and_the_ladders_cleared_are_saved():
    s = Screen()
    s.lose()
    new = _again(s)
    new.press("confirm")
    assert new.mode == "lost"
    new.press("confirm")
    assert new.view().battle.theirs.owner == "Fight 1 of 4"
    s = Screen()
    _climb_to_the_end(s)
    s.press("confirm")
    new = _again(s)
    new.press("confirm")
    assert new.mode == "ladders"
    assert list(new.view().battle.panel.cells.values())[0].detail == "4 fights, DONE!"


def test_new_game_asks_once_with_going_back_highlighted():
    s = Screen()
    s.win()
    new = _again(s)
    old = new.view().save
    new.press("focus_right", "confirm")
    view = new.view()
    assert (view.title, list(view.actions.values()), view.focus) == ("Start over?", ["No, go back", "Yes"], 1)
    new.press("confirm")
    assert new.mode == "title" and new.view().save == old
    new.press("focus_right", "confirm", "cancel")
    assert new.mode == "title" and new.view().save == old
    new.press("focus_right", "confirm", "focus_right", "confirm")
    assert new.mode == "ladders" and new.view().save != old
    assert new.run("return s.run.wins") == 0


def _damaged():
    s = Screen()
    good = s.view().save
    newer = s.run("return Framework.save.pack(99, { place = 'ladders' })")
    hollow = s.run("return Framework.save.pack(1, { place = 'run', run = {}, cleared = {}, entry = {} })")
    return ["", "not a save", good[: len(good) // 2], good.replace("lost", "won").replace("100", "101"),
            newer, hollow]


@pytest.mark.parametrize("which", range(6))
def test_a_damaged_save_is_said_and_never_replaced_unasked(which):
    s = Screen(at="title", saved=_damaged()[which])
    view = s.view()
    assert view.footer == "Saved game is broken."
    assert list(view.actions.values()) == ["New game", "How to play"]
    # Reading how to play, or backing out of the question, writes nothing.
    s.press("focus_right", "confirm", "cancel", "focus_left", "confirm")
    assert s.view().footer == "The broken save will be replaced."
    assert s.view().save is None
    s.press("confirm")
    assert s.mode == "title" and s.view().save is None
    s.press("confirm", "focus_right", "confirm")
    assert s.mode == "ladders" and s.view().save
'''
    if b"\r\n" in Path("tests/test_miyoo_scrapyard_screen.py").read_bytes():
        block = block.replace("\n", "\r\n")
    out.write(block.encode("utf-8"))

# ---- the host's tests -------------------------------------------------------

Path("hosts/core/src/save_tests.rs").write_bytes(b'''//! The save file: written when the screen's save changes, read at the start, and
//! never replaced when it will not load unless the player chooses to.

use std::sync::atomic::{AtomicUsize, Ordering};

use super::*;
use crate::layout::screen_tests::host as miyoo;

/// A folder for one test's save, removed when dropped.
struct Folder(PathBuf);

impl Folder {
    fn new() -> Folder {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let name = format!(
            "host-save-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        let dir = std::env::temp_dir().join(name);
        let _ = fs::remove_dir_all(&dir);
        Folder(dir)
    }

    /// In a folder that does not exist yet, as on a fresh install.
    fn file(&self) -> PathBuf {
        self.0.join("save/chimera_scrapyard.sav")
    }

    fn start(&self) -> Host {
        let content = Content {
            root: miyoo().join("../.."),
            screens: miyoo().join("screens"),
            sprites: miyoo().join("sprites"),
            game: "chimera_scrapyard".into(),
            seed: 3,
            save: Some(self.file()),
        };
        Host::start(content, false).expect("starts")
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn press(host: &mut Host, intents: &[Intent]) {
    for &intent in intents {
        assert!(host.apply(intent).expect("goes on"));
    }
}

#[test]
fn a_game_is_saved_as_it_is_played_and_continued_after_a_restart() {
    let folder = Folder::new();
    let mut host = folder.start();
    assert_eq!(host.view().actions, ["Play", "How to play"]);
    assert!(!folder.file().exists());
    // Play, then the first ladder, then one turn.
    press(&mut host, &[Intent::Confirm; 5]);
    let saved = fs::read(folder.file()).expect("saved");
    assert!(saved.starts_with(b"{\\"check\\":"), "the framework's envelope");
    let beside: Vec<_> = fs::read_dir(folder.file().parent().expect("folder"))
        .expect("save folder")
        .map(|entry| entry.expect("entry").file_name())
        .collect();
    assert_eq!(beside, ["chimera_scrapyard.sav"], "no temporary file is left");
    drop(host);

    let mut host = folder.start();
    assert_eq!(host.view().actions[0], "Continue");
    assert_eq!(host.view().focus, 1);
    assert_eq!(fs::read(folder.file()).expect("kept"), saved);
    press(&mut host, &[Intent::Confirm]);
    assert!(host.view().battle.is_some(), "in the fight again");
    // The next turn is written over the last.
    press(&mut host, &[Intent::Confirm; 12]);
    assert_ne!(fs::read(folder.file()).expect("saved"), saved);
}

#[test]
fn a_damaged_save_is_left_as_it_is_until_a_new_game_is_chosen() {
    let folder = Folder::new();
    fs::create_dir_all(folder.file().parent().expect("folder")).expect("folder");
    let damaged = b"{\\"magic\\":\\"rfdsave\\",\\xff half";
    fs::write(folder.file(), damaged).expect("written");
    let mut host = folder.start();
    assert_eq!(host.view().footer, "Saved game is broken.");
    // How to play and back, the question and back.
    use Intent::{Cancel, Confirm, FocusLeft, FocusRight};
    press(&mut host, &[FocusRight, Confirm, Cancel, FocusLeft, Confirm, Confirm]);
    assert_eq!(fs::read(folder.file()).expect("kept"), damaged);
    press(&mut host, &[Confirm, FocusRight, Confirm]);
    assert_ne!(fs::read(folder.file()).expect("replaced"), damaged);
}

#[test]
fn a_save_that_cannot_be_written_does_not_stop_the_game() {
    let folder = Folder::new();
    // A file stands where the save folder should be.
    fs::create_dir_all(&folder.0).expect("folder");
    fs::write(folder.0.join("save"), "in the way").expect("written");
    let mut host = folder.start();
    press(&mut host, &[Intent::Confirm; 5]);
    assert!(host.view().battle.is_some());
}
''')

edit("hosts/core/src/host.rs", [
    ('''#[cfg(test)]
#[path = "host_tests.rs"]
mod tests;''', '''#[cfg(test)]
#[path = "host_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "save_tests.rs"]
mod save_tests;'''),
])
print("ok")
