-- chimera_scrapyard/dialogue.lua — the talk selector (rules only, no I/O).
-- Loaded after zones.lua in the same chunk.
--
-- Picks whole exchanges from SCRAPYARD_DIALOGUE (talks.lua, generated from
-- dialogue.yaml by scripts/scrapyard_dialogue.py) and the buried pieces of
-- SCRAPYARD_LORE, so a reply always fits what was said. Pools, most specific
-- first: story beat, situation, moment, character, theme. Every pool is a
-- shuffled bag over `heard`: a talk never repeats until the rest of its pool
-- was heard, so what was said carries in the lasting record (the screen passes
-- the record's `heard` set in), not in the run. People with no chapter (the
-- Handler, You) are guides: their words are heard in every chapter; a
-- chapter-bound person speaks only in their own.

-- Story beats and story moments share the first pool: both are said once,
-- in the file's order.
local BEAT_KINDS = { beat = true, story = true }

-- A context field given as one `when` or a list of them, as a set.
local function when_set(value)
  local set = {}
  if type(value) == "string" then
    set[value] = true
  elseif type(value) == "table" then
    for _, when in ipairs(value) do set[when] = true end
  end
  return set
end

--- A fresh selector. `opts` fields, all optional:
---   data   = the dialogue table (SCRAPYARD_DIALOGUE when absent)
---   lore   = the lore table (SCRAPYARD_LORE when absent)
---   heard  = talk id -> true; pass the lasting record's set so what was said
---            carries between runs and saves
---   seed   = bag shuffle seed
---   draws  = draws already taken (keeps the bag's order stable)
---   remarked = the turn the last mid-fight remark fell on
function dialogue_new(opts)
  opts = opts or {}
  return {
    data = opts.data or SCRAPYARD_DIALOGUE,
    lore = opts.lore or SCRAPYARD_LORE,
    heard = opts.heard or {},
    seed = opts.seed or 0,
    draws = opts.draws or 0,
    remarked = opts.remarked or -3,
  }
end

-- The id a shown name is: "Junk Queen" is junk_queen; a name the file does
-- not cover is nil, and the screen's own words stay. Given a `chapter`, a
-- person bound to another chapter is not covered there either.
function dialogue_who(sel, name, chapter)
  local people = sel and sel.data and sel.data.people
  if people == nil or name == nil then return nil end
  for id, person in pairs(people) do
    if person.name == name then
      if chapter ~= nil and person.chapter ~= nil and person.chapter ~= chapter then
        return nil
      end
      return id
    end
  end
  return nil
end

-- A person's shown name; the id itself when the file does not know them.
local function name_of(sel, id)
  local person = sel.data and sel.data.people and sel.data.people[id]
  if person and person.name then return person.name end
  return id
end

-- Whether a person is around in this context: chapter-bound people are heard
-- only in their own chapter, and `gone` marks the ones not there at all.
local function person_here(sel, who, ctx)
  local person = sel.data and sel.data.people and sel.data.people[who]
  if person == nil then return false end
  if ctx.gone and ctx.gone[who] then return false end
  if person.chapter ~= nil and ctx.chapter ~= nil and person.chapter ~= ctx.chapter then
    return false
  end
  return true
end

-- A guide is a person with no chapter: their words are heard anywhere.
local function guide(sel, who)
  local person = sel.data and sel.data.people and sel.data.people[who]
  return person ~= nil and person.chapter == nil
end

-- The bounds a talk declares beyond its pool: a chapter it belongs to, a story
-- point it comes after or before, and `once`.
local function eligible(sel, talk, ctx)
  if talk.chapter ~= nil and talk.chapter ~= ctx.chapter then return false end
  if talk.after ~= nil and (ctx.point == nil or ctx.point < talk.after) then return false end
  if talk.before ~= nil and ctx.point ~= nil and ctx.point >= talk.before then return false end
  if talk.once and sel.heard[talk.id] then return false end
  return true
end

-- The talks of `kind` whose `when` is in the set and that may be said in ctx.
-- `own` holds only the person met; otherwise a guide's words may come too.
local function pool(sel, kind, set, ctx, own)
  local found = {}
  for _, talk in ipairs(sel.data and sel.data.talks or {}) do
    local right_kind = kind == "beat" and BEAT_KINDS[talk.kind] or talk.kind == kind
    if right_kind and set[talk.when] and eligible(sel, talk, ctx) then
      local mine = ctx.who ~= nil and talk.who == ctx.who
      if (own and mine) or (not own and (mine or guide(sel, talk.who))) then
        if person_here(sel, talk.who, ctx) then found[#found + 1] = talk end
      end
    end
  end
  return found
end

-- Lore pieces that may be found by ctx, as pseudo-talks: a rare or late word
-- from the person met, or a piece of the stage (ctx.area names a place ref).
local function theme_pool(sel, ctx)
  local found = pool(sel, "theme", when_set(ctx.theme == true and "talk" or ctx.theme), ctx, false)
  for _, piece in ipairs(sel.lore and sel.lore.pieces or {}) do
    if not sel.heard[piece.id] then
      local on = piece.found_on
      local mine = (on == "rare" or on == "late") and piece.ref == ctx.who
      local here = on == "stage" and ctx.area ~= nil and piece.ref == ctx.area
      if mine or here then
        -- `false` holds the speaker's place for a piece nobody says.
        local row = { mine and piece.ref or false }
        for _, line in ipairs(piece.text or {}) do row[#row + 1] = line end
        found[#found + 1] = { id = piece.id, who = mine and piece.ref or nil,
                              kind = "theme", pages = { row } }
      end
    end
  end
  return found
end

-- A shuffled bag: nothing repeats until the whole bag was heard, then it is
-- shaken again (a `once` talk never comes back: `eligible` keeps it out).
local function draw(sel, bag)
  if #bag == 0 then return nil end
  local fresh = {}
  for _, talk in ipairs(bag) do
    if not sel.heard[talk.id] then fresh[#fresh + 1] = talk end
  end
  if #fresh == 0 then
    for _, talk in ipairs(bag) do sel.heard[talk.id] = nil end
    fresh = bag
  end
  sel.draws = sel.draws + 1
  local pick = fresh[(lcg_mix(sel.seed, sel.draws) // 256) % #fresh + 1]
  sel.heard[pick.id] = true
  return pick
end

-- A story beat says each of its talks once, in the file's order.
local function ordered(sel, bag)
  for _, talk in ipairs(bag) do
    if not sel.heard[talk.id] then
      sel.heard[talk.id] = true
      return talk
    end
  end
  return nil
end

--- The first pool with something to say wins, most specific first:
--- story beat (ctx.beat), situation (ctx.situation), moment (ctx.moment),
--- character (ctx.character), theme (ctx.theme). Each of the first three is a
--- `when` or a list of them; character and theme are flags (or `when`s). ctx
--- also takes: who (the person met's file id), chapter, area, point, gone.
--- Answers the picked talk table, or nil when every pool is empty.
function dialogue_pick(sel, ctx)
  if sel == nil or sel.data == nil then return nil end
  if ctx.beat ~= nil then
    local talk = ordered(sel, pool(sel, "beat", when_set(ctx.beat), ctx, false))
    if talk then return talk end
  end
  if ctx.situation ~= nil then
    local talk = draw(sel, pool(sel, "situation", when_set(ctx.situation), ctx, false))
    if talk then return talk end
  end
  if ctx.moment ~= nil then
    local talk = draw(sel, pool(sel, "moment", when_set(ctx.moment), ctx, true))
    if talk then return talk end
  end
  if ctx.character then
    local talk = draw(sel, pool(sel, "character",
      when_set(ctx.character == true and "talk" or ctx.character), ctx, true))
    if talk then return talk end
  end
  if ctx.theme then
    local talk = draw(sel, theme_pool(sel, ctx))
    if talk then return talk end
  end
  return nil
end

-- Remarks on something that goes on and on, each said once a fight at most.
local ONCE_A_FIGHT = { same_move = true, long_fight = true }

--- A mid-fight remark: at most one in three turns, so talk never gets in the
--- way. Remarks come from the situation (or moment) pools only; a story beat
--- never interrupts a fight. ctx.turn is the turn it fell on; ctx.spent, when
--- given, is the fight's set of remarks already made, which this adds to.
--- Answers the picked talk, or nil when the turn is too soon or nothing may be
--- said.
function dialogue_remark(sel, ctx)
  if sel == nil or sel.data == nil then return nil end
  local turn = ctx.turn or 0
  if turn - sel.remarked < 3 then return nil end
  local bag
  if ctx.situation ~= nil then
    bag = pool(sel, "situation", when_set(ctx.situation), ctx, false)
  elseif ctx.moment ~= nil then
    bag = pool(sel, "moment", when_set(ctx.moment), ctx, true)
  end
  if bag and ctx.spent then
    local open = {}
    for _, row in ipairs(bag) do
      if not (ONCE_A_FIGHT[row.when] and ctx.spent[row.id]) then
        open[#open + 1] = row
      end
    end
    bag = open
  end
  local talk = bag and draw(sel, bag) or nil
  if talk then
    sel.remarked = turn
    if ctx.spent then ctx.spent[talk.id] = true end
  end
  return talk
end

--- Where a lost thing is: the next unheard hint written about ctx.about, or
--- told by ctx.who (at least one of the two). When a hint's speaker is gone,
--- `dialogue_pages` remaps it to another voice. Answers the hint talk, or nil.
function dialogue_hint(sel, ctx)
  if sel == nil or sel.data == nil then return nil end
  if ctx.about == nil and ctx.who == nil then return nil end
  for _, talk in ipairs(sel.data.talks or {}) do
    if talk.kind == "hint" and (ctx.about == nil or talk.about == ctx.about)
      and (ctx.who == nil or talk.who == ctx.who) and not sel.heard[talk.id] then
      sel.heard[talk.id] = true
      return talk
    end
  end
  return nil
end

-- A voice still around to carry a page whose speaker is gone.
local function voice_for(sel, opts)
  if opts.voice and not (opts.gone and opts.gone[opts.voice]) then
    return opts.voice
  end
  for _, who in ipairs({ "handler", "you" }) do
    if not (opts.gone and opts.gone[who]) then return who end
  end
  return opts.voice
end

--- A talk as screen pages: a list of { who = speaker id, name = shown name,
--- lines = {..} }, in the talk's order, at most `pages` pages of `lines` lines
--- each (the data already holds those limits). `opts.gone` marks speakers not
--- around: their page is said by `opts.voice`, or by the first guide still
--- here. `opts.reply` ("ask" or "take") appends a choice's answer pages.
function dialogue_pages(sel, talk, opts)
  if sel == nil or talk == nil then return {} end
  opts = opts or {}
  local out = {}
  local function page_of(row)
    local speaker = row[1] or nil
    if speaker ~= nil and opts.gone and opts.gone[speaker] then
      speaker = voice_for(sel, opts)
    end
    local lines = {}
    for i = 2, #row do lines[#lines + 1] = row[i] end
    out[#out + 1] = { who = speaker,
                      name = speaker and name_of(sel, speaker) or nil,
                      lines = lines }
  end
  for _, row in ipairs(talk.pages or {}) do page_of(row) end
  if opts.reply ~= nil then
    for _, reply in ipairs(talk.replies or {}) do
      if reply.pick == opts.reply then
        for _, row in ipairs(reply.pages or {}) do page_of(row) end
      end
    end
  end
  return out
end
