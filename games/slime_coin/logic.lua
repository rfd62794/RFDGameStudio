-- logic.lua — SlimeCoin game logic
-- Real-time coin pusher with shooter, two-layer board, and chip synergies

-- ── Global State ─────────────────────────────────────────────────────────────

GAME_STATE = {
  -- Round state
  round = 1,
  total_rounds = 15,
  score = 0,
  target_score = 100,
  score_rate = 1.0,
  hand_in = 10,
  max_hand_in = 10,
  
  -- Shooter state
  shooter_aim = 0.0,  -- -1.0 to 1.0 (left to right)
  pocket_coin_type = nil,
  
  -- Pusher state
  pusher_phase = 0.0,  -- sinusoidal phase
  pusher_speed = 1.0,
  
  -- Coins on shelf (upper layer)
  shelf_coins = {},  -- {id, type_id, x, y, vx, vy, mass, radius, value}
  
  -- Coins on floor (lower layer)
  floor_coins = {},  -- {id, type_id, x, y, vx, vy, mass, radius, value}

  -- v0.3: Vat layer (collection tray)
  vat_coins = {},  -- {id, type_id, x, y, value} for visual fill

  -- v0.3: Slime pool (weighted types for shot queue)
  slime_pool = {},  -- {type_id, weight}

  -- v0.3: Shot queue (next N slimes to fire)
  shot_queue = {},  -- ordered list of type_ids

  -- v0.3: Tokens (currency)
  tokens = 0,

  -- v0.3: Exchange tracking
  exchanges_used = 0,  -- resets per round

  -- v0.3: Active synergies (from owned cards)
  active_synergies = {},  -- {type_a, type_b, effect_id}

  synergy_fired = {},  -- {effect_id_or_card_id = count} for the end-of-round recap
  synergy_seen = {},  -- {"id:coinA:coinB" = true} so a pair counts once per round

  -- Obstacles on shelf
  obstacles = {},  -- {id, type_id, x, y, hits_remaining}
  
  -- Chip cards owned this run
  owned_chips = {},  -- {card_id}
  
  -- Pocket coins available
  pocket_coins = {},  -- {type_id, count}
  
  -- Round modifiers
  active_modifiers = {},  -- {modifier_id}
  
  -- Combo tracking
  combo_count = 0,
  combo_timer = 0,
  last_score_time = 0,
  
  -- Game phase: 'playing', 'card_select', 'run_end'
  phase = 'playing',
  
  -- Card selection state
  offered_cards = {},  -- {card_id, name, rarity, description}
  selected_card = nil,
}

-- ── Constants ───────────────────────────────────────────────────────────────

local BOARD = {
  shelf_width = 400,
  shelf_height = 200,
  shelf_depth = 100,
  floor_width = 400,
  floor_height = 150,
  shooter_x = 200,
  shooter_y = 450,
  pusher_amplitude = 50,
  pusher_frequency = 1.0,
  shelf_gravity = 0.0,  -- No gravity on shelf - pusher provides all movement
  floor_gravity = 500.0,  -- Normal gravity on floor for landing
  friction = 0.96,
  restitution = 0.15,
}

local SLIME_TYPES = {
  basic = {mass = 1.0, radius = 14, value = 1},
  heavy = {mass = 2.2, radius = 16, value = 3},
  light = {mass = 0.8, radius = 13, value = 5},
  sticky = {mass = 1.5, radius = 15, value = 10},
  dense = {mass = 3.5, radius = 18, value = 15},
  rare = {mass = 1.8, radius = 17, value = 25},
  bad = {mass = 1.0, radius = 14, value = -5},
}

local POCKET_EFFECTS = {
  boom = {radius = 60, force = 300},
  pull = {radius = 100, force = 200},
  echo = {hand_bonus = 5},
  giga = {mass_mult = 10, size_mult = 3},
}

-- ── Helper Functions ─────────────────────────────────────────────────────────

local function distance(x1, y1, x2, y2)
  return math.sqrt((x2 - x1)^2 + (y2 - y1)^2)
end

local function next_id()
  GAME_STATE._next_id = (GAME_STATE._next_id or 0) + 1
  return GAME_STATE._next_id
end

-- v0.3: Weighted random draw from slime pool
local function draw_from_pool()
  local pool = GAME_STATE.slime_pool
  if #pool == 0 then
    return 'basic'  -- fallback
  end

  -- Calculate total weight
  local total_weight = 0
  for _, entry in pairs(pool) do
    total_weight = total_weight + entry.weight
  end

  -- Weighted random selection
  local roll = Framework.rng.default_random() * total_weight
  local cumulative = 0
  for _, entry in pairs(pool) do
    cumulative = cumulative + entry.weight
    if roll <= cumulative then
      return entry.type_id
    end
  end

  return pool[1].type_id  -- fallback
end

-- v0.4: Count a synergy fire once per coin pair per round. The collision loop
-- calls the triggers on every contact tick, so the same pair in sustained
-- contact would otherwise inflate the count. The effect itself still runs on
-- every call; only the recap count is deduplicated.
local function record_synergy_fire(kind_id, coin1, coin2)
  local a = coin1.id or 0
  local b = coin2.id or 0
  if b < a then a, b = b, a end
  local key = kind_id .. ':' .. a .. ':' .. b
  if GAME_STATE.synergy_seen[key] then
    return
  end
  GAME_STATE.synergy_seen[key] = true
  GAME_STATE.synergy_fired[kind_id] = (GAME_STATE.synergy_fired[kind_id] or 0) + 1
end

-- Fill the shelf with the starting 8x10 grid (80 coins).
-- Called by init_game and by start_round so every round starts with a full shelf.
local function populate_shelf()
  local start_types = {'basic', 'basic', 'basic', 'heavy', 'light', 'sticky', 'dense', 'rare'}
  for row = 0, 7 do
    for col = 0, 9 do
      local idx = (row * 10 + col) % 8 + 1
      local type_id = start_types[idx]
      local slime = SLIME_TYPES[type_id]
      table.insert(GAME_STATE.shelf_coins, {
        id = next_id(),
        type_id = type_id,
        x = 15 + col * 38,
        y = 20 + row * 30,
        vx = 0,
        vy = 0,
        mass = slime.mass,
        radius = slime.radius,
        value = slime.value,
      })
    end
  end
end

-- ── Initialization ─────────────────────────────────────────────────────────

function init_game(config)
  config = config or {}
  
  -- Reset state
  GAME_STATE.round = 1
  GAME_STATE.score = 0
  GAME_STATE.score_rate = 1.0
  GAME_STATE.hand_in = 10
  GAME_STATE.max_hand_in = 10
  GAME_STATE.shelf_coins = {}
  GAME_STATE.floor_coins = {}
  GAME_STATE.obstacles = {}
  GAME_STATE.owned_chips = {}
  GAME_STATE.pocket_coins = {
    boom = 1,
    pull = 1,
    echo = 1,
    giga = 0,
  }
  GAME_STATE.active_modifiers = {}
  GAME_STATE.combo_count = 0
  GAME_STATE.combo_timer = 0
  GAME_STATE.last_score_time = 0
  GAME_STATE.phase = 'playing'
  GAME_STATE._next_id = 0

  -- v0.3: Initialize slime pool (starting pool from data.yaml)
  GAME_STATE.slime_pool = {
    {type_id = 'basic', weight = 5},
    {type_id = 'heavy', weight = 2},
    {type_id = 'light', weight = 2},
  }

  -- v0.3: Initialize shot queue (5 pre-drawn types)
  GAME_STATE.shot_queue = {}
  for i = 1, 5 do
    table.insert(GAME_STATE.shot_queue, draw_from_pool())
  end

  -- v0.3: Initialize tokens and vat
  GAME_STATE.tokens = 0
  GAME_STATE.vat_coins = {}
  GAME_STATE.exchanges_used = 0
  GAME_STATE.active_synergies = {}
  GAME_STATE.synergy_fired = {}
  GAME_STATE.synergy_seen = {}

  -- Set target score for round 1
  GAME_STATE.target_score = 100
  
  -- Add initial obstacles
  GAME_STATE.obstacles = {
    {id = next_id(), type_id = 'peg', x = 100, y = 100, hits_remaining = 999},
    {id = next_id(), type_id = 'peg', x = 300, y = 100, hits_remaining = 999},
  }

  -- Populate starting shelf (8 rows × 10 cols = 80 coins)
  populate_shelf()
  
  return {success = true}
end

-- ── Round Management ───────────────────────────────────────────────────────

function start_round(round_num)
  GAME_STATE.round = round_num
  GAME_STATE.score_rate = 1.0
  GAME_STATE.hand_in = GAME_STATE.max_hand_in
  GAME_STATE.combo_count = 0
  GAME_STATE.combo_timer = 0
  
  -- Calculate target score
  GAME_STATE.target_score = math.floor(100 * (1.5 ^ (round_num - 1)))
  
  -- Increase pusher speed
  GAME_STATE.pusher_speed = 1.0 + (round_num - 1) * 0.1

  -- v0.3: Clear shelf for new round, but floor persists.
  -- Refill it with a fresh grid so every round starts playable.
  GAME_STATE.shelf_coins = {}
  populate_shelf()
  -- floor_coins NOT cleared - persists across rounds

  -- v0.3: Reset exchange counter for new round
  GAME_STATE.exchanges_used = 0
  GAME_STATE.synergy_fired = {}
  GAME_STATE.synergy_seen = {}

  -- Apply round modifiers
  GAME_STATE.active_modifiers = {}
  if round_num % 5 == 0 then
    table.insert(GAME_STATE.active_modifiers, 'bad_coins')
  end
  
  return {round = round_num, target = GAME_STATE.target_score}
end

function end_round()
  -- Check if target met
  local target_met = GAME_STATE.score >= GAME_STATE.target_score
  
  -- Offer chip cards
  GAME_STATE.phase = 'card_select'
  GAME_STATE.offered_cards = generate_card_offer(3)
  
  return {
    round = GAME_STATE.round,
    score = GAME_STATE.score,
    target = GAME_STATE.target_score,
    target_met = target_met,
    offered_cards = GAME_STATE.offered_cards,
    synergy_fired = GAME_STATE.synergy_fired,
    shortfall = math.max(GAME_STATE.target_score - GAME_STATE.score, 0),
    surplus = math.max(GAME_STATE.score - GAME_STATE.target_score, 0),
  }
end

function select_card(card_id)
  table.insert(GAME_STATE.owned_chips, card_id)
  GAME_STATE.selected_card = card_id
  GAME_STATE.phase = 'playing'
  
  -- Advance to next round
  if GAME_STATE.round < GAME_STATE.total_rounds then
    start_round(GAME_STATE.round + 1)
  else
    GAME_STATE.phase = 'run_end'
  end
  
  return {card_id = card_id, next_round = GAME_STATE.round}
end

-- ── Card System ────────────────────────────────────────────────────────────

function generate_card_offer(count)
  -- Simplified: return random cards from pool
  local card_pool = {
    {id = 'zombie_slime', name = 'Zombie Slime', rarity = 'epic', description = 'Converts adjacent coins'},
    {id = 'crystal_burst', name = 'Crystal Burst', rarity = 'rare', description = 'Multiplies adjacent value'},
    {id = 'heavy_impact', name = 'Heavy Impact', rarity = 'common', description = 'Shockwave on landing'},
    {id = 'bubble_chain', name = 'Bubble Chain', rarity = 'rare', description = 'Chain pop bonus'},
    {id = 'tar_cluster', name = 'Tar Cluster', rarity = 'common', description = 'Cluster bonus'},
    {id = 'iron_path', name = 'Iron Path', rarity = 'rare', description = 'Wider path clear'},
  }

  local offer = {}
  for i = 1, count do
    local idx = Framework.rng.default_random(1, #card_pool)
    table.insert(offer, card_pool[idx])
  end

  return offer
end

-- v0.3: Exchange function (mid-round token spend for more shots)
function exchange()
  -- Check limits
  if GAME_STATE.exchanges_used >= 3 then
    return {error = 'Max exchanges reached this round'}
  end

  local base_cost = 5
  local cost_growth = 1.5
  local cost = math.floor(base_cost * cost_growth ^ GAME_STATE.exchanges_used)

  if GAME_STATE.tokens < cost then
    return {error = 'Insufficient tokens'}
  end

  -- Perform exchange
  GAME_STATE.tokens = GAME_STATE.tokens - cost
  GAME_STATE.hand_in = GAME_STATE.hand_in + 5
  GAME_STATE.exchanges_used = GAME_STATE.exchanges_used + 1

  return {
    success = true,
    cost = cost,
    shots_added = 5,
    hand_in = GAME_STATE.hand_in,
    tokens = GAME_STATE.tokens,
    exchanges_used = GAME_STATE.exchanges_used,
  }
end

-- v0.3: Shop function (end-of-round token spend)
function shop_purchase(item_type, item_id)
  local cost = 0

  if item_type == 'hand_upgrade' then
    cost = 20
    if GAME_STATE.tokens < cost then
      return {error = 'Insufficient tokens'}
    end
    GAME_STATE.tokens = GAME_STATE.tokens - cost
    GAME_STATE.max_hand_in = GAME_STATE.max_hand_in + 2
    return {success = true, cost = cost, max_hand_in = GAME_STATE.max_hand_in, tokens = GAME_STATE.tokens}
  elseif item_type == 'pocket_coin' then
    cost = 10
    if GAME_STATE.tokens < cost then
      return {error = 'Insufficient tokens'}
    end
    GAME_STATE.tokens = GAME_STATE.tokens - cost
    GAME_STATE.pocket_coins[item_id] = (GAME_STATE.pocket_coins[item_id] or 0) + 1
    return {success = true, cost = cost, pocket_coins = GAME_STATE.pocket_coins, tokens = GAME_STATE.tokens}
  elseif item_type == 'card' then
    cost = 15
    if GAME_STATE.tokens < cost then
      return {error = 'Insufficient tokens'}
    end
    GAME_STATE.tokens = GAME_STATE.tokens - cost
    table.insert(GAME_STATE.owned_chips, item_id)
    return {success = true, cost = cost, owned_chips = GAME_STATE.owned_chips, tokens = GAME_STATE.tokens}
  else
    return {error = 'Unknown item type'}
  end
end

-- ── Shooter Mechanics ───────────────────────────────────────────────────────

function fire_coin(type_id, side)
  if GAME_STATE.hand_in <= 0 then
    return {error = 'No hand in remaining'}
  end

  -- v0.3: Use shot queue for type_id if not provided (pocket coins override)
  if not type_id or type_id == '' then
    if #GAME_STATE.shot_queue > 0 then
      type_id = table.remove(GAME_STATE.shot_queue, 1)
    else
      type_id = 'basic'  -- fallback
    end
  end

  local slime = SLIME_TYPES[type_id] or SLIME_TYPES.basic

  local spawn_x, vx
  if side == 'left' then
    -- Left arrow → right-side shooter → coin travels LEFT
    spawn_x = BOARD.shelf_width - 20
    vx = -280
  else
    -- Right arrow → left-side shooter → coin travels RIGHT
    spawn_x = 20
    vx = 280
  end

  local coin = {
    id = next_id(),
    type_id = type_id,
    x = spawn_x,
    y = 15,
    vx = vx,
    vy = 80,
    mass = slime.mass,
    radius = slime.radius,
    value = slime.value,
  }

  table.insert(GAME_STATE.shelf_coins, coin)
  GAME_STATE.hand_in = GAME_STATE.hand_in - 1

  -- v0.3: Refill shot queue to maintain 5 pre-drawn types
  while #GAME_STATE.shot_queue < 5 do
    table.insert(GAME_STATE.shot_queue, draw_from_pool())
  end

  -- Pocket coin effects
  if type_id == 'echo' then
    GAME_STATE.hand_in = GAME_STATE.hand_in + 5
  elseif type_id == 'giga' then
    coin.mass = coin.mass * 10
    coin.radius = coin.radius * 3
  end

  return {coin_id = coin.id, hand_in = GAME_STATE.hand_in}
end

function trigger_pocket_boom(coin)
  local effect = POCKET_EFFECTS.boom
  local shelf_coins = copy_entity(GAME_STATE.shelf_coins)
  
  for _, other in pairs(shelf_coins) do
    if other.id ~= coin.id then
      local d = distance(coin.x, coin.y, other.x, other.y)
      if d < effect.radius then
        -- Launch forward
        other.vx = other.vx + effect.force
        other.vy = other.vy - 100
      end
    end
  end
end

-- ── Physics: Shelf Layer ───────────────────────────────────────────────────

function update_shelf_physics(dt)
  local shelf_coins = copy_entity(GAME_STATE.shelf_coins)
  local obstacles = copy_entity(GAME_STATE.obstacles)
  
  -- Update pusher phase
  GAME_STATE.pusher_phase = GAME_STATE.pusher_phase + dt * GAME_STATE.pusher_speed * BOARD.pusher_frequency
  local pusher_x = BOARD.shelf_width / 2 + math.sin(GAME_STATE.pusher_phase) * BOARD.pusher_amplitude
  
  -- Update coin positions
  for _, coin in pairs(shelf_coins) do
    -- Apply gravity (shelf has no gravity - pusher provides movement)
    coin.vy = coin.vy + BOARD.shelf_gravity * dt

    -- Apply friction
    coin.vx = coin.vx * BOARD.friction
    coin.vy = coin.vy * BOARD.friction
    
    -- Update position
    coin.x = coin.x + coin.vx * dt
    coin.y = coin.y + coin.vy * dt
    
    -- Wall collisions
    if coin.x < coin.radius then
      coin.x = coin.radius
      coin.vx = -coin.vx * BOARD.restitution
    elseif coin.x > BOARD.shelf_width - coin.radius then
      coin.x = BOARD.shelf_width - coin.radius
      coin.vx = -coin.vx * BOARD.restitution
    end
    
    if coin.y < coin.radius then
      coin.y = coin.radius
      coin.vy = -coin.vy * BOARD.restitution
    end
    
    -- Obstacle collisions
    for _, obs in pairs(obstacles) do
      local d = distance(coin.x, coin.y, obs.x, obs.y)
      if d < coin.radius + 10 then  -- 10 is obstacle radius
        -- Bounce
        local dx = coin.x - obs.x
        local dy = coin.y - obs.y
        local len = math.sqrt(dx*dx + dy*dy)
        if len > 0 then
          dx, dy = dx/len, dy/len
          coin.vx = coin.vx + dx * 100
          coin.vy = coin.vy + dy * 100
        end

        -- Check for slime tower collapse
        if obs.type_id == 'slime_tower' then
          obs.hits_remaining = (obs.hits_remaining or 3) - 1
          if obs.hits_remaining <= 0 then
            -- Remove obstacle and scatter coins
            obs.hits_remaining = 0
          end
        end
      end
    end

    -- Coin-to-coin collision on shelf (6 iterations for proper stacking)
    for iter = 1, 6 do
      for _, other in pairs(shelf_coins) do
        if other.id ~= coin.id then
          local d = distance(coin.x, coin.y, other.x, other.y)
          local min_dist = coin.radius + other.radius
          if d < min_dist and d > 0 then
            -- Position correction (separate overlapping coins)
            local overlap = min_dist - d
            local dx = (coin.x - other.x) / d
            local dy = (coin.y - other.y) / d

            -- Move coins apart proportional to inverse mass
            local total_mass = coin.mass + other.mass
            local coin_ratio = other.mass / total_mass
            local other_ratio = coin.mass / total_mass

            coin.x = coin.x + dx * overlap * coin_ratio
            coin.y = coin.y + dy * overlap * coin_ratio
            other.x = other.x - dx * overlap * other_ratio
            other.y = other.y - dy * overlap * other_ratio

            -- Elastic collision response
            local rel_vx = coin.vx - other.vx
            local rel_vy = coin.vy - other.vy
            local rel_v_dot_n = rel_vx * dx + rel_vy * dy

            if rel_v_dot_n < 0 then
              local impulse = 2 * rel_v_dot_n / total_mass
              local damping = 0.3
              coin.vx = coin.vx - impulse * other.mass * dx * damping
              coin.vy = coin.vy - impulse * other.mass * dy * damping
              other.vx = other.vx + impulse * coin.mass * dx * damping
              other.vy = other.vy + impulse * coin.mass * dy * damping
            end
          end
        end
      end
    end
    
    -- Pusher collision
    local pusher_y = 50  -- Pusher is at back of shelf
    if math.abs(coin.x - pusher_x) < 30 and math.abs(coin.y - pusher_y) < 20 then
      coin.vx = coin.vx + 50  -- Push forward
    end
    
    -- Check for fall off shelf edge
    if coin.y > BOARD.shelf_height then
      -- Transition to floor
      transition_to_floor(coin)
    end
  end
  
  -- Remove coins that fell
  GAME_STATE.shelf_coins = {}
  for _, coin in pairs(shelf_coins) do
    if coin.y <= BOARD.shelf_height then
      table.insert(GAME_STATE.shelf_coins, coin)
    end
  end
  
  -- Remove collapsed obstacles
  GAME_STATE.obstacles = {}
  for _, obs in pairs(obstacles) do
    if obs.hits_remaining > 0 then
      table.insert(GAME_STATE.obstacles, obs)
    end
  end
end

function transition_to_floor(coin)
  -- Coin falls from shelf to floor - create a copy to avoid shared reference
  local floor_coin = {
    id = coin.id,
    type_id = coin.type_id,
    x = coin.x,
    y = 0,  -- Start at top of floor
    vx = coin.vx,
    vy = 100,  -- Downward velocity
    mass = coin.mass,
    radius = coin.radius,
    value = coin.value,
  }
  table.insert(GAME_STATE.floor_coins, floor_coin)

  -- Trigger landing effects on the floor copy
  trigger_landing_effects(floor_coin)
end

function trigger_landing_effects(coin)
  -- Check for chip synergies
  local slime = SLIME_TYPES[coin.type_id] or SLIME_TYPES.basic
  
  -- Heavy slime: push adjacent coins
  if coin.type_id == 'heavy' then
    local floor_coins = copy_entity(GAME_STATE.floor_coins)
    for _, other in pairs(floor_coins) do
      if other.id ~= coin.id then
        local d = distance(coin.x, coin.y, other.x, other.y)
        if d < coin.radius + other.radius + 20 then
          other.vx = other.vx + 50
        end
      end
    end
  end
  
  -- Light slime: bounce
  if coin.type_id == 'light' then
    coin.vy = -200
  end
  
  -- Bad slime: reduce score rate
  if coin.type_id == 'bad' then
    GAME_STATE.score_rate = math.max(1.0, GAME_STATE.score_rate - 0.5)
  end
end

-- ── Physics: Floor Layer ───────────────────────────────────────────────────

function update_floor_physics(dt)
  local floor_coins = copy_entity(GAME_STATE.floor_coins)
  
  for _, coin in pairs(floor_coins) do
    -- Apply gravity (floor has normal gravity for landing)
    coin.vy = coin.vy + BOARD.floor_gravity * dt

    -- Apply friction (floor has more friction)
    coin.vx = coin.vx * 0.95
    coin.vy = coin.vy * 0.95

    -- Update position
    coin.x = coin.x + coin.vx * dt
    coin.y = coin.y + coin.vy * dt
    
    -- Wall collisions
    if coin.x < coin.radius then
      coin.x = coin.radius
      coin.vx = -coin.vx * 0.5
    elseif coin.x > BOARD.floor_width - coin.radius then
      coin.x = BOARD.floor_width - coin.radius
      coin.vx = -coin.vx * 0.5
    end
    
    if coin.y < coin.radius then
      coin.y = coin.radius
      coin.vy = -coin.vy * 0.5
    elseif coin.y > BOARD.floor_height - coin.radius then
      -- v0.3: Drop into vat (collection tray at front edge)
      -- Score event
      local val = math.floor(coin.value * GAME_STATE.score_rate)
      GAME_STATE.score = GAME_STATE.score + val
      GAME_STATE.combo_count = GAME_STATE.combo_count + 1
      GAME_STATE.combo_timer = 2.0
      if GAME_STATE.combo_count > 10 then
        GAME_STATE.score_rate = 1.0 + (GAME_STATE.combo_count / 20)
      end

      -- Token event (base 1 token, modified by slime type)
      local token_yield = 1
      if coin.type_id == 'rare' then
        token_yield = 8
      elseif coin.type_id == 'dense' then
        token_yield = 5
      elseif coin.type_id == 'sticky' then
        token_yield = 4
      elseif coin.type_id == 'light' then
        token_yield = 3
      elseif coin.type_id == 'heavy' then
        token_yield = 2
      end
      GAME_STATE.tokens = GAME_STATE.tokens + token_yield

      -- Add to vat for visual fill
      table.insert(GAME_STATE.vat_coins, {
        id = coin.id,
        type_id = coin.type_id,
        x = coin.x,
        y = coin.y,
        value = coin.value,
      })

      -- Mark for removal from floor
      coin._collected = true
    end
    
    -- Coin-to-coin collision
    for _, other in pairs(floor_coins) do
      if other.id ~= coin.id then
        local d = distance(coin.x, coin.y, other.x, other.y)
        local min_dist = coin.radius + other.radius
        if d < min_dist and d > 0 then
          -- Position correction (separate overlapping coins)
          local overlap = min_dist - d
          local dx = (coin.x - other.x) / d
          local dy = (coin.y - other.y) / d

          -- Move coins apart proportional to inverse mass
          local total_mass = coin.mass + other.mass
          local coin_ratio = other.mass / total_mass
          local other_ratio = coin.mass / total_mass

          coin.x = coin.x + dx * overlap * coin_ratio
          coin.y = coin.y + dy * overlap * coin_ratio
          other.x = other.x - dx * overlap * other_ratio
          other.y = other.y - dy * overlap * other_ratio

          -- Elastic collision response
          local rel_vx = coin.vx - other.vx
          local rel_vy = coin.vy - other.vy
          local rel_v_dot_n = rel_vx * dx + rel_vy * dy

          if rel_v_dot_n < 0 then
            local impulse = 2 * rel_v_dot_n / total_mass
            local damping = 0.3
            coin.vx = coin.vx - impulse * other.mass * dx * damping
            coin.vy = coin.vy - impulse * other.mass * dy * damping
            other.vx = other.vx + impulse * coin.mass * dx * damping
            other.vy = other.vy + impulse * coin.mass * dy * damping

            -- Trigger chip synergies on contact
            trigger_chip_synergy(coin, other)

            -- v0.3: Check pairwise synergies
            check_pairwise_synergy(coin, other)
          end
        end
      end
    end
  end

  -- Write back: remove collected coins
  GAME_STATE.floor_coins = {}
  for _, coin in pairs(floor_coins) do
    if not coin._collected then
      table.insert(GAME_STATE.floor_coins, coin)
    end
  end
end

function trigger_chip_synergy(coin1, coin2)
  -- Check for owned chip cards and trigger effects
  local owned = copy_entity(GAME_STATE.owned_chips)
  
  for _, card_id in pairs(owned) do
    if card_id == 'zombie_slime' and coin1.type_id == 'basic' then
      -- Convert adjacent to zombie (basic)
      coin2.type_id = 'basic'  -- Simplified: just mark as affected
      record_synergy_fire(card_id, coin1, coin2)
    elseif card_id == 'crystal_burst' and coin1.type_id == 'rare' then
      -- Multiply adjacent value
      coin2.value = coin2.value * 2
      record_synergy_fire(card_id, coin1, coin2)
    elseif card_id == 'bubble_chain' and coin1.type_id == 'light' then
      -- Check for chain
      local chain_count = count_adjacent_type(coin2, 'light')
      if chain_count >= 5 then
        -- Pop chain for bonus
        GAME_STATE.score = GAME_STATE.score + chain_count * 10
        record_synergy_fire(card_id, coin1, coin2)
      end
    end
  end
end

-- v0.3: Check pairwise synergies between two slime types
function check_pairwise_synergy(coin1, coin2)
  local active = GAME_STATE.active_synergies

  for _, synergy in pairs(active) do
    -- Check if this pair matches the synergy (order-independent)
    local match = false
    if (coin1.type_id == synergy.type_a and coin2.type_id == synergy.type_b) or
       (coin1.type_id == synergy.type_b and coin2.type_id == synergy.type_a) then
      match = true
    end

    if match then
      -- Trigger the synergy effect
      trigger_synergy_effect(synergy.effect_id, coin1, coin2)
    end
  end
end

-- v0.3: Trigger specific synergy effects
function trigger_synergy_effect(effect_id, coin1, coin2)
  if effect_id == 'convert_basic_to_zombie' then
    -- Zombie + Basic: convert Basic to Zombie
    if coin1.type_id == 'basic' then
      coin1.type_id = 'zombie'
      record_synergy_fire(effect_id, coin1, coin2)
    elseif coin2.type_id == 'basic' then
      coin2.type_id = 'zombie'
      record_synergy_fire(effect_id, coin1, coin2)
    end
  elseif effect_id == 'double_crystal_tokens' then
    -- Mirror + Crystal: double token yield for both
    GAME_STATE.tokens = GAME_STATE.tokens + 2
    record_synergy_fire(effect_id, coin1, coin2)
  elseif effect_id == 'clear_area' then
    -- Void + Iron: clear 5-radius area
    local floor_coins = copy_entity(GAME_STATE.floor_coins)
    for _, other in pairs(floor_coins) do
      if other.id ~= coin1.id and other.id ~= coin2.id then
        local d = distance(coin1.x, coin1.y, other.x, other.y)
        if d < 5 then
          other._collected = true
        end
      end
    end
    record_synergy_fire(effect_id, coin1, coin2)
  elseif effect_id == 'launch_to_shelf' then
    -- Spark + Bubble: launch both back to shelf
    coin1.y = 50
    coin1.vy = -200
    coin2.y = 50
    coin2.vy = -200
    record_synergy_fire(effect_id, coin1, coin2)
  end
end

function count_adjacent_type(coin, type_id)
  local count = 0
  local floor_coins = copy_entity(GAME_STATE.floor_coins)
  
  for _, other in pairs(floor_coins) do
    if other.id ~= coin.id and other.type_id == type_id then
      local d = distance(coin.x, coin.y, other.x, other.y)
      if d < coin.radius + other.radius + 10 then
        count = count + 1
      end
    end
  end
  
  return count
end

-- ── Scoring ───────────────────────────────────────────────────────────────

function update_scoring(dt)
  local current_time = GAME_STATE._time or 0
  GAME_STATE._time = current_time + dt

  -- Decay combo timer and reset combo when expired
  if GAME_STATE.combo_timer > 0 then
    GAME_STATE.combo_timer = GAME_STATE.combo_timer - dt
    if GAME_STATE.combo_timer <= 0 then
      GAME_STATE.combo_count = 0
      GAME_STATE.score_rate = 1.0
    end
  end
end

-- ── Main Game Loop ─────────────────────────────────────────────────────────

function tick_game(dt, input)
  input = input or {}

  if GAME_STATE.phase ~= 'playing' then
    return {phase = GAME_STATE.phase}
  end

  -- Handle fire input — one coin per keypress (fire resets each tick in TS)
  if input.fire then
    local coin_type = input.pocket_coin_type or 'basic'
    local side = input.side or 'right'
    fire_coin(coin_type, side)
  end

  -- Update physics
  update_shelf_physics(dt)
  update_floor_physics(dt)

  -- Update scoring
  update_scoring(dt)

  -- Check round end
  if GAME_STATE.hand_in <= 0 and #GAME_STATE.shelf_coins == 0 then
    return end_round()
  end

  -- Return render state
  return {
    phase = GAME_STATE.phase,
    round = GAME_STATE.round,
    score = GAME_STATE.score,
    target_score = GAME_STATE.target_score,
    score_rate = GAME_STATE.score_rate,
    hand_in = GAME_STATE.hand_in,
    pusher_phase = GAME_STATE.pusher_phase,
    shelf_coins = copy_entity(GAME_STATE.shelf_coins),
    floor_coins = copy_entity(GAME_STATE.floor_coins),
    obstacles = copy_entity(GAME_STATE.obstacles),
    combo_count = GAME_STATE.combo_count,
    -- v0.3 fields
    shot_queue = copy_entity(GAME_STATE.shot_queue),
    tokens = GAME_STATE.tokens,
    vat_coins = copy_entity(GAME_STATE.vat_coins),
    exchanges_used = GAME_STATE.exchanges_used,
  }
end

-- ── Query Functions ───────────────────────────────────────────────────────

function get_state_summary()
  return {
    phase = GAME_STATE.phase,
    round = GAME_STATE.round,
    total_rounds = GAME_STATE.total_rounds,
    score = GAME_STATE.score,
    target_score = GAME_STATE.target_score,
    score_rate = GAME_STATE.score_rate,
    hand_in = GAME_STATE.hand_in,
    shelf_coin_count = #copy_entity(GAME_STATE.shelf_coins),
    floor_coin_count = #copy_entity(GAME_STATE.floor_coins),
    owned_chips = copy_entity(GAME_STATE.owned_chips),
    combo_count = GAME_STATE.combo_count,
  }
end
