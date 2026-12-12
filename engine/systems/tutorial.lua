-- engine/systems/tutorial.lua
-- Shared tutorial layer: step order, locked choices, one-shot hints.
-- Pure functions in the Lua 5.3/5.4 subset. No I/O, no clock, no randomness.
-- Knows nothing about any game, screen or host.

local MODES = { say = true, choose = true }
local ALLOW_SETS = {
  menu = true, move = true, skill = true, target = true, salvage = true, equip = true,
}
local POINT_WHATS = {
  choice = true, side = true, core = true, pips = true, part = true, message = true,
}
local POINT_SIDES = { player = true, foe = true }

-- collect() is a primitive global when loaded through the engine source;
-- fall back to a local copy so this file also works standalone.
local function as_list(t)
  if type(t) ~= "table" then return {} end
  if collect ~= nil then return collect(t) end
  local out = {}
  for _, v in ipairs(t) do out[#out + 1] = v end
  return out
end

local function steps_of(t)
  if t == nil or t.script == nil then return {} end
  return as_list(t.script.steps)
end

local function hints_of(t)
  if t == nil or t.script == nil then return {} end
  return as_list(t.script.hints)
end

local function find_hint(t, id)
  for _, h in ipairs(hints_of(t)) do
    if type(h) == "table" and h.id == id then return h end
  end
  return nil
end

local function when_matches(when, signal)
  for k, v in pairs(when) do
    if signal[k] ~= v then return false end
  end
  return true
end

local function copy_state(t)
  local ns = {}
  for k, v in pairs(t) do ns[k] = v end
  ns.hint_queue = as_list(t.hint_queue)
  local fired = {}
  for k, v in pairs(t.hint_fired or {}) do fired[k] = v end
  ns.hint_fired = fired
  return ns
end

-- ============================================================
-- CHECK
-- ============================================================

function tutorial_check(script)
  local problems = {}
  local function add(msg) problems[#problems + 1] = msg end

  if type(script) ~= "table" then
    add("script is not a table")
    return problems
  end

  local steps = as_list(script.steps)
  local hints = as_list(script.hints)
  local seen = {}

  local function check_id(item, kind, pos)
    if type(item.id) ~= "string" or item.id == "" then
      add(kind .. " " .. pos .. " has no id")
      return nil
    end
    if seen[item.id] ~= nil then
      add(kind .. " " .. pos .. " duplicates id '" .. item.id .. "'")
    else
      seen[item.id] = kind
    end
    return item.id
  end

  local say_streak = 0
  for i, s in ipairs(steps) do
    if type(s) ~= "table" then
      add("step " .. i .. " is not a table")
    else
      check_id(s, "step", i)
      if not MODES[s.mode] then
        add("step '" .. tostring(s.id) .. "' has unknown mode")
      end
      if s.mode == "choose" then
        local a = s.allow
        if type(a) ~= "table" or not ALLOW_SETS[a.set]
            or type(a.id) ~= "string" or a.id == "" then
          add("step '" .. tostring(s.id) .. "' choose needs allow.set and allow.id")
        end
      end
      if s.lines ~= nil then
        local lines = as_list(s.lines)
        if #lines > 3 then
          add("step '" .. tostring(s.id) .. "' has more than 3 lines")
        end
        for j, line in ipairs(lines) do
          if type(line) ~= "string" then
            add("step '" .. tostring(s.id) .. "' line " .. j .. " is not a string")
          elseif #line > 36 then
            add("step '" .. tostring(s.id) .. "' line " .. j .. " over 36 characters")
          end
        end
      end
      if s.point ~= nil then
        if type(s.point) ~= "table" or not POINT_WHATS[s.point.what] then
          add("step '" .. tostring(s.id) .. "' has bad point.what")
        elseif s.point.side ~= nil and not POINT_SIDES[s.point.side] then
          add("step '" .. tostring(s.id) .. "' has bad point.side")
        end
      end
      if s.mode == "say" then
        say_streak = say_streak + 1
        if say_streak > 3 then
          add("step '" .. tostring(s.id) .. "': more than 3 say steps in a row")
        end
      else
        say_streak = 0
      end
    end
  end

  for i, h in ipairs(hints) do
    if type(h) ~= "table" then
      add("hint " .. i .. " is not a table")
    else
      check_id(h, "hint", i)
      if type(h.when) ~= "table" or type(h.when.type) ~= "string" or h.when.type == "" then
        add("hint '" .. tostring(h.id) .. "' has no when")
      end
    end
  end

  if #steps > 0 then
    local has_choose = false
    for i = 1, math.min(4, #steps) do
      local s = steps[i]
      if type(s) == "table" and s.mode == "choose" then has_choose = true end
    end
    if not has_choose then
      add("no choose step among the first 4 steps")
    end
  end

  return problems
end

-- ============================================================
-- STATE
-- ============================================================

function tutorial_new(script)
  local problems = tutorial_check(script)
  if #problems > 0 then
    error("tutorial_new: invalid script: " .. problems[1])
  end
  return {
    script = script,
    step = 1,
    hint_queue = {},
    hint_fired = {},
    hints_off = false,
  }
end

function tutorial_view(t)
  if t == nil then return nil end
  local steps = steps_of(t)
  if t.step <= #steps then
    local s = steps[t.step]
    if type(s) ~= "table" then return nil end
    local view = { id = s.id, mode = s.mode, lines = s.lines }
    if s.point ~= nil then view.point = s.point end
    if s.allow ~= nil then view.allow = s.allow end
    return view
  end
  local q = as_list(t.hint_queue)
  if #q > 0 and not t.hints_off then
    local hint = find_hint(t, q[1])
    if hint ~= nil then
      return { id = hint.id, mode = "hint", lines = hint.lines }
    end
  end
  return nil
end

function tutorial_permits(t, signal)
  if t == nil or signal == nil or type(signal) ~= "table" then
    return false, "locked"
  end
  local steps = steps_of(t)
  if t.step <= #steps then
    local s = steps[t.step]
    if type(s) ~= "table" then return false, "locked" end
    if s.mode == "say" then
      if signal.kind == "press" then return true end
      return false, "locked"
    end
    if s.mode == "choose" then
      local a = s.allow
      if signal.kind == "choice" and type(a) == "table"
          and signal.set == a.set and signal.id == a.id then
        return true
      end
      return false, "locked"
    end
    return false, "locked"
  end
  return true
end

function tutorial_signal(t, signal)
  if t == nil or signal == nil or type(signal) ~= "table" then
    return t, {}
  end
  local permitted = tutorial_permits(t, signal)
  if not permitted then
    return t, {}
  end

  local steps = steps_of(t)
  if t.step <= #steps then
    local ns = copy_state(t)
    ns.step = t.step + 1
    local events = {}
    if ns.step <= #steps then
      events[1] = { type = "tutorial_step", id = steps[ns.step].id }
    else
      events[1] = { type = "tutorial_done" }
    end
    return ns, events
  end

  if t.hints_off then return t, {} end

  if signal.kind == "press" then
    local q = as_list(t.hint_queue)
    if #q == 0 then return t, {} end
    local ns = copy_state(t)
    ns.hint_queue = {}
    for i = 2, #q do ns.hint_queue[#ns.hint_queue + 1] = q[i] end
    return ns, {}
  end

  if signal.kind == "event" then
    local fired_now = {}
    for _, h in ipairs(hints_of(t)) do
      if type(h) == "table" and type(h.when) == "table"
          and h.id ~= nil and t.hint_fired[h.id] ~= true
          and when_matches(h.when, signal) then
        fired_now[#fired_now + 1] = h.id
      end
    end
    if #fired_now == 0 then return t, {} end
    local ns = copy_state(t)
    local events = {}
    for i, id in ipairs(fired_now) do
      ns.hint_fired[id] = true
      ns.hint_queue[#ns.hint_queue + 1] = id
      events[i] = { type = "tutorial_hint", id = id }
    end
    return ns, events
  end

  return t, {}
end

function tutorial_skip(t)
  if t == nil then return nil end
  local ns = copy_state(t)
  ns.step = #steps_of(t) + 1
  ns.hint_queue = {}
  ns.hints_off = true
  return ns
end
