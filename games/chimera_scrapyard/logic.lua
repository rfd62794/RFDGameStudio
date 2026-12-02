-- chimera_scrapyard/logic.lua — stage 1b: moves, skills, part health and core health (rules only)
-- Pure functions, Lua 5.3/5.4 common subset. All randomness comes from seeds
-- held in the state; the same state and inputs always give the same result.
-- Seeded arithmetic goes through lcg_mix / resolve_hit in engine/systems/combat.lua,
-- which give identical numbers on 64-bit and 32-bit (fengari) integer VMs.
-- Uses engine/systems/combat.lua and engine/systems/inventory.lua.

local SLOTS = { "head", "chest", "left_arm", "right_arm", "left_leg", "right_leg" }
local LEGS = { "left_leg", "right_leg" }

-- Content comes from the generated SCRAPYARD_CONTENT global (content.lua,
-- produced by scripts/scrapyard_content.py from data.yaml).
local CONTENT = SCRAPYARD_CONTENT
local PARTS = CONTENT.parts
local MOVES = CONTENT.moves
local SKILLS = CONTENT.skills
local BATTLE = CONTENT.battle
local BUDGET = CONTENT.build_budget
local SET_BONUSES = CONTENT.set_bonuses

local TURN_LIMIT = BATTLE.turn_limit
local CORE_BASE = BATTLE.core_base
local PASS_PCT = BATTLE.pass_pct
local CHEST_PASS_PCT = BATTLE.chest_pass_pct
local DESTROY_COST = BATTLE.destroy_core_cost
local RAM = BATTLE.ram

local SKILL_SLOTS = 2

local STARTER_IDS = {
  head = "head_basic", chest = "chest_basic",
  left_arm = "arm_basic", right_arm = "arm_pile",
  left_leg = "leg_basic", right_leg = "leg_sprint",
}

local function copy(t)
  if type(t) ~= "table" then return t end
  local c = {}
  for k, v in pairs(t) do c[k] = copy(v) end
  return c
end

local function other(side)
  if side == "player" then return "foe" end
  return "player"
end

local function part_def(part_id)
  for _, d in ipairs(PARTS) do
    if d.id == part_id then return d end
  end
  return nil
end

local function skill_def(skill_id)
  for _, d in ipairs(SKILLS) do
    if d.id == skill_id then return d end
  end
  return nil
end

-- Moves grouped by the part that carries them (data order kept).
local MOVES_BY_PART = {}
for _, m in ipairs(MOVES) do
  local list = MOVES_BY_PART[m.part]
  if list == nil then list = {}; MOVES_BY_PART[m.part] = list end
  list[#list + 1] = m
end

local function fresh_uses(part_id)
  local u = {}
  for _, m in ipairs(MOVES_BY_PART[part_id] or {}) do u[m.id] = m.uses end
  return u
end

local function make_part(def)
  local p = copy(def)
  p.max_health = def.health
  p.is_destroyed = false
  p.uses = fresh_uses(def.id)
  return p
end

-- Same test as is_part_destroyed (health at or below zero), inlined: it runs in every hit chance.
local function alive(part)
  return part ~= nil and (part.health or 0) > 0
end

local function is_leg(slot)
  return slot == "left_leg" or slot == "right_leg"
end

local function is_limb(slot)
  return slot == "left_arm" or slot == "right_arm" or is_leg(slot)
end

local function fresh_status()
  return { lock = 0, brace = 0, evade = 0, held = {}, staggered = 0 }
end

-- ---- build budget and themed sets ---------------------------------------------

-- One cost per part: the part's own `cost` field wins, else the data formula.
local function part_cost(def)
  if def.cost ~= nil then return def.cost end
  local w = BUDGET.weights
  return math.floor((BUDGET.base or 0)
    + def.health * w.health + def.accuracy * w.accuracy
    + def.endurance * w.endurance + def.power * w.power
    + def.speed * w.speed + 0.5)
end

-- parts may be a list of ids/part tables or a slot -> id/part table map.
-- Returns: entries {slot, id, def} in slot order, or nil, reason.
local function normalize_build(parts)
  if parts == nil then return nil, "missing build" end
  local raw = {}
  if parts[1] ~= nil then
    for _, item in ipairs(parts) do raw[#raw + 1] = { slot = nil, item = item } end
  else
    for slot, item in pairs(parts) do raw[#raw + 1] = { slot = slot, item = item } end
  end
  if #raw == 0 then return nil, "missing build" end
  local by_slot = {}
  for _, e in ipairs(raw) do
    local item = e.item
    local id = item
    if type(item) == "table" then id = item.id end
    if type(id) ~= "string" then return nil, "unknown part" end
    local def = part_def(id)
    if def == nil then return nil, "unknown part" end
    local slot = e.slot or def.slot
    if def.slot ~= slot then return nil, "wrong slot" end
    if by_slot[slot] ~= nil then return nil, "duplicate slot" end
    by_slot[slot] = { slot = slot, id = id, def = def }
  end
  local entries = {}
  for _, slot in ipairs(SLOTS) do
    local e = by_slot[slot]
    if e == nil then return nil, "missing slot" end
    entries[#entries + 1] = e
  end
  return entries
end

-- Total budget cost of a build (same input shapes as check_build).
-- Returns: cost, or nil, reason on an invalid build.
function build_cost(parts)
  local entries = normalize_build(parts)
  if entries == nil then return nil end
  local total = 0
  for _, e in ipairs(entries) do total = total + part_cost(e.def) end
  return total
end

-- The highest reached set tier per brand present in the build, as a count map.
local function brand_counts(parts)
  local counts = {}
  for _, slot in ipairs(SLOTS) do
    local b = parts[slot].brand
    if b ~= nil then counts[b] = (counts[b] or 0) + 1 end
  end
  return counts
end

-- The best set tier a brand count reaches: {power_pct, text, parts} or nil.
local function best_tier(brand, count)
  local tiers = SET_BONUSES.brands[brand]
  if tiers == nil then return nil end
  local best = nil
  for _, t in ipairs(tiers) do
    if count >= t.parts and (best == nil or t.parts > best.parts) then best = t end
  end
  return best
end

-- Set bonuses a build would get, sorted by brand for stable output.
local function build_bonuses(counts)
  local out = {}
  for brand, count in pairs(counts) do
    local t = best_tier(brand, count)
    if t ~= nil then
      out[#out + 1] = { brand = brand, parts = count, power_pct = t.power_pct, text = t.text }
    end
  end
  table.sort(out, function(a, b) return a.brand < b.brand end)
  return out
end

-- Total attack-power percent granted by set bonuses, capped by the data cap.
local function set_power_pct_of_counts(counts)
  local total = 0
  for brand, count in pairs(counts) do
    local t = best_tier(brand, count)
    if t ~= nil then total = total + t.power_pct end
  end
  local cap = SET_BONUSES.cap or 0
  if total > cap then total = cap end
  return total
end

-- Validates a full six-part build against an optional difficulty cap.
-- parts: list of ids/part tables, or slot -> id/part table map.
-- difficulty: "easy" | "normal" | "hard" | nil (no cap).
-- Returns: { ok, cost, cap?, reason?, bonuses }
function check_build(parts, difficulty)
  local entries, reason = normalize_build(parts)
  if entries == nil then return { ok = false, reason = reason } end
  local defs = {}
  for _, e in ipairs(entries) do defs[e.slot] = e.def end
  local cost = 0
  for _, e in ipairs(entries) do cost = cost + part_cost(e.def) end
  local counts = brand_counts(defs)
  local res = { ok = true, cost = cost, bonuses = build_bonuses(counts) }
  if difficulty ~= nil and difficulty ~= "" then
    local cap = BUDGET.caps[string.lower(tostring(difficulty))]
    if cap == nil then
      res.ok = false
      res.reason = "unknown difficulty"
      return res
    end
    res.cap = cap
    if cost > cap then
      res.ok = false
      res.reason = "over budget"
    end
  end
  return res
end

-- Full repair and fresh uses, statuses, set bonus and core for a creature
-- about to fight.
local function prepare(c)
  for _, slot in ipairs(SLOTS) do
    local p = c.parts[slot]
    p.health = p.max_health
    p.is_destroyed = false
    p.uses = fresh_uses(p.id)
  end
  c.set_power_pct = set_power_pct_of_counts(brand_counts(c.parts))
  c.core_max = CORE_BASE + (c.parts.chest.endurance or 0)
  c.core = c.core_max
  c.exposed = false
  c.status = fresh_status()
  if c.skills then
    c.skills.uses = {}
    for _, id in ipairs(c.skills.equipped) do
      c.skills.uses[id] = skill_def(id).uses
    end
  end
  return c
end

local function leg_speed(c)
  local total = 0
  for _, s in ipairs(LEGS) do
    if alive(c.parts[s]) then total = total + (c.parts[s].speed or 0) end
  end
  return total
end

local function head_accuracy(c)
  if alive(c.parts.head) then return c.parts.head.accuracy or 0 end
  return 0
end

local function armor_of(part)
  return (part.endurance or 0) // 4
end

local function is_attack(act)
  return act.kind == "strike" or act.kind == "shot" or act.kind == "overclock"
end

local function clip_of(act)
  if act.kind == "strike" then return "attack_melee" end
  if act.kind == "shot" then return "attack_ranged" end
  if act.kind == "guard" then return "guard" end
  return "skill"
end

-- Starting creature and an empty salvage bag.
-- opts (optional): { difficulty = "easy"|"normal"|"hard",
--                    build = { slot = part_id, ... } or { part_id, ... } }
-- An invalid or over-budget build raises an error; screens call check_build
-- first. With no opts the run is exactly the classic starter.
-- Returns: state
function new_run(seed, opts)
  local build_ids = STARTER_IDS
  local difficulty = nil
  if opts ~= nil then
    if opts.difficulty ~= nil and opts.difficulty ~= "" then
      difficulty = string.lower(tostring(opts.difficulty))
    end
    if opts.build ~= nil then
      local entries, why = normalize_build(opts.build)
      if entries == nil then error("new_run: " .. tostring(why)) end
      build_ids = {}
      for _, e in ipairs(entries) do build_ids[e.slot] = e.id end
    end
  end
  local chk = check_build(build_ids, difficulty)
  if not chk.ok then error("new_run: " .. tostring(chk.reason)) end
  local parts = {}
  for _, slot in ipairs(SLOTS) do
    parts[slot] = make_part(part_def(build_ids[slot]))
  end
  local player = { parts = parts, skills = { equipped = { "patch", "overclock" }, uses = {} } }
  prepare(player)
  local state = {
    seed = seed,
    difficulty = difficulty,
    fight_no = 0,
    turn_no = 0,
    turn_limit = TURN_LIMIT,
    phase = "idle",
    wins = 0,
    unlocked = { "patch", "overclock" },
    player = player,
    foe = nil,
    bag = { items = {} },
    salvaged = false,
    salvaged_slot = nil,
    result_reason = nil,
  }
  return state
end

local STORY_PLAYER_IDS = {
  head = "head_basic", chest = "chest_basic",
  left_arm = "arm_basic", right_arm = "arm_pile",
  left_leg = "leg_basic", right_leg = "leg_sprint",
}

local STORY_FOES = {
  clank = {
    head = "head_iron", chest = "chest_heavy",
    left_arm = "arm_grab", right_arm = "arm_pile",
    left_leg = "leg_stomp", right_leg = "leg_sprint",
  },
  zip = {
    head = "Quicksilver_head", chest = "Quicksilver_chest",
    left_arm = "Quicksilver_left_arm", right_arm = "Quicksilver_right_arm",
    left_leg = "Quicksilver_left_leg", right_leg = "Quicksilver_right_leg",
  },
  queen = {
    head = "Trueflame_head", chest = "Trueflame_chest",
    left_arm = "Trueflame_left_arm", right_arm = "Trueflame_right_arm",
    left_leg = "Trueflame_left_leg", right_leg = "Trueflame_right_leg",
  },
}

local STORY_TUNING = {
  clank = { health_pct = 45, power_pct = 45, core_pct = 50 },
  zip = { health_pct = 65, power_pct = 60, core_pct = 65 },
  queen = { health_pct = 60, power_pct = 50, core_pct = 60 },
}

function story_run(seed)
  local state = new_run(seed, { build = STORY_PLAYER_IDS })
  state.story = { right_arm_missing = true }
  local arm = state.player.parts.right_arm
  arm.health = 0
  arm.is_destroyed = true
  return state
end

-- A random opponent, one part per slot. Depends on state.seed and state.fight_no
-- (the fight about to start is fight_no + 1) and never changes the state.
-- Returns: creature { parts, core, core_max, exposed, status }
function generate_foe(state)
  local parts = {}
  for i, slot in ipairs(SLOTS) do
    local options = {}
    for _, d in ipairs(PARTS) do
      if d.slot == slot and d.pool == "scrap" then options[#options + 1] = d end
    end
    local r = lcg_mix(lcg_mix(state.seed, state.fight_no + 1), i)
    parts[slot] = make_part(options[(r // 256) % #options + 1])
  end
  return prepare({ parts = parts })
end

local function refuse(state, action, reason)
  return { state = state, events = { { type = "invalid", action = action, reason = reason } } }
end

local function story_creature(build)
  local parts = {}
  for _, slot in ipairs(SLOTS) do
    parts[slot] = make_part(part_def(build[slot]))
  end
  return prepare({ parts = parts })
end

function story_fight(state, foe_id)
  if state.phase ~= "idle" and state.phase ~= "won" then
    if state.phase == "fight" then return refuse(state, "story_fight", "fight in progress") end
    return refuse(state, "story_fight", "run is over")
  end
  local build = STORY_FOES[foe_id]
  if build == nil then return refuse(state, "story_fight", "unknown story foe") end
  local s = copy(state)
  s.foe = story_creature(build)
  local tune = STORY_TUNING[foe_id]
  for _, slot in ipairs(SLOTS) do
    local part = s.foe.parts[slot]
    part.health = math.max(1, (part.max_health * tune.health_pct) // 100)
    part.max_health = part.health
  end
  s.foe.core_max = math.max(1, (s.foe.core_max * tune.core_pct) // 100)
  s.foe.core = s.foe.core_max
  -- the set bonus a fixed foe's own brand gives it is inside the tuning: the
  -- hits it lands are power_pct of the move's power, not that and the set on top
  s.foe.power_bonus_pct = tune.power_pct - 100 - (s.foe.set_power_pct or 0)
  s.foe.story_id = foe_id
  s.fight_no = state.fight_no + 1
  s.turn_no = 0
  s.turn_limit = TURN_LIMIT
  s.phase = "fight"
  s.salvaged = false
  s.salvaged_slot = nil
  s.result_reason = nil
  s.ladder = nil
  prepare(s.player)
  if s.story and s.story.right_arm_missing then
    local arm = s.player.parts.right_arm
    arm.health = 0
    arm.is_destroyed = true
  end
  return { state = s, events = { { type = "fight_begin", fight_no = s.fight_no, story_foe = foe_id } } }
end

function story_take_part(state, part_id)
  if state.phase ~= "won" then return refuse(state, "story_take_part", "no win to take from") end
  local def = part_def(part_id)
  if def == nil then return refuse(state, "story_take_part", "unknown part") end
  local s = copy(state)
  s.player.parts[def.slot] = make_part(def)
  if s.story and def.slot == "right_arm" then s.story.right_arm_missing = false end
  return { state = s, events = { { type = "story_part", slot = def.slot, id = def.id } } }
end

-- Start the next fight from an idle run or after a win: repairs the player and adds a foe.
-- Returns: { state, events } — a refusal returns the same state and one "invalid" event.
function begin_fight(state)
  if state.phase ~= "idle" and state.phase ~= "won" then
    if state.phase == "fight" then return refuse(state, "begin_fight", "fight in progress") end
    return refuse(state, "begin_fight", "run is over")
  end
  local s = copy(state)
  s.foe = generate_foe(state)
  s.fight_no = state.fight_no + 1
  s.turn_no = 0
  s.turn_limit = TURN_LIMIT
  s.phase = "fight"
  s.salvaged = false
  s.salvaged_slot = nil
  s.result_reason = nil
  s.ladder = nil
  prepare(s.player)
  return { state = s, events = { { type = "fight_begin", fight_no = s.fight_no } } }
end

-- ---- actions (moves and skills) ---------------------------------------------

-- The move rows of a creature as plain action tables, in slot order, Ram last.
local function creature_moves(c)
  local out = {}
  for _, slot in ipairs(SLOTS) do
    local p = c.parts[slot]
    for _, m in ipairs(MOVES_BY_PART[p.id] or {}) do
      -- a shallow row copy: the effect table is shared and never written to
      local a = {}
      for k, v in pairs(m) do a[k] = v end
      a.source_slot = slot
      a.cls = "move"
      a.uses_max = m.uses
      a.uses_left = p.uses[m.id]
      if a.uses_left == nil then a.uses_left = m.uses end
      out[#out + 1] = a
    end
  end
  local r = copy(RAM)
  r.source_slot = "core"
  r.cls = "move"
  r.uses_max = -1
  r.uses_left = -1
  out[#out + 1] = r
  return out
end

local function find_move(c, id)
  for _, a in ipairs(creature_moves(c)) do
    if a.id == id then return a end
  end
  return nil
end

local function find_skill(c, id)
  if not c.skills then return nil end
  for _, sid in ipairs(c.skills.equipped) do
    if sid == id then
      local d = skill_def(id)
      local a = copy(d)
      a.cls = "skill"
      a.source_slot = "core"
      a.uses_max = d.uses
      a.uses_left = c.skills.uses[id]
      if a.uses_left == nil then a.uses_left = d.uses end
      a.priority = 0
      a.power = 0
      a.accuracy = 0
      return a
    end
  end
  return nil
end

local function find_action(c, id)
  return find_move(c, id) or find_skill(c, id)
end

local function damaged_and_standing(part)
  return alive(part) and part.health < part.max_health
end

local function any_damaged(c)
  for _, slot in ipairs(SLOTS) do
    if damaged_and_standing(c.parts[slot]) then return true end
  end
  return false
end

-- The strongest move that can be used, for Overclock.
local function best_attack_move(c, turn)
  local best = nil
  for _, a in ipairs(creature_moves(c)) do
    if is_attack(a) and a.id ~= "ram" then
      local ok = true
      local p = c.parts[a.source_slot]
      if not alive(p) or a.uses_left <= 0 then ok = false end
      if c.status.held[a.source_slot] == turn then ok = false end
      if ok and (best == nil or a.power > best.power) then best = a end
    end
  end
  if best == nil then best = find_move(c, "ram") end
  return best
end

-- Can this creature use this action on this turn? Returns: usable, reason
local function usable_now(c, act, turn)
  if act.cls == "move" then
    if act.source_slot ~= "core" then
      local p = c.parts[act.source_slot]
      if not alive(p) then return false, "part destroyed" end
      if act.uses_left <= 0 then return false, "no uses left" end
      if c.status.held[act.source_slot] == turn then return false, "limb held" end
    end
    if act.kind == "utility" and act.effect and act.effect.name == "repair"
       and not damaged_and_standing(c.parts[act.source_slot]) then
      return false, "nothing to repair"
    end
    return true, nil
  end
  if act.uses_left <= 0 then return false, "no uses left" end
  if (act.cost or 0) > 0 and c.core <= act.cost then return false, "core too low" end
  if act.kind == "repair" and not any_damaged(c) then return false, "nothing to repair" end
  if act.kind == "restore" and c.core >= c.core_max then return false, "core at full health" end
  return true, nil
end

-- set bonus plus a foe's variant and rung bonus (zones.lua); both zero for the classic foe
local function boosted_power(att, act, power_pct)
  local bp = (att.set_power_pct or 0) + (att.power_bonus_pct or 0)
  local power = (act.power * (power_pct or 100)) // 100
  if bp ~= 0 then power = math.max(1, (power * (100 + bp)) // 100) end
  return power
end

-- What an attack does to one target of `opp`. `power_pct` is 100 unless boosted.
-- `ctx` (optional) is shared by the rows of one action: the hit chance and the boosted power
-- do not depend on the target, so they are worked out once.
local function attack_numbers(att, opp, act, target, turn, power_pct, att_speed, opp_speed, ctx)
  local chance, power
  if ctx ~= nil then chance, power = ctx.chance, ctx.power end
  if chance == nil then
    local acc = (act.accuracy or 0) + head_accuracy(att) + (att.status.lock or 0) + (att.accuracy_bonus or 0)
    local sp = opp_speed or leg_speed(opp)
    -- the hit chance resolve_hit computes (it also rolls, which is not needed to show a chance):
    -- accuracy - agility + (attacker speed - defender speed) // 4, clamped 5..95
    chance = acc - (sp // 4 + (opp.status.evade or 0)) + ((att_speed or leg_speed(att)) - sp) // 4
    chance = math.floor(math.max(5, math.min(95, chance)))
    power = boosted_power(att, act, power_pct)
    if ctx ~= nil then ctx.chance, ctx.power = chance, power end
  end
  local out = { hit_chance = chance, glance_chance = chance - (chance * 4) // 5,
                part_damage = 0, core_damage = 0, destroys = false }
  local dmg
  if target == "core" then
    dmg = power
  else
    dmg = calculate_damage({ attack_power = power }, { armor = armor_of(opp.parts[target]) + (opp.armor_bonus or 0) }).penetrated
  end
  if power > 0 and dmg < 1 then dmg = 1 end
  if (opp.status.brace or 0) > 0 then
    dmg = math.max(1, dmg * (100 - opp.status.brace) // 100)
  end
  out.damage = dmg
  if target == "core" then
    out.core_damage = dmg
  else
    local part = opp.parts[target]
    local absorbed = math.min(dmg, part.health)
    local overflow = dmg - absorbed
    local pct = PASS_PCT
    if target == "chest" then pct = CHEST_PASS_PCT end
    if act.effect and act.effect.name == "core_pass" then pct = pct + act.effect.value end
    out.part_damage = absorbed
    out.core_damage = overflow + (absorbed * pct) // 100
    if dmg >= part.health then
      out.destroys = true
      out.core_damage = out.core_damage + DESTROY_COST
    end
  end
  return out
end

-- The target rows for an action: every slot and "core" for attacks, own slots for a
-- repair skill, one "self" row otherwise.
local function target_rows(att, opp, act, turn)
  local rows = {}
  if is_attack(act) then
    local power_pct = 100
    local eff = act
    if act.kind == "overclock" then
      eff = best_attack_move(att, turn)
      power_pct = act.value
    end
    local asp, osp = leg_speed(att), leg_speed(opp)
    local ctx = {}
    for _, slot in ipairs(SLOTS) do
      local row = { target = slot, hit_chance = 0, glance_chance = 0, part_damage = 0, core_damage = 0, allowed = false }
      if alive(opp.parts[slot]) then
        local n = attack_numbers(att, opp, eff, slot, turn, power_pct, asp, osp, ctx)
        row.hit_chance, row.glance_chance = n.hit_chance, n.glance_chance
        row.part_damage, row.core_damage = n.part_damage, n.core_damage
        row.allowed = true
      else
        row.reason = "part destroyed"
      end
      rows[#rows + 1] = row
    end
    local row = { target = "core", hit_chance = 0, glance_chance = 0, part_damage = 0, core_damage = 0, allowed = false }
    if opp.exposed then
      local n = attack_numbers(att, opp, eff, "core", turn, power_pct, asp, osp, ctx)
      row.hit_chance, row.glance_chance, row.core_damage = n.hit_chance, n.glance_chance, n.core_damage
      row.allowed = true
    else
      row.reason = "core not exposed"
    end
    rows[#rows + 1] = row
  elseif act.cls == "skill" and act.kind == "repair" then
    for _, slot in ipairs(SLOTS) do
      local p = att.parts[slot]
      local row = { target = slot, hit_chance = 100, glance_chance = 0, part_damage = 0, core_damage = 0,
                    allowed = false, heal = 0 }
      if not alive(p) then
        row.reason = "part destroyed"
      elseif p.health >= p.max_health then
        row.reason = "not damaged"
      else
        row.allowed = true
        row.heal = math.min(act.value, p.max_health - p.health)
      end
      rows[#rows + 1] = row
    end
  else
    rows[1] = { target = "self", hit_chance = 100, glance_chance = 0, part_damage = 0, core_damage = 0, allowed = true }
  end
  return rows
end

local function find_row(rows, target)
  for _, r in ipairs(rows) do
    if r.target == target then return r end
  end
  return nil
end

-- ---- reading the state (the screen contract) ------------------------------------

local function side_of(state, side)
  if side == "foe" then return state.foe end
  if side == "player" then return state.player end
  return nil
end

-- The moves of one side's equipped parts, Ram last.
-- Returns: list of { id, name, source_slot, kind, uses_left, uses_max, power, accuracy, usable, reason }
function list_moves(state, side)
  local c = side_of(state, side)
  local out = {}
  if c == nil then return out end
  local turn = state.turn_no + 1
  for _, a in ipairs(creature_moves(c)) do
    local ok, reason = true, nil
    if state.phase ~= "fight" then
      ok, reason = false, "no fight in progress"
    else
      ok, reason = usable_now(c, a, turn)
    end
    out[#out + 1] = { id = a.id, name = a.name, source_slot = a.source_slot, kind = a.kind,
                      uses_left = a.uses_left, uses_max = a.uses_max, power = a.power,
                      accuracy = a.accuracy, priority = a.priority, effect = copy(a.effect), usable = ok, reason = reason }
  end
  return out
end

-- The equipped skills of the player. Same row shape as list_moves.
function list_skills(state)
  local c = state.player
  local out = {}
  local turn = state.turn_no + 1
  for _, id in ipairs(c.skills.equipped) do
    local a = find_skill(c, id)
    local ok, reason = true, nil
    if state.phase ~= "fight" then
      ok, reason = false, "no fight in progress"
    else
      ok, reason = usable_now(c, a, turn)
    end
    out[#out + 1] = { id = a.id, name = a.name, source_slot = "core", kind = a.kind,
                      uses_left = a.uses_left, uses_max = a.uses_max, power = a.value,
                      accuracy = 0, cost = a.cost, usable = ok, reason = reason }
  end
  return out
end

-- The target rows for one move or skill of the player.
-- Returns: list of { target, hit_chance, glance_chance, part_damage, core_damage, allowed, reason }
function list_targets(state, move_id)
  if state.phase ~= "fight" then
    return { { target = "core", hit_chance = 0, glance_chance = 0, part_damage = 0, core_damage = 0,
               allowed = false, reason = "no fight in progress" } }
  end
  local act = find_action(state.player, move_id)
  if act == nil then
    return { { target = "core", hit_chance = 0, glance_chance = 0, part_damage = 0, core_damage = 0,
               allowed = false, reason = "unknown action" } }
  end
  local turn = state.turn_no + 1
  local rows = target_rows(state.player, state.foe, act, turn)
  local ok, reason = usable_now(state.player, act, turn)
  if not ok then
    for _, r in ipairs(rows) do
      r.allowed = false
      r.reason = reason
    end
  end
  return rows
end

-- Core and part health of one side.
-- Returns: { core, core_max, exposed, parts = { slot = { id, name, health, max_health, destroyed } }, effects }
function status(state, side)
  local c = side_of(state, side)
  if c == nil then return { error = "no such side" } end
  local parts = {}
  for _, slot in ipairs(SLOTS) do
    local p = c.parts[slot]
    parts[slot] = { id = p.id, name = p.name, health = p.health, max_health = p.max_health,
                    destroyed = not alive(p) }
  end
  local held = {}
  for slot, t in pairs(c.status.held) do
    if t == state.turn_no + 1 then held[#held + 1] = slot end
  end
  table.sort(held)
  return { core = c.core, core_max = c.core_max, exposed = c.exposed, parts = parts,
           effects = { lock = c.status.lock, brace = c.status.brace, evade = c.status.evade,
                       staggered = c.status.staggered == state.turn_no + 1, held = held } }
end

local function card_hardest(c, turn)
  local best = nil
  for _, a in ipairs(creature_moves(c)) do
    if is_attack(a) and a.id ~= "ram" then
      local ok = usable_now(c, a, turn)
      if ok then
        local power = boosted_power(c, a, 100)
        if best == nil or power > best.power then
          best = { id = a.id, name = a.name, power = power }
        end
      end
    end
  end
  if best == nil then
    local ram = find_move(c, "ram")
    best = { id = ram.id, name = ram.name, power = boosted_power(c, ram, 100) }
  end
  return best
end

local function card_row(c, turn)
  local body, body_max = 0, 0
  for _, slot in ipairs(SLOTS) do
    local p = c.parts[slot]
    body = body + math.max(0, p.health or 0)
    body_max = body_max + (p.max_health or 0)
  end
  local variant = nil
  if c.variant ~= nil and CONTENT.variants ~= nil then
    local v = CONTENT.variants[c.variant]
    if v ~= nil then variant = v.name end
  end
  return { core = c.core, core_max = c.core_max, body = body, body_max = body_max,
           speed = leg_speed(c), aim = head_accuracy(c) + (c.accuracy_bonus or 0),
           hardest = card_hardest(c, turn), variant = variant }
end

function fight_card(state)
  if state.foe == nil then return { error = "no fight in progress" } end
  local turn = state.turn_no + 1
  return { player = card_row(state.player, turn), foe = card_row(state.foe, turn) }
end

-- What the rules say about the run itself, so a screen need not guess.
-- Returns: { phase, fight_no, turn_no, turn_limit, turns_left, result_reason, wins, can_begin_fight,
--            can_equip, can_salvage, salvageable = { slots }, bag, unlocked, skills_equipped }
function fight_status(state)
  local salvageable = {}
  if state.phase == "won" and not state.salvaged then
    for _, slot in ipairs(SLOTS) do
      if alive(state.foe.parts[slot]) then salvageable[#salvageable + 1] = slot end
    end
  end
  local bag = {}
  for _, it in ipairs(state.bag.items) do bag[#bag + 1] = it.id end
  local pre = state.phase == "idle" or state.phase == "won"
  return { phase = state.phase, fight_no = state.fight_no, turn_no = state.turn_no,
           turn_limit = state.turn_limit,
           turns_left = state.phase == "fight" and (state.turn_limit - state.turn_no) or 0,
           result_reason = state.result_reason, wins = state.wins,
           can_begin_fight = pre, can_equip = pre and #bag > 0, can_salvage = #salvageable > 0,
           salvageable = salvageable, salvaged_slot = state.salvaged_slot, bag = bag,
           unlocked = copy(state.unlocked), skills_equipped = copy(state.player.skills.equipped) }
end

-- ---- the foe's choice ---------------------------------------------------------

-- Weighted toward the highest expected core plus part damage, using only what the
-- player can see (list_moves of the foe, the player's visible health and effects).
local function foe_choice(state, seed)
  local foe, player = state.foe, state.player
  local turn = state.turn_no + 1
  local cands = {}
  for _, a in ipairs(creature_moves(foe)) do
    if usable_now(foe, a, turn) then
      if is_attack(a) then
        for _, row in ipairs(target_rows(foe, player, a, turn)) do
          if row.allowed then
            local score = row.hit_chance * (row.part_damage + row.core_damage)
            cands[#cands + 1] = { id = a.id, target = row.target, score = score }
          end
        end
      else
        local score = 0
        local name = a.effect and a.effect.name or ""
        if name == "brace" or name == "evade" then
          score = (foe.status.brace == 0 and foe.status.evade == 0) and 600 or 0
        elseif name == "lock" then
          score = foe.status.lock == 0 and 700 or 0
        elseif name == "repair" then
          local p = foe.parts[a.source_slot]
          score = math.min(a.effect.value, p.max_health - p.health) * 40
        end
        cands[#cands + 1] = { id = a.id, target = "self", score = score }
      end
    end
  end
  local total = 0
  for _, c in ipairs(cands) do
    c.weight = (c.score * c.score) // 100
    total = total + c.weight
  end
  if total <= 0 then
    local ram = find_move(foe, "ram")
    for _, row in ipairs(target_rows(foe, player, ram, turn)) do
      if row.allowed then return { id = "ram", target = row.target } end
    end
  end
  local pick = seed % total
  for _, c in ipairs(cands) do
    if pick < c.weight then return { id = c.id, target = c.target } end
    pick = pick - c.weight
  end
  return { id = cands[1].id, target = cands[1].target }
end

-- ---- resolving a turn ---------------------------------------------------------

local function add(events, ev)
  events[#events + 1] = ev
end

local function lose_core(s, side, amount, source, events)
  local c = side_of(s, side)
  c.core = math.max(0, c.core - amount)
  add(events, { type = "core_damage", side = side, amount = amount, core = c.core, source = source })
end

-- Applies one hit's damage to a part or core of `side` and reports it.
local function deal(s, side, slot_or_core, n, glancing, act, events)
  local c = side_of(s, side)
  local part_dmg, core_dmg = n.part_damage, n.core_damage
  local destroys = n.destroys
  if glancing then
    -- a glancing blow does half: recompute from half the damage
    local half = math.max(1, n.damage // 2)
    if slot_or_core == "core" then
      part_dmg, core_dmg, destroys = 0, half, false
    else
      local part = c.parts[slot_or_core]
      local absorbed = math.min(half, part.health)
      local pct = (slot_or_core == "chest") and CHEST_PASS_PCT or PASS_PCT
      if act.effect and act.effect.name == "core_pass" then pct = pct + act.effect.value end
      part_dmg = absorbed
      core_dmg = (half - absorbed) + (absorbed * pct) // 100
      destroys = half >= part.health
      if destroys then core_dmg = core_dmg + DESTROY_COST end
    end
  end
  if slot_or_core ~= "core" then
    local part = c.parts[slot_or_core]
    c.parts[slot_or_core] = apply_damage(part, part_dmg)
    add(events, { type = "part_damage", side = side, slot = slot_or_core, amount = part_dmg,
                  health = c.parts[slot_or_core].health, glancing = glancing })
    if destroys then
      add(events, { type = "part_destroyed", side = side, slot = slot_or_core })
      if slot_or_core == "chest" then
        c.exposed = true
        add(events, { type = "core_exposed", side = side })
      end
    end
  end
  if core_dmg > 0 or slot_or_core == "core" then
    lose_core(s, side, core_dmg, slot_or_core == "core" and "direct" or "pass_through", events)
  end
  if (c.status.brace or 0) > 0 then c.status.brace = 0 end
end

local function apply_self_effect(s, side, act, events)
  local c = side_of(s, side)
  local eff = act.effect
  if eff == nil then return end
  if eff.name == "lock" then
    c.status.lock = eff.value
  elseif eff.name == "brace" then
    c.status.brace = eff.value
  elseif eff.name == "evade" then
    c.status.evade = eff.value
  elseif eff.name == "repair" then
    local p = c.parts[act.source_slot]
    local before = p.health
    p.health = math.min(p.max_health, p.health + eff.value)
    add(events, { type = "status_applied", side = side, status = "repair", slot = act.source_slot,
                  amount = p.health - before })
    return
  end
  add(events, { type = "status_applied", side = side, status = eff.name, amount = eff.value })
end

-- Runs one chosen action. `seed` feeds the hit roll, `seed2` any side roll (stagger).
local function execute(s, side, choice, seed, seed2, turn, events)
  local me, opp = side_of(s, side), side_of(s, other(side))
  local act = find_action(me, choice.id)
  local ok, reason = true, nil
  if act == nil then ok, reason = false, "unknown action" else ok, reason = usable_now(me, act, turn) end
  local target = choice.target
  local rows = nil
  if ok then
    rows = target_rows(me, opp, act, turn)
    local row = find_row(rows, target)
    if row == nil or not row.allowed then ok, reason = false, (row and row.reason) or "invalid target" end
  end
  if not ok then
    add(events, { type = "action_lost", side = side, id = choice.id, reason = reason })
    return
  end

  if act.cls == "skill" then
    me.skills.uses[act.id] = act.uses_left - 1
    add(events, { type = "skill", side = side, id = act.id, target = target, clip = "skill" })
    if act.cost > 0 then lose_core(s, side, act.cost, "skill_cost", events) end
    if act.kind == "repair" then
      local p = me.parts[target]
      local before = p.health
      p.health = math.min(p.max_health, p.health + act.value)
      add(events, { type = "status_applied", side = side, status = "repair", slot = target, amount = p.health - before })
      return
    elseif act.kind == "restore" then
      local before = me.core
      me.core = math.min(me.core_max, me.core + act.value)
      add(events, { type = "status_applied", side = side, status = "restore", amount = me.core - before })
      return
    elseif act.kind == "buff" then
      me.status.lock = act.value
      add(events, { type = "status_applied", side = side, status = "lock", amount = act.value })
      return
    end
    act = best_attack_move(me, turn)
    act = copy(act)
    act.power_pct = find_skill(me, choice.id).value
  else
    add(events, { type = "move", side = side, id = act.id, source_slot = act.source_slot,
                  target = target, kind = act.kind, clip = clip_of(act) })
    if act.cls == "move" and act.source_slot ~= "core" then
      me.parts[act.source_slot].uses[act.id] = act.uses_left - 1
    end
    if act.id == "ram" then
      local recoil = math.min(RAM.recoil, me.core - 1)
      if recoil > 0 then lose_core(s, side, recoil, "recoil", events) end
    end
  end

  if not is_attack(act) then
    apply_self_effect(s, side, act, events)
    return
  end

  local power_pct = act.power_pct or 100
  local n = attack_numbers(me, opp, act, target, turn, power_pct)
  local sp = leg_speed(opp)
  local res = resolve_hit(
    { accuracy = (act.accuracy or 0) + head_accuracy(me) + (me.status.lock or 0) + (me.accuracy_bonus or 0),
      speed = leg_speed(me) },
    { agility = sp // 4 + (opp.status.evade or 0), speed = sp }, seed)
  me.status.lock = 0
  opp.status.evade = 0
  if not res.hit then
    add(events, { type = "miss", side = side, id = act.id, target = target, chance = res.chance, roll = res.roll })
    return
  end
  deal(s, other(side), target, n, res.glancing, act, events)
  local eff = act.effect
  if eff and target ~= "core" then
    if eff.name == "hold" and is_limb(target) and alive(opp.parts[target]) then
      opp.status.held[target] = turn + 1
      add(events, { type = "status_applied", side = other(side), status = "held", slot = target })
    elseif eff.name == "stagger" and (seed2 % 100) < eff.value then
      opp.status.staggered = turn + 1
      add(events, { type = "status_applied", side = other(side), status = "staggered" })
    end
  end
end

local function core_share_wins(s)
  -- player share vs foe share, compared by cross-multiplication
  local p, f = s.player, s.foe
  local pl, fl = p.core * f.core_max, f.core * p.core_max
  if pl ~= fl then return pl > fl end
  local ph, pm, fh, fm = 0, 0, 0, 0
  for _, slot in ipairs(SLOTS) do
    ph = ph + math.max(0, p.parts[slot].health); pm = pm + p.parts[slot].max_health
    fh = fh + math.max(0, f.parts[slot].health); fm = fm + f.parts[slot].max_health
  end
  return ph * fm >= fh * pm
end

local function priority_of(c, act, turn)
  local pr = act.priority or 0
  if act.kind == "overclock" then pr = best_attack_move(c, turn).priority or 0 end
  if c.status.staggered == turn then pr = pr - 1 end
  return pr
end

-- Resolves one already validated turn IN PLACE on `s` (a working copy the caller owns):
-- the foe's choice, the order, both actions and the end of the fight. take_turn runs it on
-- a copy; the zone assessment (zones.lua) runs it on its own scratch state, so both give
-- the same results for the same seeds.
local function resolve_turn(s, action_id, target, act, events)
  local turn = s.turn_no + 1
  local base = lcg_mix(s.seed, s.fight_no * 1000 + turn)
  add(events, { type = "turn_start", turn = turn })

  local foe_pick = foe_choice(s, lcg_mix(base, 2))
  s.turn_no = turn
  local pl = { side = "player", choice = { id = action_id, target = target }, act = act }
  local fo = { side = "foe", choice = foe_pick, act = find_action(s.foe, foe_pick.id) }
  pl.priority = priority_of(s.player, pl.act, turn)
  fo.priority = priority_of(s.foe, fo.act, turn)
  pl.speed, fo.speed = leg_speed(s.player), leg_speed(s.foe)
  local first, second = pl, fo
  local function foe_first()
    if fo.priority ~= pl.priority then return fo.priority > pl.priority end
    if fo.speed ~= pl.speed then return fo.speed > pl.speed end
    return lcg_mix(base, 5) % 2 == 1
  end
  if foe_first() then first, second = fo, pl end

  local order = { first, second }
  for i, a in ipairs(order) do
    local seed = lcg_mix(base, 10 + i)
    local seed2 = lcg_mix(base, 20 + i)
    execute(s, a.side, a.choice, seed, seed2, turn, events)
    if s.foe.core <= 0 or s.player.core <= 0 then break end
  end

  if s.foe.core <= 0 then
    s.phase, s.result_reason = "won", "core_destroyed"
  elseif s.player.core <= 0 then
    s.phase, s.result_reason = "lost", "core_destroyed"
  elseif s.turn_no >= s.turn_limit then
    s.result_reason = "turn_limit"
    if core_share_wins(s) then s.phase = "won" else s.phase = "lost" end
  end
  if s.phase ~= "fight" then
    local unlocked = {}
    if s.phase == "won" then
      s.wins = s.wins + 1
      for _, d in ipairs(SKILLS) do
        local have = false
        for _, id in ipairs(s.unlocked) do
          if id == d.id then have = true end
        end
        if not have and s.wins >= d.unlock_wins then
          s.unlocked[#s.unlocked + 1] = d.id
          unlocked[#unlocked + 1] = d.id
        end
      end
    end
    add(events, { type = "fight_over", result = s.phase, reason = s.result_reason, turn = s.turn_no,
                  unlocked = unlocked })
  end
end

-- Resolve the player's action and the foe's choice for one turn.
-- action_id is a move id or skill id; target is a slot, "core", or nil/"self".
-- Returns: { state, events } — a refusal returns the same state and one "invalid" event.
function take_turn(state, action_id, target)
  if state.phase ~= "fight" then return refuse(state, action_id, "no fight in progress") end
  local turn = state.turn_no + 1
  local act = find_action(state.player, action_id)
  if act == nil then return refuse(state, action_id, "unknown action") end
  local ok, reason = usable_now(state.player, act, turn)
  if not ok then return refuse(state, action_id, reason) end
  if target == nil then target = "self" end
  local row = find_row(target_rows(state.player, state.foe, act, turn), target)
  if row == nil then return refuse(state, action_id, "invalid target") end
  if not row.allowed then return refuse(state, action_id, row.reason or "invalid target") end

  local events = {}
  local s = copy(state)
  resolve_turn(s, action_id, target, act, events)
  return { state = s, events = events }
end

-- Choose the two skills for the next fight (before a fight only).
-- Returns: { state, events }
function set_skills(state, ids)
  if state.phase ~= "idle" and state.phase ~= "won" then
    return refuse(state, "set_skills", "not between fights")
  end
  if #ids > SKILL_SLOTS then return refuse(state, "set_skills", "too many skills") end
  local seen = {}
  for _, id in ipairs(ids) do
    if skill_def(id) == nil then return refuse(state, "set_skills", "unknown skill") end
    local have = false
    for _, u in ipairs(state.unlocked) do
      if u == id then have = true end
    end
    if not have then return refuse(state, "set_skills", "skill locked") end
    if seen[id] then return refuse(state, "set_skills", "duplicate skill") end
    seen[id] = true
  end
  local s = copy(state)
  s.player.skills.equipped = copy(ids)
  s.player.skills.uses = {}
  for _, id in ipairs(ids) do s.player.skills.uses[id] = skill_def(id).uses end
  return { state = s, events = { { type = "skills_set", skills = copy(ids) } } }
end

-- After a win: move one undestroyed foe part into the bag (once per fight).
-- Returns: { state, events } — a refusal returns the same state and one "invalid" event.
function salvage(state, slot)
  if state.phase ~= "won" then return refuse(state, "salvage", "no win to salvage from") end
  if state.salvaged then return refuse(state, "salvage", "already salvaged") end
  local part = state.foe.parts[slot]
  if part == nil then return refuse(state, "salvage", "invalid slot") end
  if not alive(part) then return refuse(state, "salvage", "part destroyed") end
  local s = copy(state)
  s.bag = add_item(s.bag, copy(part))
  s.salvaged = true
  s.salvaged_slot = slot
  return { state = s, events = { { type = "salvage", slot = slot, id = part.id } } }
end

-- Swap a bagged part into its slot between fights; the replaced part goes to the bag
-- and keeps its damage. A run started with a difficulty refuses a swap that would
-- put the build over that difficulty's budget ("over budget").
-- Returns: { state, events } — a refusal returns the same state and one "invalid" event.
function equip(state, part_id)
  if state.phase ~= "idle" and state.phase ~= "won" then
    return refuse(state, "equip", "not between fights")
  end
  if not has_item(state.bag, part_id) then return refuse(state, "equip", "not in bag") end
  local incoming
  for _, it in ipairs(state.bag.items) do
    if it.id == part_id then incoming = copy(it); break end
  end
  if state.difficulty ~= nil then
    local ids = {}
    for _, slot in ipairs(SLOTS) do ids[slot] = state.player.parts[slot].id end
    ids[incoming.slot] = incoming.id
    local cost = build_cost(ids)
    local cap = BUDGET.caps[state.difficulty]
    if cap ~= nil and cost ~= nil and cost > cap then
      return refuse(state, "equip", "over budget")
    end
  end
  local s = copy(state)
  local bag = remove_item(s.bag, part_id)
  local old = s.player.parts[incoming.slot]
  s.player.parts[incoming.slot] = incoming
  s.bag = add_item(bag, old)
  return { state = s, events = { { type = "equip", slot = incoming.slot, id = incoming.id, replaced = old.id } } }
end
