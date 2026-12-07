-- Chimera Scrapyard saved shapes: what each kind holds and how one reads or
-- writes it. Needs `framework/json.lua` and `framework/save.lua` loaded first
-- (the host does it; see contract.rs). A file of one kind never contains the
-- other's answers: `run` resumes a game in play, `record` is the lasting
-- collection that survives every run.

SCRAPYARD_SAVE = {}

local RUN_VERSION = 1
local RECORD_VERSION = 4
-- Each version step gets one crosswalk; at version 1 there is nothing older.
local RUN_MIGRATIONS = {}
local RECORD_MIGRATIONS = {
    -- v1 -> v2: `ladders` is renamed `cleared` (the lasting record's cleared
    -- areas); the new sets open, freed, stages and held appear empty in
    -- read_record. Ids inside every set carry over unchanged — the rules
    -- side folds data aliases when a record seeds a run.
    [1] = function(saved)
        if type(saved.ladders) == "table" then
            if type(saved.cleared) ~= "table" then
                saved.cleared = {}
            end
            for id, yes in pairs(saved.ladders) do
                if yes then
                    saved.cleared[id] = true
                end
            end
        end
        saved.ladders = nil
        return saved
    end,
    -- v2 -> v3: `found` joins the record — the ordered ledger of every part
    -- the player ever held (id -> first-seen position). Every collected part
    -- was held, so the ledger starts from `collected`, ordered by id since a
    -- set kept no order; the rules side grows it in first-seen order from
    -- here. A v2 reader cannot carry the field, which is why the version
    -- steps rather than the field arriving silently.
    [2] = function(saved)
        if type(saved.found) ~= "table" then
            saved.found = {}
            local ids = {}
            if type(saved.collected) == "table" then
                for id, yes in pairs(saved.collected) do
                    if yes then
                        ids[#ids + 1] = id
                    end
                end
            end
            table.sort(ids)
            for i, id in ipairs(ids) do
                saved.found[id] = i
            end
        end
        return saved
    end,
    -- v3 -> v4: `set_clears` joins the record — "<zone>:<Brand>" -> true for
    -- a road cleared wearing a full brand set, the fact the rq-11 `set_clear`
    -- secret trigger reads. A v3 record has no set_clears marks yet; the new
    -- set appears empty in read_record. A v3 reader cannot carry the field,
    -- which is why the version steps rather than the field arriving silently.
    [3] = function(saved)
        return saved
    end,
}

--- JSON reads whole numbers back as floats; force them back.
function SCRAPYARD_SAVE.whole(value)
    if type(value) ~= "number" then
        return 0
    end
    return math.floor(value + 0.5)
end

--- A fresh record: the collection that only grows.
function SCRAPYARD_SAVE.new_record()
    return {
        discovered = {}, -- part id -> true once it has been on a robot
        collected = {}, -- part id -> true once built or salvaged
        found = {}, -- part id -> first-seen position, the held ledger in order
        met = {}, -- character id -> true once its fight started
        freed = {}, -- character id -> true once freed
        open = {}, -- area id -> true once open
        cleared = {}, -- area id -> true once cleared
        stages = {}, -- stage id -> true once seen
        held = {}, -- lost thing id -> true once held
        set_clears = {}, -- "<zone>:<Brand>" -> true once that road was cleared wearing a full set
        heard = {}, -- talk id -> true once said (dialogue.yaml)
        scrap = 0,
    }
end

local RECORD_SET_FIELDS = {
    "discovered", "collected", "met", "freed",
    "open", "cleared", "stages", "held", "set_clears", "heard",
}
-- Sane bounds: no honest record nears them, and a crafted or damaged one must
-- not grow a table without limit or nest without end.
local RECORD_MAX_ENTRIES = 4096
local RECORD_MAX_ID = 128
local RECORD_MAX_DEPTH = 8

--- Bounds an opaque field a newer version wrote: entries and nesting are
--- counted (integer keys are fine — opaque data may be a real array).
local function bound_check(value, field, depth)
    if type(value) ~= "table" then
        return
    end
    depth = depth or 0
    if depth > RECORD_MAX_DEPTH then
        error("record save: " .. field .. " too deep")
    end
    local n = 0
    for _, v in pairs(value) do
        n = n + 1
        if n > RECORD_MAX_ENTRIES then
            error("record save: too many in " .. field)
        end
        bound_check(v, field, depth + 1)
    end
end

--- Fills in any field a read record is missing, so old or partial records
--- stay playable. Deep-checked first: a set field is a table of non-empty
--- string ids (never another key kind) marked true; `found` is the same ids
--- to positive whole positions (a plain list of ids reads as first-seen
--- order); `scrap` is a non-negative integer; every bound holds. A field this
--- version does not know is never dropped: it parks in `unknown` and
--- pack_record writes it back at top level. Anything else raises a plain
--- string on the first thing wrong, which unpack_record reports as
--- `false, reason` — a damaged record is set aside, never crashed on.
function SCRAPYARD_SAVE.read_record(saved)
    if type(saved) ~= "table" then
        error("record save: not a table")
    end
    local record = SCRAPYARD_SAVE.new_record()
    local known = { found = true, scrap = true, unknown = true }
    for _, f in ipairs(RECORD_SET_FIELDS) do
        known[f] = true
    end
    local function good_id(id, key)
        if type(id) ~= "string" or id == "" or #id > RECORD_MAX_ID then
            error("record save: bad id in " .. key)
        end
        return id
    end
    local function copy(key)
        local t = saved[key]
        if t == nil then
            return
        end
        if type(t) ~= "table" then
            error("record save: bad " .. key)
        end
        local n = 0
        for id, yes in pairs(t) do
            good_id(id, key)
            if yes ~= true then
                error("record save: bad mark in " .. key)
            end
            n = n + 1
            if n > RECORD_MAX_ENTRIES then
                error("record save: too many in " .. key)
            end
        end
        for id in pairs(t) do
            record[key][id] = true
        end
    end
    for _, f in ipairs(RECORD_SET_FIELDS) do
        copy(f)
    end
    if saved.found ~= nil then
        if type(saved.found) ~= "table" then
            error("record save: bad found")
        end
        local n = 0
        for k, v in pairs(saved.found) do
            n = n + 1
            if n > RECORD_MAX_ENTRIES then
                error("record save: too many in found")
            end
            if type(k) == "number" then
                -- a list of ids reads as first-seen order
                if k ~= math.floor(k) then
                    error("record save: bad id in found")
                end
                record.found[good_id(v, "found")] = math.max(1, math.floor(k))
            elseif type(k) == "string" then
                good_id(k, "found")
                if type(v) ~= "number" or v < 1 or v ~= math.floor(v) then
                    error("record save: bad position in found")
                end
                record.found[k] = v
            else
                error("record save: bad id in found")
            end
        end
    end
    if saved.scrap ~= nil then
        if type(saved.scrap) ~= "number" or saved.scrap < 0
            or saved.scrap ~= math.floor(saved.scrap) then
            error("record save: bad scrap")
        end
        record.scrap = SCRAPYARD_SAVE.whole(saved.scrap)
    end
    local unknown = {}
    if type(saved.unknown) == "table" then
        for k, v in pairs(saved.unknown) do
            bound_check(v, "unknown")
            unknown[k] = v
        end
    elseif saved.unknown ~= nil then
        error("record save: bad unknown")
    end
    for k, v in pairs(saved) do
        if not known[k] then
            if type(k) ~= "string" or k == "" then
                error("record save: bad field name")
            end
            bound_check(v, k)
            unknown[k] = v
        end
    end
    if next(unknown) ~= nil then
        record.unknown = unknown
    end
    return record
end

--- Every number in `t` made whole again, in place. The run's numbers are all
--- whole: JSON reads them back as floats and whole turns them back.
local function whole_all(t)
    for key, value in pairs(t) do
        if type(value) == "number" then
            t[key] = SCRAPYARD_SAVE.whole(value)
        elseif type(value) == "table" then
            whole_all(value)
        end
    end
    return t
end

--- The checks that keep a damaged run save out of play. Raises a plain
--- string on the first thing wrong; returns the state as read otherwise.
function SCRAPYARD_SAVE.check_run(saved)
    if type(saved) ~= "table" then
        error("run save: not a table")
    end
    if type(saved.run) ~= "table" then
        error("run save: no run")
    end
    local run = saved.run
    if type(run.seed) ~= "number" then
        error("run save: no seed")
    end
    if type(run.player) ~= "table" or type(run.player.parts) ~= "table" then
        error("run save: no robot")
    end
    for slot, part in pairs(run.player.parts) do
        if type(part) ~= "table" or type(part.id) ~= "string" then
            error("run save: bad part in " .. tostring(slot))
        end
    end
    if run.foe ~= nil and (type(run.foe) ~= "table" or type(run.foe.parts) ~= "table") then
        error("run save: bad foe")
    end
    if type(saved.cleared) ~= "table" then
        error("run save: no cleared")
    end
    if saved.said ~= nil and type(saved.said) ~= "table" then
        error("run save: bad said")
    end
    if saved.last ~= nil and type(saved.last) ~= "table" then
        error("run save: bad last")
    end
    if saved.entry ~= nil and type(saved.entry) ~= "table" then
        error("run save: bad entry")
    end
    whole_all(saved)
    return saved
end

--- `s` is the screen's state; everything a game in play needs is the run the
--- rules gave, the checkpoint a lost ladder restarts from, the ladders
--- cleared, and the lines already told.
function SCRAPYARD_SAVE.pack_run(s)
    return Framework.save.pack(RUN_VERSION, {
        run = s.run,
        entry = s.entry,
        cleared = s.cleared,
        said = s.said,
        last = s.last,
    })
end

--- Reads a run save. Answers `true, state` on a good read; `false, reason`
--- on a damaged one; `false, reason, true` when the save is newer than this
--- build and must be left alone.
function SCRAPYARD_SAVE.unpack_run(text)
    local ok, state, newer = Framework.save.unpack(text, RUN_VERSION, RUN_MIGRATIONS)
    if not ok then
        return false, state, newer == true
    end
    local good, checked = pcall(SCRAPYARD_SAVE.check_run, state)
    if not good then
        return false, checked
    end
    return true, checked
end

function SCRAPYARD_SAVE.pack_record(record)
    -- The `unknown` bucket rides back out at top level: fields a newer
    -- version wrote keep their place in the save instead of staying parked,
    -- so a read-write round trip never drops them.
    if type(record) == "table" and type(record.unknown) == "table" then
        local out = {}
        for k, v in pairs(record) do
            if k ~= "unknown" then
                out[k] = v
            end
        end
        for k, v in pairs(record.unknown) do
            if out[k] == nil then
                out[k] = v
            end
        end
        return Framework.save.pack(RECORD_VERSION, out)
    end
    return Framework.save.pack(RECORD_VERSION, record)
end

--- Reads a record save; same answer shape as `unpack_run`. A record that
--- fails its read is not a table, which the caller treats as damaged.
function SCRAPYARD_SAVE.unpack_record(text)
    local ok, record, newer = Framework.save.unpack(text, RECORD_VERSION, RECORD_MIGRATIONS)
    if not ok then
        return false, record, newer == true
    end
    local good, checked = pcall(SCRAPYARD_SAVE.read_record, record)
    if not good then
        return false, checked
    end
    return true, checked
end
