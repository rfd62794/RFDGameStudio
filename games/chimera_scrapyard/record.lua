-- chimera_scrapyard/record.lua — rules queue rq-10: the lasting record
-- Loaded AFTER zones.lua, in the same chunk (lua_files are joined), so it
-- reuses the locals of logic.lua and zones.lua (SLOTS, copy, PARTS, ZONES,
-- ZONE_ORDER, zone_entry, refuse, lcg_mix, ...). Pure functions, state in
-- and state out; all randomness is lcg_mix of the run seed and fixed numbers.
--
-- The record is the collection that survives every run: what was discovered,
-- collected, met and freed, which areas opened and cleared, which stages were
-- seen, the scrap wallet and the lost things held. It only grows and merges
-- by union across runs and saves; nothing removes from it (a new game, a
-- lost run or an erased save never does). A run keeps its own view in
-- state.record, seeded from the device's record at new_run (opts.record);
-- hosts write it back with SCRAPYARD_SAVE.pack_record(record_get(state)).
--
-- Fields (save v1 record kind, version 2): sets discovered/collected/met/
-- freed/open/cleared/stages/held (id -> true) and scrap (integer, never
-- below 0). Unknown ids and fields are kept, never dropped; ids in data
-- `aliases` fold to the current id when a record is read or merged.

local ALIASES = CONTENT.aliases or {}
local CHARACTERS = CONTENT.characters or {}

local RECORD_SET_FIELDS = {
  "discovered", "collected", "met", "freed",
  "open", "cleared", "stages", "held",
}

local PART_IDS = {}
for _, d in ipairs(PARTS) do PART_IDS[d.id] = true end
local CHARACTER_IDS = {}
for _, ch in ipairs(CHARACTERS) do CHARACTER_IDS[ch.id] = true end
local AREA_ORDER = {}       -- area ids in road order
local AREA_INDEX = {}       -- area id -> index
local STAGE_ROWS = {}       -- every stage row, in road order
local STAGE_IDS = {}        -- stage id -> true
for i, z in ipairs(ZONES) do
  AREA_ORDER[i] = z.id
  AREA_INDEX[z.id] = i
  for _, st in ipairs(z.stages or {}) do
    STAGE_ROWS[#STAGE_ROWS + 1] = st
    STAGE_IDS[st.id] = true
  end
end

-- Resolve an id through the data aliases: a renamed id folds into the
-- current one; cycles stop after a few hops and resolve to the last hop.
local function canon_id(id)
  local hops = 0
  while type(id) == "string" and ALIASES[id] ~= nil and hops < 8 do
    id = ALIASES[id]
    hops = hops + 1
  end
  return id
end

local function record_fresh()
  local r = { scrap = 0 }
  for _, f in ipairs(RECORD_SET_FIELDS) do r[f] = {} end
  return r
end

-- Canonicalize any held or saved record: aliases fold to current ids, sets
-- keep only true marks, scrap is a whole number never below 0. Fields beyond
-- the known set are carried over (a newer save's additions are kept, never
-- dropped); a carried table is read as a set, a carried number made whole.
-- A non-table reads as an empty record.
local function record_from(saved)
  local r = record_fresh()
  if type(saved) ~= "table" then return r end
  local known = { scrap = true }
  for _, f in ipairs(RECORD_SET_FIELDS) do
    known[f] = true
    if type(saved[f]) == "table" then
      for id, yes in pairs(saved[f]) do
        if yes then r[f][canon_id(id)] = true end
      end
    end
  end
  if type(saved.scrap) == "number" then
    r.scrap = math.max(0, math.floor(saved.scrap + 0.5))
  end
  for k, v in pairs(saved) do
    if not known[k] then
      if type(v) == "table" then
        local set = {}
        for id, yes in pairs(v) do
          if yes then set[canon_id(id)] = true end
        end
        r[k] = set
      elseif type(v) == "number" then
        r[k] = math.floor(v + 0.5)
      else
        r[k] = v
      end
    end
  end
  return r
end

local function mark(rec, field, id)
  rec[field][canon_id(id)] = true
end

local function ensure_record(s)
  if s.record == nil then s.record = record_fresh() end
  return s.record
end

-- ---- the record calls -------------------------------------------------------

-- The run's record as the save holds it: canonical ids, only what the save
-- keeps — hosts hand it straight to SCRAPYARD_SAVE.pack_record. A state with
-- no record yet reads as a fresh one. Returns a copy; writing it changes
-- nothing.
function record_get(state)
  if type(state) ~= "table" then return record_fresh() end
  return record_from(state.record)
end

-- Merge two records into a new one (pure): sets by union, scrap and other
-- counters by max, any other carried field by a deterministic fold.
-- Commutative, idempotent and associative on canonical records; `freed` is a
-- union like every set, so freed never reverts. Both inputs are canonicalized
-- first, so aliases resolve and the result stays canonical.
function record_merge(a, b)
  local ra, rb = record_from(a), record_from(b)
  local out = record_fresh()
  local known = { scrap = true }
  for _, f in ipairs(RECORD_SET_FIELDS) do
    known[f] = true
    for id in pairs(ra[f]) do out[f][id] = true end
    for id in pairs(rb[f]) do out[f][id] = true end
  end
  out.scrap = math.max(ra.scrap, rb.scrap)
  for _, src in ipairs({ ra, rb }) do
    for k, v in pairs(src) do
      if not known[k] then
        local cur = out[k]
        if type(v) == "table" then
          if cur == nil then
            cur = {}
            out[k] = cur
          end
          for id, yes in pairs(v) do if yes then cur[id] = true end end
        elseif type(v) == "number" then
          out[k] = math.max(type(cur) == "number" and cur or v, v)
        elseif cur == nil or tostring(cur) < tostring(v) then
          out[k] = v
        end
      end
    end
  end
  return out
end

-- ---- the gallery calls ------------------------------------------------------

-- One page of counts: `found` discovered ids over `total` ordinary entries,
-- with secret-flagged rows counted apart in `secrets` (never in a total, so
-- the percentage gives nothing away).
local function page_count(rows, found_in)
  local found, total, secrets = 0, 0, 0
  for _, row in ipairs(rows) do
    local seen = found_in(row.id)
    if row.secret == true then
      if seen then secrets = secrets + 1 end
    else
      total = total + 1
      if seen then found = found + 1 end
    end
  end
  return { found = found, total = total,
           percent = total > 0 and (found * 100) // total or 0,
           secrets = secrets }
end

-- The record ids of a kind the data does not know, sorted: kept aside in the
-- record itself, listed here for the gallery's unknown page. Never dropped.
local function aside_of(rec, fields, known)
  local set = {}
  for _, f in ipairs(fields) do
    for id in pairs(rec[f]) do
      if known[id] == nil then set[id] = true end
    end
  end
  local out = {}
  for id in pairs(set) do out[#out + 1] = id end
  table.sort(out)
  return out
end

-- The gallery's Progress page: found over all ordinary entries per kind and
-- overall (parts discovered or collected, characters met or freed, areas open
-- or cleared, stages seen), secrets counted apart, and `aside` — the record
-- ids the data does not know, by kind.
function record_progress(state)
  local rec = record_get(state)
  local pages = {
    parts = page_count(PARTS, function(id)
      return rec.discovered[id] == true or rec.collected[id] == true end),
    characters = page_count(CHARACTERS, function(id)
      return rec.met[id] == true or rec.freed[id] == true end),
    areas = page_count(ZONES, function(id)
      return rec.open[id] == true or rec.cleared[id] == true end),
    stages = page_count(STAGE_ROWS, function(id) return rec.stages[id] == true end),
  }
  local found, total, secrets = 0, 0, 0
  for _, p in pairs(pages) do
    found = found + p.found
    total = total + p.total
    secrets = secrets + p.secrets
  end
  return {
    found = found, total = total,
    percent = total > 0 and (found * 100) // total or 0,
    secrets = secrets,
    pages = pages,
    aside = {
      parts = aside_of(rec, { "discovered", "collected" }, PART_IDS),
      characters = aside_of(rec, { "met", "freed" }, CHARACTER_IDS),
      areas = aside_of(rec, { "open", "cleared" }, AREA_INDEX),
      stages = aside_of(rec, { "stages" }, STAGE_IDS),
    },
  }
end

-- The gallery's Parts page: every part as { id, name, brand, slot, seen,
-- owned } — slot as the slot class (head, chest, arm, leg), unbranded parts
-- read as the "Salvage" tier. Ids are the data ids unchanged (aliases resolve
-- in the record, not in the row); a part flagged `secret` is masked as "?"
-- until seen.
function list_parts(state)
  local rec = record_get(state)
  local out = {}
  for _, d in ipairs(PARTS) do
    local seen = rec.discovered[d.id] == true or rec.collected[d.id] == true
    if d.secret == true and not seen then
      out[#out + 1] = { id = "?", name = "?", brand = "?", slot = "?",
                        seen = false, owned = false, secret = true }
    else
      local cls = d.slot
      if cls ~= "head" and cls ~= "chest" then cls = cls:sub(-3) end
      out[#out + 1] = { id = d.id, name = d.name, brand = d.brand or "Salvage",
                        slot = cls, seen = seen,
                        owned = rec.collected[d.id] == true }
    end
  end
  return out
end

-- The gallery's Characters page: every known character as { id, name, met,
-- freed }; a character flagged `secret` is masked as "?" until met.
-- Characters the record holds but the data does not know stay in
-- record_progress's aside, never dropped.
function list_characters(state)
  local rec = record_get(state)
  local out = {}
  for _, ch in ipairs(CHARACTERS) do
    local met = rec.met[ch.id] == true
    if ch.secret == true and not met then
      out[#out + 1] = { id = "?", name = "?", met = false, freed = false,
                        secret = true }
    else
      out[#out + 1] = { id = ch.id, name = ch.name, met = met,
                        freed = rec.freed[ch.id] == true }
    end
  end
  return out
end

-- The derived state of one area: "cleared" when the record cleared it,
-- "open" when it is first in road order, carried in record.open, or the
-- previous area is cleared — else "locked".
local function area_state_at(rec, index)
  local id = AREA_ORDER[index]
  if rec.cleared[id] then return "cleared" end
  if index == 1 or rec.open[id] then return "open" end
  local prev = AREA_ORDER[index - 1]
  if prev ~= nil and rec.cleared[prev] then return "open" end
  return "locked"
end

-- The gallery's Areas page in road order: { id, name, index, state,
-- stages_seen, stages_total } with state "locked", "open" or "cleared".
function area_states(state)
  local rec = record_get(state)
  local out = {}
  for i, z in ipairs(ZONES) do
    local seen, total = 0, 0
    for _, st in ipairs(z.stages or {}) do
      total = total + 1
      if rec.stages[st.id] then seen = seen + 1 end
    end
    out[i] = { id = z.id, name = z.name, index = i,
               state = area_state_at(rec, i),
               stages_seen = seen, stages_total = total }
  end
  return out
end

-- The area gate: each area's open/cleared flags in road order, `order` the
-- road itself, and `next`, the first open area not yet cleared (nil when
-- every area is cleared). The same rule the record marks at: an area opens
-- when the previous one clears; the first is always open.
function unlock_check(state)
  local rec = record_get(state)
  local open, cleared = {}, {}
  local nxt = nil
  for i, id in ipairs(AREA_ORDER) do
    local st = area_state_at(rec, i)
    if st == "cleared" then cleared[id] = true end
    if st ~= "locked" then open[id] = true end
    if nxt == nil and st == "open" then nxt = id end
  end
  return { order = copy(AREA_ORDER), open = open, cleared = cleared, next = nxt }
end

-- ---- marking: the run's record grows as things happen ------------------------

-- Every part on a foe just faced counts as discovered; a foe that IS a
-- character (the big character at a ladder top) is met when its fight starts.
local function note_foe_seen(s)
  local rec = s.record
  if rec == nil or s.foe == nil or type(s.foe.parts) ~= "table" then return end
  for _, slot in ipairs(SLOTS) do
    local p = s.foe.parts[slot]
    if p ~= nil and type(p.id) == "string" then mark(rec, "discovered", p.id) end
  end
  if type(s.foe.character) == "string" then
    mark(rec, "met", s.foe.character)
  end
end

-- The stage a zone fight is seen in: one of the zone's stages, picked from
-- the run seed, the zone's road index and the rung, never the same twice in
-- a row (the pick walks one stage forward instead). state.last_stage carries
-- the last pick.
local function stage_for(state, e, rung)
  local stages = e.zone.stages or {}
  if #stages == 0 then return nil end
  local i = 1 + (lcg_mix(state.seed, e.index * 1000 + rung) // 256) % #stages
  if stages[i].id == state.last_stage then i = i % #stages + 1 end
  return stages[i].id
end

-- new_run gains opts.record: the device's lasting record, seeded into the
-- run's state.record. The build and every owned part count as collected
-- (collected implies discovered). Everything else about new_run is unchanged.
local base_new_run = new_run
function new_run(seed, opts)
  local st = base_new_run(seed, opts)
  st.record = record_from(opts ~= nil and opts.record or nil)
  for _, slot in ipairs(SLOTS) do
    local id = st.player.parts[slot].id
    mark(st.record, "collected", id)
    mark(st.record, "discovered", id)
  end
  if opts ~= nil and type(opts.owned) == "table" then
    for _, id in ipairs(opts.owned) do
      mark(st.record, "collected", id)
      mark(st.record, "discovered", id)
    end
  end
  return st
end

-- A fight started is a foe faced: its parts count as discovered, and a
-- character foe is met.
local base_begin_fight = begin_fight
function begin_fight(state)
  local res = base_begin_fight(state)
  if res.state ~= state then
    ensure_record(res.state)
    note_foe_seen(res.state)
  end
  return res
end

-- A zone fight is faced like any other; it also sees one of the zone's
-- stages, and the zone earns an `open` mark when the unlock rule opens it
-- (first in road order, or the previous area cleared — a visit never grants
-- open on its own).
local base_enter_zone = enter_zone
function enter_zone(state, zone_id)
  local res = base_enter_zone(state, zone_id)
  local s = res.state
  if s ~= state then
    local rec = ensure_record(s)
    note_foe_seen(s)
    local e = zone_entry(zone_id)
    if e ~= nil then
      local st = stage_for(state, e, s.ladder ~= nil and s.ladder.rung or 1)
      if st ~= nil then
        s.last_stage = st
        rec.stages[st] = true
      end
      if area_state_at(rec, e.index) == "open" then
        rec.open[zone_id] = true
      end
    end
  end
  return res
end

-- The top rung won clears the area: `cleared` marks the zone, `open` marks
-- it and the next area in road order.
local base_take_turn = take_turn
function take_turn(state, action_id, target)
  local res = base_take_turn(state, action_id, target)
  local s = res.state
  if s ~= state and s.phase == "won" and s.ladder ~= nil and s.ladder.final == true then
    local rec = ensure_record(s)
    local e = zone_entry(s.ladder.zone_id)
    if e ~= nil then
      rec.cleared[s.ladder.zone_id] = true
      rec.open[s.ladder.zone_id] = true
      local nxt = ZONES[e.index + 1]
      if nxt ~= nil then rec.open[nxt.id] = true end
    end
  end
  return res
end

-- A salvaged part counts as collected (collected implies discovered).
local base_salvage = salvage
function salvage(state, slot)
  local res = base_salvage(state, slot)
  if res.state ~= state then
    local rec = ensure_record(res.state)
    local ev = res.events[1]
    if ev ~= nil and ev.id ~= nil then
      mark(rec, "collected", ev.id)
      mark(rec, "discovered", ev.id)
    end
  end
  return res
end

-- A bagged part worn counts as collected (collected implies discovered);
-- equip and the swap screens' swap share swap_parts, so both mark the
-- incoming id.
local function wrap_wear(fn)
  return function(state, part_id, slot)
    local res = fn(state, part_id, slot)
    if res.state ~= state then
      local rec = ensure_record(res.state)
      mark(rec, "collected", part_id)
      mark(rec, "discovered", part_id)
    end
    return res
  end
end
equip = wrap_wear(equip)
swap = wrap_wear(swap)
