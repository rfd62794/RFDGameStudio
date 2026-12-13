-- __NAME__: menu template. Rules only; no host calls.
local F = Framework
local Scene, Focus, View = F.scene, F.focus, F.view

local CFG = {}
Game = { version = 1, migrations = {} }

Game.scenes = {
    start = "title",
    scenes = {
        title = { on = { start = { to = "play" }, settings = { to = "settings" }, about = { to = "about" }, quit = { to = "quit" } } },
        play = { on = { back = { to = "title" } } },
        settings = { on = { back = { to = "title" } } },
        about = { on = { back = { to = "title" } } },
        quit = { final = true, on = {} },
    },
}

function Game.configure(data) CFG = data end

local function items_for(s)
    local scene = s.nav.scene
    if scene == "title" then return CFG.menu.title end
    if scene == "play" then return { { label = "Roll", intent = "roll" }, { label = "Back", intent = "back" } } end
    if scene == "settings" then
        return { { label = "Sound: " .. (s.sound and "on" or "off"), intent = "toggle_sound" }, { label = "Back", intent = "back" } }
    end
    return { { label = "Back", intent = "back" } }
end

local function reset_focus(s)
    s.focus = Focus.new(Focus.node("list", #items_for(s), { wrap = true }))
end

function Game.new(seed)
    local s = { nav = Scene.new(Game.scenes), rng = F.rng.new(seed), sound = true, score = 0 }
    reset_focus(s)
    return s
end

local function apply(s, want, evs)
    if want == "toggle_sound" then
        s.sound = not s.sound
        evs[#evs + 1] = F.events.make("sound", { name = s.sound and "on" or "off" })
    elseif want == "roll" then
        local r = F.rng.int(s.rng, CFG.play.roll_min, CFG.play.roll_max)
        s.score = s.score + r
        evs[#evs + 1] = F.events.make("gain", { kind = "score", amount = r })
    else
        local nav, sev = Scene.reduce(Game.scenes, s.nav, { type = want })
        s.nav = nav
        for _, e in ipairs(sev) do evs[#evs + 1] = e end
        if #sev > 0 and sev[1].type ~= "ignored" and sev[1].type ~= "rejected" then reset_focus(s) end
    end
end

function Game.step(state, intent)
    local s = F.json.clone(state)
    local evs = {}
    local f, fev = Focus.handle(s.focus, intent)
    s.focus = f
    local want
    for _, e in ipairs(fev) do
        evs[#evs + 1] = e
        if e.type == "activated" then want = items_for(s)[e.index].intent end
    end
    if intent.type == "back" then want = "back" end
    if want then apply(s, want, evs) end
    return s, evs
end

function Game.view(s)
    local items = {}
    for i, it in ipairs(items_for(s)) do items[i] = it.label end
    local scene = s.nav.scene
    local list = { type = "list", items = items, cursor = Focus.cursor(s.focus) }
    local hint = { type = "text", text = "Up/Down move, Confirm select, Back return" }
    if scene == "title" then
        return View.make("menu", { title = { type = "text", text = CFG.game.name }, list = list, hint = hint })
    end
    local body = scene == "play" and ("Score: " .. string.format("%d", s.score)) or (scene == "about" and CFG.about or scene)
    return View.make("info", {
        title = { type = "text", text = scene },
        body = { type = "text", text = body },
        list = list,
        hint = hint,
    })
end
