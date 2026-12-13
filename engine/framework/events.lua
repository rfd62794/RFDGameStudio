-- framework/events.lua: the event shapes screens, animation and effects consume.
-- An event is a plain table with a string `type` plus the fields listed below.
-- Rules emit events; hosts read them. Nothing here touches a host.
Framework = Framework or {}

local M = {}

-- type -> list of required fields and their Lua type names.
M.shapes = {
    scene_entered = { scene = "string" },
    scene_left    = { scene = "string" },
    ignored       = { scene = "string", intent = "string" },
    rejected      = { reason = "string" },
    focus_moved   = { layer = "number", index = "number" },
    activated     = { layer = "number", index = "number" },
    tab_changed   = { tab = "number" },
    modal_opened  = { layer = "number" },
    modal_closed  = { layer = "number" },
    damage        = { target = "string", amount = "number" },
    heal          = { target = "string", amount = "number" },
    spawn         = { kind = "string" },
    gain          = { kind = "string", amount = "number" },
    sound         = { name = "string" },
    fx            = { name = "string" },
    saved         = { version = "number" },
    loaded        = { version = "number" },
    game_over     = { outcome = "string" },
}

-- Returns true, or false plus a reason.
function M.validate(e)
    if type(e) ~= "table" then return false, "event is not a table" end
    if type(e.type) ~= "string" then return false, "event has no string type" end
    local shape = M.shapes[e.type]
    if not shape then return false, "unknown event type '" .. e.type .. "'" end
    for field, want in pairs(shape) do
        if type(e[field]) ~= want then
            return false, "event '" .. e.type .. "' field '" .. field .. "' must be a " .. want
        end
    end
    return true
end

function M.make(kind, fields)
    local e = { type = kind }
    for k, v in pairs(fields or {}) do e[k] = v end
    local ok, err = M.validate(e)
    if not ok then error("events.make: " .. err, 0) end
    return e
end

function M.validate_all(list)
    for i, e in ipairs(list or {}) do
        local ok, err = M.validate(e)
        if not ok then return false, "event " .. i .. ": " .. err end
    end
    return true
end

Framework.events = M
