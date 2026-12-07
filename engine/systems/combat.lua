-- engine/systems/combat.lua
-- Combat resolution system for part-based arena fighters.
-- Used by: BattleBots (Phase 3+)
-- Not used by: horse_racing, slither_rogue
--
-- Function contracts follow ADR-007 naming conventions:
--   resolve_* → contested outcome determination
--   apply_*   → post-resolution state change
--   detect_*  → collision / contact detection

-- ============================================================
-- DAMAGE CALCULATION
-- ============================================================

-- Calculate raw damage from an attack.
-- attacker: { attack_power, weapon_type, reach }
-- defender: { armor, defense_rating }
-- Returns: { raw_damage, blocked, penetrated }
function calculate_damage(attacker, defender)
  local raw = math.max(0, attacker.attack_power or 0)
  local armor = math.max(0, (defender.armor or 0) + (defender.defense_rating or 0))
  local blocked = math.min(raw, armor)
  return { raw_damage = raw, blocked = blocked, penetrated = raw - blocked }
end

-- Apply damage to a bot part.
-- part: { id, name, health, max_health, armor, is_destroyed }
-- damage: number
-- Returns: updated_part (pure — does not mutate input)
function apply_damage(part, damage)
  local out = {}
  for k, v in pairs(part) do out[k] = v end
  local health = math.max(0, (part.health or 0) - math.max(0, damage or 0))
  out.health = health
  out.is_destroyed = health <= 0
  return out
end

-- ============================================================
-- SEEDED ARITHMETIC (identical on 64-bit and 32-bit integer VMs)
-- ============================================================

-- The browser runs fengari, whose integers are 32-bit, so a plain
-- x * 1103515245 wraps there but not on a native VM. These helpers do the
-- multiplication in doubles, split in 16-bit halves so every intermediate
-- stays below 2^53, and return plain integers below 2^31.

-- (a * b) % 2^31 for a, b >= 0.
function lcg_mulmod(a, b)
  a = (math.floor(a) % 2147483648.0) + 0.0
  b = (math.floor(b) % 2147483648.0) + 0.0
  local b_hi = b // 65536.0
  local b_lo = b % 65536.0
  return math.floor(((a * b_hi) % 2147483648.0 * 65536.0 + a * b_lo) % 2147483648.0)
end

-- One step of the generator: (x * 1103515245 + 12345) % 2^31.
function lcg_next(x)
  return (lcg_mulmod(x, 1103515245) + 12345) % 2147483648
end

-- Combine two numbers into a well-spread seed below 2^31.
function lcg_mix(a, b)
  local x = (lcg_mulmod(a, 1103515245) + lcg_mulmod(b, 12345) + 54321) % 2147483648
  return lcg_next(lcg_next(x))
end

-- ============================================================
-- HIT RESOLUTION
-- ============================================================

-- Determine if an attack connects, given speed and accuracy.
-- attacker: { accuracy, speed }
-- defender: { agility, speed }
-- seed: RNG seed (from runtime)
-- Chance (percent, clamped 5..95) = accuracy - agility + (attacker speed - defender speed) // 4.
-- The roll (1..100) comes only from the seed, so the same inputs give the same result.
-- A hit within the top fifth of the chance band is glancing (hit=true, glancing=true).
-- Returns: { hit=bool, glancing=bool, chance=int, roll=int }
function resolve_hit(attacker, defender, seed)
  local chance = (attacker.accuracy or 0) - (defender.agility or 0)
    + ((attacker.speed or 0) - (defender.speed or 0)) // 4
  chance = math.floor(math.max(5, math.min(95, chance)))
  local x = math.floor(seed or 0) % 2147483648
  for _ = 1, 3 do
    x = lcg_next(x)
  end
  local roll = math.floor(x // 65536) % 100 + 1
  local hit = roll <= chance
  local glancing = hit and roll > (chance * 4) // 5
  return { hit = hit, glancing = glancing, chance = chance, roll = roll }
end

-- ============================================================
-- FIGHT SIMULATION
-- ============================================================

-- Simulate a complete fight between two bots.
-- bot_a, bot_b: full bot tables with parts and stats
-- config: fight config (arena type, time limit)
-- Returns: { winner_id, rounds, damage_log[], bot_a_final, bot_b_final }
-- This is the BattleBots equivalent of simulate_race.
-- TypeScript renders the damage_log as a cinematic sequence.
function simulate_fight(bot_a, bot_b, config)
  -- Stub — implement when BattleBots is ported
  error("simulate_fight: not implemented for this game")
end

-- ============================================================
-- PART DURABILITY
-- ============================================================

-- Check if a part is destroyed (health at or below zero).
-- part: { health }
-- Returns: bool
function is_part_destroyed(part)
  return (part.health or 0) <= 0
end

-- Calculate overall bot effectiveness from part states.
-- Parts that are destroyed reduce effectiveness proportionally.
-- bot: { parts: [] }
-- Returns: float 0.0 to 1.0
function calculate_bot_effectiveness(bot)
  if not bot.parts or #bot.parts == 0 then return 0.0 end
  local total, alive = 0, 0
  for _, part in ipairs(bot.parts) do
    total = total + 1
    if not is_part_destroyed(part) then alive = alive + 1 end
  end
  return alive / total
end
