-- framework/rng.lua: seeded generator, identical on native Lua and fengari.
-- Same full-period LCG as games/shoal/state.lua. Every operand is a float and
-- every intermediate stays below 2^53, so fengari's 32-bit integers never
-- come into play. State is the plain table {s = n}: it can live inside saves.
Framework = Framework or {}

local M = {}

local MOD = 2147483648.0
local MULT_HI = 16842.0
local MULT_LO = 19173.0
local INC = 12345.0

function M.new(seed)
    local n = tonumber(seed) or 1
    n = math.floor(n) % MOD
    return { s = n + 0.0 }
end

-- Float in [0, 1).
function M.next(r)
    local s = r.s
    s = ((s * MULT_HI % MOD) * 65536.0 + s * MULT_LO + INC) % MOD
    r.s = s
    return s / MOD
end

-- Integer in [lo, hi], both ends included.
function M.int(r, lo, hi)
    return lo + math.floor(M.next(r) * (hi - lo + 1))
end

function M.chance(r, p)
    return M.next(r) < p
end

function M.pick(r, list)
    if #list == 0 then return nil end
    return list[M.int(r, 1, #list)]
end

-- In-place Fisher-Yates over a list.
function M.shuffle(r, list)
    for i = #list, 2, -1 do
        local j = M.int(r, 1, i)
        list[i], list[j] = list[j], list[i]
    end
    return list
end

Framework.rng = M
