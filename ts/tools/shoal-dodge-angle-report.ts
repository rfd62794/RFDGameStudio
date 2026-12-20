// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: the escape table for the angle of a left or right dodge: share of runs in which a chasing hunter bites within 5 s, for no dodge, the half
// turn (the numbers PR 444 and 445 shipped) and the quarter turn (the SURVIVAL preset).
//   cd ts && npx vite-node tools/shoal-dodge-angle-report.ts -- [--seeds 16] [--write ../docs/SHOAL_DODGE_ANGLE_REPORT.md]
// A bot, not a person: it dodges at once and then swims on at full speed. Compare columns with each other.
import { writeFileSync } from 'node:fs'
import { BEARINGS, GAPS, HALF_TURN_BEFORE, escapeRun, hunterKinds, tuningFor } from '../tests/_shared/shoalDodgeAngleSim'
import type { After, Mode } from '../tests/_shared/shoalDodgeAngleSim'
import { runCell } from '../tests/_shared/shoalDodgeSim'
import { DODGE, dodgeTurnRate } from '../src/engine/kit/shoalCore'
import type { DodgeTuning, TierId } from '../src/engine/kit/shoalCore'

const a = process.argv.slice(2), val = (n: string) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined }
const N = Number(val('--seeds') ?? 16), SEEDS = Array.from({ length: N }, (_, i) => i + 1)
const TIERS: TierId[] = ['pond', 'reef', 'ocean'], MODES: Mode[] = ['none', 'half', 'quarter'], AFTERS: After[] = ['away', 'ahead']
interface Row { tier: TierId; kind: string; gap: number; bearing: string; side: 'left' | 'right'; rel: 'away' | 'toward' | 'centre'; mode: Mode; after: After; caught: boolean }
const rows: Row[] = []
const run = (mode: Mode, after: After, dodge?: DodgeTuning, tag?: string): Row[] => {
  const out: Row[] = []
  for (const tier of TIERS) for (const kind of hunterKinds(tier)) for (const gap of GAPS) for (const br of BEARINGS) for (const side of ['left', 'right'] as const) {
    const sn = Math.sin(br.rad), rel = Math.abs(sn) < 1e-9 ? 'centre' : (side === 'right') === (sn > 0) ? 'toward' : 'away'
    for (const seed of SEEDS) out.push({ tier, kind, gap, bearing: br.id, side, rel, mode, after, caught: escapeRun({ tier, kind, gap, bearing: br.rad, mode, side, seed, after, dodge }).caught })
  }
  void tag; return out
}
for (const after of AFTERS) for (const mode of MODES) rows.push(...run(mode, after))
const share = (f: (r: Row) => boolean, rs: Row[] = rows) => { const s = rs.filter(f); return s.length ? `${(100 * s.filter((r) => r.caught).length / s.length).toFixed(0)}%` : '-' }
const trio = (f: (r: Row) => boolean, after: After, sensibleOnly: boolean) => MODES.map((m) => share((r) => r.mode === m && r.after === after && f(r) && (!sensibleOnly || r.rel !== 'toward'))).join(' / ')
const out: string[] = []
out.push('# Shoal Core dodge: the quarter turn against the half turn', '',
  `Made by \`ts/tools/shoal-dodge-angle-report.ts\` (\`cd ts && npx vite-node tools/shoal-dodge-angle-report.ts -- --seeds ${N} --write ../docs/SHOAL_DODGE_ANGLE_REPORT.md\`), on the runs in \`ts/tests/_shared/shoalDodgeAngleSim.ts\`. **A bot, not a person, and starting values, not play-tested.**`, '',
  `One hunter that is already chasing (SURVIVAL rules, every hunter kind of the level that bites a player standing still 1.5 units away in at least 5% of 40 runs), at 1.5, 2.5 and 4 units, straight behind, 30 degrees either side of that, and from the side (left and right). The player swims at 60 to 100% of its full speed (seed-dependent), dodges in the first step (or never: "none"), and then keeps swimming at full speed. A run counts as caught when the hunter bites within 5 s. ${SEEDS.length} seeds (1..${SEEDS.length}) per cell; the hunter is placed up to 0.9 to the side and 1 up or down by the seed. Columns: **none / half turn / quarter turn**. The half turn is exactly the old numbers (0.35 s, flip 2 times the top speed, push 0.3 s at 1.2 times); the quarter turn is the SURVIVAL preset. Nothing else differs.`, '',
  '"Sensible side" = the dodge is away from a hunter that is at one side (either side for one straight behind or 30 degrees off); "all sides" also counts the player that dodges toward a hunter at the side. "After the dodge": `away` = swims straight away from the hunter, `ahead` = swims the way the fish faces.', '')
out.push('## By level (all kinds, all gaps, all bearings)', '', '| level | after the dodge | sensible side (none / half / quarter) | all sides (none / half / quarter) |', '|---|---|---|---|')
for (const tier of TIERS) for (const after of AFTERS) out.push(`| ${tier} | ${after} | ${trio((r) => r.tier === tier, after, true)} | ${trio((r) => r.tier === tier, after, false)} |`)
out.push('', '## By hunter kind (after = away, sensible side)', '', '| level | kind | 1.5 units | 2.5 units | 4 units | all |', '|---|---|---|---|---|---|')
for (const tier of TIERS) for (const kind of hunterKinds(tier)) out.push(`| ${tier} | ${kind} | ${GAPS.map((g) => trio((r) => r.kind === kind && r.tier === tier && r.gap === g, 'away', true)).join(' | ')} | ${trio((r) => r.kind === kind && r.tier === tier, 'away', true)} |`)
out.push('', '## By bearing and gap (all levels and kinds, after = away, sensible side)', '', `| hunter | ${GAPS.map((g) => g + ' units').join(' | ')} | all |`, '|---|---|---|---|---|')
for (const br of BEARINGS) out.push(`| ${br.id} | ${GAPS.map((g) => trio((r) => r.bearing === br.id && r.gap === g, 'away', true)).join(' | ')} | ${trio((r) => r.bearing === br.id, 'away', true)} |`)
out.push('', '## By bearing and gap, the player dodges TOWARD a hunter at the side (after = away)', '', `| hunter | ${GAPS.map((g) => g + ' units').join(' | ')} |`, '|---|---|---|---|')
for (const br of BEARINGS.filter((b) => Math.abs(Math.sin(b.rad)) > 0.9)) out.push(`| ${br.id} | ${GAPS.map((g) => MODES.map((m) => share((r) => r.mode === m && r.after === 'away' && r.rel === 'toward' && r.bearing === br.id && r.gap === g)).join(' / ')).join(' | ')} |`)

out.push('', '## The exit push angle (quarter turn, after = away, all sides; caught in each level)', '', '| push.angle (rad) | pond | reef | ocean |', '|---|---|---|---|')
for (const ang of [0, 0.25, 0.5, 0.8, 1.1, 1.5]) {
  const d = { ...DODGE, push: { ...DODGE.push!, angle: ang } }; const rs = run('quarter', 'away', d)
  out.push(`| ${ang}${ang === DODGE.push!.angle ? ' (preset)' : ''} | ${TIERS.map((t) => share((r) => r.tier === t, rs.filter((r) => r.tier === t))).join(' | ')} |`)
}
out.push('', '## The numbers I changed, and why (quarter turn, after = away, sensible side, plus the 30 s "dodge whenever ready while standing still" row: share of runs with a bite, hunter that gives up as usual / hunter that always comes back, 40 seeds)', '',
  '| flip numbers | pond | reef | ocean | 30 s spam, pond koi |', '|---|---|---|---|---|')
const spam = (d: DodgeTuning) => [false, true].map((relentless) => { const c = runCell({ tier: 'pond', kind: 'koi', gap: 6, place: 'open', policy: 'standDodge', seconds: 30, relentless, options: { dodge: d } }, Array.from({ length: 40 }, (_, i) => i + 1)); return `${Math.round(100 * c.bitten / c.n)}%` }).join(' / ')
const variants: [string, DodgeTuning][] = [
  ['old half turn (0.35 s, flip 2, push 0.3 s at 1.2)', HALF_TURN_BEFORE],
  ['quarter turn, the old flip and push numbers (0.35 s, flip 2, push 0.3 s at 1.2)', { ...HALF_TURN_BEFORE, turnAngle: Math.PI / 2 }],
  ['quarter turn, 0.25 s, the old flip and push', { ...HALF_TURN_BEFORE, turnAngle: Math.PI / 2, durationS: 0.25 }],
  ['**preset**: quarter turn, 0.25 s, flip 1.5, push 0.2 s at 0.9', DODGE],
]
for (const [name, d] of variants) {
  const rs = run(d.turnAngle === Math.PI ? 'half' : 'quarter', 'away', d.turnAngle === Math.PI ? undefined : d)
  out.push(`| ${name} | ${TIERS.map((t) => share((r) => r.tier === t && r.rel !== 'toward', rs)).join(' | ').replace(/\| /g, '| ')} | ${spam(d)} |`)
}
const none = TIERS.map((t) => share((r) => r.tier === t && r.mode === 'none' && r.after === 'away' && r.rel !== 'toward')).join(' | ')
out.push(`| no dodge (swim on) | ${none} | - |`)
out.push('', '## Turn rate', '', '| dodge | angle | time | average | peak (ease in and out) |', '|---|---|---|---|---|')
for (const [n, d] of [['old half turn', HALF_TURN_BEFORE], ['quarter turn over the old 0.35 s (not used)', { ...DODGE, durationS: 0.35 }], ['quarter turn (preset)', DODGE]] as [string, DodgeTuning][]) { const r = dodgeTurnRate(d); out.push(`| ${n} | ${Math.round((d.turnAngle ?? Math.PI) * 180 / Math.PI)} degrees | ${d.durationS} s | ${r.avgDegPerS.toFixed(0)} degrees/s | ${r.peakDegPerS.toFixed(0)} degrees/s |`) }
void tuningFor
const text = out.join('\n') + '\n'
const w = val('--write'); if (w) writeFileSync(w, text); else console.log(text)
