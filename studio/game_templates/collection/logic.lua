-- __NAME__: collection template. Rules only; no host calls.
local F = Framework
local Scene, Focus, View, Rng, Ev = F.scene, F.focus, F.view, F.rng, F.events

local CFG = {}
Game = { version = 1, migrations = {} }

Game.scenes = {
    start = "title",
    scenes = {
        title = { on = { collection = { to = "collection" }, shop = { to = "shop" } } },
        collection = { on = { back = { to = "title" } } },
        shop = { on = { back = { to = "title" } } },
    },
}

function Game.configure(data) CFG = data end

local function items_for(s)
    local scene = s.nav.scene
    if scene == "title" then
        return { { label = "Collection", intent = "collection" }, { label = "Shop", intent = "shop" }, { label = "Earn coins", intent = "earn" } }
    end
    if scene == "shop" then
        return { { label = "Pull (cost " .. string.format("%d", CFG.economy.pull_cost) .. ")", intent = "pull" }, { label = "Back", intent = "back" } }
    end
    return {}
end

local function reset_focus(s)
    if s.nav.scene == "collection" then
        s.focus = Focus.new(Focus.node("grid", #CFG.items, { cols = 3 }))
    else
        s.focus = Focus.new(Focus.node("list", #items_for(s), { wrap = true }))
    end
end

function Game.new(seed)
    local s = { nav = Scene.new(Game.scenes), rng = Rng.new(seed), coins = CFG.economy.start_coins, owned = {}, last = "" }
    reset_focus(s)
    return s
end

local function go(s, want, evs)
    local nav, sev = Scene.reduce(Game.scenes, s.nav, { type = want })
    s.nav = nav
    for _, e in ipairs(sev) do evs[#evs + 1] = e end
    if sev[1] and sev[1].type == "scene_left" then reset_focus(s) end
end

local function act(s, want, evs)
    if want == "earn" then
        local n = Rng.int(s.rng, CFG.economy.earn_min, CFG.economy.earn_max)
        s.coins = s.coins + n
        evs[#evs + 1] = Ev.make("gain", { kind = "coins", amount = n })
    elseif want == "pull" then
        if s.coins < CFG.economy.pull_cost then
            s.last = "Not enough coins."
            evs[#evs + 1] = Ev.make("rejected", { reason = "not enough coins" })
            return
        end
        s.coins = s.coins - CFG.economy.pull_cost
        local item = CFG.items[Rng.int(s.rng, 1, #CFG.items)]
        s.owned[item.id] = (s.owned[item.id] or 0) + 1
        s.last = "You found " .. item.name .. "."
        evs[#evs + 1] = Ev.make("spawn", { kind = item.id })
    else
        go(s, want, evs)
    end
end

function Game.step(state, intent)
    local s = F.json.clone(state)
    local evs = {}
    if intent.type == "back" and #s.focus.stack == 1 and s.nav.scene ~= "title" then
        go(s, "back", evs)
        return s, evs
    end
    local f, fev = Focus.handle(s.focus, intent)
    s.focus = f
    for _, e in ipairs(fev) do
        evs[#evs + 1] = e
        if e.type == "activated" then
            if s.nav.scene == "collection" then
                if #s.focus.stack == 1 then
                    s.focus, fev = Focus.open_modal(s.focus, 1)
                    evs[#evs + 1] = fev[1]
                else
                    s.focus = Focus.back(s.focus)
                    evs[#evs + 1] = Ev.make("modal_closed", { layer = 2 })
                end
            else
                act(s, items_for(s)[e.index].intent, evs)
            end
        end
    end
    return s, evs
end

function Game.view(s)
    local scene = s.nav.scene
    local coins = "Coins: " .. string.format("%d", s.coins)
    if scene == "collection" then
        local cells = {}
        for i, it in ipairs(CFG.items) do cells[i] = s.owned[it.id] and it.name or "???" end
        local item = CFG.items[s.focus.stack[1].cursor]
        local detail = (item and s.owned[item.id]) and item.note or "Not found yet."
        return View.make("collection", {
            title = { type = "text", text = "Collection" },
            grid = { type = "grid", items = cells, cols = 3, cursor = s.focus.stack[1].cursor },
            detail = { type = "text", text = detail },
            hint = { type = "text", text = coins },
        })
    end
    local items = {}
    for i, it in ipairs(items_for(s)) do items[i] = it.label end
    return View.make("menu", {
        title = { type = "text", text = scene == "title" and CFG.game.name or "Shop" },
        list = { type = "list", items = items, cursor = Focus.cursor(s.focus) },
        hint = { type = "text", text = coins .. (s.last ~= "" and (" - " .. s.last) or "") },
    })
end
