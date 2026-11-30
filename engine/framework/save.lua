-- framework/save.lua: versioned, checked save and load with migrations.
-- Pure: pack returns text, unpack takes text. The host reads and writes files.
--
-- Envelope: {"check":n,"magic":"rfdsave","payload":"<json text>","version":n}
-- check is Adler-32 of the payload text, computed in floats so it is the same
-- on every runtime. migrations[v] turns a version v state into version v + 1.
Framework = Framework or {}

local Json = Framework.json
local M = {}

M.MAGIC = "rfdsave"

function M.checksum(text)
    local a, b = 1.0, 0.0
    for i = 1, #text do
        a = (a + string.byte(text, i)) % 65521.0
        b = (b + a) % 65521.0
    end
    return b * 65536.0 + a
end

function M.pack(version, state)
    local payload = Json.encode(state)
    return Json.encode({
        magic = M.MAGIC,
        version = version,
        check = M.checksum(payload),
        payload = payload,
    })
end

-- Returns true, state, from_version or false, reason. A save from a newer
-- version answers false, reason, true so a caller can tell it from damage
-- without reading the reason's words.
function M.unpack(text, current_version, migrations)
    local env, err = Json.decode(text)
    if type(env) ~= "table" then return false, "unreadable save: " .. tostring(err) end
    if env.magic ~= M.MAGIC then return false, "not a save file" end
    if type(env.version) ~= "number" or type(env.payload) ~= "string" then
        return false, "save envelope is incomplete"
    end
    if M.checksum(env.payload) ~= env.check then return false, "save failed its checksum" end
    if env.version > current_version then
        return false, "save is from a newer version (" .. env.version .. ")", true
    end
    local state, perr = Json.decode(env.payload)
    if type(state) ~= "table" then return false, "save payload unreadable: " .. tostring(perr) end
    local v = env.version
    while v < current_version do
        local step = migrations and migrations[v]
        if not step then
            return false, "no migration from version " .. v .. " to " .. (v + 1)
        end
        state = step(state)
        v = v + 1
    end
    return true, state, env.version
end

-- The hot-reload rule: keep state when the save version is unchanged,
-- otherwise restart the current scene.
function M.reload_plan(saved_version, current_version)
    if saved_version == current_version then return "keep" end
    return "restart_scene"
end

Framework.save = M
