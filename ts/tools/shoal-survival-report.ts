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
