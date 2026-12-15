-- framework/harness.lua: runs a framework game for the contract suite and studio.dev.
-- One text in, one text out (JSON), so every Lua runtime is driven the same way
-- and the outputs can be compared byte for byte. Rules are called only through
-- the Game table: new, step, view, version, scenes, migrations.
Framework = Framework or {}

local Json = Framework.json
local Save = Framework.save
local Scene = Framework.scene
local Events = Framework.events
local View = Framework.view
local M = {}

local function same(a, b)
    return Json.encode(a) == Json.encode(b)
end

local function run_intents(Game, state, intents, from, to, frames, errors)
    for i = from, to do
        local intent = intents[i]
        local before = Json.encode(state)
        local ok, nxt, evs = pcall(Game.step, state, intent)
        if not ok then
            errors[#errors + 1] = "step " .. i .. " raised: " .. tostring(nxt)
            return state, false
        end
        if Json.encode(state) ~= before then
            errors[#errors + 1] = "step " .. i .. " changed its input state (rules must be pure)"
        end
        evs = evs or {}
        local eok, eerr = Events.validate_all(evs)
        if not eok then errors[#errors + 1] = "step " .. i .. ": " .. eerr end
        state = nxt
        if frames then
            local vok, view = pcall(Game.view, state)
            if not vok then
                errors[#errors + 1] = "view after step " .. i .. " raised: " .. tostring(view)
                view = nil
            else
                local good, verr = View.validate(view)
                if not good then errors[#errors + 1] = "view after step " .. i .. ": " .. verr end
            end
            frames[#frames + 1] = {
                step = i,
                intent = intent,
                events = evs,
                check = Save.checksum(Json.encode(state)),
                view = view,
            }
        end
    end
    return state, true
end

function M.run(text)
    local req, derr = Json.decode(text)
    if type(req) ~= "table" then
        return Json.encode({ errors = { "harness input unreadable: " .. tostring(derr) } })
    end
    local Game = _G.Game
    local errors = {}
    if type(Game) ~= "table" then
        return Json.encode({ errors = { "logic does not define the global Game table" } })
    end
    for _, name in ipairs({ "configure", "new", "step", "view" }) do
        if type(Game[name]) ~= "function" then errors[#errors + 1] = "Game." .. name .. " must be a function" end
    end
    if type(Game.version) ~= "number" then errors[#errors + 1] = "Game.version must be a number" end
    if type(Game.scenes) ~= "table" then errors[#errors + 1] = "Game.scenes must be a table" end
    if #errors > 0 then return Json.encode({ errors = errors }) end

    local intents = req.intents or {}
    local cok, cerr = pcall(Game.configure, req.data or {})
    if not cok then
        return Json.encode({ errors = { "Game.configure raised: " .. tostring(cerr) } })
    end
    local ok, state = pcall(Game.new, req.seed or 1)
    if not ok then
        return Json.encode({ errors = { "Game.new raised: " .. tostring(state) } })
    end
    local vok, view0 = pcall(Game.view, state)
    local initial_view = nil
    if vok then
        local good, verr = View.validate(view0)
        if good then initial_view = view0 else errors[#errors + 1] = "initial view: " .. verr end
    else
        errors[#errors + 1] = "initial view raised: " .. tostring(view0)
    end

    local frames = {}
    local split = req.save_at or math.floor(#intents / 2)
    local state_at_split
    local mid, alive = run_intents(Game, state, intents, 1, split, frames, errors)
    local final = mid
    if alive then
        state_at_split = mid
        final = run_intents(Game, mid, intents, split + 1, #intents, frames, errors)
    end

    -- save round trip at the split point, then play on from the restored copy
    local save = { roundtrip = false, resumed_equal = false, corrupt_rejected = false, newer_rejected = false }
    if state_at_split then
        local blob = Save.pack(Game.version, state_at_split)
        local lok, restored = Save.unpack(blob, Game.version, Game.migrations)
        if lok then
            save.roundtrip = same(restored, state_at_split)
            local resumed = run_intents(Game, restored, intents, split + 1, #intents, nil, errors)
            save.resumed_equal = same(resumed, final)
        else
            save.error = restored
        end
        local bad = string.gsub(blob, "payload\":\"", "payload\":\"x", 1)
        save.corrupt_rejected = not (Save.unpack(bad, Game.version, Game.migrations))
        local newer = Save.pack(Game.version + 1, state_at_split)
        save.newer_rejected = not (Save.unpack(newer, Game.version, Game.migrations))
    end

    local analysis = Scene.analyze(Game.scenes)
    return Json.encode({
        errors = errors,
        initial_view = initial_view,
        frames = frames,
        final = Json.encode(final),
        save = save,
        scenes = analysis,
        version = Game.version,
    })
end

Framework.harness = M
