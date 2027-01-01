function find_by_id(items, id)
  for _, item in ipairs(items or {}) do
    if item.id == id then return item end
  end
  return nil
end

function select_slimes(slimes, slime_ids)
  local selected = {}
  local wanted = {}
  for _, id in ipairs(slime_ids or {}) do wanted[id] = true end
  for _, slime in ipairs(slimes or {}) do
    if wanted[slime.id] then table.insert(selected, slime) end
  end
  return selected
end

function dominant_color(party)
  local counts = {}
  local highest_count = 0
  local result = party[1] and party[1].color or "Gray"
  for _, slime in ipairs(party or {}) do
    counts[slime.color] = (counts[slime.color] or 0) + 1
    if counts[slime.color] > highest_count then
      highest_count = counts[slime.color]
      result = slime.color
    end
  end
  return result
end

function claim_success_chance(power, target_power)
  local chance = power / target_power
  if chance > 1 then
    chance = 0.85 + (chance - 1) * 0.1
  else
    chance = 0.2 + chance * 0.6
  end
  return clamp(chance, 0.15, 0.98)
end

function claim_grudge_color(node, excluded_color)
  if node.owner_color ~= nil and not node.player_aligned then return node.owner_color end
  local result = nil
  local maximum_pressure = -1
  for color, value in pairs(node.pressure or {}) do
    if color ~= "Gray" and color ~= excluded_color and value > maximum_pressure then
      result = color
      maximum_pressure = value
    end
  end
  return result
end

function copy_pressure(pressure)
  local copied = {}
  for color, value in pairs(pressure or {}) do copied[color] = value end
  return copied
end

function resolve_force_claim(node, party, is_discovered, roll)
  if #party == 0 then return { success = false, updated_node = node } end
  local force = 0
  for _, slime in ipairs(party) do
    force = force + slime.level * 10 + slime.stats.atk + slime.stats.def
  end
  local strength = is_discovered and node.strength or 0.8
  local chance = claim_success_chance(force, 50 + math.floor(strength * 100 + 0.5))
  roll = roll or Framework.rng.default_random()
  if roll > chance then return { success = false, updated_node = node, chance = chance } end
  local pressure = copy_pressure(node.pressure)
  local grudge = claim_grudge_color(node, dominant_color(party))
  if grudge ~= nil then pressure[grudge] = 85 end
  return { success = true, chance = chance, updated_node = { id = node.id, name = node.name, owner_color = "Gray", player_aligned = true, strength = 0.4, pressure = pressure, discovered = true } }
end

function resolve_bribe_claim(node, credits_spent, is_discovered, roll)
  local strength = is_discovered and node.strength or 0.8
  local target_power = 50 + math.floor(strength * 100 + 0.5)
  local chance = claim_success_chance(credits_spent, math.floor(target_power * 2 + 0.5))
  roll = roll or Framework.rng.default_random()
  if roll > chance then return { success = false, updated_node = node, chance = chance } end
  local pressure = copy_pressure(node.pressure)
  local grudge = claim_grudge_color(node, nil)
  if grudge ~= nil then pressure[grudge] = 45 end
  return { success = true, chance = chance, updated_node = { id = node.id, name = node.name, owner_color = "Gray", player_aligned = true, strength = 0.5, pressure = pressure, discovered = true } }
end

function resolve_convert_claim(node, party, culture_relationship, is_discovered, roll)
  if #party == 0 then return { success = false, updated_node = node } end
  culture_relationship = culture_relationship or 50
  local charm = 0
  for _, slime in ipairs(party) do charm = charm + slime.stats.chm end
  local adjusted_charm = math.floor(charm * (1 + (culture_relationship - 50) / 100) + 0.5)
  local strength = is_discovered and node.strength or 0.8
  local chance = claim_success_chance(adjusted_charm, 40 + math.floor(strength * 80 + 0.5))
  roll = roll or Framework.rng.default_random()
  if roll > chance then return { success = false, updated_node = node, chance = chance } end
  local pressure = copy_pressure(node.pressure)
  local grudge = claim_grudge_color(node, dominant_color(party))
  if grudge ~= nil then pressure[grudge] = 5 end
  local preserved_color = node.owner_color
  return { success = true, chance = chance, updated_node = { id = node.id, name = node.name, owner_color = preserved_color, player_aligned = true, strength = 0.6, pressure = pressure, discovered = true } }
end

-- All accent targets a slime's genetics currently land inside: at most one
-- diffusion-band target plus one amplitude-band target, plus Metallic when
-- both axes fall inside its dual-axis window. Returns a list of accent ids.
function match_accent_targets(slime, accent_targets)
  local matches = {}
  if accent_targets == nil then return matches end
  local diffusion = slime.diffusion_ratio or 0
  local amplitude = slime.amplitude or 0
  local by_type = find_accent_type(accent_targets, diffusion)
  if by_type ~= nil then table.insert(matches, by_type.id) end
  local by_intensity = find_accent_intensity(accent_targets, amplitude)
  if by_intensity ~= nil then table.insert(matches, by_intensity.id) end
  local metallic = find_metallic_accent(accent_targets, diffusion, amplitude)
  if metallic ~= nil then table.insert(matches, metallic.id) end
  return matches
end

-- Regents earned per discovery tier. tier_curve is the data.yaml positional
-- list (index N = tier N). Missing or unknown tiers earn 0, matching the
-- archive's "T1 earns nothing" semantics (DISCOVERY_REGENT_REWARDS has no
-- T1 entry).
function regent_tier_reward(tier_curve, tier)
  if tier_curve == nil or tier == nil then return 0 end
  return tier_curve[tier] or 0
end

-- Discovery -> Regent earn loop, ported from SlimeBreeder's award sites
-- (archive/slimebreeder/src/store/gameStore.ts:212-226). Awards typed
-- regents when a bred child FIRST matches a color, shape or accent target,
-- and once for each newly unlocked region. "First" is judged against the
-- codex maps carried on state (color_target_codex / shape_target_codex /
-- accent_target_codex); awarding also marks them, the same way
-- check_region_unlocks marks state.region_unlocks — the TS side persists
-- its own copies from the child's match fields.
-- regent_rewards comes from data.yaml's regent_rewards block; a nil table
-- disables the loop entirely (legacy callers pass fewer args).
-- Each award: { inventory, key, amount, name, reason } — inventory is
-- "target" / "pattern" / "color", mapping to the TS typed inventories
-- targetRegentInventory / regentInventory / colorRegentInventory; reason
-- is "discovery" or "region_unlock".
function compute_regent_awards(state, child, color_targets, shape_targets, accent_targets, region_locks, regent_rewards)
  local awards = {}
  if regent_rewards == nil then return awards end
  local tier_curve = regent_rewards.tier_curve or {}
  local color_rank = regent_rewards.color_tier_rank or {}
  local accent_rank = regent_rewards.accent_tier or {}
  if state.color_target_codex == nil then state.color_target_codex = {} end
  if state.shape_target_codex == nil then state.shape_target_codex = {} end
  if state.accent_target_codex == nil then state.accent_target_codex = {} end

  -- Colour target -> Target Regents keyed by the matched target id.
  local color_target = find_color_target(color_targets, child.matched_target_id)
  if color_target ~= nil and not state.color_target_codex[color_target.id] then
    state.color_target_codex[color_target.id] = true
    local amount = regent_tier_reward(tier_curve, color_rank[color_target.tier])
    if amount > 0 then
      table.insert(awards, { inventory = "target", key = color_target.id, amount = amount, name = color_target.name or color_target.id, reason = "discovery" })
    end
  end

  -- Shape target -> also Target Regents (spendable via initiate_breeding's
  -- active_shape_target parameter).
  local shape_target = find_shape_target(shape_targets, child.matched_shape_target_id)
  if shape_target ~= nil and not state.shape_target_codex[shape_target.id] then
    state.shape_target_codex[shape_target.id] = true
    local amount = regent_tier_reward(tier_curve, shape_target.tier)
    if amount > 0 then
      table.insert(awards, { inventory = "target", key = shape_target.id, amount = amount, name = shape_target.name or shape_target.id, reason = "discovery" })
    end
  end

  -- Accent targets -> Membrane (pattern) Regents keyed by the accent's
  -- pattern name. Metallic is not a SlimePattern — its regents go to the
  -- target pool keyed by the accent id.
  for _, accent_id in ipairs(child.matched_accent_target_ids or {}) do
    if not state.accent_target_codex[accent_id] then
      state.accent_target_codex[accent_id] = true
      local accent_name = nil
      for _, target in ipairs(accent_targets or {}) do
        if target.id == accent_id then accent_name = target.name break end
      end
      local amount = regent_tier_reward(tier_curve, accent_rank[accent_id])
      if amount > 0 then
        if accent_id == "accent_metallic" then
          table.insert(awards, { inventory = "target", key = accent_id, amount = amount, name = accent_name or accent_id, reason = "discovery" })
        else
          table.insert(awards, { inventory = "pattern", key = accent_name or accent_id, amount = amount, name = accent_name or accent_id, reason = "discovery" })
        end
      end
    end
  end

  -- Region unlock -> Chromoplasm (color) Regents of the culture the lock
  -- gates on, scaled by the gating target's tier. Convergence has no color
  -- target — its gate is the Metallic accent, so it pays Void/Gray
  -- chromoplasm at the metallic tier.
  for _, node_id in ipairs(child.region_unlocks or {}) do
    local lock = nil
    for _, candidate in ipairs(region_locks or {}) do
      if candidate.node_id == node_id then lock = candidate break end
    end
    if lock ~= nil then
      local gate = find_color_target(color_targets, lock.color_target_id)
      local amount, gate_faction
      if gate ~= nil then
        amount = regent_tier_reward(tier_curve, color_rank[gate.tier])
        gate_faction = snap_to_faction(((gate.center_hues or {})[1]) or 0)
      else
        amount = regent_tier_reward(tier_curve, accent_rank["accent_metallic"])
      end
      local key = gate_faction or "Gray"
      if amount > 0 then
        table.insert(awards, { inventory = "color", key = key, amount = amount, name = key, reason = "region_unlock", node_id = node_id })
      end
    end
  end

  return awards
end

function initiate_breeding(state, parent_a_id, parent_b_id, same_pair_streak, color_targets, active_target_regent, shape_targets, active_shape_target, color_specs, region_locks, accent_targets, regent_rewards)
  if parent_a_id == parent_b_id then return nil, "Parents must differ" end
  if #(state.slimes or {}) >= state.roster_cap then return nil, "Roster capacity reached" end
  local parent_a = find_by_id(state.slimes, parent_a_id)
  local parent_b = find_by_id(state.slimes, parent_b_id)
  if parent_a == nil or parent_b == nil then return nil, "Parent not found" end
  local generation = math.max(parent_a.generation or 0, parent_b.generation or 0) + 1

  -- Generation-keyed breeding tax: generations 1 and 2 are free; deeper
  -- lineages cost more to protect the Tier 3/4 value curve. base_cost and
  -- rate are placeholders pending real balance data (see directive).
  local breeding_cost = calculate_breeding_cost(generation)
  local credits = state.credits or 0
  if credits < breeding_cost then
    return nil, string.format("Insufficient credits: breeding generation %d costs %d credits (need %d more)", generation, breeding_cost, breeding_cost - credits)
  end

  local child = breed_slimes(parent_a, parent_b, generation, same_pair_streak, color_targets, active_target_regent)
  local shape = breed_shape(parent_a, parent_b, shape_targets, active_shape_target)
  child.vertex_count = shape.vertex_count
  child.irregularity = shape.irregularity
  local accent = breed_accent(parent_a, parent_b, child.vertex_count, child.irregularity, child.hue)
  child.diffusion_ratio = accent.diffusion_ratio
  child.amplitude = accent.amplitude
  child.accent_hue = accent.accent_hue
  child.matched_target_id = match_color_target(child.hue, child.saturation, color_targets)
  child.matched_shape_target_id = match_shape_target(child.vertex_count, child.irregularity, shape_targets)
  child.matched_accent_target_ids = match_accent_targets(child, accent_targets)
  child.stats = calculate_stats(child.color, child.level or 1, child.hue, child.saturation, child.vertex_count, child.irregularity, color_specs)
  -- Elder breeding tax (locked at 0.85x per SlimeWorld_Design.md Rev 1).
  -- Applied to the offspring's computed stat block — the only concrete,
  -- already-computed "yield" of breeding this function produces. Rev 1's
  -- text names a "breeding tax" without specifying its exact target;
  -- reducing offspring stat quality is the most direct reading of a tax
  -- on breeding with worn-out (Elder) genetics.
  if parent_a.stage == "Elder" or parent_b.stage == "Elder" then
    local ELDER_BREEDING_TAX = 0.85
    for key, value in pairs(child.stats) do
      child.stats[key] = math.floor(value * ELDER_BREEDING_TAX)
    end
  end
  -- created_at must be cycle-based (matching Stage's clock), not left nil —
  -- otherwise the offspring's own Stage would compute incorrectly on the
  -- very next advance_cycle tick.
  child.created_at = state.cycle
  table.insert(state.slimes, child)
  for index, slime in ipairs(state.slimes) do
    if slime.id == parent_b_id then
      table.remove(state.slimes, index)
      break
    end
  end
  child.consumed_slime_id = parent_b_id
  state.credits = credits - breeding_cost
  child.region_unlocks = check_region_unlocks(state, child, region_locks, color_targets, shape_targets, accent_targets)
  child.regent_awards = compute_regent_awards(state, child, color_targets, shape_targets, accent_targets, region_locks, regent_rewards)

  -- Post-first-breed reward: when the first breed unlocks the first region,
  -- grant two additional Strays matching the player's assigned starting color.
  -- Fires exactly once per game via the same region-unlock event the Target
  -- Regent first-breed fix already guarantees.
  child.added_strays = {}
  if not state.has_received_first_breed_reward and #child.region_unlocks > 0 then
    state.has_received_first_breed_reward = true
    local starting_color = state.starting_color or "Red"
    for i = 1, 2 do
      if #(state.slimes or {}) < (state.roster_cap or 8) then
        local stray = create_seed_slime(starting_color, "Solid", color_specs)
        stray.id = "stray_breed_" .. os.time() .. "_" .. Framework.rng.default_random(1000) .. "_" .. i
        stray.locked_role = "worker"
        stray.name = "Stray " .. stray.name
        table.insert(state.slimes, stray)
        table.insert(child.added_strays, stray)
      end
    end
  end

  return child, nil
end

function force_claim_action(state, node_id, slime_ids, roll)
  local node = find_by_id(state.planet_region and state.planet_region.nodes, node_id)
  if node == nil then return nil, "Node not found" end
  local result = resolve_force_claim(node, select_slimes(state.slimes, slime_ids), node.discovered, roll)
  if result.success then
    for index, current in ipairs(state.planet_region.nodes) do
      if current.id == node_id then state.planet_region.nodes[index] = result.updated_node end
    end
  end
  return result, nil
end

function bribe_claim_action(state, node_id, credits_spent, roll)
  local node = find_by_id(state.planet_region and state.planet_region.nodes, node_id)
  if node == nil or (state.credits or 0) < credits_spent then return nil, "Claim unavailable" end
  local result = resolve_bribe_claim(node, credits_spent, node.discovered, roll)
  state.credits = state.credits - credits_spent
  if result.success then
    for index, current in ipairs(state.planet_region.nodes) do
      if current.id == node_id then state.planet_region.nodes[index] = result.updated_node end
    end
  end
  return result, nil
end

function convert_target_color(node)
  if node.owner_color ~= nil then return node.owner_color end
  local target_color = "Gray"
  local maximum_pressure = -1
  for color, pressure in pairs(node.pressure or {}) do
    if pressure > maximum_pressure then
      target_color = color
      maximum_pressure = pressure
    end
  end
  return target_color
end

function convert_claim_action(state, node_id, slime_ids, culture_relationship, roll)
  local node = find_by_id(state.planet_region and state.planet_region.nodes, node_id)
  if node == nil then return nil, "Node not found" end
  if culture_relationship == nil then
    local relationships = state.color_relationships or {}
    culture_relationship = relationships[convert_target_color(node)] or 50
  end
  local result = resolve_convert_claim(node, select_slimes(state.slimes, slime_ids), culture_relationship, node.discovered, roll)
  if result.success then
    for index, current in ipairs(state.planet_region.nodes) do
      if current.id == node_id then state.planet_region.nodes[index] = result.updated_node end
    end
  end
  return result, nil
end