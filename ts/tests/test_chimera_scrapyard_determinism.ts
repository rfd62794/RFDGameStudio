// new: Chimera Scrapyard stage 1b: the browser (fengari, 32-bit integers) must play the same fights as the native runtime
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { LuaExecutor } from '../src/engine/executor';

const ROOT = resolve(__dirname, '..', '..');
const PRIMITIVES = ['action', 'entity', 'resolution', 'consequence', 'movement', 'physics', 'lifecycle'];
const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

function engineSource(): string {
  const parts: string[] = [];
  for (const p of PRIMITIVES) {
    const rel = `engine/primitives/${p}.lua`;
    if (existsSync(resolve(ROOT, rel))) parts.push(read(rel));
  }
  for (const s of ['combat', 'inventory']) parts.push(read(`engine/systems/${s}.lua`));
  return parts.join('\n\n');
}

const PINNED = JSON.parse(read('tests/fixtures/chimera_scrapyard_pinned.json'));
const SLOTS = ['head', 'chest', 'left_arm', 'right_arm', 'left_leg', 'right_leg'];

type Row = Record<string, any>;

function makeCaller() {
  const source =
    read('games/chimera_scrapyard/content.lua') +
    '\n' +
    read('games/chimera_scrapyard/logic.lua');
  const ex = new LuaExecutor(source, 1, engineSource());
  return (fn: string, ...args: unknown[]) => ex.call(fn, ...args)[0] as any;
}

// Same strategy as the native test: highest hit chance x (part + core damage), first on ties.
// The pinned fights were recorded before rq-2 basics: the replay never picks one.
function greedy(call: ReturnType<typeof makeCaller>, st: Row): [string, string] {
  let best: [number, string, string] | null = null;
  for (const m of call('list_moves', st, 'player') as Row[]) {
    if (!m.usable || m.power <= 0 || m.basic) continue;
    for (const t of call('list_targets', st, m.id) as Row[]) {
      if (!t.allowed) continue;
      const v = t.hit_chance * (t.part_damage + t.core_damage);
      if (best === null || v > best[0]) best = [v, m.id, t.target];
    }
  }
  return [best![1], best![2]];
}

function digest(call: ReturnType<typeof makeCaller>, seed: number) {
  let st = call('begin_fight', call('new_run', seed)).state;
  const actions: string[][] = [];
  const eventTypes: string[][] = [];
  while (st.phase === 'fight') {
    const [a, t] = greedy(call, st);
    const r = call('take_turn', st, a, t);
    st = r.state;
    actions.push([a, t]);
    eventTypes.push((r.events as Row[]).slice(1).map((e) => e.type + (e.glancing ? '!' : '')));
  }
  return {
    seed, phase: st.phase, reason: st.result_reason, turns: st.turn_no,
    player_core: st.player.core, foe_core: st.foe.core,
    foe_parts: SLOTS.map((s) => st.foe.parts[s].id), actions, event_types: eventTypes,
  };
}

describe('Chimera Scrapyard on fengari matches the pinned native values', () => {
  const call = makeCaller();

  it('lcg_mix and lcg_next give the pinned numbers, including inputs that would wrap 32 bits', () => {
    for (const [a, b, want] of PINNED.lcg_mix) expect(call('lcg_mix', a, b)).toBe(want);
    for (const [x, want] of PINNED.lcg_next) expect(call('lcg_next', x)).toBe(want);
  });

  it('resolve_hit rolls are the pinned ones', () => {
    for (const [seed, roll, hit, glancing] of PINNED.resolve_hit) {
      const r = call('resolve_hit', { accuracy: 50, speed: 0 }, { agility: 0, speed: 0 }, seed);
      expect([r.roll, r.hit, r.glancing]).toEqual([roll, hit, glancing]);
    }
  });

  it('generate_foe picks the pinned parts', () => {
    for (const [seed, ids] of PINNED.foes) {
      const foe = call('generate_foe', call('new_run', seed));
      expect(SLOTS.map((s) => foe.parts[s].id)).toEqual(ids);
    }
  });

  it('whole fights replay identically to the native runtime', () => {
    for (const want of PINNED.fights) expect(digest(call, want.seed)).toEqual(want);
  });

  it('control: the stage 1 roll formula really does drift on fengari, so the pins can fail', () => {
    const plain = new LuaExecutor(
      `function plain_roll(seed)
         local x = math.floor(seed) % 2147483648
         for _ = 1, 3 do x = (x * 1103515245 + 12345) % 2147483648 end
         return (x // 65536) % 100 + 1
       end`,
      1,
    );
    let differing = 0;
    for (const [seed, roll] of PINNED.resolve_hit) {
      if (plain.call('plain_roll', seed)[0] !== roll) differing++;
    }
    expect(differing).toBeGreaterThan(0);
  });
});
