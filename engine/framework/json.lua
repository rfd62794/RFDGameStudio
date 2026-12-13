-- framework/json.lua: canonical JSON for saves, replays and host hand-off.
-- Pure Lua, portable subset of 5.3 and 5.4 (also runs on fengari).
-- Output is canonical: object keys sorted, integral numbers printed without
-- a fraction, so the same value gives the same text on every runtime.
Framework = Framework or {}

local M = {}

local ESC = { ['"'] = '\\"', ['\\'] = '\\\\', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }

local function esc_char(c)
    return ESC[c] or string.format("\\u%04x", string.byte(c))
end

local function enc_string(s)
    return '"' .. string.gsub(s, '[%c"\\]', esc_char) .. '"'
end

local function enc_number(v)
    if v ~= v or v == math.huge or v == -math.huge then
        error("json: cannot encode non-finite number", 0)
    end
    if v == math.floor(v) and v > -1e15 and v < 1e15 then
        return string.format("%.0f", v)
    end
    return string.format("%.14g", v)
end

local function is_array(t)
    local n = 0
    for _ in pairs(t) do n = n + 1 end
    if n == 0 then return true end
    for i = 1, n do
        if t[i] == nil then return false end
    end
    return true
end

local function enc(v, out)
    local tv = type(v)
    if tv == "nil" then
        out[#out + 1] = "null"
    elseif tv == "boolean" then
        out[#out + 1] = v and "true" or "false"
    elseif tv == "number" then
        out[#out + 1] = enc_number(v)
    elseif tv == "string" then
        out[#out + 1] = enc_string(v)
    elseif tv == "table" then
        if is_array(v) then
            out[#out + 1] = "["
            for i = 1, #v do
                if i > 1 then out[#out + 1] = "," end
                enc(v[i], out)
            end
            out[#out + 1] = "]"
        else
            local keys = {}
            for k in pairs(v) do
                if type(k) ~= "string" then
                    error("json: object keys must be strings, got " .. type(k), 0)
                end
                keys[#keys + 1] = k
            end
            table.sort(keys)
            out[#out + 1] = "{"
            for i, k in ipairs(keys) do
                if i > 1 then out[#out + 1] = "," end
                out[#out + 1] = enc_string(k)
                out[#out + 1] = ":"
                enc(v[k], out)
            end
            out[#out + 1] = "}"
        end
    else
        error("json: cannot encode " .. tv, 0)
    end
end

function M.encode(v)
    local out = {}
    enc(v, out)
    return table.concat(out)
end

local function skip(s, i)
    while true do
        local c = string.sub(s, i, i)
        if c == " " or c == "\n" or c == "\r" or c == "\t" then
            i = i + 1
        else
            return i
        end
    end
end

local function fail(s, i, msg)
    error("json: " .. msg .. " at position " .. i, 0)
end

local dec

local function dec_string(s, i)
    local out = {}
    i = i + 1
    while true do
        local c = string.sub(s, i, i)
        if c == "" then fail(s, i, "unterminated string") end
        if c == '"' then return table.concat(out), i + 1 end
        if c == "\\" then
            local n = string.sub(s, i + 1, i + 1)
            if n == "n" then out[#out + 1] = "\n"
            elseif n == "r" then out[#out + 1] = "\r"
            elseif n == "t" then out[#out + 1] = "\t"
            elseif n == "b" then out[#out + 1] = "\b"
            elseif n == "f" then out[#out + 1] = "\f"
            elseif n == "/" or n == "\\" or n == '"' then out[#out + 1] = n
            elseif n == "u" then
                local hex = string.sub(s, i + 2, i + 5)
                local code = tonumber(hex, 16)
                if not code or #hex ~= 4 then fail(s, i, "bad unicode escape") end
                if code < 128 then
                    out[#out + 1] = string.char(code)
                elseif code < 2048 then
                    out[#out + 1] = string.char(192 + math.floor(code / 64), 128 + code % 64)
                else
                    out[#out + 1] = string.char(224 + math.floor(code / 4096),
                        128 + math.floor(code / 64) % 64, 128 + code % 64)
                end
                i = i + 4
            else
                fail(s, i, "bad escape")
            end
            i = i + 2
        else
            out[#out + 1] = c
            i = i + 1
        end
    end
end

dec = function(s, i)
    i = skip(s, i)
    local c = string.sub(s, i, i)
    if c == "{" then
        local t = {}
        i = skip(s, i + 1)
        if string.sub(s, i, i) == "}" then return t, i + 1 end
        while true do
            i = skip(s, i)
            if string.sub(s, i, i) ~= '"' then fail(s, i, "expected object key") end
            local k
            k, i = dec_string(s, i)
            i = skip(s, i)
            if string.sub(s, i, i) ~= ":" then fail(s, i, "expected ':'") end
            local v
            v, i = dec(s, i + 1)
            t[k] = v
            i = skip(s, i)
            local d = string.sub(s, i, i)
            if d == "}" then return t, i + 1 end
            if d ~= "," then fail(s, i, "expected ',' or '}'") end
            i = i + 1
        end
    elseif c == "[" then
        local t = {}
        i = skip(s, i + 1)
        if string.sub(s, i, i) == "]" then return t, i + 1 end
        while true do
            local v
            v, i = dec(s, i)
            t[#t + 1] = v
            i = skip(s, i)
            local d = string.sub(s, i, i)
            if d == "]" then return t, i + 1 end
            if d ~= "," then fail(s, i, "expected ',' or ']'") end
            i = i + 1
        end
    elseif c == '"' then
        return dec_string(s, i)
    elseif string.sub(s, i, i + 3) == "true" then
        return true, i + 4
    elseif string.sub(s, i, i + 4) == "false" then
        return false, i + 5
    elseif string.sub(s, i, i + 3) == "null" then
        return nil, i + 4
    else
        local num = string.match(s, "^-?%d+%.?%d*[eE]?[+-]?%d*", i)
        if not num or num == "" then fail(s, i, "unexpected character") end
        local n = tonumber(num)
        if not n then fail(s, i, "bad number") end
        return n + 0.0, i + #num
    end
end

-- Returns value, or nil plus an error string.
function M.decode(s)
    local ok, v, i = pcall(dec, s, 1)
    if not ok then return nil, v end
    i = skip(s, i)
    if i <= #s then return nil, "json: trailing data at position " .. i end
    return v
end

-- Deep copy of plain data (tables of numbers, strings, booleans, tables).
function M.clone(v)
    if type(v) ~= "table" then return v end
    local c = {}
    for k, x in pairs(v) do c[k] = M.clone(x) end
    return c
end

Framework.json = M
