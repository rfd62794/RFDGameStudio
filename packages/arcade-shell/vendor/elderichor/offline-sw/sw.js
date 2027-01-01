// Offline shell service worker for framework games. A copy of agents/pwa/sw.js (the original is left untouched) with two changes:
//   1. the route words (game words in the original) are DATA: the game's offline.json lists them (never, shell, immutable, cacheName);
//   2. install precaches every file of the game's manifest.json whose level is <= precacheLevel, so the page starts with no network.
// Kept from the original: the three route classes and their rules ("never" is not even intercepted for the cache, a request with an
// Authorization header is never stored, only ?v= queries are cached as immutable), network-first for the shell with the cache as the
// offline fallback, cache-first for versioned files, skipWaiting/claim, and pruning of old cache names. Dropped: the page-specific
// prefetch update message (it names a game page).
//   immutable  GET /x.js?v=...  CACHE-FIRST (a new version is a new URL).
//   shell      paths matching cfg.shell: NETWORK-FIRST, the cache is only the offline fallback.
//   never      cfg.never words (and sw.js, offline.json is a shell file), any request with Authorization, any query other than ?v=.
// A service worker needs a secure origin: http://127.0.0.1 and http://localhost count as secure, a plain http LAN address does not
// (so the offline start works on the computer itself, not on a second device over --lan).
var CFG = null, NEVER = null, SHELL = null, IMMUTABLE = null, SHELL_CACHE = "", STATIC_CACHE = "";
var CFG_URL = "/offline.json";

function configure(cfg) {
  CFG = cfg;
  NEVER = new RegExp("^\\/(sw\\.js|" + cfg.never.join("|") + ")(\\/|$)");
  SHELL = new RegExp("^(" + cfg.shell.join("|") + ")$");
  IMMUTABLE = cfg.immutable && cfg.immutable.length ? new RegExp("^(" + cfg.immutable.join("|") + ")$") : /^$/;
  SHELL_CACHE = cfg.cacheName + "-shell"; STATIC_CACHE = cfg.cacheName + "-static";
}
/** "never" | "immutable" | "shell" for a same-origin GET (pure: the tests call it). */
function route(pathname, search, hasAuth) {
  if (NEVER.test(pathname) || hasAuth) return "never";
  if (search) return /^\?v=[\w.-]+$/.test(search) && IMMUTABLE.test(pathname) ? "immutable" : "never";
  return SHELL.test(pathname) ? "shell" : "never";
}
self.frameworkConfigure = configure;
self.frameworkRoute = route;

function storable(res) { return res.ok && !res.headers.has("set-cookie") && !/no-store|private/i.test(res.headers.get("cache-control") || ""); }
// the config comes from the network at install, and from the cache after (a restarted worker with no network still knows its rules)
function loadConfig(fresh) {
  if (CFG && !fresh) return Promise.resolve(CFG);
  var fromNet = fetch(CFG_URL, { cache: "no-store", credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error("offline.json " + r.status); var cp = r.clone(); return r.json().then(function (j) { configure(j); return caches.open(j.cacheName + "-shell").then(function (c) { return c.put(CFG_URL, cp); }).then(function () { return j; }); }); });
  if (fresh) return fromNet;
  return fromNet.catch(function () { return caches.match(CFG_URL).then(function (hit) { if (!hit) throw new Error("no config"); return hit.json().then(function (j) { configure(j); return j; }); }); });
}
function precache() {
  return fetch(CFG.manifest, { cache: "no-store", credentials: "same-origin" }).then(function (r) {
    if (!r.ok) throw new Error("manifest " + r.status);
    var cp = r.clone();
    return r.json().then(function (m) {
      var urls = m.files.filter(function (f) { return f.url && f.level <= CFG.precacheLevel; }).map(function (f) { return f.url; });
      urls.push(CFG.manifest);
      return caches.open(SHELL_CACHE).then(function (c) {
        return Promise.all(urls.map(function (u) { return fetch(u, { cache: "no-store", credentials: "same-origin" }).then(function (res) { if (!res.ok) throw new Error(u + " " + res.status); return c.put(u, res); }); }));
      });
    });
  });
}
self.addEventListener("install", function (e) { e.waitUntil(loadConfig(true).then(precache).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) {
  e.waitUntil(loadConfig(false).then(function (cfg) {
    return caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k.indexOf(cfg.cacheName.replace(/-v\d+$/, "-v")) === 0 && k !== SHELL_CACHE && k !== STATIC_CACHE; }).map(function (k) { return caches.delete(k); }));
    });
  }).then(function () { return self.clients.claim(); }));
});
function handle(r, u) {
  var kind = route(u.pathname, u.search, r.headers.has("authorization"));
  if (kind === "never") return fetch(r);
  if (kind === "immutable") {
    return caches.open(STATIC_CACHE).then(function (c) {
      return c.match(r).then(function (hit) {
        if (hit) return hit;
        return fetch(r).then(function (res) {
          if (storable(res)) {
            var copy = res.clone();
            c.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { var o = new URL(k.url); return o.pathname === u.pathname && o.search !== u.search; }).map(function (k) { return c.delete(k); })); }).then(function () { return c.put(r, copy); });
          }
          return res;
        });
      });
    });
  }
  return fetch(r).then(function (res) {
    if (storable(res)) { var copy = res.clone(); caches.open(SHELL_CACHE).then(function (c) { return c.put(r, copy); }); }
    return res;
  }).catch(function () { return caches.open(SHELL_CACHE).then(function (c) { return c.match(r, { ignoreSearch: false }); }).then(function (hit) { return hit || Response.error(); }); });
}
self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  if (!CFG) { e.respondWith(loadConfig(false).then(function () { return handle(r, u); }, function () { return fetch(r); })); return; }
  if (route(u.pathname, u.search, r.headers.has("authorization")) === "never") return; // not ours: untouched
  e.respondWith(handle(r, u));
});
