-- __NAME__: battle template. Rules only; no host calls.
local F = Framework
local Scene, Focus, View, Rng, Ev = F.scene, F.focus, F.view, F.rng, F.events

local CFG = {}
Game = { version = 1, migrations = {} }

Game.scenes = {
    start = "title",
    scenes = {
        title = { on = { start = { to = "battle" } } },
        battle = { on = { win = { to = "result" }, lose = { to = "result" } } },
        result = { on = { again = { to = "battle" }, menu = { to = "title" } } },
    },
}

function Game.configure(data) CFG = data end

local function items_for(s)
    local scene = s.nav.scene
    if scene == "title" then return { { label = "Start", intent = "start" } } end
    if scene == "battle" then
        return { { label = "Attack", intent = "attack" }, { label = "Heal", intent = "heal" }, { label = "Guard", intent = "guard" } }
    end
    return { { label = "Again", intent = "again" }, { label = "Title", intent = "menu" } }
end

local function reset_focus(s)
    s.focus = Focus.new(Focus.node("list", #items_for(s), { wrap = true }))
end

local function begin_battle(s)
    s.player = { hp = CFG.player.hp, max = CFG.player.hp }
    s.enemy = { hp = CFG.enemy.hp, max = CFG.enemy.hp }
    s.guard = false
    s.turn = 1
    s.log = "A " .. CFG.enemy.name .. " appears."
end

function Game.new(seed)
    local s = { nav = Scene.new(Game.scenes), rng = Rng.new(seed), outcome = "" }
    begin_battle(s)
    reset_focus(s)
    return s
end

local function hurt(s, who, amount, evs)
    local t = s[who]
    t.hp = math.max(0, t.hp - amount)
    evs[#evs + 1] = Ev.make("damage", { target = who, amount = amount })
end

local function fight(s, action, evs)
    local p, e = CFG.player, CFG.enemy
    s.guard = false
    if action == "attack" then
        local d = Rng.int(s.rng, p.attack_min, p.attack_max)
        hurt(s, "enemy", d, evs)
        s.log = "You hit for " .. string.format("%d", d) .. "."
    elseif action == "heal" then
        local h = math.min(p.heal, s.player.max - s.player.hp)
        s.player.hp = s.player.hp + h
        evs[#evs + 1] = Ev.make("heal", { target = "player", amount = h })
        s.log = "You recover " .. string.format("%d", h) .. "."
    else
        s.guard = true
        s.log = "You brace."
    end
    if s.enemy.hp > 0 then
        local d = Rng.int(s.rng, e.attack_min, e.attack_max)
        if s.guard then d = math.floor(d / 2) end
        hurt(s, "player", d, evs)
        s.log = s.log .. " It hits for " .. string.format("%d", d) .. "."
    end
    s.turn = s.turn + 1
end

local function go(s, want, evs)
    local nav, sev = Scene.reduce(Game.scenes, s.nav, { type = want })
    s.nav = nav
    for _, e in ipairs(sev) do evs[#evs + 1] = e end
    if sev[1] and sev[1].type == "scene_left" then
        if s.nav.scene == "battle" then begin_battle(s) end
        reset_focus(s)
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
    if want then
        if s.nav.scene == "battle" then
            fight(s, want, evs)
            if s.enemy.hp <= 0 then
                s.outcome = "victory"
                go(s, "win", evs)
            elseif s.player.hp <= 0 then
                s.outcome = "defeat"
                go(s, "lose", evs)
            end
            if s.outcome ~= "" and s.nav.scene == "result" then
                evs[#evs + 1] = Ev.make("game_over", { outcome = s.outcome })
            end
        else
            go(s, want, evs)
        end
    end
    return s, evs
end

function Game.view(s)
    local scene = s.nav.scene
    local items = {}
    for i, it in ipairs(items_for(s)) do items[i] = it.label end
    local list = { type = "list", items = items, cursor = Focus.cursor(s.focus) }
    if scene == "battle" then
        return View.make("battle", {
            enemy_name = { type = "text", text = CFG.enemy.name },
            enemy_hp = { type = "bar", value = s.enemy.hp, max = s.enemy.max, label = "Enemy" },
            log = { type = "text", text = s.log },
            player_hp = { type = "bar", value = s.player.hp, max = s.player.max, label = "You" },
            actions = list,
        })
    end
    local title = scene == "title" and CFG.game.name or (s.outcome == "victory" and "Victory" or "Defeat")
    return View.make("menu", {
        title = { type = "text", text = title },
        list = list,
        hint = { type = "text", text = "Up/Down move, Confirm select" },
    })
end
