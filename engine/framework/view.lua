-- framework/view.lua: the host-neutral screen description rules return.
-- {layout = "<id from ui.yaml>", slots = { <region id> = { type = ..., ... } }}
-- A host resolves the layout, draws each slot by its type and reports intents.
-- Rules never see pixels; hosts never see rules.
Framework = Framework or {}

local M = {}

-- slot type -> required fields and Lua type names
M.slot_types = {
    text   = { text = "string" },
    button = { label = "string" },
    list   = { items = "table", cursor = "number" },
    grid   = { items = "table", cols = "number", cursor = "number" },
    tabs   = { labels = "table", cursor = "number" },
    modal  = { items = "table", cursor = "number" },
    bar    = { value = "number", max = "number" },
    image  = { asset = "string" },
    panel  = {},
}

function M.make(layout, slots)
    return { layout = layout, slots = slots or {} }
end

local function items_ok(list)
    for _, it in ipairs(list) do
        local t = type(it)
        if t ~= "string" and not (t == "table" and type(it.label) == "string") then
            return false
        end
    end
    return true
end

-- Returns true, or false plus a reason.
function M.validate(v)
    if type(v) ~= "table" then return false, "view is not a table" end
    if type(v.layout) ~= "string" or v.layout == "" then return false, "view has no layout id" end
    if type(v.slots) ~= "table" then return false, "view has no slots table" end
    local ids = {}
    for id in pairs(v.slots) do ids[#ids + 1] = id end
    table.sort(ids)
    for _, id in ipairs(ids) do
        local s = v.slots[id]
        if type(id) ~= "string" then return false, "slot id must be a string" end
        if type(s) ~= "table" or type(s.type) ~= "string" then
            return false, "slot '" .. id .. "' has no type"
        end
        local shape = M.slot_types[s.type]
        if not shape then return false, "slot '" .. id .. "' has unknown type '" .. s.type .. "'" end
        for field, want in pairs(shape) do
            if type(s[field]) ~= want then
                return false, "slot '" .. id .. "' (" .. s.type .. ") field '" .. field .. "' must be a " .. want
            end
        end
        local list = s.items or s.labels
        if list and not items_ok(list) then
            return false, "slot '" .. id .. "' has an item that is neither text nor {label = text}"
        end
        if s.cursor and list and (s.cursor < 0 or s.cursor > #list) then
            return false, "slot '" .. id .. "' cursor is outside its items"
        end
        if s.type == "grid" and s.cols < 1 then
            return false, "slot '" .. id .. "' needs cols >= 1"
        end
        if s.type == "bar" and (s.max <= 0 or s.value < 0 or s.value > s.max) then
            return false, "slot '" .. id .. "' bar value is outside 0..max"
        end
    end
    return true
end

Framework.view = M
