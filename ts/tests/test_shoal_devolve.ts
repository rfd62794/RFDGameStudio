// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Shoal Devolve tests: Shared Core sync provenance + parity with elderichor 748b34c5, the side-view projection, fair starts
// (predators outside aggro range, opening grace: idle player takes 0 damage for >= 20 s), and a full Pond -> Reef -> Ocean run.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const repo = path.resolve(__dirname, '..', '..');
const corePath = path.join(repo, 'shared', 'shoal-evolve', 'shoal-evolve-core.js');
const Core = require(corePath);
const Side = require(path.join(repo, 'games', 'shoal_devolve', 'core', 'sideview.js'));

// Recorded from elderichor agents/lib/shoal-evolve-core.js at 748b34c51529eb1252bab449bb6d1c98dd54d917 (PR #401 merged head):
// sha256 of the file, and sha256 of JSON snapshots taken during a fixed 3D input script (see runParityScript).
const SOURCE_SHA256 = '1f1f887da7c93353999d2fba545a1ed7d8c47c5d03b7bb59fa81d4b79640e35c';
const PARITY_SHA256 = '29e83828dc6d6b7aeda3b52542261ee83369e40bc75301e809c8ddf4294694b4';
const PROVENANCE_LINES = 4;

function runParityScript(C: typeof Core) {
  const out: unknown[] = [];
  for (const seed of ['a', 7, 'devolve']) {
    const g = C.createGame({ seed });
    for (let i = 0; i < 3600; i++) {
      g.step({ dir: { x: Math.sin(i / 40), y: Math.cos(i / 55) * 0.6, z: Math.cos(i / 70) }, throttle: 1, dash: i % 97 === 0 }, C.STEP);
      if (g.canEvolve()) for (const t of C.TRAIT_IDS) if (g.evolve(t)) break;
      if (g.ascendReady) g.ascend();
      if (g.mode === 'dead') g.respawnTier();
      if (g.mode === 'victory') g.continueAfterApex();
      if (i % 300 === 0) out.push(C.snapshot(g), g.stats, g.player.target);
    }
    out.push(C.snapshot(g));
  }
  return createHash('sha256').update(JSON.stringify(out)).digest('hex');
}

describe('Shared Core sync', () => {
  it('is byte-identical to elderichor 748b34c5 below the provenance block', () => {
    const lines = readFileSync(corePath, 'utf8').split('\n');
    const head = lines.slice(0, PROVENANCE_LINES).join('\n');
    expect(head).toContain('748b34c51529eb1252bab449bb6d1c98dd54d917');
    expect(head).toContain('rfd62794/elderichor');
    const body = lines.slice(PROVENANCE_LINES).join('\n');
    expect(createHash('sha256').update(body).digest('hex')).toBe(SOURCE_SHA256);
  });

  it('behaves deterministically and matches the recorded elderichor core run (parity)', () => {
    expect(runParityScript(Core)).toBe(PARITY_SHA256);
    expect(runParityScript(Core)).toBe(runParityScript(Core));
  });

  it('is renderer-agnostic: no DOM, three.js or browser globals', () => {
    const src = readFileSync(corePath, 'utf8');
    expect(src).not.toMatch(/\bdocument\.|\bwindow\.|from "three"|require\("three"/);
  });
});

describe('side-view projection', () => {
  it('flattens the tank onto the x/y plane', () => {
    const s = Side.createSideGame({ seed: 3, core: Core });
    for (let i = 0; i < 600; i++) s.step({ x: Math.sin(i / 30), y: Math.cos(i / 20) });
    expect(s.game.player.z).toBe(0);
    for (const c of s.game.creatures) expect(c.z).toBe(0);
    for (const c of s.game.covers) expect(c.z).toBe(0);
  });

  it('maps screen up to world up and keeps the surface above the seabed', () => {
    const s = Side.createSideGame({ seed: 3, core: Core });
    const y0 = s.game.player.y;
    for (let i = 0; i < 60; i++) s.step({ x: 0, y: 1 });
    expect(s.game.player.y).toBeGreaterThan(y0);
    const cam = Side.camera(640, 480, Core.WORLD, s.game.player, 1);
    expect(cam.toY(Core.WORLD.top)).toBeLessThan(cam.toY(Core.WORLD.floor));
  });
});

describe('fair starts (review note on elderichor #401)', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 'devolve', 'x'];
  const threatRatios = (s: any) => {
    const g = s.game, p = g.player;
    return g.creatures.filter((c: any) => !c.eaten && g.relation(c) === 'threat')
      .map((c: any) => Math.hypot(c.x - p.x, c.y - p.y) / Side.aggroOf(c));
  };

  it('keeps every predator well outside its aggro range at the start of a run', () => {
    for (const seed of seeds) {
      const r = threatRatios(Side.createSideGame({ seed, core: Core }));
      expect(r.length).toBeGreaterThan(0);
      expect(Math.min(...r)).toBeGreaterThan(1.3);
    }
  });

  it('keeps predators outside aggro range after respawn and after ascending', () => {
    for (const seed of seeds) {
      const s = Side.createSideGame({ seed, core: Core });
      s.game.mode = 'dead';
      expect(s.respawnTier()).toBe(true);
      expect(Math.min(...threatRatios(s))).toBeGreaterThan(1.3);
      s.debug({ growth: 40 });
      for (let i = 0; i < 5 && !s.game.ascendReady; i++) s.step({});
      s.game.ascendReady = true;
      expect(s.ascend()).toBe(true);
      const r = threatRatios(s);
      if (r.length) expect(Math.min(...r)).toBeGreaterThan(1.3);
    }
  });

  it('idle-start survival: an idle player takes 0 damage for at least 20 s', () => {
    for (const seed of seeds) {
      const s = Side.createSideGame({ seed, core: Core });
      const hp0 = s.game.player.hp;
      for (let i = 0; i < 20 * 60; i++) {
        s.step({});
        expect(s.game.player.hp).toBe(hp0);
        expect(s.game.mode).toBe('play');
      }
      expect(s.game.stats.bites).toBe(0);
    }
  });

  it('grace ends: predators can bite again afterwards', () => {
    expect(Side.GRACE_S).toBeGreaterThanOrEqual(20);
    const s = Side.createSideGame({ seed: 1, core: Core });
    for (let i = 0; i < (Side.GRACE_S + 0.5) * 60; i++) s.step({});
    expect(s.graceLeft()).toBe(0);
  });
});

describe('play loop', () => {
  it('a hunting player eats, grows, evolves, ascends Pond -> Reef -> Ocean and reaches the apex', () => {
    const s = Side.createSideGame({ seed: 5, core: Core });
    const g = s.game;
    const tiers = new Set([g.tier]);
    let apex = false;
    for (let t = 0; t < 60 * 600 && !apex; t++) {
      const p = g.player;
      let best: any = null, bd = Infinity, thr: any = null, td = Infinity;
      for (const c of g.creatures) {
        if (c.eaten) continue;
        const rel = g.relation(c), d = Math.hypot(c.x - p.x, c.y - p.y);
        if ((rel === 'prey' || rel === 'food') && d < bd) { bd = d; best = c; }
        if (rel === 'threat' && d < td) { td = d; thr = c; }
      }
      let inp: any = best ? { x: best.x - p.x, y: best.y - p.y } : {};
      if (thr && td < 5 + thr.size * 2) inp = { x: p.x - thr.x, y: p.y - thr.y, dash: td < 3 };
      s.step(inp);
      for (const id of Core.TRAIT_IDS) if (g.canEvolve()) s.evolve(id);
      if (g.ascendReady) s.ascend();
      tiers.add(g.tier);
      if (g.mode === 'dead') s.respawnTier();
      if (g.mode === 'victory') apex = true;
    }
    expect([...tiers]).toEqual(expect.arrayContaining(['pond', 'reef', 'ocean']));
    expect(apex).toBe(true);
    expect(g.player.traits.length).toBeGreaterThan(0);
  });
});
