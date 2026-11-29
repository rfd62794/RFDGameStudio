/** The self-contained showcase page: inline SVG, one inline script, web fonts only. */

import { createIdScope } from '../../artGen/primitives';
import type { Library } from '../art/library';
import { TIERS, TIER_NAMES, type ArtKind, type Tier } from '../art/types';
import { VIEWS } from '../art/views';
import { COMPONENT_NAMES, renderComponent } from '../ui/render';
import { renderScreen, sizeClasses } from '../ui/screen';
import { escapeXml } from '../ui/text';
import type { LibraryData } from '../library/load';
import { effectCells, prefabCells, type UiContent } from './contact';
import { FONT_LINK } from './sheets';

export interface ByteRow {
  asset: string;
  /** Authored YAML file. */
  recipe: number;
  /** Resolved shape list of the idle pose, all tiers, gzip. */
  shapes: number;
  /** Baked PNG per size preset, when measured. */
  png: Record<string, number>;
}

export interface CostSummary {
  tier: Tier;
  shapes: { average: number; max: number };
  svgBytes: { average: number; max: number };
  renderMs: { average: number; max: number };
}

export interface PageInput {
  library: Library;
  /** The loaded library files, for prefabs and effects. */
  data?: LibraryData;
  ui: UiContent;
  bytes: ByteRow[];
  costs: CostSummary[];
  /** The bundled browser script. */
  script: string;
}

const CSS = `
:root{--bg:#eef1f7;--panel:#fff;--ink:#172033;--muted:#4c5674;--line:#c3ccdf;--accent:#2f55c8;--on:#fff;--card:#171e2e;--cardink:#dfe6f5;--alt:#f4f6fb;--altink:#172033}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0c111b;--panel:#141b2a;--ink:#e8eef8;--muted:#a3adc6;--line:#2d3953;--accent:#7d9cff;--on:#0b1020}}
:root[data-theme="dark"]{--bg:#0c111b;--panel:#141b2a;--ink:#e8eef8;--muted:#a3adc6;--line:#2d3953;--accent:#7d9cff;--on:#0b1020}
*{box-sizing:border-box}
html,body{margin:0;max-width:100%;overflow-x:hidden}
body{background:var(--bg);color:var(--ink);font:16px/1.5 'Atkinson Hyperlegible',system-ui,sans-serif}
main{max-width:1280px;margin:0 auto;padding:0 16px 48px}
h1,h2,h3{font-family:'Chakra Petch',system-ui,sans-serif;line-height:1.2;margin:24px 0 8px}
h1{font-size:30px}p{margin:6px 0;color:var(--muted)}
nav{position:sticky;top:0;z-index:2;background:var(--bg);padding:8px 0;border-bottom:1px solid var(--line)}
.bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}
button,select{font:inherit;font-size:14px;min-height:40px;padding:4px 12px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--ink);max-width:100%}
button[aria-pressed="true"]{background:var(--accent);color:var(--on);border-color:var(--accent)}
label{display:flex;flex-direction:column;font-size:14px;color:var(--muted);min-width:0;flex:1 1 140px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--min,150px),1fr));gap:8px}
figure{margin:0;background:var(--card);color:var(--cardink);border:1px solid var(--line);border-radius:10px;padding:8px;text-align:center;min-width:0}
body.flip-cards figure{background:var(--alt);color:var(--altink)}
figure>svg{display:block;margin:0 auto;max-width:100%;height:auto}
figcaption{font-size:14px;margin-top:4px;overflow-wrap:anywhere}
[data-pick]{cursor:pointer}
.strip{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}
.strip figure{max-width:100%}
.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--min,320px)),1fr));gap:12px}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:8px;max-height:420px}
table{border-collapse:collapse;font-size:14px;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:4px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
th:first-child,td:first-child{text-align:left}
th{position:sticky;top:0;background:var(--panel)}
summary{cursor:pointer;min-height:40px;font-weight:700}
[hidden]{display:none!important}
`;

const GROUPS: [string, string][] = [
  ['all', 'All'], ['inspect', 'Compare'], ['mechs', 'Mechs'], ['creatures', 'Creatures'],
  ['props', 'Props'], ['icons', 'Icons'], ['tiles', 'Tiles'], ['components', 'Components'],
  ['layouts', 'Layouts'], ['prefabs', 'Prefabs'], ['textures', 'Textures'], ['effects', 'Effects'],
  ['reports', 'Measurements'],
];

const table = (head: string[], rows: (string | number)[][]) =>
  `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>` +
  rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>';

const average = (values: number[]) =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;

export function showcasePage(input: PageInput): string {
  const { library, ui, bytes, costs, data: files } = input;
  const figures = (cells: string[]) => cells.join('')
    .replace(/<div class="cell">/g, '<figure>').replace(/<div class="cap">/g, '<figcaption>')
    .replace(/<\/div><\/div>/g, '</figcaption></figure>');
  const ids = createIdScope('pg');
  const section = (group: string, title: string, note: string, body: string) =>
    `<section data-group="${group}" id="${group}"><h2>${title}</h2><p>${note}</p>${body}</section>`;
  const gallery = (kinds: ArtKind[], px: number, min: number, switchable = true) =>
    `<div class="gallery" style="--min:${min}px">` +
    kinds.flatMap(kind => library.ids(kind)).map(id => {
      const def = library.get(id);
      const k = px / Math.max(def.design.width, def.design.height);
      const svg = library.svg(id, {
        tier: 2, width: Math.round(def.design.width * k), height: Math.round(def.design.height * k), ids,
      });
      return `<figure data-pick="${id}"${switchable ? ` data-art="${id}" data-px="${px}"` : ''}>${svg}<figcaption>${escapeXml(def.name)}</figcaption></figure>`;
    }).join('') + '</div>';

  const inspect =
    '<div class="bar"><label>Asset<select id="pick-asset"></select></label>' +
    '<label>Pose<select id="pick-pose"></select></label><label>Palette<select id="pick-variant"></select></label></div>' +
    '<h3>Quality tier</h3><div class="bar" id="pick-tier"></div><h3>Output size</h3><div class="bar" id="pick-size"></div>' +
    '<h3>View</h3><div class="bar" id="pick-view"></div><div class="strip" id="pick-main"><noscript>The switcher needs scripts. The galleries below do not.</noscript></div>' +
    '<h3>Same asset at every tier</h3><div class="strip" id="pick-tiers"></div>' +
    '<h3>Same asset at every size</h3><div class="strip" id="pick-sizes"></div>' +
    '<h3>Front, left, right, back</h3><div class="strip" id="pick-views"></div>';

  const components = ui.components.flatMap(doc => doc.examples.map(example => {
    const [w, h] = example.size;
    const svg = renderComponent(example.props, { x: 0, y: 0, w, h }, { library, theme: ui.theme, ids });
    return `<figure style="background:${ui.theme.themes.dark.colours.bg};color:#c3cae0">${svg}<figcaption>${doc.id}: ${example.name}</figcaption></figure>`;
  })).join('');

  const layouts = (['handheld', 'phone', 'desktop'] as const).map(cls => {
    // Desktop screens are drawn by the script, which keeps the file small.
    const shots = ui.layouts.filter(l => sizeClasses(l).includes(cls)).map(l => {
      const svg = cls === 'desktop' ? '' : renderScreen(l, cls, { library, theme: ui.theme, ids });
      const lazy = cls === 'desktop' ? ` data-screen="${l.layout}"` : '';
      return `<figure${lazy}>${svg}<figcaption>${escapeXml(l.name)}: ${escapeXml(l.use)}</figcaption></figure>`;
    }).join('');
    const label = { handheld: 'Handheld 640 x 480', phone: 'Phone 390 x 844', desktop: 'Desktop 1280 x 720' }[cls];
    const min = { handheld: 320, phone: 170, desktop: 460 }[cls];
    return `<h3>${label}</h3><div class="shots" style="--min:${min}px">${shots}</div>`;
  }).join('');

  const sizes = [...new Set(bytes.flatMap(r => Object.keys(r.png)))];
  const coverageRows = library.ids().filter(id => !['icon', 'tile', 'texture'].includes(library.get(id).kind))
    .map(id => [id, ...VIEWS.map(v => library.coverage(id)[v])]);
  const tally = VIEWS.map(v => {
    const counts: Record<string, number> = {};
    for (const row of coverageRows) {
      const source = row[VIEWS.indexOf(v) + 1];
      counts[source] = (counts[source] ?? 0) + 1;
    }
    return [v, counts.authored ?? 0, counts.projected ?? 0, counts.mirrored ?? 0, counts.fallback ?? 0];
  });
  const reports =
    '<h3>Cost per tier (all assets, idle pose)</h3>' +
    table(['tier', 'shapes avg', 'shapes max', 'SVG bytes avg', 'SVG bytes max', 'write ms avg', 'write ms max'],
      costs.map(c => [TIER_NAMES[c.tier], c.shapes.average, c.shapes.max, c.svgBytes.average, c.svgBytes.max, c.renderMs.average, c.renderMs.max])) +
    '<h3>Stored bytes (average per asset)</h3>' +
    table(['layer', 'bytes'], [
      ['recipe (YAML file)', average(bytes.map(r => r.recipe))],
      ['shape list, gzip, all tiers', average(bytes.map(r => r.shapes))],
      ...sizes.map(s => [`baked PNG ${s}`, average(bytes.flatMap(r => (r.png[s] ? [r.png[s]] : [])))]),
    ]) +
    '<p>A recipe relies on the shared form code. Reused parts are counted in their own file, so an assembled mech has a very small recipe.</p>' +
    '<details><summary>Bytes for every asset</summary>' +
    table(['asset', 'recipe', 'shapes gz', ...sizes.map(s => `PNG ${s}`)],
      bytes.map(r => [r.asset, r.recipe, r.shapes, ...sizes.map(s => r.png[s] ?? '-')])) + '</details>' +
    '<h3>View coverage (sprites)</h3>' + table(['view', 'authored', 'projected', 'mirrored', 'fallback'], tally) +
    '<p>Projected views are drawn from the 3D forms only: flat details such as eyes and textures are missing, and side views of cut-out shapes look like slabs until they are authored.</p>' +
    '<details><summary>Views of every sprite</summary>' + table(['asset', ...VIEWS], coverageRows) + '</details>';

  const count = (...kinds: ArtKind[]) => kinds.reduce((n, k) => n + library.ids(k).length, 0);
  const extras = files
    ? section('prefabs', 'Prefabs', 'Compositions of other files, each in its states. Effects are shown as one still moment.',
      `<div class="shots" style="--min:320px">${figures(prefabCells(files, library, ids))}</div>`) +
      section('textures', 'Textures', 'Square recipes that repeat without seams.', gallery(['texture'], 96, 110)) +
      section('effects', 'Effects', 'Effect files in the effects module vocabulary. Still preview only; motion comes with that module.',
        `<div class="gallery" style="--min:170px">${figures(effectCells(files))}</div>`)
    : '';
  const data = JSON.stringify(library.ids().map(id => library.get(id))).replace(/</g, '\\u003c');

  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>Shape Kit</title>${FONT_LINK}<style>${CSS}</style></head><body><main>` +
    `<h1>Shape kit</h1><p>${library.ids().length} assets stored as data and drawn by code: ${count('humanoid')} mechs, ${count('part')} mech parts, ` +
    `${count('creature')} creatures, ${count('prop', 'structure', 'nature', 'item')} objects and items, ${count('icon')} icons, ${count('tile')} terrain tiles; ` +
    `${COMPONENT_NAMES.length} UI components and ${ui.layouts.length} screen layouts. No bitmaps and no AI image models.</p>` +
    `<nav><div class="bar">${GROUPS.map(([k, l]) => `<button type="button" data-show="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>` +
    `<div class="bar"><span>Gallery tier</span>${TIERS.map(t => `<button type="button" data-gallery-tier="${t}" aria-pressed="${t === 2}">q${t}</button>`).join('')}` +
    '<button type="button" id="toggle-cards">Card colour</button><button type="button" id="toggle-theme">Light / dark</button></div></nav>' +
    section('inspect', 'Compare one asset', 'Pick tier, size, pose, palette and view. Tap any card below to load it here.', inspect) +
    section('mechs', 'Mechs', 'Six themes plus a mixed salvage build, each assembled from shared parts.', gallery(['humanoid'], 220, 150) + '<h3>Parts</h3>' + gallery(['part'], 130, 100)) +
    section('creatures', 'Creatures', 'Twelve body plans.', gallery(['creature'], 200, 140)) +
    section('props', 'Props and items', 'Buildings, containers, nature, camp gear, loot and food.', gallery(['prop', 'structure', 'nature', 'item'], 200, 140)) +
    section('icons', 'Icons', 'Tinted by the theme at draw time.', gallery(['icon'], 48, 84, false)) +
    section('tiles', 'Terrain tiles', 'Square tiles that repeat.', gallery(['tile'], 96, 110)) +
    section('components', 'UI components', 'Host-neutral descriptions drawn by the SVG renderer.', `<div class="shots" style="--min:300px">${components}</div>`) +
    section('layouts', 'Screen layouts', 'Layout trees for the studio resolver, filled with the components above.', layouts) +
    extras +
    section('reports', 'Measurements', 'Measured on this build. 3D triangle counts are not produced yet.', reports) +
    `</main><script type="application/json" id="shape-kit-data">${data}</script>` +
    `<script type="application/json" id="shape-kit-ui">${JSON.stringify({ theme: ui.theme, layouts: ui.layouts }).replace(/</g, '\\u003c')}</script>` +
    `<script>${input.script.replace(/<\/script/g, '<\\/script')}</script></body></html>`
  );
}
