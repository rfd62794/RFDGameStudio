-- chimera_scrapyard/zones.lua — demo 5: ladders (zones), enemy variants, shown risk, repair
-- Loaded AFTER logic.lua, in the same chunk (lua_files are joined), so it reuses logic.lua's
-- locals (SLOTS, copy, prepare, creature_moves, target_rows, resolve_turn, refuse, ...).
-- Pure functions, state in and state out through the same public calls a player's screen uses.
-- All randomness is lcg_mix of the run seed and fixed numbers; the assessment never touches the
-- state, its seed or fight counter.
--
-- A zone is a LADDER: `rungs` fights climbed from rung 1 to a final foe on the top rung.
-- Rung r of a zone has a foe scale (percent) from data: scale.start at rung 1 rising in whole
-- percent steps to scale.end on the top rung. Scale multiplies foe part health and attack power.
-- Risk (assess_zone) is the win rate of the player's CURRENT mech, damage and all, against the
-- final foe of the ladder: the fight every climb must end with. See assess_zone.

local ZONES = CONTENT.zones
local VARIANTS = CONTENT.variants
local ZONE_TYPES = CONTENT.zone_types
local ZRULES = CONTENT.zone_rules
local FOE_PARTS = CONTENT.foe_parts or {}
local STAT_KEYS = { "health", "accuracy", "endurance", "power", "speed" }

-- Variant ids and zone pool/variant weights in a stable order (never pairs() order).
local function sorted_weights(map)
  local ids = {}
  for id in pairs(map) do ids[#ids + 1] = id end
  table.sort(ids)
  local out, total = {}, 0
  for _, id in ipairs(ids) do
    out[#out + 1] = { id = id, weight = map[id] }
    total = total + map[id]
  end
  return out, total
end

local ZONE_ORDER = {}   -- zone id -> { index, zone, variants = {id, weight}, vtotal, parts_by_pool }
for i, z in ipairs(ZONES) do
  local vlist, vtotal = sorted_weights(z.variants)
  local ptotal = 0
  for _, pw in ipairs(z.pools) do ptotal = ptotal + pw.weight end
  local by_slot = {}
  for _, slot in ipairs(SLOTS) do
    by_slot[slot] = {}
    for _, pw in ipairs(z.pools) do
      local options = {}
      for _, d in ipairs(PARTS) do
        if d.slot == slot and d.pool == pw.pool then options[#options + 1] = d end
      end
      by_slot[slot][#by_slot[slot] + 1] = { weight = pw.weight, options = options }
    end
  end
  local body = {}
  for _, slot in ipairs(SLOTS) do
    for _, d in ipairs(PARTS) do
      if d.slot == slot and d.brand == z.final.brand then body[slot] = d end
    end
  end
  ZONE_ORDER[z.id] = { index = i, zone = z, variants = vlist, vtotal = vtotal,
                       ptotal = ptotal, by_slot = by_slot, body = body }
end

local function zone_entry(zone_id)
  if type(zone_id) ~= "string" then return nil end
  return ZONE_ORDER[zone_id]
end

local function label_for(win_percent)
  for _, l in ipairs(ZRULES.labels) do
    if win_percent >= l.min_win then return l.label end
  end
  return ZRULES.labels[#ZRULES.labels].label
end

-- Foe scale in whole percent at a rung: linear from scale.start to scale.end.
local function scale_at(zone, rung)
  if zone.rungs <= 1 then return zone.scale.top end
  return zone.scale.start + ((zone.scale.top - zone.scale.start) * (rung - 1)) // (zone.rungs - 1)
end

-- ---- ladder validity ------------------------------------------------------------

-- Is a ladder well formed? `zone` is a zone id or a zone table (tests pass synthetic ones).
-- Rung strength is the data scale percent of the rung: it must never fall rung to rung.
-- Returns: { zone_id, ok, rungs, strengths = { per rung }, strict, reason }
function ladder_check(zone)
  local z = zone
  if type(zone) == "string" then
    local e = zone_entry(zone)
    if e == nil then return { ok = false, reason = "unknown zone" } end
    z = e.zone
  end
  local res = { zone_id = z.id, ok = true, rungs = z.rungs, strengths = {}, strict = true }
  if type(z.rungs) ~= "number" or z.rungs < 1 then
    res.ok, res.reason = false, "no rungs"
    return res
  end
  for r = 1, z.rungs do res.strengths[r] = scale_at(z, r) end
  for r = 2, z.rungs do
    if res.strengths[r] < res.strengths[r - 1] then
      res.ok, res.reason = false, "strength falls at rung " .. r
      return res
    end
    if res.strengths[r] == res.strengths[r - 1] then res.strict = false end
  end
  return res
end

-- ---- foes ---------------------------------------------------------------------------

local function weighted_index(list, total, r)
  local pick = (r // 256) % total
  for i, w in ipairs(list) do
    if pick < w.weight then return i end
    pick = pick - w.weight
  end
  return #list
end

local function roll_part(def, r_base)
  local d = def
  if def.range == nil then return make_part(def) end
  local p = make_part(def)
  for k, key in ipairs(STAT_KEYS) do
    local rg = def.range[key]
    if rg ~= nil then
      local lo, hi = rg[1], rg[2]
      p[key] = lo + (lcg_mix(r_base, 30 + k) // 256) % (hi - lo + 1)
    end
  end
  p.max_health = p.health
  return p
end

-- The foe of one rung of a zone's ladder. Same run seed, zone and rung give the same foe
-- (it does not depend on the fight counter), so a ladder never changes under the player.
-- Rungs below the top draw each slot from the zone's weighted pools (scrap parts roll their
-- stats inside their declared ranges) and a weighted variant; the top rung is a full body of
-- the zone's final brand in the zone's final variant.
-- Returns: creature { parts, core, core_max, exposed, status, zone_id, rung, final, variant,
--          scale_pct }  or { error = reason }
-- A ladder foe's own set power: its brand parts count as they did before sets were themed per
-- brand (data set_bonuses.foe), so a foe's strength does not move when a player's sets are tuned.
local function foe_set_power_pct(counts)
  local f = SET_BONUSES.foe
  local total = 0
  for _, count in pairs(counts) do
    local best = 0
    for _, t in ipairs(f.tiers) do
      if count >= t.parts and t.power_pct > best then best = t.power_pct end
    end
    total = total + best
  end
  if total > f.cap then total = f.cap end
  return total
end

function rung_foe(state, zone_id, rung)
  local e = zone_entry(zone_id)
  if e == nil then return { error = "unknown zone" } end
  local z = e.zone
  if type(rung) ~= "number" or rung ~= math.floor(rung) or rung < 1 or rung > z.rungs then
    return { error = "unknown rung" }
  end
  local base = lcg_mix(state.seed, e.index * 1000 + rung)
  local final = rung == z.rungs
  local variant_id
  if final then
    variant_id = z.final.variant
  else
    variant_id = e.variants[weighted_index(e.variants, e.vtotal, lcg_mix(base, 99))].id
  end
  local v = VARIANTS[variant_id]
  local scale = scale_at(z, rung)
  local parts = {}
  for i, slot in ipairs(SLOTS) do
    local sbase = lcg_mix(base, i)
    local def
    if final then
      def = e.body[slot]
    else
      local pool = e.by_slot[slot][weighted_index(e.by_slot[slot], e.ptotal, sbase)]
      def = pool.options[(lcg_mix(sbase, 2) // 256) % #pool.options + 1]
    end
    local p = roll_part(def, sbase)
    -- a brand part's player stats may be retuned; the ladder foe keeps its shipped numbers
    local ov = FOE_PARTS[def.id]
    if ov ~= nil then
      for k, v in pairs(ov) do p[k] = v end
      p.max_health = p.health
    end
    local h = (p.health * v.health_pct * scale) // 10000
    if h < 1 then h = 1 end
    p.health, p.max_health = h, h
    parts[slot] = p
  end
  local foe = prepare({ parts = parts, no_basics = not BASICS.foes })
  foe.core_max = (foe.core_max * v.core_pct) // 100
  foe.core = foe.core_max
  foe.set_power_pct = foe_set_power_pct(brand_counts(foe.parts))
  foe.accuracy_bonus = v.accuracy_bonus
  foe.armor_bonus = v.armor_bonus
  foe.power_bonus_pct = (v.power_pct - 100) + (scale - 100)
  foe.zone_id, foe.rung, foe.final = z.id, rung, final
  foe.variant, foe.scale_pct = variant_id, scale
  if final then foe.character = z.final.character end
  return foe
end

-- The rung a climb of `zone_id` is on next from this state: the next one up if the player has
-- just won a rung of the same ladder, else rung 1.
local function next_rung(state, zone_id)
  local L = state.ladder
  local e = zone_entry(zone_id)
  if L ~= nil and e ~= nil and L.zone_id == zone_id and state.phase == "won"
     and L.rung < e.zone.rungs then
    return L.rung + 1
  end
  return 1
end

-- generate_foe(state) is the classic foe (logic.lua). generate_foe(state, zone_id) is the foe
-- of the rung the player would climb next in that zone (rung 1 unless a climb is in progress).
local classic_generate_foe = generate_foe
function generate_foe(state, zone_id)
  if zone_id == nil then return classic_generate_foe(state) end
  if zone_entry(zone_id) == nil then return { error = "unknown zone" } end
  return rung_foe(state, zone_id, next_rung(state, zone_id))
end

-- ---- the zone list ---------------------------------------------------------------------

-- Returns: list of { id, name, type, type_name, description, theme, rungs, strengths,
--          top = { brand, variant }, salvage = { { slot, id, name } } } — what can be
--          salvaged at the top is the final brand's body; `climb` is the rung the next
--          enter_zone starts (1 when no climb of that zone is in progress).
function list_zones(state)
  local out = {}
  for _, z in ipairs(ZONES) do
    -- rq-11: a secret zone stays off the road list until earned; secrets.lua's
    -- wrapper appends the earned ones
    if z.secret ~= true then
      local e = ZONE_ORDER[z.id]
      local chk = ladder_check(z)
      local salvage = {}
      for _, slot in ipairs(SLOTS) do
        local d = e.body[slot]
        salvage[#salvage + 1] = { slot = slot, id = d.id, name = d.name }
      end
      local t = ZONE_TYPES[z.type]
      out[#out + 1] = {
        id = z.id, name = z.name, type = z.type, type_name = t and t.name or z.type,
        description = z.description, theme = z.theme, rungs = z.rungs,
        strengths = chk.strengths, top = { brand = z.final.brand, variant = z.final.variant },
        salvage = salvage, climb = next_rung(state, z.id),
      }
    end
  end
  return out
end

-- ---- the player as it stands -------------------------------------------------------------

-- A fight-ready copy of the player that keeps part damage: fresh uses and statuses, a full
-- core, and an exposed core when the chest is destroyed.
local function ready_player(player)
  local c = copy(player)
  for _, slot in ipairs(SLOTS) do
    c.parts[slot].uses = fresh_uses(c.parts[slot].id)
  end
  apply_set_bonuses(c)
  c.core_max = CORE_BASE + (c.parts.chest.endurance or 0)
  c.core = c.core_max
  c.exposed = not alive(c.parts.chest)
  c.status = fresh_status()
  if c.skills then
    c.skills.uses = {}
    for _, id in ipairs(c.skills.equipped) do
      c.skills.uses[id] = skill_def(id).uses
    end
  end
  return c
end

-- ---- entering a zone ------------------------------------------------------------------------

-- Start the next rung of a zone's ladder. The player's parts keep their damage (no free repair);
-- the core starts full and a destroyed chest starts exposed (proposal). The first call climbs
-- rung 1; after a win, calling again with the same zone climbs the next rung; calling after the
-- top rung, or with another zone, starts that ladder again from rung 1.
-- Returns: { state, events } — a refusal returns the same state and one "invalid" event.
function enter_zone(state, zone_id)
  if state.phase ~= "idle" and state.phase ~= "won" then
    if state.phase == "fight" then return refuse(state, "enter_zone", "fight in progress") end
    return refuse(state, "enter_zone", "run is over")
  end
  local e = zone_entry(zone_id)
  if e == nil then return refuse(state, "enter_zone", "unknown zone") end
  local rung = next_rung(state, zone_id)
  local s = copy(state)
  s.foe = rung_foe(state, zone_id, rung)
  s.fight_no = state.fight_no + 1
  s.turn_no = 0
  s.turn_limit = TURN_LIMIT
  s.phase = "fight"
  s.salvaged = false
  s.salvaged_slot = nil
  s.result_reason = nil
  s.player = ready_player(s.player)
  local final = rung == e.zone.rungs
  s.ladder = { zone_id = zone_id, rung = rung, rungs = e.zone.rungs, final = final }
  return { state = s, events = { { type = "fight_begin", fight_no = s.fight_no, zone_id = zone_id,
                                   rung = rung, rungs = e.zone.rungs, final = final,
                                   variant = s.foe.variant } } }
end

-- ---- repair ---------------------------------------------------------------------------------

-- Between fights: spend one bagged part to restore health to a fitted part, by
-- zone_rules.repair_pct of the repaired part's max health. Never free; a fitted part cannot pay
-- for itself; a destroyed part cannot be repaired (swap it with equip); a part that is not
-- damaged is refused.
-- Returns: { state, events } — a refusal returns the same state and one "invalid" event.
function repair(state, spent_part_id, slot)
  if state.phase ~= "idle" and state.phase ~= "won" then
    return refuse(state, "repair", "not between fights")
  end
  local target = nil
  if type(slot) == "string" then target = state.player.parts[slot] end
  if target == nil then return refuse(state, "repair", "invalid slot") end
  if type(spent_part_id) ~= "string" or not has_item(state.bag, spent_part_id) then
    for _, sl in ipairs(SLOTS) do
      if state.player.parts[sl].id == spent_part_id then
        return refuse(state, "repair", "fitted part cannot pay for itself")
      end
    end
    return refuse(state, "repair", "not in bag")
  end
  if not alive(target) then return refuse(state, "repair", "part destroyed") end
  if target.health >= target.max_health then return refuse(state, "repair", "not damaged") end
  local s = copy(state)
  s.bag = remove_item(s.bag, spent_part_id)
  local part = s.player.parts[slot]
  local amount = math.max(1, (part.max_health * ZRULES.repair_pct) // 100)
  local before = part.health
  part.health = math.min(part.max_health, part.health + amount)
  return { state = s, events = { { type = "repair", slot = slot, spent = spent_part_id,
                                   amount = part.health - before, health = part.health } } }
end

-- ---- assessment -----------------------------------------------------------------------------------

-- The assessment's player: highest hit chance x (part + core damage) over usable attack moves,
-- first on ties — the strategy the tests and the balance tool use, through the same internals
-- list_moves / list_targets use.
local function greedy_pick(s)
  local turn = s.turn_no + 1
  local best, bv = nil, nil
  for _, a in ipairs(creature_moves(s.player)) do
    if a.power > 0 and usable_now(s.player, a, turn) then
      for _, row in ipairs(target_rows(s.player, s.foe, a, turn)) do
        if row.allowed then
          local v = row.hit_chance * (row.part_damage + row.core_damage)
          if bv == nil or v > bv then best, bv = { id = a.id, target = row.target }, v end
        end
      end
    end
  end
  return best
end

local function sim_seed(seed, k)
  return lcg_mix(seed, 50000 + k)
end

-- One simulated fight of fight number k against a rung of the ladder (the top rung unless
-- `rung` is given), from a player as it stands. Plays on its own scratch state with resolve_turn (the code take_turn runs),
-- with no copy of the whole state per turn.
local function sim_fight(player, seed, wins, unlocked, e, k, rung)
  local sd = sim_seed(seed, k)
  local s = { seed = sd, fight_no = 1, turn_no = 0, turn_limit = TURN_LIMIT, phase = "fight",
              wins = wins, unlocked = unlocked, player = copy(player), foe = nil }
  s.foe = rung_foe({ seed = sd }, e.zone.id, rung or e.zone.rungs)
  local events = {}
  while s.phase == "fight" do
    local pick = greedy_pick(s)
    if pick == nil then s.phase = "lost"; break end
    resolve_turn(s, pick.id, pick.target, find_action_for_turn(s.player, pick.id, s.turn_no + 1), events)
    events = {}
  end
  return s.phase == "won", s.turn_no, sd, s.result_reason
end

-- The weakest slot of a mech in plain words.
local function weakest_reason(player)
  local worst, wr, wmax = nil, nil, nil
  for _, slot in ipairs(SLOTS) do
    local p = player.parts[slot]
    local ratio = alive(p) and (p.health * 1000) // p.max_health or 0
    if worst == nil or ratio < wr or (ratio == wr and p.max_health < wmax) then
      worst, wr, wmax = slot, ratio, p.max_health
    end
  end
  local p = player.parts[worst]
  local name = string.gsub(worst, "_", " ")
  if not alive(p) then
    return "Weakest slot: " .. name .. " (" .. p.name .. ") is destroyed."
  elseif p.health < p.max_health then
    return "Weakest slot: " .. name .. " (" .. p.name .. ") at " .. p.health .. " of "
      .. p.max_health .. " health."
  end
  return "Weakest slot: " .. name .. " (" .. p.name .. ") with " .. p.max_health
    .. " health; no part is damaged."
end

-- One simulated fight of an assessment, replayable by tests: fight k (1-based) of the
-- assessment of zone_id for this state; `rung` (optional) picks another rung than the top one,
-- for the balance tools.
-- Returns: { won, turns, seed, reason } or a refusal
function assess_fight(state, zone_id, k, rung)
  local e = zone_entry(zone_id)
  if e == nil then return refuse(state, "assess_fight", "unknown zone") end
  if rung ~= nil and (type(rung) ~= "number" or rung < 1 or rung > e.zone.rungs) then
    return refuse(state, "assess_fight", "unknown rung")
  end
  local won, turns, sd, reason = sim_fight(ready_player(state.player), state.seed, state.wins,
                                           copy(state.unlocked), e, k, rung)
  return { won = won, turns = turns, seed = sd, reason = reason }
end

-- Start an assessment: the same result assess_zone gives, computed a few fights at a time
-- (screens step it between frames). The job holds a snapshot of the player; the state is
-- never changed.
-- Returns: job { zone_id, fights, next, wins, turns_total, done, result } or a refusal
function assess_begin(state, zone_id)
  local e = zone_entry(zone_id)
  if e == nil then return refuse(state, "assess_begin", "unknown zone") end
  return { zone_id = zone_id, seed = state.seed, base_wins = state.wins,
           unlocked = copy(state.unlocked), player = ready_player(state.player),
           fights = ZRULES.assess_fights, next = 1, wins = 0, turns_total = 0,
           done = false, result = nil }
end

-- Run up to `count` more fights of a job. Returns a new job (the argument is not changed);
-- when the last fight is done, job.done is true and job.result is
-- { zone_id, win_percent, label, reason, fights, wins, turns_total, rungs }.
function assess_step(job, count)
  if type(job) ~= "table" or job.player == nil or zone_entry(job.zone_id) == nil then
    return refuse(job, "assess_step", "not an assessment job")
  end
  local e = zone_entry(job.zone_id)
  local j = {}
  for k, v in pairs(job) do j[k] = v end
  local n = count
  if type(n) ~= "number" or n < 0 then n = 0 end
  while n > 0 and j.next <= j.fights do
    local won, turns = sim_fight(j.player, j.seed, j.base_wins, copy(j.unlocked), e, j.next)
    if won then j.wins = j.wins + 1 end
    j.turns_total = j.turns_total + turns
    j.next = j.next + 1
    n = n - 1
  end
  if j.next > j.fights and not j.done then
    j.done = true
    local pct = (j.wins * 100) // j.fights
    j.result = { zone_id = j.zone_id, win_percent = pct, label = label_for(pct),
                 reason = weakest_reason(j.player), fights = j.fights, wins = j.wins,
                 turns_total = j.turns_total, rungs = e.zone.rungs }
  end
  return j
end

-- The shown risk of a zone for the player's CURRENT mech (part damage and destroyed parts
-- included): the win percent over zone_rules.assess_fights seeded fights against the TOP
-- rung's final foe of the ladder (the fight every climb must win), with a label (Low 75 and
-- up, Moderate 55 to 74, High 35 to 54, Deadly below 35) and the weakest slot as the reason.
-- The state, its seed and its fight counter are not changed.
-- Returns: { zone_id, win_percent, label, reason, fights, wins, turns_total, rungs } or a refusal
function assess_zone(state, zone_id)
  local job = assess_begin(state, zone_id)
  if job.done == nil then return job end
  return assess_step(job, job.fights).result
end
