// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL DEVOLVE side-view adapter over the renderer-agnostic Shoal Evolve Shared Core (shared/shoal-evolve/shoal-evolve-core.js,
// synced from elderichor da41529b). The core simulates a 3D volume (x across, y up from the seabed, z into the tank). Shoal
// Devolve is a SIDE-VIEW aquarium cross-section, so this adapter projects that volume onto the x/y plane: after creation and
// after every step and action it flattens z to 0 for the player, every creature and every cover. The rules (eating, growth,
// relations, DNA, evolutions, synergies, ascension, the morph genome) stay entirely in the shared core and are not copied.
// Input is 2D: { x: -1..1 (right), y: -1..1 (up), dash }. Pure and deterministic: no DOM, no timers.
// FAIR STARTS (review note on elderichor #401: predators spawned ~9-10 units from the player, inside the 10+ unit aggro
// range, so an idle player died in ~4.5 s; flattening z makes it worse). The adapter, not the synced core, fixes it:
//  - at the start of a run, after respawnTier() and after ascend(), every creature that is a threat to the player is moved
//    to at least max(SAFE_MIN, aggro + SAFE_MARGIN) away (aggro = 8 + size*3), keeping it inside the tank;
//  - an opening GRACE period: for GRACE_S seconds after the start of a run the player cannot be bitten (invulnerability is
//    held up and any bite is undone), so an idle player takes 0 damage for >= 20 s.
(function (root) {
  "use strict";
  var SV = {};
  var PLANE_Z = 0;

  function flatten(g) {
    var p = g.player;
    p.z = PLANE_Z; p.vz = 0;
    for (var i = 0; i < g.creatures.length; i++) g.creatures[i].z = PLANE_Z;
    for (var j = 0; j < g.covers.length; j++) g.covers[j].z = PLANE_Z;
    return g;
  }

  /** createSideGame({ seed, core }) -> side game. core defaults to the global RFDShoalEvolveCore (browser classic script). */
  var GRACE_S = 24;
  var SAFE_MIN = 16;
  var SAFE_MARGIN = 6;

  function aggroOf(c) { return 8 + c.size * 3; }

  /** Move every creature that is a threat to the player well outside its aggro range. Deterministic. */
  function separateThreats(g, core) {
    var p = g.player, W = core.WORLD;
    for (var i = 0; i < g.creatures.length; i++) {
      var c = g.creatures[i];
      if (c.eaten || g.relation(c) !== "threat") continue;
      var safe = Math.max(SAFE_MIN, aggroOf(c) + SAFE_MARGIN);
      var dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy);
      if (d >= safe) continue;
      if (d < 1e-6) { dx = (i % 2 ? 1 : -1); dy = 0; d = 1; }
      var ux = dx / d, uy = dy / d;
      var placed = false;
      var angles = [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.2, -2.2, Math.PI];
      for (var a = 0; a < angles.length && !placed; a++) {
        var ca = Math.cos(angles[a]), sa = Math.sin(angles[a]);
        var vx = ux * ca - uy * sa, vy = ux * sa + uy * ca;
        var nx = p.x + vx * safe, ny = p.y + vy * safe;
        if (Math.abs(nx) <= W.r - 1.5 && ny >= W.floor + 0.6 && ny <= W.top - 0.5) { c.x = nx; c.y = ny; placed = true; }
      }
      if (!placed) { c.x = p.x >= 0 ? Math.max(-W.r + 1.5, p.x - safe) : Math.min(W.r - 1.5, p.x + safe); }
      c.z = PLANE_Z;
      c.state = "wander"; c.wanderT = 0;
    }
    return g;
  }

  function createSideGame(opts) {
    opts = opts || {};
    var core = opts.core || root.RFDShoalEvolveCore;
    if (!core) throw new Error("Shoal Evolve Shared Core is not loaded");
    var g = core.createGame({ seed: opts.seed === undefined ? 1 : opts.seed, tier: opts.tier });
    flatten(g);
    var grace = GRACE_S;
    separateThreats(g, core);
    function guardBefore(dt) {
      if (grace > 0) g.player.invuln = Math.max(g.player.invuln, grace + dt + 0.1);
    }
    var api = {
      core: core,
      game: g,
      step: function (input, dt) {
        input = input || {};
        var x = +input.x || 0, y = +input.y || 0;
        var len = Math.hypot(x, y);
        var dir = len > 1e-6 ? { x: x, y: y, z: 0 } : { x: 0, y: 0, z: 0 };
        guardBefore(dt === undefined ? core.STEP : dt);
        var hp0 = g.player.hp, bites0 = g.stats.bites;
        g.step({ dir: dir, throttle: len > 1e-6 ? Math.min(1, Math.max(0.25, input.throttle === undefined ? len : input.throttle)) : 0, dash: !!input.dash }, dt === undefined ? core.STEP : dt);
        flatten(g);
        if (grace > 0) {
          grace = Math.max(0, grace - (dt === undefined ? core.STEP : dt));
          if (g.player.hp < hp0) g.player.hp = hp0;
          g.stats.bites = bites0;
          g.events = g.events.filter(function (e) { return e.type !== "bite" && e.type !== "dead"; });
          if (g.mode === "dead") g.mode = "play";
        }
        return g;
      },
      evolve: function (id) { var ok = g.evolve(id); flatten(g); return ok; },
      ascend: function () { var ok = g.ascend(); flatten(g); if (ok) separateThreats(g, core); return ok; },
      respawnTier: function () { var ok = g.respawnTier(); flatten(g); if (ok) separateThreats(g, core); return ok; },
      restartRun: function () { var ok = g.restartRun(); flatten(g); grace = GRACE_S; separateThreats(g, core); return ok; },
      continueAfterApex: function () { return g.continueAfterApex(); },
      debug: function (o) { g.debug(o || {}); flatten(g); },
      snapshot: function () { return core.snapshot(g); },
      flatten: function () { return flatten(g); },
      graceLeft: function () { return grace; },
      separateThreats: function () { return separateThreats(g, core); },
    };
    return api;
  }

  /** Screen mapping helpers: world (x across, y up) -> a side-view camera. */
  function camera(viewW, viewH, world, player, zoom) {
    var spanY = world.top - world.floor + 3.2; // a little sky above the surface and bed below
    var scale = (viewH / spanY) * (zoom || 1);
    var halfW = viewW / (2 * scale);
    var cx = Math.max(-world.r - 1 + halfW, Math.min(world.r + 1 - halfW, player.x));
    if (halfW * 2 >= (world.r + 1) * 2) cx = 0;
    var topWorld = world.top + 1.9;
    return {
      scale: scale,
      cx: cx,
      toX: function (x) { return (x - cx) * scale + viewW / 2; },
      toY: function (y) { return (topWorld - y) * scale; },
      surfaceY: (topWorld - world.top) * scale,
      floorY: (topWorld - world.floor) * scale,
    };
  }

  SV.createSideGame = createSideGame;
  SV.flatten = flatten;
  SV.camera = camera;
  SV.GRACE_S = GRACE_S;
  SV.SAFE_MIN = SAFE_MIN;
  SV.aggroOf = aggroOf;
  if (typeof module !== "undefined" && module.exports) module.exports = SV; else root.RFDShoalDevolveSide = SV;
})(typeof globalThis !== "undefined" ? globalThis : this);
