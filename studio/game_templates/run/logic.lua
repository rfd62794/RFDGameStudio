-- __NAME__: run template. Rules only; no host calls.
local F = Framework
local Scene, Focus, View, Rng, Ev = F.scene, F.focus, F.view, F.rng, F.events

local CFG = {}
Game = { version = 1, migrations = {} }

Game.scenes = {
    start = "title",
    scenes = {
        title = { on = { start = { to = "run" } } },
        run = { on = { win = { to = "over" }, lose = { to = "over" } } },
        over = { on = { again = { to = "run" }, menu = { to = "title" } } },
    },
}

function Game.configure(data) CFG = data end

local function roll_choices(s)
    s.choices = {}
    for i = 1, CFG.run.choices do s.choices[i] = Rng.int(s.rng, 1, #CFG.rooms) end
end

local function items_for(s)
    local scene = s.nav.scene
    if scene == "title" then return { { label = "Start run", intent = "start" } } end
    if scene == "run" then
        local out = {}
        for i, r in ipairs(s.choices) do out[i] = { label = CFG.rooms[r].label, intent = "room" } end
        return out
    end
    return { { label = "Again", intent = "again" }, { label = "Title", intent = "menu" } }
end

local function reset_focus(s)
    s.focus = Focus.new(Focus.node("list", #items_for(s), { wrap = true }))
end

local function begin_run(s)
    s.hp, s.gold, s.depth, s.log, s.outcome = CFG.run.hp, 0, 1, "The run begins.", ""
    roll_choices(s)
end

function Game.new(seed)
    local s = { nav = Scene.new(Game.scenes), rng = Rng.new(seed) }
    begin_run(s)
    reset_focus(s)
    return s
end

local function go(s, want, evs)
    local nav, sev = Scene.reduce(Game.scenes, s.nav, { type = want })
    s.nav = nav
    for _, e in ipairs(sev) do evs[#evs + 1] = e end
    if sev[1] and sev[1].type == "scene_left" then
        if s.nav.scene == "run" then begin_run(s) end
        reset_focus(s)
    end
end

local function enter_room(s, index, evs)
    local room = CFG.rooms[s.choices[index]]
    local dhp = Rng.int(s.rng, room.hp_min, room.hp_max)
    local dgold = Rng.int(s.rng, room.gold_min, room.gold_max)
    s.hp = math.min(CFG.run.hp, math.max(0, s.hp + dhp))
    s.gold = s.gold + dgold
    if dhp < 0 then evs[#evs + 1] = Ev.make("damage", { target = "player", amount = -dhp }) end
    if dhp > 0 then evs[#evs + 1] = Ev.make("heal", { target = "player", amount = dhp }) end
    if dgold > 0 then evs[#evs + 1] = Ev.make("gain", { kind = "gold", amount = dgold }) end
    s.log = room.label .. ": hp " .. string.format("%+d", dhp) .. ", gold +" .. string.format("%d", dgold)
    s.depth = s.depth + 1
    if s.hp <= 0 then
        s.outcome = "defeat"
        go(s, "lose", evs)
    elseif s.depth > CFG.run.goal_depth then
        s.outcome = "victory"
        go(s, "win", evs)
    else
        roll_choices(s)
        s.focus = Focus.set_count(s.focus, #s.choices)
    end
    if s.outcome ~= "" then evs[#evs + 1] = Ev.make("game_over", { outcome = s.outcome }) end
end

function Game.step(state, intent)
    local s = F.json.clone(state)
    local evs = {}
    local f, fev = Focus.handle(s.focus, intent)
    s.focus = f
    for _, e in ipairs(fev) do
        evs[#evs + 1] = e
        if e.type == "activated" then
            local want = items_for(s)[e.index].intent
            if want == "room" then enter_room(s, e.index, evs) else go(s, want, evs) end
            break
        end
    end
    return s, evs
end

function Game.view(s)
    local scene = s.nav.scene
    local items = {}
    for i, it in ipairs(items_for(s)) do items[i] = it.label end
    local list = { type = "list", items = items, cursor = Focus.cursor(s.focus) }
    if scene == "run" then
        return View.make("run", {
            status = { type = "text", text = "Depth " .. string.format("%d", s.depth) .. "  Gold " .. string.format("%d", s.gold) },
            hp = { type = "bar", value = s.hp, max = CFG.run.hp, label = "HP" },
            log = { type = "text", text = s.log },
            choices = list,
        })
    end
    local title = scene == "title" and CFG.game.name or (s.outcome == "victory" and "Run complete" or "Run lost")
    return View.make("menu", {
        title = { type = "text", text = title },
        list = list,
        hint = { type = "text", text = scene == "over" and ("Gold " .. string.format("%d", s.gold)) or "Confirm to begin" },
    })
end
