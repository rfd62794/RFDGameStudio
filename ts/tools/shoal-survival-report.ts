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
const PREY: Record<TierId, string> = { pond: 'minnow', reef: 'reef_minnow', ocean: 'lantern_prey' }
const avgN = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1)
const o2: string[] = []
o2.push('', '## Playtest pass 2026-12-20: calmer prey, more and better spread food (SURVIVAL preset, before -> after)', '',
  `Seeds ${SEEDS.join(', ')}. Food spread is measured in the first frame of a level over a 3-unit grid of spots in top view (x, z), pellets only: "farthest from a pellet" is the largest distance from any spot to the nearest pellet (worst of the seeds); "pellets within 12" is the mean count within 12 units of a spot. Catch time: one prey of the level's small kind starts 9 units away (just outside its flee range) in an empty level, a bot swims at full throttle, no dash, aimed straight at it; mean seconds to eat it over ${SEEDS.length} seeds x 8 angles, once with perfect steering and once with the turn limited to 1.6 rad/s (a gentle thumb). The bot with the hunters and the full journey is the careful bot above.`, '',
  '| level | pellets | farthest from a pellet (units) | pellets within 12 | catch one prey (s), perfect steering | catch one prey (s), 1.6 rad/s | caught within 40 s (of 80) | s to ascend (careful bot) | deaths | bites/min |', '|---|---|---|---|---|---|---|---|---|---|')
for (const t of TIERS) for (const [lab, pre] of [['before', SURVIVAL_BEFORE], ['after', undefined]] as const) {
  const cov = SEEDS.map((seed) => foodCoverage(makeGame({ seed, tier: t, rules: 'survival', preset: pre })))
  const c1 = SEEDS.map((seed) => catchPrey({ seed, tier: t, kind: PREY[t], rules: 'survival', preset: pre })), c2 = SEEDS.map((seed) => catchPrey({ seed, tier: t, kind: PREY[t], rules: 'survival', preset: pre, maxTurn: 1.6 }))
  const sims = SEEDS.map((seed) => simulate({ seed, tier: t, rules: 'survival', bot: 'careful', preset: pre }))
  const asc = sims.filter((x) => x.tAscend !== undefined).map((x) => x.tAscend as number), bites = sims.reduce((s, x) => s + x.c.bites, 0), mins = sims.reduce((s, x) => s + x.c.t, 0) / 60 || 1
  o2.push(`| ${t} ${lab} | ${f0(avgN(cov.map((c) => c.pellets)))} | ${f1(Math.max(...cov.map((c) => c.maxNearest)))} | ${f1(avgN(cov.map((c) => c.within12)))} | ${f1(avgN(c1.map((c) => c.meanS)))} | ${f1(avgN(c2.map((c) => c.meanS)))} | ${c1.reduce((s, c) => s + c.caught, 0) + c2.reduce((s, c) => s + c.caught, 0)}/${c1.reduce((s, c) => s + c.tries, 0) + c2.reduce((s, c) => s + c.tries, 0)} | ${asc.length ? f0(avgN(asc)) + (asc.length < sims.length ? ` (${asc.length}/${sims.length})` : '') : 'never'} | ${sims.reduce((s, x) => s + x.c.deaths, 0)} | ${f1(bites / mins)} |`)
}
const text2 = o2.join('\n'); console.log(text2)
if (w) writeFileSync(w, text + '\n' + text2 + '\n')
