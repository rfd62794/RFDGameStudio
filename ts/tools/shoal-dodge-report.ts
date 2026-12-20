// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: before/after table for the Shoal Core dodge: one hunter that is already chasing, behind a bot player, N seeds per row.
//   cd ts && npx vite-node tools/shoal-dodge-report.ts -- [--seeds 200] [--tiers pond,reef,ocean] [--json out.json] [--before old.json] [--write ../docs/SHOAL_DODGE_REPORT.md]
// Each cell is "bites per run / share of runs with at least one bite". --before reads the json of an earlier run (the old rules) and prints
// "old -> new" in each cell. A bot, not a person: it knows where the hunter is and never hesitates. Compare rows with each other.
import { readFileSync, writeFileSync } from 'node:fs'
import { bitingKinds, POLICIES, runCell } from '../tests/_shared/shoalDodgeSim'
import type { Cell, Place, Policy } from '../tests/_shared/shoalDodgeSim'
import type { TierId } from '../src/engine/kit/shoalCore'

const a = process.argv.slice(2), val = (n: string) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined }
const N = Number(val('--seeds') ?? 200), SEEDS = Array.from({ length: N }, (_, i) => i + 1)
const TIERS = (val('--tiers') ?? 'pond,reef,ocean').split(',') as TierId[]
const before: Record<string, Cell> | undefined = val('--before') ? JSON.parse(readFileSync(val('--before') as string, 'utf8')) : undefined
const all: Record<string, Cell> = {}
const f = (c: Cell) => `${(c.bites / c.n).toFixed(2)} / ${Math.round(100 * c.bitten / c.n)}%`
const show = (key: string, c: Cell) => { const b = before?.[key]; return b ? `${f(b)} -> ${f(c)}` : f(c) }
const mean = (s: number, n: number) => (n ? (s / n).toFixed(1) : '-')

interface Col { id: string; label: string; gap: number; place: Place; seconds?: number }
const COLS: Col[] = [
  { id: 'g15', label: '1.5 behind', gap: 1.5, place: 'open' }, { id: 'g25', label: '2.5 behind', gap: 2.5, place: 'open' }, { id: 'g4', label: '4 behind', gap: 4, place: 'open' },
  { id: 'wall', label: '8 from wall, 2.5 behind', gap: 2.5, place: 'wall' }, { id: 'corner', label: 'corner (5 from wall, at the top of its reach), 2.5 behind', gap: 2.5, place: 'corner' },
]
/** the targets of the dodge pass, checked on the cells (share of runs bitten, mean gap), for the new rules and (with --before) the old */
function targets(tier: string, kind: string, cells: Record<string, Cell>, old?: Record<string, Cell>): string[] {
  const share = (c: Record<string, Cell>, pol: string, col: string) => { const x = c[keyOf(tier, kind, pol, col)]; return x ? 100 * x.bitten / x.n : NaN }
  const gap = (c: Record<string, Cell>, pol: string, col: string) => { const x = c[keyOf(tier, kind, pol, col)]; return x && x.gap2N ? x.gap2 / x.gap2N : NaN }
  /** the wall rows: only a test where fleeing straight really fails (bitten in 30% or more of the runs); otherwise "n/a" counts as met */
  const near = (c: Record<string, Cell>, col: string) => { const d = share(c, 'dodgeLR', col), f = share(c, 'flee', col); return f < 30 ? { ok: true, txt: `n/a, fleeing straight is already safe (${f.toFixed(0)}%; dodge ${d.toFixed(0)}%)` } : { ok: d <= f - 20, txt: `${d.toFixed(0)}% vs ${f.toFixed(0)}%` } }
  const rows: [string, (c: Record<string, Cell>) => { ok: boolean; txt: string }][] = [
    ['dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind', (c) => { const v = ['g15', 'g25'].map((k) => [share(c, 'dodgeLR', k), share(c, 'stand', k)]); return { ok: v.every(([d, s]) => d <= s - 20), txt: v.map(([d, s]) => `${d.toFixed(0)}% vs ${s.toFixed(0)}%`).join(', ') } }],
    ['dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind', (c) => { const v = ['g15', 'g25'].map((k) => [share(c, 'dodgeLR', k), share(c, 'flee', k)]); return { ok: v.every(([d, f]) => d <= f + 2), txt: v.map(([d, f]) => `${d.toFixed(0)}% vs ${f.toFixed(0)}%`).join(', ') } }],
    ['dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind', (c) => { const v = ['g15', 'g25'].map((k) => [share(c, 'dodgeLR', k), share(c, 'dash', k)]); return { ok: v.every(([d, h]) => d <= h + 10), txt: v.map(([d, h]) => `${d.toFixed(0)}% vs ${h.toFixed(0)}%`).join(', ') } }],
    ['8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs', (c) => near(c, 'wall')],
    ['in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs', (c) => near(c, 'corner')],
    ['gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind', (c) => { const v = ['g15', 'g25'].map((k) => [gap(c, 'dodgeLR', k), gap(c, 'flee', k)]); return { ok: v.every(([d, f]) => d >= f + 2), txt: v.map(([d, f]) => `${d.toFixed(1)} vs ${f.toFixed(1)}`).join(', ') } }],
    ['30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual)', (c) => { const d = share(c, 'standDodge', 's30_6_u'); return { ok: d >= 20, txt: `${d.toFixed(0)}% (standing still: ${share(c, 'stand', 's30_6_u').toFixed(0)}%)` } }],
    ['30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back)', (c) => { const d = share(c, 'standDodge', 's30_6_r'); return { ok: d >= 20, txt: `${d.toFixed(0)}% (standing still: ${share(c, 'stand', 's30_6_r').toFixed(0)}%)` } }],
  ]
  const o = ['#### targets, ' + tier + ' ' + kind, '', `| target | ${old ? 'old rules | ' : ''}new rules |`, `|---|${old ? '---|' : ''}---|`]
  for (const [name, f] of rows) { const n = f(cells), p = old ? f(old) : undefined; o.push(`| ${name} | ${p ? `${p.ok ? 'met' : 'NOT met'}: ${p.txt} | ` : ''}${n.ok ? 'met' : 'NOT met'}: ${n.txt} |`) }
  o.push('')
  return o
}
const out: string[] = []
out.push('# Shoal Core dodge: chase simulation', '',
  `${N} seeds per cell (seeds 1..${N}), SURVIVAL rules, 12 s per run at 1/60 s steps, one hunter that is already chasing, placed behind the player at about the player's depth (each seed puts it up to 0.9 to the side and 1 up or down, and starts the swimming player at 60 to 100% of its speed; the stand rows start at rest), hp huge. Rows with a wall: the player flees straight at it, 8 away ("corner": 5 away and near the top of the hunter's reach). Each cell is bites per run / share of runs with at least one bite${before ? '; "old -> new" is the rules before and after this change' : ''}. A bot, not a person.`, '')
const keyOf = (tier: string, kind: string, pol: string, col: string) => `${tier}|${kind}|${pol}|${col}`
for (const tier of TIERS) {
  const kinds = bitingKinds(tier, SEEDS.slice(0, 40))
  out.push(`## ${tier}`, '', `Hunter kinds that bite a player standing still 1.5 behind (share of runs, 40 seeds): ${kinds.map((k) => `${k.kind} ${Math.round(100 * k.share)}%`).join(', ')}. Only kinds above 5% have rows.`, '')
  for (const { kind, share } of kinds) {
    if (share < 0.05) continue
    out.push(`### ${tier}: ${kind}`, '', `| policy | ${COLS.map((c) => c.label).join(' | ')} |`, `|---|${COLS.map(() => '---').join('|')}|`)
    for (const pol of POLICIES) {
      const cells: string[] = []
      for (const col of COLS) {
        const ran = pol.id === 'dodgeUD' && col.id === 'corner' ? undefined : runCell({ tier, kind, gap: col.gap, place: col.place, policy: pol.id }, SEEDS)
        if (!ran) { cells.push('-'); continue }
        all[keyOf(tier, kind, pol.id, col.id)] = ran; cells.push(show(keyOf(tier, kind, pol.id, col.id), ran))
      }
      out.push(`| ${pol.label} | ${cells.join(' | ')} |`)
    }
    out.push('')
    // gap 2 s after the dodge, against 2 s of plain fleeing from the same start
    out.push(`Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, ${tier} ${kind}:`, '', '| policy | 1.5 behind | 2.5 behind |', '|---|---|---|')
    for (const pid of ['flee', 'dash', 'dodgeLR', 'dodgeUD'] as Policy[]) {
      const row = ['g15', 'g25'].map((id) => { const c = all[keyOf(tier, kind, pid, id)]; const b = before?.[keyOf(tier, kind, pid, id)]; return b ? `${mean(b.gap2, b.gap2N)} -> ${mean(c.gap2, c.gap2N)}` : mean(c.gap2, c.gap2N) })
      out.push(`| ${POLICIES.find((p) => p.id === pid)?.label} | ${row.join(' | ')} |`)
    }
    out.push('')
    // 30 s of dodging whenever ready without moving on (and 30 s of standing still for comparison): a hunter that gives up as usual and one that always comes back,
    // starting 1.5 behind (the first dodge lines up with its arrival) and 6 away (the dodges keep their 1.5 s rhythm, whenever the hunter arrives)
    out.push(`30 s, hunter ${tier} ${kind}: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).`, '', '| policy | hunter | starts | caught | bites per run |', '|---|---|---|---|---|')
    for (const gap of [1.5, 6]) for (const relentless of [false, true]) for (const pid of ['stand', 'standDodge'] as Policy[]) {
      const c = runCell({ tier, kind, gap, place: 'open', policy: pid, seconds: 30, relentless }, SEEDS), key = keyOf(tier, kind, pid, `s30_${gap}_${relentless ? 'r' : 'u'}`); all[key] = c
      const b = before?.[key], pc = (x: Cell) => `${Math.round(100 * x.bitten / x.n)}%`
      out.push(`| ${POLICIES.find((p) => p.id === pid)?.label}, 30 s | ${relentless ? 'always comes back' : 'gives up as usual'} | ${gap === 1.5 ? '1.5 behind' : '6 away'} | ${b ? `${pc(b)} -> ${pc(c)}` : pc(c)} | ${b ? `${(b.bites / b.n).toFixed(2)} -> ${(c.bites / c.n).toFixed(2)}` : (c.bites / c.n).toFixed(2)} |`)
    }
    out.push('')
    out.push(...targets(tier, kind, all, before))
  }
}
const text = out.join('\n'); console.log(text)
const w = val('--write'); if (w) writeFileSync(w, text + '\n')
const j = val('--json'); if (j) writeFileSync(j, JSON.stringify(all))
