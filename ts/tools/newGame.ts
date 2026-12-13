// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/**
 * Plans and writes a new starter game (npm run new-game). Pure planning is separate from writing so tests
 * can check the output without touching the repo. Templates live in tools/new_game_template/*.tpl.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compileScreen, screenJson } from '../src/ui/a2ui/build';

export const ID_PATTERN = /^[a-z][a-z0-9_]{1,30}$/;
const TS_ROOT = resolve(__dirname, '..');
const TEMPLATE_DIR = join(__dirname, 'new_game_template');

export interface PlannedFile {
  /** Path relative to ts/. */
  path: string;
  contents: string;
}

/** "My Game", "my-game" and "My_Game" all become my_game. */
export function toId(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_');
}

export function labelFromId(id: string): string {
  return id.split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

export function camelFromId(id: string): string {
  const [first, ...rest] = id.split('_');
  return first + rest.map((w) => (w ? w[0].toUpperCase() + w.slice(1) : '')).join('');
}

/** A stable accent colour per id, so new cards do not all look alike. */
export function colorFor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const palette = ['#10b981', '#38bdf8', '#f59e0b', '#a78bfa', '#f472b6', '#fb7185', '#2dd4bf', '#facc15'];
  return palette[h % palette.length];
}

/** One step above the highest `order:` in any config.ts under gamesDir (rounded up to a multiple of 10). */
export function nextOrder(gamesDir: string): number {
  let max = 0;
  for (const name of readdirSync(gamesDir)) {
    const cfg = join(gamesDir, name, 'config.ts');
    if (!existsSync(cfg)) continue;
    const m = /\border:\s*(\d+)/.exec(readFileSync(cfg, 'utf8'));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return (Math.floor(max / 10) + 1) * 10;
}

export interface PlanOptions {
  id: string;
  label?: string;
  tsRoot?: string;
}

const TEMPLATE_TARGETS: Record<string, (id: string) => string> = {
  'logic.ts.tpl': (id) => `src/games/${id}/logic.ts`,
  'render.ts.tpl': (id) => `src/games/${id}/render.ts`,
  'save.ts.tpl': (id) => `src/games/${id}/save.ts`,
  'App.tsx.tpl': (id) => `src/games/${id}/App.tsx`,
  'config.ts.tpl': (id) => `src/games/${id}/config.ts`,
  'README.md.tpl': (id) => `src/games/${id}/README.md`,
  'settings.yaml.tpl': (id) => `src/games/${id}/ui/settings.yaml`,
  'test.ts.tpl': (id) => `tests/test_${id}_starter.ts`,
};

export function planNewGame(opts: PlanOptions): PlannedFile[] {
  const root = opts.tsRoot ?? TS_ROOT;
  const id = opts.id;
  if (!ID_PATTERN.test(id)) {
    throw new Error(`game id "${id}" must be lowercase letters, digits and underscores, starting with a letter (2 to 31 characters)`);
  }
  const gameDir = join(root, 'src', 'games', id);
  if (existsSync(gameDir)) throw new Error(`ts/src/games/${id} already exists; choose another name`);
  const label = opts.label ?? labelFromId(id);
  const subs: Record<string, string> = {
    __ID__: id,
    __LABEL__: label,
    __CAMEL__: camelFromId(id),
    __COLOR__: colorFor(id),
    __ORDER__: String(nextOrder(join(root, 'src', 'games'))),
  };
  const render = (text: string) => Object.entries(subs).reduce((acc, [k, v]) => acc.split(k).join(v), text);

  const out: PlannedFile[] = [];
  for (const [tpl, target] of Object.entries(TEMPLATE_TARGETS)) {
    const text = render(readFileSync(join(TEMPLATE_DIR, tpl), 'utf8'));
    out.push({ path: target(id), contents: text });
    if (tpl === 'settings.yaml.tpl') {
      const shown = target(id);
      out.push({ path: shown.replace(/\.yaml$/, '.json'), contents: screenJson(compileScreen(text, shown)) });
    }
  }
  return out;
}

export function writePlan(files: PlannedFile[], tsRoot: string = TS_ROOT): void {
  for (const f of files) {
    const abs = join(tsRoot, f.path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, f.contents);
  }
}
