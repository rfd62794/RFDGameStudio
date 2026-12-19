-- framework/focus.lua: one menu and cursor model for D-pad and touch.
--
-- A node is {kind, count, cursor, ...}:
--   list  : count items, up/down move, wraps when wrap = true
--   grid  : count items in rows of cols, all four directions, clamped
--   tabs  : count tabs, left/right change tab; content = { [tab] = node }
--           down enters the content of the current tab, up at its first row leaves it
--   modal : a list pushed above everything; back closes it
-- State is {stack = {node, ...}}. Every function returns a new state plus
-- events; the input state is never changed. Touch uses tap(index).
Framework = Framework or {}

local Events = Framework.events
local M = {}

local function copy_node(n)
    local c = {}
    for k, v in pairs(n) do
        if k == "content" then
            local cc = {}
            for i, sub in pairs(v) do cc[i] = copy_node(sub) end
            c.content = cc
        else
            c[k] = v
        end
    end
    return c
end

local function copy(f)
    local stack = {}
    for i, n in ipairs(f.stack) do stack[i] = copy_node(n) end
    return { stack = stack }
end

local function clamp(v, lo, hi)
    if v < lo then return lo end
    if v > hi then return hi end
    return v
end

function M.node(kind, count, opts)
    local n = { kind = kind, count = count, cursor = 1, wrap = false, cols = 1, zone = "main" }
    for k, v in pairs(opts or {}) do n[k] = v end
    if count < 1 then n.cursor = 0 end
    return n
end

function M.new(root)
    return { stack = { copy_node(root) } }
end

local function top_index(f)
    return #f.stack
end

-- The node a direction or confirm acts on: the top layer, or inside a tabs
-- node, its current content when the zone is "content".
local function active(f)
    local n = f.stack[#f.stack]
    if n.kind == "tabs" and n.zone == "content" and n.content and n.content[n.cursor] then
        return n.content[n.cursor], n
    end
    return n, nil
end

function M.current(f)
    return (active(f))
end

function M.cursor(f)
    local n = active(f)
    return n.cursor
end

local function step_list(n, delta)
    if n.count < 1 then return n.cursor end
    local c = n.cursor + delta
    if n.wrap then
        return (c - 1) % n.count + 1
    end
    return clamp(c, 1, n.count)
end

local function step_grid(n, dir)
    local cols = n.cols
    local c = n.cursor
    if dir == "left" then
        if (c - 1) % cols ~= 0 then c = c - 1 end
    elseif dir == "right" then
        if c % cols ~= 0 and c < n.count then c = c + 1 end
    elseif dir == "up" then
        if c - cols >= 1 then c = c - cols end
    elseif dir == "down" then
        if c + cols <= n.count then c = c + cols end
    end
    return c
end

function M.move(f, dir)
    local nf = copy(f)
    local li = top_index(nf)
    local n, owner = active(nf)
    local ev = {}
    if owner then
        -- inside tab content: up at the first row hands focus back to the tabs
        local left_up = (n.kind == "grid" and n.cursor <= n.cols) or (n.kind ~= "grid" and n.cursor <= 1)
        if dir == "up" and left_up then
            owner.zone = "main"
            ev[1] = Events.make("focus_moved", { layer = li, index = owner.cursor })
            return nf, ev
        end
    elseif n.kind == "tabs" then
        if dir == "left" or dir == "right" then
            local nc = clamp(n.cursor + (dir == "left" and -1 or 1), 1, n.count)
            if nc ~= n.cursor then
                n.cursor = nc
                ev[1] = Events.make("tab_changed", { tab = nc })
            end
            return nf, ev
        elseif dir == "down" and n.content and n.content[n.cursor] then
            n.zone = "content"
            local inner = n.content[n.cursor]
            ev[1] = Events.make("focus_moved", { layer = li, index = inner.cursor })
            return nf, ev
        end
        return nf, ev
    end
    local before = n.cursor
    if n.kind == "grid" then
        n.cursor = step_grid(n, dir)
    elseif dir == "up" then
        n.cursor = step_list(n, -1)
    elseif dir == "down" then
        n.cursor = step_list(n, 1)
    end
    if n.cursor ~= before then
        ev[1] = Events.make("focus_moved", { layer = li, index = n.cursor })
    end
    return nf, ev
end

function M.confirm(f)
    local n = active(f)
    if n.count < 1 then
        return copy(f), { Events.make("rejected", { reason = "nothing to activate" }) }
    end
    return copy(f), { Events.make("activated", { layer = top_index(f), index = n.cursor }) }
end

-- Touch: put the cursor on item `index` of the active node and activate it.
function M.tap(f, index)
    local nf = copy(f)
    local n = active(nf)
    if type(index) ~= "number" or index < 1 or index > n.count or index ~= math.floor(index) then
        return nf, { Events.make("rejected", { reason = "tap outside the list" }) }
    end
    n.cursor = index
    return nf, {
        Events.make("focus_moved", { layer = top_index(nf), index = index }),
        Events.make("activated", { layer = top_index(nf), index = index }),
    }
end

function M.open_modal(f, count, opts)
    local nf = copy(f)
    local o = { wrap = true }
    for k, v in pairs(opts or {}) do o[k] = v end
    nf.stack[#nf.stack + 1] = M.node("modal", count, o)
    return nf, { Events.make("modal_opened", { layer = #nf.stack }) }
end

function M.back(f)
    local nf = copy(f)
    local n, owner = active(nf)
    if owner then
        owner.zone = "main"
        return nf, { Events.make("focus_moved", { layer = top_index(nf), index = owner.cursor }) }
    end
    if #nf.stack > 1 then
        local layer = #nf.stack
        table.remove(nf.stack)
        return nf, { Events.make("modal_closed", { layer = layer }) }
    end
    return nf, {}
end

-- Resize the active node (an item was added or removed) and keep the cursor valid.
function M.set_count(f, count)
    local nf = copy(f)
    local n = active(nf)
    n.count = count
    if count < 1 then n.cursor = 0 else n.cursor = clamp(n.cursor == 0 and 1 or n.cursor, 1, count) end
    return nf
end

-- One entry point for the intents hosts send: up, down, left, right, confirm, back, tap.
function M.handle(f, intent)
    local t = intent.type
    if t == "up" or t == "down" or t == "left" or t == "right" then return M.move(f, t) end
    if t == "confirm" then return M.confirm(f) end
    if t == "back" then return M.back(f) end
    if t == "tap" then return M.tap(f, intent.index) end
    return copy(f), {}
end

Framework.focus = M
