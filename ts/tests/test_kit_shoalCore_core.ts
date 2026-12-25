// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core crossing (C1) -- the 20 classic core tests (ElderIchor games/shoal-evolve/test/core.test.mjs), converted to Vitest with the
// same names, fixtures and a one-to-one assertion map (assert.equal -> eq, ok -> ok, deepEqual -> deq, notEqual -> neq, notDeepEqual -> ndeq).
// Only the zero-coupling test is adapted: it reads this folder's TypeScript source and checks its imports instead of `\bimport\b`.
// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as C from '../src/engine/kit/shoalCore';
import type { Creature, Game, Input } from '../src/engine/kit/shoalCore';

const { createGame, SPECIES, TRAITS, snapshot } = C;
const DT = C.STEP;

const eq = (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b);
const ok = (v: unknown, m?: string) => expect(v, m).toBeTruthy();
const deq = (a: unknown, b: unknown, m?: string) => expect(a, m).toEqual(b);
const neq = (a: unknown, b: unknown, m?: string) => expect(a, m).not.toBe(b);
const ndeq = (a: unknown, b: unknown, m?: string) => expect(a, m).not.toEqual(b);

function run(g: Game, secs: number, input: Input | ((g: Game) => Input) = {}) {
  const n = Math.round(secs / DT)
  for (let i = 0; i < n; i++) { g.step(typeof input === 'function' ? input(g) : input, DT); if (g.mode !== 'play') break }
}
type Spec = { kind: string; x: number; y?: number; z: number } & Record<string, unknown>
function only(g: Game, list: Spec[]) {
  g.grace = 0; g.creatures = []
  for (const o of list) { const c = g.spawnOne(o.kind, { x: o.x, y: o.y ?? 7, z: o.z }); Object.assign(c, o) }
}
const toward = (g: Game, c: Creature, extra = {}): Input => ({ dir: { x: c.x - g.player.x, y: c.y - g.player.y, z: c.z - g.player.z }, throttle: 1, ...extra });

describe('engine kit: shoalCore (the 20 classic core tests)', () => {
  it('starts small in Tier 1 Gentle Pond with the shared pond species and lily-pad cover', () => {
    const g = createGame({ seed: 'a' })
    eq(g.tier, 'pond'); eq(g.mode, 'play')
    ok(Math.abs(g.playerSize() - 0.48) < 1e-9)
    const kinds = new Set(g.creatures.map((c) => c.kind))
    for (const k of ['morsel', 'minnow', 'snail', 'frog', 'koi', 'turtle']) ok(kinds.has(k), k)
    ok(g.covers.length >= 6 && g.covers.every((c) => c.kind === 'lily'))
  })

  it('same seed and inputs give the same run (deterministic)', () => {
    const a = createGame({ seed: 'det' }), b = createGame({ seed: 'det' })
    for (let i = 0; i < 900; i++) { const inp = { dir: { x: Math.sin(i / 50), y: 0, z: Math.cos(i / 70) }, throttle: 1 }; a.step(inp); b.step(inp) }
    deq(snapshot(a), snapshot(b))
  })

  it('eating prey grants growth (the creature visibly scales up), DNA and a little HP', () => {
    const g = createGame({ seed: 'eat' })
    g.player.hp = 2
    only(g, [{ kind: 'minnow', x: 3, z: 0 }])
    const s0 = g.playerSize(), dna0 = g.player.dna
    const m = g.creatures[0]
    run(g, 3, () => toward(g, m))
    eq(g.stats.eaten, 1)
    ok(g.playerSize() > s0, 'grew'); eq(g.player.dna, dna0 + SPECIES.minnow.dna)
    ok(g.player.hp > 2, 'healed')
    eq(g.stats.meals.minnow, 1)
  })

  it('size rule: smaller creatures are prey, bigger ones are threats, and Wide Jaws lets you eat slightly larger prey', () => {
    const g = createGame({ seed: 'rel' })
    only(g, [{ kind: 'minnow', x: 5, z: 5 }, { kind: 'koi', x: -5, z: 5 }, { kind: 'frog', x: 5, z: -5 }])
    const [minnow, koi, frog] = g.creatures
    eq(g.relation(minnow), 'prey'); eq(g.relation(koi), 'threat')
    g.debug({ growth: 3.2 }) // size 0.64: frog 0.62 is just too big (0.62 > 0.64*0.92)
    eq(g.relation(frog), 'neutral')
    g.debug({ dna: 10 }); ok(g.evolve('wide_jaws'))
    eq(g.relation(frog), 'prey')
  })

  it('prey flee when you get close; larger predators chase within aggro range', () => {
    const g = createGame({ seed: 'ai' })
    only(g, [{ kind: 'minnow', x: 4, z: 0 }, { kind: 'koi', x: -8, z: 0 }])
    const [m, k] = g.creatures
    run(g, 0.5)
    eq(m.state, 'flee'); eq(k.state, 'chase')
    const dm0 = Math.hypot(m.x - g.player.x, m.z - g.player.z)
    run(g, 0.4)
    ok(Math.hypot(m.x - g.player.x, m.z - g.player.z) > dm0 - 0.5, 'minnow moves away or is eaten')
  })

  it('a predator bite costs HP, gives knockback and brief invulnerability', () => {
    const g = createGame({ seed: 'bite' })
    only(g, [{ kind: 'koi', x: 1.2, z: 0 }])
    run(g, 0.2)
    eq(g.stats.bites, 1); ok(g.player.hp < 3); ok(g.player.invuln > 0)
    const hp = g.player.hp
    run(g, 0.6)
    eq(g.player.hp, hp, 'no second bite during i-frames')
  })

  it('cover: hiding under a lily pad breaks predator aggro and protects from bites', () => {
    const g = createGame({ seed: 'cover' })
    const pad = g.covers[0]
    g.player.x = pad.x; g.player.z = pad.z; g.player.y = C.WORLD.top - 1
    eq(g.inCover(), true)
    only(g, [{ kind: 'koi', x: pad.x + 3, z: pad.z, y: C.WORLD.top - 1 }])
    run(g, 1.5)
    eq(g.player.hidden, true); eq(g.stats.bites, 0)
    neq(g.creatures[0].state, 'chase')
    // out in the open the same koi chases and bites
    const h = createGame({ seed: 'cover' })
    h.player.x = pad.x; h.player.z = pad.z; h.player.y = 5
    only(h, [{ kind: 'koi', x: pad.x + 3, z: pad.z, y: 5 }])
    run(h, 0.3)
    eq(h.creatures[0].state, 'chase')
  })

  it('evolutions cost DNA, attach once, and change stats', () => {
    const g = createGame({ seed: 'evo' })
    eq(g.canEvolve(), false)
    eq(g.evolve('swift_fins'), false, 'not enough DNA')
    g.debug({ dna: 40 })
    eq(g.canEvolve(), true)
    const speed = (gg: Game) => { gg.player.x = 0; gg.player.z = 0; gg.player.yaw = 0; gg.player.vx = 0; run(gg, 1.5, { dir: { x: 1, y: 0, z: 0 }, throttle: 1 }); return Math.hypot(gg.player.vx, gg.player.vz) }
    const base = speed(createGame({ seed: 's' }))
    ok(g.evolve('swift_fins')); eq(g.evolve('swift_fins'), false, 'once only')
    eq(g.player.dna, 40 - TRAITS.swift_fins.cost)
    const fast = createGame({ seed: 's' }); fast.debug({ traits: ['swift_fins'] })
    ok(speed(fast) > base * 1.15, 'swift fins faster')
    const hp0 = g.maxHp(); ok(g.evolve('spiny_shell')); eq(g.maxHp(), hp0 + 2)
    ok(g.evolve('bio_lure')); ok(g.evolve('wide_jaws'))
    deq([...g.player.traits].sort(), ['bio_lure', 'spiny_shell', 'swift_fins', 'wide_jaws'])
  })

  it('Spiny Shell reduces bite damage', () => {
    const bite = (traits: C.TraitId[]) => { const g = createGame({ seed: 'sh' }); g.debug({ traits }); g.player.hp = g.maxHp(); const before = g.player.hp; only(g, [{ kind: 'koi', x: 1.2, z: 0 }]); run(g, 0.2); return before - g.player.hp }
    ok(Math.abs(bite([]) - 1) < 1e-9); ok(Math.abs(bite(['spiny_shell']) - 0.5) < 1e-9)
  })

  it('Bioluminescent Lure draws smaller prey closer', () => {
    const trial = (traits: C.TraitId[]) => { const g = createGame({ seed: 'lure' }); g.debug({ traits }); only(g, [{ kind: 'frog', x: 9, z: 0 }]); g.debug({ growth: 20 }); run(g, 1.5); const f = g.creatures[0]; return Math.hypot(f.x - g.player.x, f.z - g.player.z) }
    ok(trial(['bio_lure']) < trial([]) - 1, 'lured prey ends closer')
  })

  it('stackable synergies (Everything Is Crab): paired traits unlock named bonuses', () => {
    const g = createGame({ seed: 'syn' })
    g.debug({ traits: ['spiny_shell'] }); deq(g.synergies(), [])
    g.debug({ traits: ['wide_jaws'] }); deq(g.synergies(), ['fortress'])
    g.debug({ traits: ['swift_fins', 'bio_lure'] }); deq(g.synergies().sort(), ['fortress', 'lantern_hunter', 'reef_guardian', 'tide_runner'])
    eq(g.maxHp(), 3 + 2 + 1)
  })

  it('dash uses stamina and stamina recharges', () => {
    const g = createGame({ seed: 'dash' })
    only(g, [])
    g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1, dash: true })
    ok(g.player.stamina <= 70.5 && g.player.dash > 0)
    run(g, 2)
    ok(g.player.stamina > 95)
  })

  it('ascension: reaching the tier size threshold unlocks Ascend; Pond -> Sunlit Reef -> Surreal Ocean; apex victory', () => {
    const g = createGame({ seed: 'asc' })
    eq(g.ascend(), false)
    g.debug({ growth: 13, traits: ['swift_fins'] })
    run(g, 0.1); eq(g.ascendReady, true)
    eq(g.ascend(), true); eq(g.tier, 'reef')
    deq(g.player.traits, ['swift_fins'], 'evolutions carry over')
    ok(g.covers.every((c) => c.kind === 'coral'))
    ok(g.creatures.some((c) => c.kind === 'reef_shark'))
    g.debug({ growth: 19 }); run(g, 0.1); eq(g.ascendReady, true)
    eq(g.ascend(), true); eq(g.tier, 'ocean')
    ok(g.covers.every((c) => c.kind === 'seafan'))
    eq(g.ascendReady, false)
    g.debug({ growth: 24 }); run(g, 0.1)
    eq(g.apex, true); eq(g.mode, 'victory')
    eq(g.stats.ascensions, 2)
  })

  it('friendly respawn: Respawn in Tier keeps tier and evolutions and restores HP; Restart Run starts fresh in the Pond', () => {
    const g = createGame({ seed: 'die' })
    g.debug({ tier: 'reef', traits: ['spiny_shell'], growth: 4 })
    g.player.hp = 0.5
    only(g, [{ kind: 'reef_shark', x: 1.5, z: 0 }])
    run(g, 0.3)
    eq(g.mode, 'dead')
    eq(g.respawnTier(), true)
    eq(g.mode, 'play'); eq(g.tier, 'reef'); deq(g.player.traits, ['spiny_shell']); eq(g.player.hp, g.maxHp())
    g.player.hp = 0.5; only(g, [{ kind: 'reef_shark', x: 1.5, z: 0 }]); g.player.invuln = 0; run(g, 0.3)
    eq(g.mode, 'dead')
    g.restartRun()
    eq(g.tier, 'pond'); eq(g.mode, 'play'); deq(g.player.traits, []); eq(g.player.dna, 0)
  })

  // ---- Jade Cocoon continuous morphing ----
  const dist3 = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  it('morph genome: eating a prey type deterministically blends palette and proportions toward that prey', () => {
    const eatOne = (kind: string, seed: string) => { const g = createGame({ seed }); g.debug({ growth: 40 }); only(g, [{ kind, x: 2.2, z: 0 }]); const c = g.creatures[0]; run(g, 2, () => toward(g, c)); run(g, 1.0); return g }
    const koi = eatOne('koi', 'm1'), koi2 = eatOne('koi', 'm1'), turtle = eatOne('turtle', 'm1'), frog = eatOne('frog', 'm1')
    eq(koi.stats.meals.koi, 1)
    deq(koi.player.target, koi2.player.target, 'deterministic')
    const base = C.BASE_GENOME()
    const koiPal = SPECIES.koi.palette, turPal = SPECIES.turtle.palette
    const toRgb = C.hex
    ok(dist3(koi.player.target.primary, toRgb(koiPal.primary)) < dist3(base.primary, toRgb(koiPal.primary)), 'koi meal shifts primary toward koi vermilion')
    ok(dist3(turtle.player.target.primary, toRgb(turPal.primary)) < dist3(base.primary, toRgb(turPal.primary)), 'turtle meal shifts toward jade')
    ok(turtle.player.target.shellWeight > base.shellWeight && turtle.player.target.bulk > base.bulk, 'turtle shifts shell bulk')
    ok(frog.player.target.elongation > base.elongation, 'frog shifts sleekness')
    ndeq(koi.player.target.accent, turtle.player.target.accent)
    // lantern prey in the ocean shifts toward bioluminescent glow
    const o = createGame({ seed: 'm2' }); o.debug({ tier: 'ocean', growth: 40 }); only(o, [{ kind: 'lantern_prey', x: 3.5, z: 0 }]); const l = o.creatures[0]; run(o, 2, () => toward(o, l))
    eq(o.stats.meals.lantern_prey, 1); ok(o.player.target.lureGlow > 0)
  })

  it('morph genome: an evolution moves the targets at once, and the shown genome interpolates smoothly over ~0.8 s', () => {
    const g = createGame({ seed: 'morph' }); only(g, [])
    g.debug({ dna: 10 })
    const before = g.player.genome.finSweep
    ok(g.evolve('swift_fins'))
    ok(Math.abs(g.player.target.finSweep - (before + 0.45)) < 1e-9, 'target jumps')
    ok(Math.abs(g.player.genome.finSweep - before) < 1e-9, 'shown genome has not jumped yet')
    run(g, 0.4)
    const mid = g.player.genome.finSweep
    ok(mid > before + 0.1 && mid < g.player.target.finSweep - 0.02, 'mid-transition is in between: ' + mid)
    run(g, 0.6)
    ok(Math.abs(g.player.genome.finSweep - g.player.target.finSweep) < 0.02, 'settled after ~0.8-1 s')
    g.debug({ dna: 10 }); g.evolve('spiny_shell')
    ok(g.player.target.shellWeight >= 0.6 && g.player.target.bulk > 1.1)
    g.debug({ dna: 10 }); g.evolve('wide_jaws'); ok(g.player.target.jawWidth >= 0.6)
    g.debug({ dna: 10 }); g.evolve('bio_lure'); eq(g.player.target.lureGlow, 1)
  })

  it('the Shared Core is renderer-agnostic: no Three.js, DOM or browser globals', () => {
    const dir = resolve(__dirname, '..', 'src', 'engine', 'kit', 'shoalCore')
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'))
    ok(files.length >= 7, 'the kit folder was read: ' + files.join(','))
    const srcs = files.map((f) => readFileSync(resolve(dir, f), 'utf8'))
    for (const src of srcs) ok(/Copyright \(c\) 2026 Robert Floyd Dugger \(RFD IT Services\)/.test(src.split('\n')[0]))
    const code = srcs.join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '') // TypeScript adds block comments to strip
    for (const bad of [/\bthree\b/i, /\bdocument\b/, /\bwindow\b/, /\bnavigator\b/, /requestAnimationFrame/, /localStorage/, /Math\.random/, /Date\.now/, /\brequire\(/]) expect(code, String(bad)).not.toMatch(bad)
    // the TypeScript form of "no import": only this folder and shared/seededRandom, never the shared barrel
    const specs = [...code.matchAll(/(?:from|import)\s+'([^']+)'/g)].map((m) => m[1])
    for (const s of specs) ok(/^\.\/\w+$/.test(s) || s === '../../shared/seededRandom', 'allowed import: ' + s)
    const snap = snapshot(createGame({ seed: 'snap' }))
    expect(() => JSON.stringify(snap)).not.toThrow()
    ok(snap.player.genome.primary.length === 3 && Array.isArray(snap.creatures))
  })

  // ---- review blocker: safe starts ----
  it('an idle player (zero input) takes 0 damage and survives >= 20 s on fresh start, across many seeds', () => {
    for (const seed of ['shoal-evolve', 'a', 'b', 'c', 'd', 'e', 'f', 'g']) {
      const g = createGame({ seed })
      ok(g.grace >= 12 && g.grace <= 15, 'opening grace 12-15 s, got ' + g.grace)
      for (const c of g.creatures) if (!SPECIES[c.kind].food && g.relation(c) !== 'prey') {
        const d = Math.hypot(c.x - g.player.x, c.z - g.player.z)
        ok(d >= 8 + c.size * 3 + 10 - 1e-6, seed + ': ' + c.kind + ' starts outside aggro + 10, at ' + d.toFixed(1))
      }
      const hp0 = g.player.hp
      for (let i = 0; i < Math.round(20 / DT); i++) g.step({})
      eq(g.mode, 'play', seed + ' still alive')
      eq(g.stats.bites, 0, seed + ' took no bites')
      eq(g.player.hp, hp0, seed + ' took no damage')
    }
  })

  it('respawn and restart are safe: predators pushed out, respawn grace about 5 s, restart grace like a fresh start', () => {
    const g = createGame({ seed: 'safe' })
    g.grace = 0
    g.creatures = []; g.spawnOne('koi', { x: 1.0, y: 7, z: 0 })
    g.player.hp = 0.5; g.player.invuln = 0
    run(g, 0.3)
    eq(g.mode, 'dead')
    g.respawnTier()
    ok(g.grace >= 4.9 && g.grace <= 5.1, 'respawn grace ~5 s')
    const k = g.creatures[0]
    ok(Math.hypot(k.x - g.player.x, k.z - g.player.z) >= 8 + k.size * 3 + 10 - 1e-6, 'predator pushed out on respawn')
    for (let i = 0; i < Math.round(5 / DT); i++) g.step({})
    eq(g.stats.bites, 1, 'no bites during respawn grace')
    g.mode = 'dead'; g.restartRun()
    eq(g.tier, 'pond'); ok(g.grace >= 12 && g.grace <= 15)
    for (const c of g.creatures) if (g.relation(c) === 'threat') ok(Math.hypot(c.x, c.z) >= 8 + c.size * 3 + 10 - 1e-6)
  })

  it('during the opening grace predators neither chase nor bite even if the player swims into them', () => {
    const g = createGame({ seed: 'grace' })
    g.creatures = []; const k = g.spawnOne('koi', { x: 1.2, y: 7, z: 0 }); Object.assign(k, { x: 1.2, y: 7, z: 0 })
    run(g, 1.0)
    eq(g.stats.bites, 0); neq(k.state, 'chase')
  })
})
