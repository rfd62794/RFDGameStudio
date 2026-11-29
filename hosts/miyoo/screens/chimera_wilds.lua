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
end

function screen.handle(s, intent)
  if intent == "focus_up" then
    s.focus = (s.focus - 2) % #s.actions + 1
  elseif intent == "focus_down" then
    s.focus = s.focus % #s.actions + 1
  elseif intent == "confirm" then
    if s.focus == 1 then
      encounter(s)
    else
      s.wins, s.losses, s.chimera, s.result, s.roll = 0, 0, nil, nil, nil
    end
  end
end

-- Plain values for the harness's state feed: what this screen is holding.
function screen.state(s)
  local out = { wins = s.wins, losses = s.losses, fought = s.result ~= nil }
  if s.result then
    out.won = s.result.won
    out.roll = s.roll
    out.score = s.result.score
    out.chimera_score = s.result.chimera_score
    out.parts = {}
    for slot, part in pairs(s.chimera.parts) do out.parts[slot] = part.id end
  end
  return out
end

function screen.view(s)
  local player = s.data.baseline_player
  local lines = {
    string.format("PWR %d  END %d  Record %dW %dL",
      player.power, player.endurance, s.wins, s.losses),
    "",
  }
  if s.chimera then
    for _, slot in ipairs(s.data.part_slots) do
      local part = s.chimera.parts[slot]
      lines[#lines + 1] = string.format("%-9s %s", slot, part.name)
    end
    lines[#lines + 1] = ""
    lines[#lines + 1] = string.format("Roll %d  You %d  Chimera %d",
      s.roll, s.result.score, s.result.chimera_score)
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
  }
end

return screen
