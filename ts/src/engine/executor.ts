import * as fengariNs from 'fengari-web';
import { LuaError } from './types';
// RNG Option 2: every VM loads the Lua twin of mulberry32 first; game Lua never calls math.random.
import rngLua from '../../../engine/framework/rng.lua?raw';

const fengari = (fengariNs as unknown as { default: typeof fengariNs & { to_jsstring: (s: unknown) => string; to_luastring: (s: string) => unknown } }).default ?? fengariNs;
const lua = fengari.lua;
const lauxlib = fengari.lauxlib;
const lualib = fengari.lualib;
// fengari requires strings to be converted to/from its internal LuaString byte arrays
const _f = fengari as unknown as { to_luastring?: (s: string) => unknown; to_jsstring?: (s: unknown) => string };
const to_luastring: (s: string) => unknown = _f.to_luastring ?? ((s) => s);
const to_jsstring: (s: unknown) => string = _f.to_jsstring ?? ((s) => String(s));

function errFromStack(L: unknown): string {
  try {
    const raw = (lua as unknown as { lua_tostring: (L: unknown, idx: number) => unknown }).lua_tostring(L, -1);
    return raw != null ? to_jsstring(raw) : 'unknown error';
  } catch {
    return 'unknown error';
  }
}

type LuaState = ReturnType<typeof lauxlib.luaL_newstate>;

export class LuaExecutor {
  private L: LuaState;

  constructor(luaSource: string, seed: number = 42, engineSource: string = '') {
    this.L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(this.L);
    const rngStatus = lauxlib.luaL_dostring(this.L, to_luastring(rngLua) as string);
    if (rngStatus !== lua.LUA_OK) {
      const err = errFromStack(this.L);
      lua.lua_pop(this.L, 1);
      throw new LuaError(`Lua load error (framework/rng.lua): ${err}`);
    }
    this.seedRandom(seed);
    const combined = engineSource ? engineSource + '\n\n' + luaSource : luaSource;
    const status = lauxlib.luaL_dostring(this.L, to_luastring(combined) as string);
    if (status !== lua.LUA_OK) {
      const err = errFromStack(this.L);
      lua.lua_pop(this.L, 1);
      throw new LuaError(`Lua load error: ${err}`);
    }
  }

  call(fnName: string, ...args: unknown[]): unknown[] {
    lua.lua_getglobal(this.L, to_luastring(fnName) as string);
    if (lua.lua_type(this.L, -1) !== lua.LUA_TFUNCTION) {
      lua.lua_pop(this.L, 1);
      throw new LuaError(`Lua function not found: ${fnName}`);
    }
    for (const arg of args) {
      this.pushValue(arg);
    }
    const baseTop = lua.lua_gettop(this.L) - args.length - 1;
    const status = lua.lua_pcall(this.L, args.length, (lua as unknown as { LUA_MULTRET: number }).LUA_MULTRET, 0);
    if (status !== lua.LUA_OK) {
      const err = errFromStack(this.L);
      lua.lua_pop(this.L, 1);
      throw new LuaError(`Lua error in ${fnName}: ${err}`);
    }
    const newTop = lua.lua_gettop(this.L);
    const resultCount = newTop - baseTop;
    const results: unknown[] = [];
    for (let i = 0; i < resultCount; i++) {
      results.push(this.pullValue(baseTop + 1 + i));
    }
    lua.lua_pop(this.L, resultCount);
    return results;
  }

  private seedRandom(seed: number): void {
    lauxlib.luaL_dostring(this.L, to_luastring(`Framework.rng.seed_default(${seed})`) as string);
  }

  private pushValue(val: unknown): void {
    // fengari's C API does not grow the stack by itself: a deeply nested table argument
    // (for example the whole game data table) overflows the default 20 slots and throws
    // "Error: false" from lua_pushnumber. Reserve room before every push.
    lua.lua_checkstack(this.L, 4);
    if (val === null || val === undefined) {
      lua.lua_pushnil(this.L);
    } else if (typeof val === 'boolean') {
      lua.lua_pushboolean(this.L, val ? 1 : 0);
    } else if (typeof val === 'number') {
      lua.lua_pushnumber(this.L, val);
    } else if (typeof val === 'string') {
      lua.lua_pushstring(this.L, to_luastring(val) as string);
    } else if (Array.isArray(val)) {
      lua.lua_newtable(this.L);
      val.forEach((item, i) => {
        lua.lua_pushnumber(this.L, i + 1);
        this.pushValue(item);
        lua.lua_settable(this.L, -3);
      });
    } else if (typeof val === 'object') {
      lua.lua_newtable(this.L);
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        lua.lua_pushstring(this.L, to_luastring(k) as string);
        this.pushValue(v);
        lua.lua_settable(this.L, -3);
      }
    } else {
      throw new LuaError(`Cannot push value of type ${typeof val} to Lua`);
    }
  }

  private pullValue(idx: number): unknown {
    const t = lua.lua_type(this.L, idx);
    switch (t) {
      case lua.LUA_TNIL:
        return null;
      case lua.LUA_TBOOLEAN:
        return lua.lua_toboolean(this.L, idx) ? true : false;
      case lua.LUA_TNUMBER:
        return lua.lua_tonumber(this.L, idx);
      case lua.LUA_TSTRING: {
        const raw = (lua as unknown as { lua_tostring: (L: unknown, idx: number) => unknown }).lua_tostring(this.L, idx);
        return raw != null ? to_jsstring(raw) : null;
      }
      case lua.LUA_TTABLE:
        return this.pullTable(idx);
      default:
        return null;
    }
  }

  private pullTable(idx: number): unknown {
    const absIdx = idx < 0 ? lua.lua_gettop(this.L) + idx + 1 : idx;
    const result: Record<string | number, unknown> = {};
    let isArray = true;
    let maxInt = 0;

    lua.lua_pushnil(this.L);
    while (lua.lua_next(this.L, absIdx) !== 0) {
      const keyType = lua.lua_type(this.L, -2);
      let key: string | number;
      if (keyType === lua.LUA_TNUMBER) {
        key = lua.lua_tonumber(this.L, -2) as number;
        if (!Number.isInteger(key) || key < 1) isArray = false;
        else maxInt = Math.max(maxInt, key as number);
      } else {
        const rawKey = (lua as unknown as { lua_tostring: (L: unknown, idx: number) => unknown }).lua_tostring(this.L, -2);
        key = rawKey != null ? to_jsstring(rawKey) : String(Math.random());
        isArray = false;
      }
      result[key] = this.pullValue(-1);
      lua.lua_pop(this.L, 1);
    }

    if (isArray && maxInt === Object.keys(result).length) {
      const arr: unknown[] = [];
      for (let i = 1; i <= maxInt; i++) arr.push(result[i]);
      return arr;
    }
    return result;
  }
}
