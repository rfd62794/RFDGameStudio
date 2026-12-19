-- Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
-- framework/rng.lua: seeded generator, bit-identical to the TypeScript
-- mulberry32 in ts/src/engine/shared/seededRandom.ts (RNG Option 2).
--
-- The same seed gives the same sequence here (native Lua 5.3/5.4, fengari)
-- and in TypeScript. String seeds hash with FNV-1a 32-bit, the twin of
-- fnv1aHash in ts/src/engine/paperDoll/techniqueUtils.ts.
--
-- Portability: every value is a float holding an unsigned 32-bit integer,
-- every intermediate stays below 2^53, and the bitwise steps run on 4-bit
-- lookup tables. No Lua bitwise operators and no integer arithmetic are
-- used, so fengari's 32-bit integers and Lua 5.4's 64-bit integers never
-- come into play. State is the plain table {s = n}: it can live inside saves.
-- Parity gate: tests/test_rng_parity.py replays the TypeScript golden vectors
-- in tests/fixtures/rng_parity_golden.json on every Lua backend.
Framework = Framework or {}

local M = {}

local TWO32 = 4294967296.0
local GOLDEN = 1831565813.0 -- 0x6D2B79F5
local FNV_OFFSET = 2166136261.0 -- 0x811C9DC5
local FNV_PRIME = 16777619.0 -- 0x01000193

-- Float floor that never returns Lua's integer subtype.
local function ffloor(v)
    return v - v % 1.0
end

-- 4-bit XOR and OR tables, indexed [a * 16 + b].
local XOR4, OR4 = {}, {}
for a = 0, 15 do
    for b = 0, 15 do
        local x, o, bit = 0, 0, 1
        local aa, bb = a, b
        for _ = 1, 4 do
            local abit, bbit = aa % 2, bb % 2
            if abit ~= bbit then x = x + bit end
            if abit == 1 or bbit == 1 then o = o + bit end
            aa, bb, bit = (aa - abit) / 2, (bb - bbit) / 2, bit * 2
        end
        XOR4[a * 16 + b] = x + 0.0
        OR4[a * 16 + b] = o + 0.0
    end
end

local function bitop32(tbl, a, b)
    local r, m = 0.0, 1.0
    for _ = 1, 8 do
        local na, nb = a % 16.0, b % 16.0
        r = r + tbl[na * 16 + nb] * m
        a, b, m = (a - na) / 16.0, (b - nb) / 16.0, m * 16.0
    end
    return r
end

local function xor32(a, b) return bitop32(XOR4, a, b) end
local function or32(a, b) return bitop32(OR4, a, b) end
local function shr32(a, n) return ffloor(a / 2.0 ^ n) end

-- Math.imul(a, b) >>> 0 for unsigned 32-bit a and b.
local function imul32(a, b)
    local ah, al = ffloor(a / 65536.0), a % 65536.0
    local bh, bl = ffloor(b / 65536.0), b % 65536.0
    local mid = (ah * bl + al * bh) % 65536.0
    return (al * bl + mid * 65536.0) % TWO32
end

-- JavaScript ToUint32 (what mulberry32's seed >>> 0 does).
local function to_uint32(n)
    n = n + 0.0
    if n ~= n or n == math.huge or n == -math.huge then return 0.0 end
    if n < 0 then n = -ffloor(-n) else n = ffloor(n) end
    return (n % TWO32) + 0.0
end

-- UTF-8 string to UTF-16 code units (what String.charCodeAt sees).
-- Malformed bytes become U+FFFD, one per byte.
local function utf16_units(s)
    local units, i, len = {}, 1, #s
    while i <= len do
        local c = string.byte(s, i)
        local cp, need = nil, 0
        if c < 0x80 then cp, need = c, 0
        elseif c >= 0xC2 and c < 0xE0 then cp, need = c - 0xC0, 1
        elseif c >= 0xE0 and c < 0xF0 then cp, need = c - 0xE0, 2
        elseif c >= 0xF0 and c < 0xF5 then cp, need = c - 0xF0, 3
        end
        local ok = cp ~= nil and i + need <= len
        if ok then
            for k = 1, need do
                local cc = string.byte(s, i + k)
                if cc < 0x80 or cc > 0xBF then ok = false break end
                cp = cp * 64 + (cc - 0x80)
            end
        end
        if ok and ((need == 2 and (cp < 0x800 or (cp >= 0xD800 and cp <= 0xDFFF)))
            or (need == 3 and (cp < 0x10000 or cp > 0x10FFFF))) then
            ok = false
        end
        if not ok then
            units[#units + 1] = 0xFFFD
            i = i + 1
        else
            if cp >= 0x10000 then
                local v = cp - 0x10000
                units[#units + 1] = 0xD800 + math.floor(v / 1024)
                units[#units + 1] = 0xDC00 + v % 1024
            else
                units[#units + 1] = cp
            end
            i = i + need + 1
        end
    end
    return units
end

-- FNV-1a 32-bit, the twin of fnv1aHash in techniqueUtils.ts.
function M.fnv1a(s)
    local h = FNV_OFFSET
    for _, u in ipairs(utf16_units(s)) do
        h = imul32(xor32(h, u + 0.0), FNV_PRIME)
    end
    return h
end

-- The twin of hashStringToSeed in seededRandom.ts (h * 31 + code).
function M.hash_string(s)
    local h = 0.0
    for _, u in ipairs(utf16_units(s)) do
        h = (h * 31.0 + u) % TWO32
    end
    return h
end

-- Number seeds follow mulberry32(seed) exactly (seed >>> 0); string seeds
-- hash with FNV-1a first; anything else seeds like JavaScript undefined (0).
function M.new(seed)
    if type(seed) == "string" then
        return { s = M.fnv1a(seed) }
    elseif type(seed) == "number" then
        return { s = to_uint32(seed) }
    end
    return { s = 0.0 }
end

-- Unsigned 32-bit draw: one mulberry32 step.
function M.next_u32(r)
    local a = (r.s + GOLDEN) % TWO32
    r.s = a
    local t = imul32(xor32(a, shr32(a, 15)), or32(a, 1.0))
    t = xor32(t, (t + imul32(xor32(t, shr32(t, 7)), or32(t, 61.0))) % TWO32)
    return xor32(t, shr32(t, 14))
end

-- Float in [0, 1), equal to the TypeScript mulberry32 output.
function M.next(r)
    return M.next_u32(r) / TWO32
end

-- Integer in [lo, hi], both ends included: lo + floor(next * (hi - lo + 1)).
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
