// SYNCED COPY (sister-repo shared kit, zero coupling). Provenance: rfd62794/elderichor agents/lib/shoal-evolve-core.js
// at commit 748b34c51529eb1252bab449bb6d1c98dd54d917 (the reviewed, merged head of PR #401; supersedes da41529b with the fair-start fix); elderichor PR #401, branch grok/shoal-evolve-v1.
// Byte-identical to that source below this 4-line provenance block (sha256 of the source file:
// 1f1f887da7c93353999d2fba545a1ed7d8c47c5d03b7bb59fa81d4b79640e35c). Do not edit here: change it in elderichor and re-sync.
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL EVOLVE CORE: the renderer-agnostic Shared Core of Shoal Evolve (3D, games/shoal-evolve in this repo) and the future
// reverse-port Shoal Evolve 2D / Devolve (RFDGameStudio). Pure simulation and rules: eat, survive, grow, evolve, ascend
// Pond -> Sunlit Reef -> Surreal Ocean; the parametric morph genome (continuous Jade Cocoon style body + painterly palette
// morphing from what you eat and from evolutions); stackable trait synergies. ZERO coupling: no Three.js, no DOM, no browser
// globals, no other files, seeded randomness only. Same self-contained classic-script pattern as agents/lib/pond-animals.js.
//   ShoalEvolveCore.createGame({ seed, tier }) -> game; game.step(input, dt) with input { dir: {x,y,z}, throttle, dash }
//   game.evolve(id), game.ascend(), game.respawnTier(), game.restartRun(), game.canEvolve(), game.playerSize(), game.relation(c)
//   ShoalEvolveCore.snapshot(game) -> plain JSON state for any renderer
(function (root) {
  "use strict";
  var CORE = {};
  // Shoal Evolve simulation: a deterministic, render-free 3D "eat, survive, grow, evolve" game.
  // Fixed 1/60 s steps, seeded randomness only (the shared agents/lib/logic/rng.js, passed in), no DOM and no three.js, so Node tests
  // and the browser run the very same rules. The player creature carries a parametric MORPH GENOME (Jade Cocoon style continuous
  // morphing): eating a prey type blends the palette and proportion hints toward that prey; choosing an evolution moves the genome
  // targets, and the shown genome eases toward them over ~0.8 s.
  const STEP = 1 / 60;
  const TIERS = ["pond", "reef", "ocean"];
  const TIER_NAMES = { pond: "Tier 1 \u00b7 Gentle Pond", reef: "Tier 2 \u00b7 Sunlit Reef", ocean: "Tier 3 \u00b7 Surreal Ocean" };
  const WORLD = { r: 34, floor: 0.6, top: 13.5 };

  const TRAITS = {
    swift_fins: { name: "Swift Fins", cost: 6, text: "+speed and faster dash recharge. Sleek side and tail fins.", morph: { elongation: 0.18, finSweep: 0.45, bulk: -0.06 } },
    wide_jaws: { name: "Wide Jaws", cost: 6, text: "Eat slightly larger prey, wider bite. Snapping crab-like claws and jaw plates.", morph: { jawWidth: 0.55, bulk: 0.08 } },
    spiny_shell: { name: "Spiny Shell", cost: 7, text: "+2 max hearts and lighter bites. Armoured crab-like shell plates and dorsal spines.", morph: { shellWeight: 0.6, bulk: 0.22, elongation: -0.08 } },
    bio_lure: { name: "Bioluminescent Lure", cost: 7, text: "Draws smaller prey closer and lights deep water. Glowing lantern crest.", morph: { lureGlow: 1, elongation: 0.05 } },
  };
  const TRAIT_IDS = Object.keys(TRAITS);

  // Everything-Is-Crab style stacking: traits combine into named synergies with a small joyful bonus.
  const SYNERGIES = {
    tide_runner: { name: "Tide Runner", traits: ["swift_fins", "wide_jaws"], text: "Swift Fins + Wide Jaws: snapping dash, +10% speed." },
    fortress: { name: "Fortress", traits: ["spiny_shell", "wide_jaws"], text: "Spiny Shell + Wide Jaws: crab armour, bites hurt 25% less." },
    lantern_hunter: { name: "Lantern Hunter", traits: ["bio_lure", "swift_fins"], text: "Lure + Swift Fins: prey are drawn from farther away." },
    reef_guardian: { name: "Reef Guardian", traits: ["spiny_shell", "bio_lure"], text: "Spiny Shell + Lure: +1 max heart." },
  };
  const SYNERGY_IDS = Object.keys(SYNERGIES);

  // palette: primary (back), accent (pattern), belly. hint: proportion nudges.
  const C = (primary, accent, belly) => ({ primary, accent, belly });
  const SPECIES = {
    // Tier 1 Gentle Pond (shared pond-animals.js silhouettes)
    morsel: { name: "Algae Morsel", size: 0.22, growth: 0.45, dna: 1, food: true, palette: C("#6fae4a", "#b9d96a", "#e6f2b0"), hint: {} },
    minnow: { name: "Minnow", size: 0.36, growth: 0.8, dna: 2, palette: C("#9fbf62", "#6f8f4a", "#eef3e0"), hint: { elongation: 0.06, bulk: -0.04 } },
    snail: { name: "Pond Snail", size: 0.34, growth: 0.7, dna: 2, slow: true, palette: C("#b5793a", "#e0b36a", "#a08a66"), hint: { bulk: 0.06, shellWeight: 0.05 } },
    frog: { name: "Frog", size: 0.62, growth: 1.3, dna: 3, palette: C("#4caf50", "#2e7d32", "#d9efb0"), hint: { elongation: 0.05, bulk: -0.02, finSweep: 0.06 } },
    bottom_feeder: { name: "Bottom Feeder", size: 0.8, growth: 1.6, dna: 3, palette: C("#8a6234", "#b98a4a", "#e2c48c"), hint: { bulk: 0.05, jawWidth: 0.06 } },
    turtle: { name: "Painted Turtle", size: 0.98, growth: 2.0, dna: 4, palette: C("#3f7a3a", "#c9482f", "#d8c58a"), hint: { bulk: 0.1, shellWeight: 0.12 } },
    koi: { name: "Koi", size: 1.2, growth: 2.4, dna: 5, palette: C("#f28c28", "#c8341f", "#fbf6ec"), hint: { elongation: 0.06, finSweep: 0.08 } },
    // Tier 2 Sunlit Reef
    plankton: { name: "Plankton", size: 0.26, growth: 0.5, dna: 1, food: true, palette: C("#ffd27a", "#ff9f6e", "#fff1cf"), hint: {} },
    reef_minnow: { name: "Reef Minnow", size: 0.55, growth: 0.9, dna: 2, palette: C("#3fb7c9", "#f4d35e", "#eafcff"), hint: { elongation: 0.05 } },
    clownfish: { name: "Clownfish", size: 0.8, growth: 1.4, dna: 3, palette: C("#f27a1a", "#fff4e6", "#ffd2a6"), hint: { bulk: 0.04 } },
    reef_turtle: { name: "Sea Turtle", size: 1.25, growth: 2.0, dna: 4, palette: C("#3f8f6a", "#d9b46a", "#efe2b8"), hint: { bulk: 0.1, shellWeight: 0.12 } },
    reef_shark: { name: "Reef Shark", size: 1.75, growth: 3.0, dna: 6, palette: C("#6d7f8c", "#3d4c57", "#e8eef0"), hint: { elongation: 0.08, jawWidth: 0.06 } },
    // Tier 3 Surreal Ocean
    glow_mote: { name: "Glow Mote", size: 0.3, growth: 0.55, dna: 1, food: true, palette: C("#7df9ff", "#c4b5fd", "#e8ffff"), hint: { lureGlow: 0.04 } },
    lantern_prey: { name: "Lantern Swimmer", size: 0.85, growth: 1.1, dna: 3, palette: C("#2a7f9e", "#7df9ff", "#b8a6ff"), hint: { lureGlow: 0.08, elongation: 0.04 } },
    glow_jelly: { name: "Glow Jelly", size: 1.25, growth: 1.6, dna: 4, slow: true, palette: C("#b07cff", "#ff8ad8", "#f3e8ff"), hint: { bulk: 0.08, lureGlow: 0.06 } },
    abyss_eel: { name: "Abyss Eel", size: 1.9, growth: 2.4, dna: 5, palette: C("#3b2f6b", "#5ef2d0", "#8f7fd6"), hint: { elongation: 0.12 } },
    abyss_stalker: { name: "Abyssal Stalker", size: 2.6, growth: 3.5, dna: 7, palette: C("#1d1a3a", "#ff5fa2", "#6a5acd"), hint: { jawWidth: 0.1, lureGlow: 0.06 } },
  };

  const TIER_DEF = {
    pond: {
      startSize: 0.48, ascendSize: 1.12,
      pop: { morsel: 26, minnow: 12, snail: 6, frog: 6, bottom_feeder: 3, turtle: 3, koi: 3 },
      cover: "lily", coverCount: 9,
    },
    reef: {
      startSize: 0.95, ascendSize: 1.85,
      pop: { plankton: 26, reef_minnow: 12, clownfish: 7, reef_turtle: 4, reef_shark: 3 },
      cover: "coral", coverCount: 8,
    },
    ocean: {
      startSize: 1.6, apexSize: 2.75,
      pop: { glow_mote: 26, lantern_prey: 12, glow_jelly: 6, abyss_eel: 3, abyss_stalker: 2 },
      cover: "seafan", coverCount: 8,
    },
  };

  const BASE_GENOME = () => ({
    elongation: 1, bulk: 1, finSweep: 0.1, shellWeight: 0, jawWidth: 0.1, lureGlow: 0,
    primary: hex("#4fb3a5"), accent: hex("#f2c14e"), belly: hex("#f6efd8"),
  });
  function hex(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
  const GENE_KEYS = ["elongation", "bulk", "finSweep", "shellWeight", "jawWidth", "lureGlow"];
  const PAL_KEYS = ["primary", "accent", "belly"];
  const GENE_RANGE = { elongation: [0.7, 1.6], bulk: [0.7, 1.7], finSweep: [0, 1], shellWeight: [0, 1], jawWidth: [0, 1], lureGlow: [0, 1] };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  const sizeOf = (p) => TIERS.length && (p.baseSize + p.growth * 0.05);

  // Self-contained seeded randomness (same algorithm as agents/lib/logic/rng.js), so the core needs no other file.
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function makeRng(seed) {
    var a = (typeof seed === "number" ? seed : hash(seed)) >>> 0;
    return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function createGame({ seed = 1, tier = "pond" } = {}) {
    const R = makeRng(seed);
    let nextId = 1;
    const g = {
      seed, time: 0, tick: 0, tier, mode: "play", // play | dead | victory
      player: null, creatures: [], covers: [], events: [],
      stats: { eaten: 0, bites: 0, evolutions: 0, ascensions: 0, meals: {} },
    grace: 0, // opening/respawn grace: while > 0 predators neither aggro nor bite the player
      apex: false, ascendReady: false,
    };

    function newPlayer() {
      return {
        x: 0, y: 7, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0,
        baseSize: TIER_DEF.pond.startSize, growth: 0, dna: 0, hp: 3, traits: [],
        invuln: 0, dash: 0, dashCd: 0, stamina: 100, hidden: false, biteAnim: 0, hurtAnim: 0, turn: 0,
        genome: BASE_GENOME(), target: BASE_GENOME(), morphFlash: 0,
      };
    }
    g.player = newPlayer();

    const psize = () => g.player.baseSize + g.player.growth * 0.05;
    const has = (t) => g.player.traits.includes(t);
    const eatRatio = () => (has("wide_jaws") ? 1.12 : 0.92);
    const synergies = () => SYNERGY_IDS.filter((s) => SYNERGIES[s].traits.every(has));
    const syn = (s) => synergies().includes(s);
    const maxHp = () => 3 + (has("spiny_shell") ? 2 : 0) + (syn("reef_guardian") ? 1 : 0);
    g.playerSize = psize;
    g.maxHp = maxHp;
    g.synergies = synergies;
    g.eatRatio = eatRatio;

    function rand(a, b) { return a + (b - a) * R(); }
    function place(margin = 3) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * (WORLD.r - margin);
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: rand(WORLD.floor + 0.8, WORLD.top - 0.8) };
    }

    function spawnOne(kind, near) {
      const S = SPECIES[kind], p = near || place();
      const c = { id: nextId++, kind, x: p.x, y: kind === "snail" ? WORLD.floor + 0.4 : p.y, z: p.z, yaw: R() * Math.PI * 2, pitch: 0, size: S.size, state: "wander", wanderT: 0, tx: 0, ty: 0, tz: 0, bob: R() * 6.28, respawn: 0, eaten: false };
      if (S.food) c.y = kind === "morsel" ? rand(WORLD.top - 3.5, WORLD.top - 0.4) : c.y;
      g.creatures.push(c);
      return c;
    }
    const GRACE_START = 15, GRACE_RESPAWN = 5;
  const aggroRange = (c) => 8 + c.size * 3;
  /** a predator is any creature that cannot be eaten right now and is not food (threats, and neutrals that become threats) */
  function isPredator(c) { const rel = relation(c); return rel === "threat" || rel === "neutral"; }
  /** safe horizontal radius for a predator around the player: at least its aggro range + 10 (about 22-26) */
  function safeRadius(c) { return Math.max(24, aggroRange(c) + 12); }
  /** move a predator out to its safe radius around the player (deterministic: keeps its angle, or picks one from its id) */
  function pushSafe(c) {
    const p = g.player, dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), R0 = safeRadius(c);
    if (d >= R0) return;
    const a = d > 1e-3 ? Math.atan2(dz, dx) : (c.id * 2.399963) % (Math.PI * 2);
    c.x = p.x + Math.cos(a) * R0; c.z = p.z + Math.sin(a) * R0;
    const lim = WORLD.r - 1.5;
    let rr = Math.hypot(c.x, c.z);
    if (rr > lim) {
      c.x *= lim / rr; c.z *= lim / rr;
      if (Math.hypot(c.x - p.x, c.z - p.z) < R0) { const t = a + Math.PI / 2; c.x = p.x + Math.cos(t) * R0; c.z = p.z + Math.sin(t) * R0; rr = Math.hypot(c.x, c.z); if (rr > lim) { c.x *= lim / rr; c.z *= lim / rr; } }
    }
    c.state = "patrol"; c.wanderT = 0;
  }
  function safeStart(grace) { for (const c of g.creatures) if (!c.eaten && isPredator(c)) pushSafe(c); g.grace = grace; }

  function buildTier(tier) {
      g.tier = tier; g.creatures = []; g.covers = [];
      const D = TIER_DEF[tier];
      for (const [kind, n] of Object.entries(D.pop)) for (let i = 0; i < n; i++) spawnOne(kind);
      for (let i = 0; i < D.coverCount; i++) {
        const a = (i / D.coverCount) * Math.PI * 2 + R() * 0.5, r = 9 + R() * 18;
        const surface = D.cover === "lily";
        g.covers.push({ id: i, kind: D.cover, x: Math.cos(a) * r, z: Math.sin(a) * r, y: surface ? WORLD.top : WORLD.floor, r: surface ? 2.6 + R() * 1.0 : 2.4 + R() * 0.8, rot: R() * 6.28 });
      }
      const p = g.player;
      p.x = 0; p.z = 0; p.y = 7; p.yaw = 0; p.pitch = 0; p.vx = p.vy = p.vz = 0;
      // keep the start safe: every predator starts well outside its aggro range, plus an opening grace period
      safeStart(GRACE_START);
      g.ascendReady = false;
    }

    // ---- morph genome ------------------------------------------------------------------------------------------------------
    function blendEat(kind) {
      const S = SPECIES[kind], t = g.player.target;
      const k = S.food ? 0.05 : 0.14;
      for (const key of PAL_KEYS) for (let i = 0; i < 3; i++) t[key][i] = lerp(t[key][i], hex(S.palette[key])[i], k);
      for (const [key, v] of Object.entries(S.hint || {})) t[key] = clamp(t[key] + v * 0.6, GENE_RANGE[key][0], GENE_RANGE[key][1]);
    }
    function applyTraitMorph(id) {
      const t = g.player.target;
      for (const [key, v] of Object.entries(TRAITS[id].morph)) t[key] = clamp(t[key] + v, GENE_RANGE[key][0], GENE_RANGE[key][1]);
    }
    function easeGenome(dt) {
      const p = g.player, rate = 1 - Math.exp(-dt / 0.24); // ~0.8 s to settle (95% at 0.72 s)
      for (const key of GENE_KEYS) p.genome[key] = lerp(p.genome[key], p.target[key], rate);
      for (const key of PAL_KEYS) for (let i = 0; i < 3; i++) p.genome[key][i] = lerp(p.genome[key][i], p.target[key][i], rate);
      p.morphFlash = Math.max(0, p.morphFlash - dt / 0.8);
    }

    // ---- relations ---------------------------------------------------------------------------------------------------------
    function relation(c) {
      const S = SPECIES[c.kind], ps = psize();
      if (S.food) return "food";
      if (c.size <= ps * eatRatio()) return "prey";
      if (c.size >= ps * 1.18) return "threat";
      return "neutral";
    }
    g.relation = relation;

    function inCover() {
      const p = g.player;
      for (const cv of g.covers) {
        const d = Math.hypot(cv.x - p.x, cv.z - p.z);
        if (d > cv.r) continue;
        if (cv.kind === "lily" ? p.y > WORLD.top - 3.2 : p.y < WORLD.floor + 4.2) return true;
      }
      return false;
    }

    function eat(c) {
      const S = SPECIES[c.kind], p = g.player;
      p.growth += S.growth; p.dna += S.dna; p.hp = Math.min(maxHp(), p.hp + 0.34); p.biteAnim = 0.25;
      g.stats.eaten++; g.stats.meals[c.kind] = (g.stats.meals[c.kind] || 0) + 1;
      blendEat(c.kind);
      g.events.push({ type: "eat", kind: c.kind, x: c.x, y: c.y, z: c.z });
      if (S.food) { const q = place(); c.x = q.x; c.z = q.z; c.y = c.kind === "morsel" ? rand(WORLD.top - 3.5, WORLD.top - 0.4) : q.y; }
      else { c.eaten = true; c.respawn = 5; c.state = "gone"; }
    }

    function bounds(o, m = 0.5) {
      const r = Math.hypot(o.x, o.z), lim = WORLD.r - m;
      if (r > lim) { o.x *= lim / r; o.z *= lim / r; if (o.yaw !== undefined) o.yaw = Math.atan2(-o.z, -o.x) + rand(-0.4, 0.4); }
      o.y = clamp(o.y, WORLD.floor + m * 0.6, WORLD.top - m * 0.4);
    }

    // ---- step --------------------------------------------------------------------------------------------------------------
    function step(input = {}, dt = STEP) {
      g.events = [];
      g.time += dt; g.tick++;
    if (g.mode === "play") g.grace = Math.max(0, g.grace - dt);
      const p = g.player;
      easeGenome(dt);
      if (g.mode !== "play") return g;
      p.invuln = Math.max(0, p.invuln - dt); p.biteAnim = Math.max(0, p.biteAnim - dt); p.hurtAnim = Math.max(0, p.hurtAnim - dt);
      p.dash = Math.max(0, p.dash - dt); p.dashCd = Math.max(0, p.dashCd - dt);

      // steering: input.dir is a world-space desired direction (already camera-relative from the page), input.throttle 0..1
      let throttle = 0;
      if (input.dir && (input.dir.x || input.dir.y || input.dir.z)) {
        const L = Math.hypot(input.dir.x, input.dir.y, input.dir.z) || 1;
        const dx = input.dir.x / L, dy = input.dir.y / L, dz = input.dir.z / L;
        const wantYaw = Math.atan2(dz, dx), wantPitch = Math.asin(clamp(dy, -1, 1));
        let d = wantYaw - p.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        const turnRate = 1 - Math.exp(-dt * 12);
        p.yaw += d * turnRate; p.turn = lerp(p.turn, d, 0.2);
        p.pitch = lerp(p.pitch, wantPitch, turnRate);
        throttle = clamp(input.throttle ?? Math.min(1, L), 0.25, 1);
      } else { throttle = 0; p.turn = lerp(p.turn, 0, 0.1); } // no input: hover in place (a drifting idle player would swim into distant predators)
      if (input.dash && p.dashCd <= 0 && p.stamina >= 30) { p.dash = 0.42; p.dashCd = 0.5; p.stamina -= 30; g.events.push({ type: "dash" }); }
      const regen = has("swift_fins") ? 30 : 20;
      if (p.dash <= 0) p.stamina = Math.min(100, p.stamina + regen * dt);
      const speed = (5.2 + psize() * 0.6) * (has("swift_fins") ? 1.25 : 1) * (syn("tide_runner") ? 1.1 : 1) * throttle * (p.dash > 0 ? 2.3 : 1);
      const fx = Math.cos(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = Math.sin(p.yaw) * Math.cos(p.pitch);
      const acc = 1 - Math.exp(-dt * 6);
      p.vx = lerp(p.vx, fx * speed, acc); p.vy = lerp(p.vy, fy * speed, acc); p.vz = lerp(p.vz, fz * speed, acc);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      bounds(p, psize() * 0.6);
      p.hidden = inCover();

      const ps = psize(), lure = has("bio_lure");
      for (const c of g.creatures) {
        const S = SPECIES[c.kind];
        if (c.eaten) { c.respawn -= dt; if (c.respawn <= 0) { const q = place(); c.x = q.x; c.y = q.y; c.z = q.z; c.eaten = false; c.state = "wander"; if (isPredator(c)) pushSafe(c); } continue; }
        const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, dist = Math.hypot(dx, dy, dz) || 1e-6;
        const rel = relation(c);
        let sp = S.food ? 0.15 : S.slow ? 1.1 : 2.6, dirx = 0, diry = 0, dirz = 0;
        c.bob += dt;
        if (S.food) {
          dirx = Math.sin(c.bob * 0.7) * 0.3; dirz = Math.cos(c.bob * 0.5) * 0.3; diry = Math.sin(c.bob) * 0.2;
          if (lure && dist < (syn("lantern_hunter") ? 10 : 7)) { dirx += dx / dist; diry += dy / dist; dirz += dz / dist; sp = 1.4; }
        } else if (rel === "prey" || (rel === "food")) {
          const lureR = syn("lantern_hunter") ? 16 : 12;
        const fleeR = lure && dist < lureR ? 0 : 6 + ps * 2; // the lure mesmerises smaller prey: they drift in instead of fleeing
          if (dist < fleeR && !p.hidden) { dirx = -dx / dist; diry = -dy / dist * 0.5; dirz = -dz / dist; sp = 3.0 + c.size * 0.8; c.state = "flee"; if (c.kind === "snail") sp = 1.6; }
          else { wander(c, dt); dirx = c.wx; diry = c.wy; dirz = c.wz; c.state = "wander"; if (lure && dist < lureR && !p.hidden) { dirx = dx / dist; diry = dy / dist; dirz = dz / dist; sp = 2.2; c.state = "lured"; } }
        } else if (rel === "threat") {
          const aggro = 8 + c.size * 3;
          if (g.grace > 0 && dist < safeRadius(c) + 1) { dirx = -dx / dist; diry = 0; dirz = -dz / dist; sp = 2.4; c.state = "patrol"; } // opening grace: predators keep their distance
        else if (dist < aggro && !p.hidden && g.grace <= 0) { dirx = dx / dist; diry = dy / dist; dirz = dz / dist; sp = 3.6 + c.size * 0.9; c.state = "chase"; }
          else { wander(c, dt); dirx = c.wx; diry = c.wy; dirz = c.wz; c.state = (p.hidden || g.grace > 0) && dist < aggro ? "lost" : "patrol"; }
        } else { wander(c, dt); dirx = c.wx; diry = c.wy; dirz = c.wz; c.state = "wander"; }
        const dl = Math.hypot(dirx, diry, dirz);
        if (dl > 1e-4) {
          dirx /= dl; diry /= dl; dirz /= dl;
          c.x += dirx * sp * dt; c.y += diry * sp * dt; c.z += dirz * sp * dt;
          const wy = Math.atan2(dirz, dirx); let dd = wy - c.yaw; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI;
          c.yaw += dd * Math.min(1, dt * 6); c.pitch = lerp(c.pitch, Math.asin(clamp(diry, -1, 1)), Math.min(1, dt * 6));
        }
        bounds(c, 0.6);
        // contact
        const d2 = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z);
        const bite = ps * 1.25 + c.size * 0.8 + (has("wide_jaws") ? ps * 0.35 : 0);
        const rel2 = relation(c);
        if ((rel2 === "food" || rel2 === "prey") && d2 < bite) { eat(c); continue; }
        if (rel2 === "threat" && d2 < ps * 0.7 + c.size * 0.75 && p.invuln <= 0 && !p.hidden && g.grace <= 0) {
          const dmg = (has("spiny_shell") ? 0.5 : 1) * (syn("fortress") ? 0.75 : 1);
          p.hp = Math.max(0, p.hp - dmg); p.invuln = 1.4; p.hurtAnim = 0.4; g.stats.bites++;
          const kx = (p.x - c.x) / (d2 || 1), ky = (p.y - c.y) / (d2 || 1), kz = (p.z - c.z) / (d2 || 1);
          p.vx += kx * 9; p.vy += ky * 5; p.vz += kz * 9;
          g.events.push({ type: "bite", kind: c.kind });
          if (p.hp <= 0) { g.mode = "dead"; g.events.push({ type: "dead" }); }
        }
      }
      // ascend readiness
      const D = TIER_DEF[g.tier];
      if (g.tier !== "ocean") g.ascendReady = ps >= D.ascendSize;
      else if (!g.apex && ps >= D.apexSize) { g.apex = true; g.mode = "victory"; g.events.push({ type: "apex" }); }
      return g;
    }
    function wander(c, dt) {
      c.wanderT -= dt;
      if (c.wanderT <= 0 || c.wx === undefined) {
        c.wanderT = 2 + R() * 3; const a = R() * Math.PI * 2;
        c.wx = Math.cos(a); c.wz = Math.sin(a); c.wy = (R() - 0.5) * (c.kind === "snail" ? 0 : 0.5);
        // gentle pull back toward the middle
        const r = Math.hypot(c.x, c.z); if (r > WORLD.r * 0.8) { c.wx -= c.x / r; c.wz -= c.z / r; }
      }
      if (c.kind === "snail") c.y = lerp(c.y, WORLD.floor + 0.4, 0.05);
    }

    // ---- actions -----------------------------------------------------------------------------------------------------------
    function canEvolve() { return g.mode === "play" && TRAIT_IDS.some((t) => !has(t) && g.player.dna >= TRAITS[t].cost); }
    function evolve(id) {
      if (!TRAITS[id] || has(id) || g.player.dna < TRAITS[id].cost || g.mode !== "play") return false;
      g.player.dna -= TRAITS[id].cost; g.player.traits.push(id); applyTraitMorph(id);
      g.player.morphFlash = 1; g.stats.evolutions++;
      if (id === "spiny_shell") g.player.hp = Math.min(maxHp(), g.player.hp + 2);
      g.events.push({ type: "evolve", id });
      return true;
    }
    function ascend() {
      if (!g.ascendReady || g.tier === "ocean" || g.mode !== "play") return false;
      const next = TIERS[TIERS.indexOf(g.tier) + 1];
      const p = g.player;
      p.baseSize = TIER_DEF[next].startSize; p.growth = 0; p.hp = maxHp(); p.invuln = 2;
      buildTier(next); g.stats.ascensions++;
      g.events.push({ type: "ascend", tier: next });
      return true;
    }
    function respawnTier() {
      if (g.mode !== "dead") return false;
      const p = g.player; p.hp = maxHp(); p.invuln = 3; p.x = 0; p.z = 0; p.y = 7; p.vx = p.vy = p.vz = 0; p.stamina = 100;
      safeStart(GRACE_RESPAWN);
      g.mode = "play"; return true;
    }
    function restartRun() {
      g.player = newPlayer(); g.stats = { eaten: 0, bites: 0, evolutions: 0, ascensions: 0, meals: {} }; g.apex = false; g.mode = "play";
      buildTier("pond"); return true;
    }
    function continueAfterApex() { if (g.mode === "victory") g.mode = "play"; }

    // test/debug helpers (deterministic; used by tests and screenshot capture)
    function debug(o = {}) {
      const p = g.player;
      if (o.tier && o.tier !== g.tier) { p.baseSize = TIER_DEF[o.tier].startSize; p.growth = 0; buildTier(o.tier); }
      if (o.growth !== undefined) p.growth = o.growth;
      if (o.dna !== undefined) p.dna = o.dna;
      if (o.hp !== undefined) p.hp = o.hp;
      if (o.traits) for (const t of o.traits) if (!has(t)) { p.traits.push(t); applyTraitMorph(t); }
      if (o.clearCreatures) g.creatures = [];
      if (o.grace !== undefined) g.grace = o.grace;
    }

    buildTier(TIERS.includes(tier) ? tier : "pond");
    return Object.assign(g, { step, evolve, ascend, respawnTier, restartRun, canEvolve, continueAfterApex, debug, spawnOne, inCover });
  }

  /** A plain, renderer-agnostic snapshot (JSON-safe) for any renderer: 3D uses x/y/z, a top-down 2D view uses x/z with y as depth. */
  function snapshot(g) {
    const p = g.player;
    return JSON.parse(JSON.stringify({
      tier: g.tier, mode: g.mode, time: g.time, apex: g.apex, ascendReady: g.ascendReady, canEvolve: g.canEvolve(),
      player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, size: g.playerSize(), growth: p.growth, dna: p.dna, hp: p.hp, maxHp: g.maxHp(), stamina: p.stamina, hidden: p.hidden, invuln: p.invuln, traits: p.traits, synergies: g.synergies(), genome: p.genome, target: p.target, morphFlash: p.morphFlash },
      creatures: g.creatures.filter((c) => !c.eaten).map((c) => ({ id: c.id, kind: c.kind, x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, size: c.size, state: c.state, relation: g.relation(c) })),
      covers: g.covers, stats: g.stats,
    }));
  }

  CORE.STEP = STEP;
  CORE.TIERS = TIERS;
  CORE.TIER_NAMES = TIER_NAMES;
  CORE.WORLD = WORLD;
  CORE.TRAITS = TRAITS;
  CORE.TRAIT_IDS = TRAIT_IDS;
  CORE.SYNERGIES = SYNERGIES;
  CORE.SYNERGY_IDS = SYNERGY_IDS;
  CORE.SPECIES = SPECIES;
  CORE.TIER_DEF = TIER_DEF;
  CORE.BASE_GENOME = BASE_GENOME;
  CORE.hex = hex;
  CORE.GENE_KEYS = GENE_KEYS;
  CORE.sizeOf = sizeOf;
  CORE.createGame = createGame;
  CORE.snapshot = snapshot;
  CORE.hash = hash;
  if (typeof module !== "undefined" && module.exports) module.exports = CORE; else root.RFDShoalEvolveCore = CORE;
})(typeof globalThis !== "undefined" ? globalThis : this);
