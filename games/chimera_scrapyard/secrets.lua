-- chimera_scrapyard/secrets.lua — rules queue rq-11: secret roads from data
-- triggers. Loaded LAST, in the same chunk (lua_files are joined), so it
-- reuses the locals of logic.lua, zones.lua and record.lua (PARTS, SLOTS,
-- copy, refuse, brand_counts, ZONES, ZONE_ORDER, ZONE_TYPES, zone_entry,
-- next_rung, AREA_ORDER, AREA_INDEX, record_get, ...). Pure functions,
-- state in and state out.
--
-- A secret ladder is an ordinary zone row flagged `secret: true`: the same
-- rungs/pools/variants/final machinery, hidden as "?" until the lasting
-- record earns its `when` trigger, refused at enter_zone before that, and
-- never in the visible percentage (counted apart, so 100% gives nothing
-- away). Each act's secret ladder holds one secret stage and a secret big
-- character on the top rung.
--
-- `when` is the shared condition rule — the flat match
-- engine/systems/tutorial.lua runs: every key of `when` must equal that
-- key's value on the signal. The planned shared module
-- engine/systems/signals.lua is not on this base, so this file builds the
-- signal and runs the same match itself in a thin wrapper (no engine code
-- moves); the data rows port unchanged when the shared module lands.
-- Signal keys the data may name:
--   "set:<Brand>"              every part of <Brand> is collected
--   "set_clear:<zone>:<Brand>" record.set_clears holds the mark — a road
--                              cleared wearing a full brand set
--   "all_cleared"              every ordinary area is cleared
--   "percent:<n>"              the visible collection percentage reached n

local SECRET_LADDERS = CONTENT.secret_ladders or {}
local SKIN_PACKS = CONTENT.skin_packs or {}

local ZONE_IDS = {}
local SECRET_ZONE_ROWS = {}
for _, z in ipairs(ZONES) do
  ZONE_IDS[z.id] = true
  if z.secret == true then SECRET_ZONE_ROWS[#SECRET_ZONE_ROWS + 1] = z end
end
local SECRET_ZONE_IDS = {}
for _, z in ipairs(SECRET_ZONE_ROWS) do SECRET_ZONE_IDS[z.id] = true end

local KNOWN_BRANDS = {}
for _, d in ipairs(PARTS) do
  if d.brand ~= nil then KNOWN_BRANDS[d.brand] = true end
end
local KNOWN_CHARS = {}
for _, ch in ipairs(CONTENT.characters or {}) do KNOWN_CHARS[ch.id] = true end
local KNOWN_PACKS = {}
for _, p in ipairs(SKIN_PACKS) do KNOWN_PACKS[p.id] = true end

-- Every "percent:<n>" key a `when` names -> n, so the signal carries one
-- flag per named threshold.
local PERCENT_KEYS = {}

-- Data fails by name at load: a bad zone, brand, key or grant stops the
-- chunk before any call runs.
for i, p in ipairs(SKIN_PACKS) do
  if type(p.id) ~= "string" or type(p.name) ~= "string" or type(p.palettes) ~= "table" then
    error("secrets: bad skin pack row " .. i)
  end
end
local LADDER_BY_ZONE = {}
for _, row in ipairs(SECRET_LADDERS) do
  if type(row) ~= "table" or type(row.id) ~= "string" or type(row.name) ~= "string" then
    error("secrets: bad ladder row")
  end
  if type(row.zone) ~= "string" or SECRET_ZONE_IDS[row.zone] ~= true then
    error("secrets: ladder '" .. tostring(row.id) .. "' names unknown secret zone '"
      .. tostring(row.zone) .. "'")
  end
  LADDER_BY_ZONE[row.zone] = row
  if type(row.when) ~= "table" then
    error("secrets: ladder '" .. row.id .. "' has no when")
  end
  for k, v in pairs(row.when) do
    if type(v) ~= "boolean" then
      error("secrets: ladder '" .. row.id .. "' has a non-boolean when value")
    end
    local brand = string.match(k, "^set:(.+)$")
    local zone, clear_brand = string.match(k, "^set_clear:(.+):(.+)$")
    local pct = string.match(k, "^percent:(%d+)$")
    if brand ~= nil then
      if KNOWN_BRANDS[brand] ~= true then
        error("secrets: ladder '" .. row.id .. "' names unknown brand '" .. brand .. "'")
      end
    elseif zone ~= nil then
      if ZONE_IDS[zone] ~= true then
        error("secrets: ladder '" .. row.id .. "' names unknown zone '" .. zone .. "'")
      end
      if KNOWN_BRANDS[clear_brand] ~= true then
        error("secrets: ladder '" .. row.id .. "' names unknown brand '" .. clear_brand .. "'")
      end
    elseif pct ~= nil then
      PERCENT_KEYS[k] = tonumber(pct)
    elseif k ~= "all_cleared" then
      error("secrets: ladder '" .. row.id .. "' names unknown key '" .. tostring(k) .. "'")
    end
  end
  for i, g in ipairs(row.grants or {}) do
    if g.kind == "character" then
      if KNOWN_CHARS[g.id] ~= true then
        error("secrets: ladder '" .. row.id .. "' grant " .. i
          .. " names unknown character '" .. tostring(g.id) .. "'")
      end
    elseif g.kind == "skins" then
      if KNOWN_PACKS[g.id] ~= true then
        error("secrets: ladder '" .. row.id .. "' grant " .. i
          .. " names unknown skin pack '" .. tostring(g.id) .. "'")
      end
    else
      error("secrets: ladder '" .. row.id .. "' grant " .. i
        .. " has unknown kind '" .. tostring(g.kind) .. "'")
    end
  end
end
-- A secret zone no ladder row names could never be earned and would slip
-- the gate — the data fails by name at load instead.
for _, z in ipairs(SECRET_ZONE_ROWS) do
  if LADDER_BY_ZONE[z.id] == nil then
    error("secrets: secret zone '" .. z.id .. "' has no ladder row")
  end
end

-- The shared condition rule, the same flat match engine/systems/tutorial.lua
-- runs: every key of `when` must equal the signal's value for that key.
local function when_matches(when, signal)
  for k, v in pairs(when) do
    if signal[k] ~= v then return false end
  end
  return true
end

local base_record_progress = record_progress

-- The signal the `when` rows read, built from the canonical record:
-- "set:<Brand>", "set_clear:<zone>:<Brand>", "all_cleared", and one
-- "percent:<n>" flag per threshold the data names.
local function secret_signal(state, rec)
  local sig = {}
  local totals, have = {}, {}
  for _, d in ipairs(PARTS) do
    if d.brand ~= nil then
      totals[d.brand] = (totals[d.brand] or 0) + 1
      if rec.collected[d.id] == true then
        have[d.brand] = (have[d.brand] or 0) + 1
      end
    end
  end
  for brand, n in pairs(totals) do
    sig["set:" .. brand] = (have[brand] or 0) == n
  end
  for id in pairs(rec.set_clears) do
    sig["set_clear:" .. id] = true
  end
  local all = #AREA_ORDER > 0
  for _, id in ipairs(AREA_ORDER) do
    if rec.cleared[id] ~= true then all = false end
  end
  sig.all_cleared = all
  if next(PERCENT_KEYS) ~= nil then
    local pct = base_record_progress(state).percent
    for k, n in pairs(PERCENT_KEYS) do
      sig[k] = pct >= n
    end
  end
  return sig
end

-- A ladder is revealed once its `when` holds on the record, or the run has
-- already touched the zone (an open or cleared mark) — a revealed secret
-- stays revealed.
local function ladder_revealed(row, rec, sig)
  return rec.open[row.zone] == true or rec.cleared[row.zone] == true
      or when_matches(row.when, sig)
end

-- The gallery's secrets page: every secret ladder as { id, name, zone,
-- earned, cleared, grants } — hidden as "?" until the record earns its
-- trigger (or the run already touched the zone), never in the visible
-- percentage. `earned` reports whether `when` currently holds; a revealed
-- row always shows `cleared` too. Each grant names its reward id — a
-- character grant also reports `met`, a skins grant `earned` once the
-- ladder is cleared.
function secret_ladders(state)
  local rec = record_get(state)
  local sig = secret_signal(state, rec)
  local out = {}
  for i, row in ipairs(SECRET_LADDERS) do
    if ladder_revealed(row, rec, sig) then
      local grants = {}
      for _, g in ipairs(row.grants or {}) do
        local e = { kind = g.kind, id = g.id }
        if g.kind == "character" then
          e.met = rec.met[g.id] == true
        elseif g.kind == "skins" then
          e.earned = rec.cleared[row.zone] == true
        end
        grants[#grants + 1] = e
      end
      out[i] = { id = row.id, name = row.name, zone = row.zone,
                 earned = when_matches(row.when, sig),
                 cleared = rec.cleared[row.zone] == true,
                 grants = grants }
    else
      out[i] = { id = "?", name = "?", zone = "?",
                 earned = false, cleared = false, secret = true }
    end
  end
  return out
end

-- The skin packs a cleared secret ladder earns — looks only, no rule
-- effect, id and named palettes on a revealed row. Hidden as "?" until
-- the ladder that grants one is cleared.
function secret_skins(state)
  local rec = record_get(state)
  local earned = {}
  for _, row in ipairs(SECRET_LADDERS) do
    if rec.cleared[row.zone] == true then
      for _, g in ipairs(row.grants or {}) do
        if g.kind == "skins" then earned[g.id] = true end
      end
    end
  end
  local out = {}
  for i, p in ipairs(SKIN_PACKS) do
    if earned[p.id] == true then
      out[i] = { id = p.id, name = p.name, brand = p.brand,
                 palettes = copy(p.palettes), earned = true }
    else
      out[i] = { id = "?", name = "?", earned = false, secret = true }
    end
  end
  return out
end

-- enter_zone gains the secret gate: an unearned secret ladder is refused
-- with the shared `invalid` event. Everything else is unchanged.
local base_enter_zone = enter_zone
function enter_zone(state, zone_id)
  local e = zone_entry(zone_id)
  if e ~= nil and e.zone.secret == true then
    local row = LADDER_BY_ZONE[zone_id]
    if row == nil then
      return refuse(state, "enter_zone", "secret locked")
    end
    local rec = record_get(state)
    if not ladder_revealed(row, rec, secret_signal(state, rec)) then
      return refuse(state, "enter_zone", "secret locked")
    end
  end
  return base_enter_zone(state, zone_id)
end

-- list_zones appends the earned secret ladders, in the same row shape plus
-- `secret = true`; the unearned ones stay hidden (the base call already
-- skips secret-flagged zones).
local base_list_zones = list_zones
function list_zones(state)
  local out = base_list_zones(state)
  local rec, sig
  for _, z in ipairs(SECRET_ZONE_ROWS) do
    local row = LADDER_BY_ZONE[z.id]
    if row ~= nil then
      if rec == nil then
        rec = record_get(state)
        sig = secret_signal(state, rec)
      end
      if ladder_revealed(row, rec, sig) then
        local e = ZONE_ORDER[z.id]
        local chk = ladder_check(z)
        local salvage = {}
        for _, slot in ipairs(SLOTS) do
          local d = e.body[slot]
          salvage[#salvage + 1] = { slot = slot, id = d.id, name = d.name }
        end
        local t = ZONE_TYPES[z.type]
        out[#out + 1] = {
          id = z.id, name = z.name, type = z.type,
          type_name = t and t.name or z.type,
          description = z.description, theme = z.theme, rungs = z.rungs,
          strengths = chk.strengths,
          top = { brand = z.final.brand, variant = z.final.variant },
          salvage = salvage, climb = next_rung(state, z.id), secret = true,
        }
      end
    end
  end
  return out
end

-- record_progress counts an earned-but-untouched secret area in the
-- `secrets` tally even before an open or cleared mark lands — revealed is
-- counted, hidden is not; no ordinary total ever moves.
function record_progress(state)
  local prog = base_record_progress(state)
  local rec = record_get(state)
  local sig
  local extra = 0
  for _, z in ipairs(SECRET_ZONE_ROWS) do
    if rec.open[z.id] ~= true and rec.cleared[z.id] ~= true then
      local row = LADDER_BY_ZONE[z.id]
      if row ~= nil then
        if sig == nil then sig = secret_signal(state, rec) end
        if when_matches(row.when, sig) then extra = extra + 1 end
      end
    end
  end
  if extra > 0 then
    prog.pages.areas.secrets = prog.pages.areas.secrets + extra
    prog.secrets = prog.secrets + extra
  end
  return prog
end
