-- Miyoo screen for Chimera Wilds: presentation only. The rules stay in
-- games/chimera_wilds/logic.lua. The game leaves random selection and the d20
-- roll to its caller, so this screen shuffles the part list and rolls.

local screen = {}

local function shuffled(list)
  local out = {}
  for i, v in ipairs(list) do out[i] = v end
  for i = #out, 2, -1 do
    local j = Framework.rng.default_random(i)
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
    footer = "D-pad: move  A: confirm  START: menu",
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
  s.roll = Framework.rng.default_random(20)
  s.chimera = chimera
  s.result = resolve_encounter(player.power, player.endurance, chimera, s.roll)
  if s.result.won then s.wins = s.wins + 1 else s.losses = s.losses + 1 end
  s.pose = s.result.won and "beaten" or "triumph"
  s.figure = s.figure + 1
end

-- A reload in dev mode carries these over when `version` is unchanged; change it
-- when their meaning changes.
screen.version = 1

local KEPT = { "focus", "wins", "losses", "chimera", "result", "roll", "pose", "figure" }

function screen.restore(s, old)
  for _, key in ipairs(KEPT) do s[key] = old[key] end
end

function screen.handle(s, intent)
  if intent == "focus_up" or intent == "focus_left" then
    s.focus = (s.focus - 2) % #s.actions + 1
    s.pose = "idle"
  elseif intent == "focus_down" or intent == "focus_right" then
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
  local view = {
    title = s.title,
    status = string.format("PWR %d END %d  %dW %dL",
      player.power, player.endurance, s.wins, s.losses),
    footer = s.footer,
    actions = s.actions,
    focus = s.focus,
  }
  if s.chimera then
    local ids, names = {}, {}
    for _, slot in ipairs(s.data.part_slots) do
      local part = s.chimera.parts[slot]
      ids[#ids + 1] = part.id
      names[#names + 1] = part.name
    end
    view.figure = { parts = ids, names = names, pose = s.pose, key = s.figure }
    local won = s.result.won
    view.result = {
      text = string.format("Roll %d   You %d vs %d   %s",
        s.roll, s.result.score, s.result.chimera_score, won and "WIN" or "LOSS"),
      verdict = won and "win" or "loss",
    }
  else
    view.notice = "No chimera yet."
  end
  return view
end

return screen
