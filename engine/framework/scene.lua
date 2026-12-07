-- framework/scene.lua: scenes and transitions as data, plus a pure reducer.
--
-- def = { start = "title", scenes = {
--     title = { on = { confirm = { to = "play" } } },
--     play  = { on = { back = { to = "title" }, menu = { push = "pause" } } },
--     pause = { on = { back = { pop = true } } },
-- } }
-- A scene marked final = true needs no way out.
-- reduce(def, state, intent) -> new_state, events; the input is never changed.
Framework = Framework or {}

local Events = Framework.events
local M = {}

local function copy_state(st)
    local stack = {}
    for i, v in ipairs(st.stack) do stack[i] = v end
    return { scene = st.scene, stack = stack }
end

function M.new(def)
    return { scene = def.start, stack = {} }
end

function M.reduce(def, st, intent)
    local sc = def.scenes[st.scene]
    local t = sc and sc.on and sc.on[intent.type]
    local nxt = copy_state(st)
    if not t then
        return nxt, { Events.make("ignored", { scene = st.scene, intent = intent.type }) }
    end
    local target
    if t.pop then
        if #nxt.stack == 0 then
            return nxt, { Events.make("rejected", { reason = "pop on empty scene stack" }) }
        end
        target = table.remove(nxt.stack)
    elseif t.push then
        nxt.stack[#nxt.stack + 1] = st.scene
        target = t.push
    else
        target = t.to
    end
    if not def.scenes[target] then
        return copy_state(st), { Events.make("rejected", { reason = "unknown scene '" .. tostring(target) .. "'" }) }
    end
    nxt.scene = target
    return nxt, {
        Events.make("scene_left", { scene = st.scene }),
        Events.make("scene_entered", { scene = target }),
    }
end

-- Static check of a definition. Returns
--   { unknown = {...}, unreachable = {...}, trapped = {...}, ids = {...} }
-- unknown: transitions to scenes that do not exist.
-- unreachable: scenes no path from start reaches.
-- trapped: non-final scenes from which no final scene or start can be reached.
function M.analyze(def)
    local ids = {}
    for id in pairs(def.scenes) do ids[#ids + 1] = id end
    table.sort(ids)
    local edges, callers = {}, {}
    local unknown = {}
    for _, id in ipairs(ids) do
        edges[id] = {}
        callers[id] = callers[id] or {}
    end
    for _, id in ipairs(ids) do
        local on = def.scenes[id].on or {}
        local intents = {}
        for name in pairs(on) do intents[#intents + 1] = name end
        table.sort(intents)
        for _, name in ipairs(intents) do
            local t = on[name]
            if t.push then
                if def.scenes[t.push] then
                    edges[id][#edges[id] + 1] = t.push
                    callers[t.push][#callers[t.push] + 1] = id
                else
                    unknown[#unknown + 1] = id .. "." .. name .. " -> " .. tostring(t.push)
                end
            elseif t.to then
                if def.scenes[t.to] then
                    edges[id][#edges[id] + 1] = t.to
                else
                    unknown[#unknown + 1] = id .. "." .. name .. " -> " .. tostring(t.to)
                end
            end
        end
    end
    -- a pop leads back to whichever scene pushed this one
    for _, id in ipairs(ids) do
        local on = def.scenes[id].on or {}
        for _, t in pairs(on) do
            if t.pop then
                for _, c in ipairs(callers[id]) do edges[id][#edges[id] + 1] = c end
            end
        end
    end
    local seen = {}
    local queue = { def.start }
    if def.scenes[def.start] then seen[def.start] = true end
    local qi = 1
    while qi <= #queue do
        local id = queue[qi]
        qi = qi + 1
        for _, to in ipairs(edges[id] or {}) do
            if not seen[to] then
                seen[to] = true
                queue[#queue + 1] = to
            end
        end
    end
    local unreachable = {}
    for _, id in ipairs(ids) do
        if not seen[id] then unreachable[#unreachable + 1] = id end
    end
    local trapped = {}
    for _, id in ipairs(ids) do
        if seen[id] and not def.scenes[id].final then
            local s2 = { [id] = true }
            local q2 = { id }
            local i2 = 1
            local out = false
            while i2 <= #q2 and not out do
                local cur = q2[i2]
                i2 = i2 + 1
                if cur == def.start or def.scenes[cur].final then
                    out = true
                else
                    for _, to in ipairs(edges[cur]) do
                        if not s2[to] then
                            s2[to] = true
                            q2[#q2 + 1] = to
                        end
                    end
                end
            end
            if not out then trapped[#trapped + 1] = id end
        end
    end
    return { unknown = unknown, unreachable = unreachable, trapped = trapped, ids = ids }
end

Framework.scene = M
