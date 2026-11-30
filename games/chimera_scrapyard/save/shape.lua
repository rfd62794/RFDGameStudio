-- Chimera Scrapyard saved shapes: what each kind holds and how one reads or
-- writes it. Needs `framework/json.lua` and `framework/save.lua` loaded first
-- (the host does it; see contract.rs). A file of one kind never contains the
-- other's answers: `run` resumes a game in play, `record` is the lasting
-- collection that survives every run.

SCRAPYARD_SAVE = {}

local RUN_VERSION = 1
local RECORD_VERSION = 2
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
        met = {}, -- character id -> true once its fight started
        freed = {}, -- character id -> true once freed
        open = {}, -- area id -> true once open
        cleared = {}, -- area id -> true once cleared
        stages = {}, -- stage id -> true once seen
        held = {}, -- lost thing id -> true once held
        scrap = 0,
    }
end

--- Fills in any field a read record is missing, so old or partial records
--- stay playable.
function SCRAPYARD_SAVE.read_record(saved)
    if type(saved) ~= "table" then
        error("record save: not a table")
    end
    local record = SCRAPYARD_SAVE.new_record()
    local function copy(key)
        if type(saved[key]) == "table" then
            for id, yes in pairs(saved[key]) do
                record[key][id] = yes and true or nil
            end
        end
    end
    copy("discovered")
    copy("collected")
    copy("met")
    copy("freed")
    copy("open")
    copy("cleared")
    copy("stages")
    copy("held")
    if type(saved.scrap) == "number" then
        record.scrap = SCRAPYARD_SAVE.whole(saved.scrap)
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
