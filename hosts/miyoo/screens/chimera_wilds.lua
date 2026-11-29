-- Miyoo screen for Chimera Wilds: presentation only. The rules stay in
-- games/chimera_wilds/logic.lua. The game leaves random selection and the d20
-- roll to its caller, so this screen shuffles the part list and rolls.

local screen = {}

local function shuffled(list)
  local out = {}
  for i, v in ipairs(list) do out[i] = v end
  for i = #out, 2, -1 do
    local j = math.random(i)
    out[i], out[j] = out[j], out[i]
  end
  return out
end

function screen.new(data, ui)
  local title = data.game.name
  if ui.regions and ui.regions.header then
    title = ui.regions.header.bindings.title
  end
  return {
    data = data,
    title = title,
    footer = "A: confirm   START: menu",
    focus = 1,
    actions = { "Face the Wilds", "Clear record" },
    wins = 0,
    losses = 0,
    chimera = nil,
    result = nil,
    roll = nil,
    -- Presentation of the figure: the chimera's pose, and a number that changes
    -- with each new chimera so the host reveals it part by part.
    pose = "idle",
    figure = 0,
  }
end

local function encounter(s)
  local chimera, err = generate_chimera(shuffled(s.data.parts))
  if not chimera then error(err) end
  local player = s.data.baseline_player
  s.roll = math.random(20)
  s.chimera = chimera
  s.result = resolve_encounter(player.power, player.endurance, chimera, s.roll)
  if s.result.won then s.wins = s.wins + 1 else s.losses = s.losses + 1 end
  s.pose = s.result.won and "beaten" or "triumph"
  s.figure = s.figure + 1
end

function screen.handle(s, intent)
  if intent == "focus_up" then
    s.focus = (s.focus - 2) % #s.actions + 1
    s.pose = "idle"
  elseif intent == "focus_down" then
    s.focus = s.focus % #s.actions + 1
    s.pose = "idle"
  elseif intent == "confirm" then
    if s.focus == 1 then
      encounter(s)
    else
      s.wins, s.losses, s.chimera, s.result, s.roll = 0, 0, nil, nil, nil
    end
  end
end

function screen.view(s)
  local player = s.data.baseline_player
  -- Lines stay under 22 characters: the figure takes the right of the screen.
  local lines = {
    string.format("PWR %d  END %d", player.power, player.endurance),
    string.format("Record %dW %dL", s.wins, s.losses),
    "",
  }
  local figure
  if s.chimera then
    local ids = {}
    for _, slot in ipairs(s.data.part_slots) do
      local part = s.chimera.parts[slot]
      lines[#lines + 1] = part.name
      ids[#ids + 1] = part.id
    end
    figure = { parts = ids, pose = s.pose, key = s.figure }
    lines[#lines + 1] = ""
    lines[#lines + 1] = string.format("Roll %d", s.roll)
    lines[#lines + 1] = string.format("You %d", s.result.score)
    lines[#lines + 1] = string.format("Chimera %d", s.result.chimera_score)
    lines[#lines + 1] = s.result.won and "WIN" or "LOSS"
  else
    lines[#lines + 1] = "No chimera yet."
  end
  return {
    title = s.title,
    footer = s.footer,
    lines = lines,
    actions = s.actions,
    focus = s.focus,
    figure = figure,
  }
end

return screen
