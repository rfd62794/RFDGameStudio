// Runs framework Lua sources on fengari (Lua 5.3 in JavaScript) and prints the harness result.
// Input on stdin: {"sources": [{"name", "text"}], "request": "<json text>"}.
// Output on stdout: {"ok": true, "result": "<json text>"} or {"ok": false, "error": "..."},
// each with "cpu_seconds": this node process's own CPU time (all threads, user + system),
// so studio.dev can budget the work a cycle does rather than wall time on a busy machine.
// The path to the fengari package comes from FENGARI_PATH.
const fengari = require(process.env.FENGARI_PATH);
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  const job = JSON.parse(input);
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const cpuSeconds = () => {
    const { user, system } = process.cpuUsage();
    return (user + system) / 1e6;
  };
  const fail = (msg) => {
    process.stdout.write(JSON.stringify({ ok: false, error: msg, cpu_seconds: cpuSeconds() }));
    process.exit(0);
  };
  const top = () => to_jsstring(lua.lua_tostring(L, -1));
  for (const src of job.sources) {
    const bytes = to_luastring(src.text);
    const chunk = to_luastring("@" + src.name);
    if (lauxlib.luaL_loadbuffer(L, bytes, bytes.length, chunk) !== lua.LUA_OK) fail(top());
    if (lua.lua_pcall(L, 0, 0, 0) !== lua.LUA_OK) fail(top());
  }
  lua.lua_pushstring(L, to_luastring(job.request));
  lua.lua_setglobal(L, to_luastring("__REQUEST"));
  const call = to_luastring("return Framework.harness.run(__REQUEST)");
  if (lauxlib.luaL_loadstring(L, call) !== lua.LUA_OK) fail(top());
  if (lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) fail(top());
  process.stdout.write(JSON.stringify({ ok: true, result: top(), cpu_seconds: cpuSeconds() }));
});
