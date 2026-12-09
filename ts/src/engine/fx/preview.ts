// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/**
 * Preview command. From `ts/`:  npx vite-node src/engine/fx/preview.ts [outDir]
 * Writes one self-contained HTML page (effect engine bundled inline) and a filmstrip SVG per effect.
 */
import { build } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EFFECTS } from './registry';
import { evaluate } from './evaluate';
import { primsToSvg } from './svgRenderer';
import { standInContext, standInSvg, VIEW } from './standIn';

const here = dirname(fileURLToPath(import.meta.url));

export function filmstripSvg(id: string, tier: 'q0' | 'q1' | 'q2' | 'q3', frames = 6): string {
  const effect = EFFECTS.get(id)!;
  const ctx = standInContext(1);
  const cellW = VIEW.w;
  const cellH = VIEW.h;
  const cols = 3;
  const rows = Math.ceil(frames / cols);
  const cells: string[] = [];
  const tEnd = effect.duration * 0.92;
  for (let i = 0; i < frames; i++) {
    const t = (tEnd * (i + 0.5)) / frames;
    const f = evaluate(effect, ctx, t, 1, tier);
    const x = (i % cols) * cellW;
    const y = Math.floor(i / cols) * (cellH + 16);
    cells.push(
      `<g transform="translate(${x} ${y})"><svg width="${cellW}" height="${cellH}" viewBox="0 0 ${cellW} ${cellH}" overflow="hidden">` +
        `<rect width="${cellW}" height="${cellH}" fill="#1b1d24"/>${standInSvg(1)}${primsToSvg(f.prims, VIEW)}</svg>` +
        `<text x="6" y="${cellH + 12}" font-family="monospace" font-size="11" fill="#9aa">t=${t.toFixed(2)}s  prims=${f.prims.length}</text></g>`,
    );
  }
  const w = cellW * cols;
  const h = rows * (cellH + 16);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="${w}" height="${h}" fill="#0e0f13"/>` +
    `<text x="6" y="12" font-family="monospace" font-size="11" fill="#cde" transform="translate(0 0)"></text>` +
    cells.join('') +
    `</svg>`
  );
}

async function bundleClient(): Promise<string> {
  const out = await build({
    configFile: false,
    logLevel: 'warn',
    root: resolve(here, '../../..'),
    build: {
      write: false,
      minify: true,
      target: 'es2020',
      lib: { entry: join(here, 'previewClient.ts'), formats: ['iife'], name: 'FxPreview', fileName: 'fx' },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  const outputs = Array.isArray(out) ? out : [out];
  const chunk = (outputs[0] as { output: Array<{ type: string; code?: string }> }).output.find((o) => o.type === 'chunk');
  if (!chunk?.code) throw new Error('fx preview: client bundle produced no code');
  return chunk.code.replace(/<\/script/gi, '<\\/script');
}

const PAGE = (script: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RFD battle effects preview</title>
<style>
:root{color-scheme:dark}
body{margin:0;padding:12px;background:#0e0f13;color:#dde;font:14px system-ui,sans-serif}
main{max-width:640px;margin:0 auto}
h1{font-size:16px;margin:0 0 10px}
canvas{width:100%;height:auto;aspect-ratio:4/3;display:block;background:#1b1d24;border:1px solid #333;image-rendering:auto}
.row{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;align-items:center}
select,button{font:inherit;padding:6px 8px;background:#20232c;color:#dde;border:1px solid #444;border-radius:4px}
label{display:flex;gap:4px;align-items:center}
input[type=range]{flex:1;min-width:120px}
#fx-info{font:12px monospace;color:#9ab;min-height:2.4em}
</style></head><body><main>
<h1>Battle effects preview</h1>
<canvas id="fx-canvas"></canvas>
<div id="fx-info"></div>
<div class="row"><select id="fx-effect" aria-label="Effect"></select><select id="fx-tier" aria-label="Tier"></select></div>
<div class="row"><button id="fx-play">Pause</button><button id="fx-replay">Replay</button>
<select id="fx-speed" aria-label="Speed"><option value="1">1x</option><option value="0.5">0.5x</option><option value="0.25">0.25x</option><option value="0.1">0.1x</option></select>
<label><input type="checkbox" id="fx-reduced">Reduced</label><label><input type="checkbox" id="fx-mirror">Mirror</label></div>
<div class="row"><input type="range" id="fx-scrub" min="0" max="1000" value="0" aria-label="Scrub"></div>
</main><script>${script}</script></body></html>
`;

async function main(): Promise<void> {
  const outDir = resolve(process.argv[2] ?? join(here, 'preview'));
  mkdirSync(join(outDir, 'filmstrips'), { recursive: true });
  const script = await bundleClient();
  writeFileSync(join(outDir, 'index.html'), PAGE(script));
  for (const id of EFFECTS.keys()) {
    writeFileSync(join(outDir, 'filmstrips', `${id.replace('/', '_')}.svg`), filmstripSvg(id, 'q1'));
  }
  console.log(`wrote ${outDir}/index.html and ${EFFECTS.size} filmstrips`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
