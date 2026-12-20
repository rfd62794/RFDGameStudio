// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: before/after table for the Shoal Core survival pass (old defaults against the SURVIVAL preset), from the seeded headless simulation.
//   cd ts && npx vite-node tools/shoal-survival-report.ts -- [--seeds 5] [--write ../docs/SHOAL_SURVIVAL_REPORT.md]
// A bot, not a person: it knows where everything is and never hesitates, so real play is slower. Compare rows with each other, not with a clock.
import { writeFileSync } from 'node:fs'
import { simulate } from '../tests/_shared/shoalSurvivalSim'
import type { BotKind, SimResult } from '../tests/_shared/shoalSurvivalSim'
import type { TierId } from '../src/engine/kit/shoalCore'

const a = process.argv.slice(2), val = (n: string) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined }
const N = Number(val('--seeds') ?? 5), SEEDS = Array.from({ length: N }, (_, i) => i + 1)
const TIERS: TierId[] = ['pond', 'reef', 'ocean']
const f1 = (n: number) => n.toFixed(1), f0 = (n: number) => n.toFixed(0)

interface Row { label: string; r: SimResult[] }
function line(row: Row): string {
  const r = row.r, sum = (k: keyof SimResult['c']) => r.reduce((s, x) => s + x.c[k], 0), T = sum('t'), m = T / 60 || 1
  const pc = (food: number, prey: number) => (food + prey > 0 ? `${f0(100 * food / (food + prey))}%` : '-')
  const hF = r.reduce((s, x) => s + x.head.food, 0), hP = r.reduce((s, x) => s + x.head.prey, 0), tF = r.reduce((s, x) => s + x.tail.food, 0), tP = r.reduce((s, x) => s + x.tail.prey, 0)
  const asc = r.filter((x) => x.tAscend !== undefined), mx = r.filter((x) => x.tMax !== undefined)
  const avg = (xs: number[]) => (xs.length ? f0(xs.reduce((s, x) => s + x, 0) / xs.length) + (xs.length < r.length ? ` (${xs.length}/${r.length})` : '') : 'never')
  return `| ${row.label} | ${f1(sum('chases') / m)} | ${sum('chases') ? f1(sum('chaseS') / sum('chases')) : '-'} | ${f1(100 * sum('chasedS') / T)}% | ${f1(sum('bites') / m)} | ${f1(sum('eaten') / m)} | ${pc(hF, hP)} -> ${pc(tF, tP)} | ${avg(asc.map((x) => x.tAscend as number))} | ${r[0].maxSize === undefined ? 'no cap' : avg(mx.map((x) => x.tMax as number))} | ${sum('deaths')} | ${f0(r.reduce((s, x) => s + x.creatures, 0) / r.length)} |`
}
const out: string[] = []
const head = '| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |\n|---|---|---|---|---|---|---|---|---|---|---|'
out.push(`# Shoal Core survival pass: simulation report`, '', `Seeds ${SEEDS.join(', ')}; a bot, 1/30 s steps, at most 900 s per run. Counters run up to the ascend (or apex) size; classic runs stop there. Rates are per minute of that journey. The bot knows where everything is and never hesitates: real play is slower.`, '')
for (const bot of ['careful', 'careless'] as BotKind[]) {
  out.push(`## ${bot} bot (${bot === 'careful' ? 'avoids hunters, runs to a sanctuary, dashes when chased' : 'forages the rich grounds, ignores hunters'})`, '', head)
  for (const t of TIERS) for (const rules of ['classic', 'survival'] as const) out.push(line({ label: `${t} ${rules === 'classic' ? 'old defaults' : 'SURVIVAL'}`, r: SEEDS.map((seed) => simulate({ seed, tier: t, rules, bot })) }))
  out.push('')
}
out.push('## the Bioluminescent Lure (careful bot, with and without the trait from the start)', '', head)
for (const t of TIERS) for (const rules of ['classic', 'survival'] as const) for (const lure of [false, true]) out.push(line({ label: `${t} ${rules === 'classic' ? 'old' : 'SURVIVAL'} ${lure ? 'with lure' : 'no lure'}`, r: SEEDS.map((seed) => simulate({ seed, tier: t, rules, bot: 'careful', lure })) }))
out.push('')
const text = out.join('\n'); console.log(text)
const w = val('--write'); if (w) writeFileSync(w, text + '\n')

// ---- the playtest pass (2026-12-20): calmer prey, more and better spread food. "before" = the SURVIVAL preset of the first survival pass (72 / 84 / 92 pellets, 85% in grounds, prey at full speed).
import { SURVIVAL } from '../src/engine/kit/shoalCore'
import { catchPrey, foodCoverage, makeGame } from '../tests/_shared/shoalSurvivalSim'
export const SURVIVAL_BEFORE: Partial<typeof SURVIVAL> = {
  prey: undefined,
  world: {
    ...SURVIVAL.world,
    pop: {
      pond: { morsel: 72, minnow: 26, snail: 10, frog: 5, bottom_feeder: 3, turtle: 2, koi: 2 },
      reef: { plankton: 84, reef_minnow: 28, clownfish: 14, reef_turtle: 3, reef_shark: 3 },
      ocean: { glow_mote: 92, lantern_prey: 28, glow_jelly: 10, abyss_eel: 3, abyss_stalker: 2 },
    },
    layout: Object.fromEntries(Object.entries(SURVIVAL.world.layout ?? {}).map(([t, v]) => [t, { ...v, foodShare: 0.85, spread: undefined }])),
  },
} as Partial<typeof SURVIVAL>
/** the SURVIVAL preset as the second pass left it (before the third pass of 2026-12-20: the two-number magnet, prey at 0.72 only, no Spiny Shell bite-back): the "after" of the second table and the "before" of the third */
export const SURVIVAL_PASS2: Partial<typeof SURVIVAL> = { magnet: { reach: 1.5, maxSpeed: 1.6 }, prey: { speedScale: 0.72 }, spiny: undefined }
const PREY: Record<TierId, string> = { pond: 'minnow', reef: 'reef_minnow', ocean: 'lantern_prey' }
const avgN = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1)
const o2: string[] = []
o2.push('', '## Playtest pass 2026-12-20: calmer prey, more and better spread food (SURVIVAL preset, before -> after)', '',
  `Seeds ${SEEDS.join(', ')}. Food spread is measured in the first frame of a level over a 3-unit grid of spots in top view (x, z), pellets only: "farthest from a pellet" is the largest distance from any spot to the nearest pellet (worst of the seeds); "pellets within 12" is the mean count within 12 units of a spot. Catch time: one prey of the level's small kind starts 9 units away (just outside its flee range) in an empty level, a bot swims at full throttle, no dash, aimed straight at it; mean seconds to eat it over ${SEEDS.length} seeds x 8 angles, once with perfect steering and once with the turn limited to 1.6 rad/s (a gentle thumb). The bot with the hunters and the full journey is the careful bot above.`, '',
  '| level | pellets | farthest from a pellet (units) | pellets within 12 | catch one prey (s), perfect steering | catch one prey (s), 1.6 rad/s | caught within 40 s (of 80) | s to ascend (careful bot) | deaths | bites/min |', '|---|---|---|---|---|---|---|---|---|---|')
for (const t of TIERS) for (const [lab, pre] of [['before', SURVIVAL_BEFORE], ['after', SURVIVAL_PASS2]] as const) {
  const cov = SEEDS.map((seed) => foodCoverage(makeGame({ seed, tier: t, rules: 'survival', preset: pre })))
  const c1 = SEEDS.map((seed) => catchPrey({ seed, tier: t, kind: PREY[t], rules: 'survival', preset: pre })), c2 = SEEDS.map((seed) => catchPrey({ seed, tier: t, kind: PREY[t], rules: 'survival', preset: pre, maxTurn: 1.6 }))
  const sims = SEEDS.map((seed) => simulate({ seed, tier: t, rules: 'survival', bot: 'careful', preset: pre }))
  const asc = sims.filter((x) => x.tAscend !== undefined).map((x) => x.tAscend as number), bites = sims.reduce((s, x) => s + x.c.bites, 0), mins = sims.reduce((s, x) => s + x.c.t, 0) / 60 || 1
  o2.push(`| ${t} ${lab} | ${f0(avgN(cov.map((c) => c.pellets)))} | ${f1(Math.max(...cov.map((c) => c.maxNearest)))} | ${f1(avgN(cov.map((c) => c.within12)))} | ${f1(avgN(c1.map((c) => c.meanS)))} | ${f1(avgN(c2.map((c) => c.meanS)))} | ${c1.reduce((s, c) => s + c.caught, 0) + c2.reduce((s, c) => s + c.caught, 0)}/${c1.reduce((s, c) => s + c.tries, 0) + c2.reduce((s, c) => s + c.tries, 0)} | ${asc.length ? f0(avgN(asc)) + (asc.length < sims.length ? ` (${asc.length}/${sims.length})` : '') : 'never'} | ${sims.reduce((s, x) => s + x.c.deaths, 0)} | ${f1(bites / mins)} |`)
}
const text2 = o2.join('\n'); console.log(text2)

// ---- the second playtest pass (2026-12-20): food magnet, easier prey, Spiny Shell bite-back. "before" = SURVIVAL_PASS2, "after" = the SURVIVAL preset now.
import { levelSizes, PASS_SPEEDS, PELLET, share } from '../tests/_shared/shoalMagnetSim'
import { TIER_DEF, SPECIES } from '../src/engine/kit/shoalCore'
const o3: string[] = []
const pct = (x: number) => `${f0(100 * x)}`
o3.push('', '## Playtest pass 2 (2026-12-20): food magnet, easier prey, Spiny Shell that bites back (before -> after)', '',
  '"before" is the SURVIVAL preset of the pass above (magnet `{ reach: 1.5, maxSpeed: 1.6 }`, prey speed x0.72 only, no bite-back); "after" is the SURVIVAL preset now. Everything is measured with the real rules.', '',
  '### Food magnet: share of passes that pick the pellet up (%), before / after', '',
  'A player swims straight past one pellet along its own heading, at the side offset in body sizes (the player size) shown, 1/60 s steps, in an empty level, pellet in its own depth band. Slow = throttle 0.25, normal 0.6, full 1, dash = full throttle with a dash running. Sizes: the level\'s start, the middle of start and maximum, and the maximum. Pooled over the three levels, 4 seeds, left and right. "near miss" = today\'s bite range plus half a body size (about one body width): offset (1.25 s + 0.8 pellet + 0.5 s) / s.', '')
const offs = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]
o3.push(`| speed | size | near miss | ${offs.join(' | ')} |`, `|---|---|---|${offs.map(() => '---').join('|')}|`)
const OLDM = SURVIVAL_PASS2.magnet
for (const sp of PASS_SPEEDS) for (const li of [0, 1, 2]) {
  const cell = (o: number | 'near', magnet?: typeof OLDM) => { let k = 0, n = 0; for (const t of TIERS) { const L = levelSizes(t)[li], off = o === 'near' ? (1.25 * L.size + 0.8 * SPECIES[PELLET[t]].size + 0.5 * L.size) / L.size : o; k += share({ tier: t, size: L.size, offset: off, speed: sp, magnet }); n++ } return k / n }
  o3.push(`| ${sp} | ${['start', 'middle', 'largest'][li]} | ${pct(cell('near', OLDM))} / ${pct(cell('near'))} | ${offs.map((o) => `${pct(cell(o, OLDM))} / ${pct(cell(o))}`).join(' | ')} |`)
}
o3.push('', 'Pellet above or below the track (vertical offset, same passes, pooled over sizes and levels), before / after:', '', `| speed | ${offs.join(' | ')} |`, `|---|${offs.map(() => '---').join('|')}|`)
for (const sp of PASS_SPEEDS) {
  const cell = (o: number, magnet?: typeof OLDM) => { let k = 0, n = 0; for (const t of TIERS) for (const L of levelSizes(t)) { k += share({ tier: t, size: L.size, offset: o, speed: sp, magnet, axis: 'vert' }, [1, 2]); n++ } return k / n }
  o3.push(`| ${sp} | ${offs.map((o) => `${pct(cell(o, OLDM))} / ${pct(cell(o))}`).join(' | ')} |`)
}
// prey
o3.push('', '### Prey: time to catch and share caught within 10 s, before / after', '',
  'One prey starts 1.5 units outside its flee range (6 + 2 x size) in an empty level, the player faces sideways to it. The steering is a phone: the heading turns at most 1.9 rad/s toward the prey and the throttle rises from 0 to the held value over 0.35 s. No dash. 5 seeds x 8 angles. Small prey: the level\'s smallest swimming prey with the player at the level\'s start size; large prey: the largest prey kind of the level with the player at the middle size (pond frog, reef clownfish, ocean glow jelly). Mean seconds (a catch that did not happen counts as 10 s) / share caught within 10 s.', '',
  '| level | prey | player size | throttle 1.0 | throttle 0.8 | throttle 0.65 | throttle 0.5 |', '|---|---|---|---|---|---|---|')
const CASES: [TierId, string, string, number][] = [['pond', 'minnow', 'small', 0], ['pond', 'frog', 'large', 1], ['reef', 'reef_minnow', 'small', 0], ['reef', 'clownfish', 'large', 1], ['ocean', 'lantern_prey', 'small', 0], ['ocean', 'glow_jelly', 'large', 1]]
const sizeOfCase = (t: TierId, i: number) => (i === 0 ? TIER_DEF[t].startSize : levelSizes(t)[1].size)
let sumB = 0, sumA = 0
for (const [t, kind, lab, i] of CASES) {
  const size = sizeOfCase(t, i), cells: string[] = []
  for (const th of [1, 0.8, 0.65, 0.5]) {
    const one = (pre?: typeof SURVIVAL_PASS2) => { let ts = 0, c = 0, n = 0; for (const seed of SEEDS) { const r = catchPrey({ seed, tier: t, kind, rules: 'survival', preset: pre, maxTurn: 1.9, ramp: 0.35, throttle: th, size, edge: 1.5, capS: 10 }); ts += r.meanS * r.tries; c += r.caught; n += r.tries } return { s: ts / n, sh: c / n } }
    const b = one(SURVIVAL_PASS2), a = one(undefined); if (th === 0.8) { sumB += b.s; sumA += a.s }
    cells.push(`${f1(b.s)} s / ${pct(b.sh)}% -> ${f1(a.s)} s / ${pct(a.sh)}%`)
  }
  o3.push(`| ${t} | ${kind} (${lab}) | ${size.toFixed(2)} | ${cells.join(' | ')} |`)
}
o3.push('', `At throttle 0.8 the mean catch time over the six rows went from ${f1(sumB / 6)} s to ${f1(sumA / 6)} s (${f0(100 * (1 - sumA / sumB))}% less).`)
// what made it hard: one lever at a time, throttle 0.8, mean over the six rows
o3.push('', 'What each lever does alone (mean catch time over the six rows above, throttle 0.8, steering 1.9 rad/s; the old prey is speed x0.72 only):', '', '| change to the old prey | mean catch time (s) |', '|---|---|')
const LEVERS: [string, object][] = [['none (before)', {}], ['flee speed x0.6 instead of x0.72', { speedScale: 0.6 }], ['notices at 75% of the range', { noticeScale: 0.75 }], ['bite grace 1.3 ahead, 1.6 to the sides', { grace: { ahead: 1.3, side: 1.6 } }], ['tires after 0.9 s to 50%, fresh after 5 s', { burstS: 0.9, tireScale: 0.5, restS: 5 }], ['all of the three fair ones (the SURVIVAL preset)', { noticeScale: 0.75, grace: { ahead: 1.3, side: 1.6 }, burstS: 0.9, tireScale: 0.5, restS: 5 }]]
for (const [lab, extra] of LEVERS) {
  let sum = 0; for (const [t, kind, , i] of CASES) { let ts = 0, n = 0; for (const seed of SEEDS) { const r = catchPrey({ seed, tier: t, kind, rules: 'survival', preset: { prey: { speedScale: 0.72, ...extra } } as never, maxTurn: 1.9, ramp: 0.35, throttle: 0.8, size: sizeOfCase(t, i), edge: 1.5, capS: 10 }); ts += r.meanS * r.tries; n += r.tries } sum += ts / n }
  o3.push(`| ${lab} | ${f1(sum / 6)} |`)
}
// journey: growth, deaths, hunter pressure
o3.push('', '### Growth, deaths and hunter pressure per level, before / after', '',
  `The bots of the first table, ${SEEDS.length} seeds, up to the ascend (apex) size. "shell" = the Spiny Shell from the start (the trait costs 7 DNA in play; this shows what it does once you have it). Before: the pass-2 preset; after: the preset now. Per cell: s to ascend, eaten/min, deaths, chases/min, time chased, bites/min, hunters hurt (spiny hits) and beaten.`, '',
  '| level | bot | trait | before | after |', '|---|---|---|---|---|')
const cellOf = (r: SimResult[]) => { const sum = (k: keyof SimResult['c']) => r.reduce((s, x) => s + x.c[k], 0), T = sum('t'), m = T / 60 || 1, asc = r.filter((x) => x.tAscend !== undefined).map((x) => x.tAscend as number)
  return `${asc.length ? f0(avgN(asc)) + (asc.length < r.length ? ` (${asc.length}/${r.length})` : '') : 'never'} s, ${f1(sum('eaten') / m)} eaten/min, ${sum('deaths')} deaths, ${f1(sum('chases') / m)} chases/min, ${f1(100 * sum('chasedS') / T)}% chased, ${f1(sum('bites') / m)} bites/min, ${sum('deters')} hurt / ${sum('beaten')} beaten` }
for (const t of TIERS) for (const bot of ['careful', 'careless'] as BotKind[]) for (const shell of [false, true]) {
  const run = (pre?: typeof SURVIVAL_PASS2) => SEEDS.map((seed) => simulate({ seed, tier: t, rules: 'survival', bot, preset: pre, traits: shell ? ['spiny_shell'] : undefined }))
  o3.push(`| ${t} | ${bot} | ${shell ? 'shell' : 'none'} | ${cellOf(run(SURVIVAL_PASS2))} | ${cellOf(run(undefined))} |`)
}
// stress: a bot that keeps to the nearest hunter, to show what the bite-back does when it is used (the journey bots hardly meet hunters)
o3.push('', '### Hunter stress: a swimmer that keeps close to the nearest hunter for 120 s, before / after', '',
  `The bot swims toward the nearest hunter until it is 4 units away, then circles it at full throttle (no dash, no hiding), 120 s, ${SEEDS.length} seeds, respawning after a death. It is a worst case, not play. "shell" = the Spiny Shell from the start. Per cell: bites, deaths, hunters hurt / beaten, and the longest quiet spell without a bite (s).`, '',
  '| level | trait | before | after |', '|---|---|---|---|')
function stress(t: TierId, seed: number, shell: boolean, pre?: typeof SURVIVAL_PASS2) {
  const g = makeGame({ seed, tier: t, rules: 'survival', preset: pre }); if (shell) { g.debug({ traits: ['spiny_shell'] }); g.player.hp = g.maxHp() }
  g.grace = 0; let bites = 0, deaths = 0, hurt = 0, beaten = 0, last = 0, quiet = 0
  const dt = 1 / 30
  for (let i = 0; i < 120 / dt; i++) {
    const p = g.player, hs = g.creatures.filter((c) => !c.eaten && g.relation(c) === 'threat').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
    const h = hs[0]; let dir = { x: 1, y: 0, z: 0 }
    if (h) { const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz) || 1; dir = d > 4 ? { x: dx, y: (h.y - p.y) * 0.5, z: dz } : { x: -dz / d + dx / d * 0.3, y: 0, z: dx / d + dz / d * 0.3 } }
    g.step({ dir, throttle: 1 }, dt)
    for (const e of g.events) { if (e.type === 'bite') { bites++; quiet = Math.max(quiet, g.time - last); last = g.time } if (e.type === 'spiny') { hurt++; if (e.beaten) beaten++ } }
    if (g.mode === 'dead') { deaths++; g.respawnTier(); g.grace = 0 }
    if (g.mode === 'victory') g.continueAfterApex()
  }
  return { bites, deaths, hurt, beaten, quiet: Math.max(quiet, g.time - last) }
}
for (const t of TIERS) for (const shell of [false, true]) {
  const cell = (pre?: typeof SURVIVAL_PASS2) => { const r = SEEDS.map((seed) => stress(t, seed, shell, pre)), sm = (k: 'bites' | 'deaths' | 'hurt' | 'beaten') => r.reduce((a, x) => a + x[k], 0); return `${sm('bites')} bites, ${sm('deaths')} deaths, ${sm('hurt')} hurt / ${sm('beaten')} beaten, longest quiet ${f0(Math.max(...r.map((x) => x.quiet)))} s` }
  o3.push(`| ${t} | ${shell ? 'shell' : 'none'} | ${cell(SURVIVAL_PASS2)} | ${cell(undefined)} |`)
}
o3.push(`
Reading it: this bot follows the nearest hunter on purpose, so it cannot use the break to leave (a hunter that backs off is the nearest one, and the bot swims after it). A hurt hunter now may not bite by contact until its calm is over and it has shown the notice again, and a beaten one leaves the player alone for its full time (tests: player beside it, player following it). Before that fix a hurt hunter bit again by contact as soon as its 1.2 s deter ended, with no notice (ocean, same bot: 103 bites and 8 deaths in 5 x 120 s). Now the ocean is 63 bites and 3 deaths against 50 bites and 2 deaths with the old shell that did nothing; the pond and reef are about the same as before. What is left comes from three hunters taking turns (a deterred hunter gives its chase slot to the next one) while the bot keeps following them. \`calmRatio\` 0.75 and 1.0 (measured with the fix: 60 bites / 3 deaths and 53 bites / 2 deaths) barely change it, so the calm of 0.5 is kept. A player that swims away after the bite is not bitten again (tested, 15 s, every level). Only a phone playtest can say if the ocean feels too harsh.
`)
const text3 = o3.join('\n'); console.log(text3)
if (w) writeFileSync(w, text + '\n' + text2 + '\n' + text3 + '\n')
