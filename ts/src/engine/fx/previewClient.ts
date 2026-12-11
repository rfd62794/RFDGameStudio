// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { EFFECTS } from './registry';
import { evaluate } from './evaluate';
import { drawPrims } from './canvasRenderer';
import { standInContext, standInSvg, VIEW } from './standIn';
import { TIERS, TIER_CAPS, type Tier } from './types';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const names = [...EFFECTS.keys()];
const sel = $<HTMLSelectElement>('fx-effect');
for (const n of names) sel.add(new Option(n, n));
const tierSel = $<HTMLSelectElement>('fx-tier');
for (const t of TIERS) tierSel.add(new Option(`${t} (cap ${TIER_CAPS[t]})`, t));
tierSel.value = 'q1';
const speedSel = $<HTMLSelectElement>('fx-speed');
const reduced = $<HTMLInputElement>('fx-reduced');
const mirror = $<HTMLInputElement>('fx-mirror');
const scrub = $<HTMLInputElement>('fx-scrub');
const playBtn = $<HTMLButtonElement>('fx-play');
const info = $<HTMLElement>('fx-info');
const canvas = $<HTMLCanvasElement>('fx-canvas');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const g = canvas.getContext('2d')!;

let facing: 1 | -1 = 1;
let bodies: HTMLImageElement | null = null;
function loadBodies(): void {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${VIEW.w}" height="${VIEW.h}">${standInSvg(facing)}</svg>`;
  const img = new Image();
  img.onload = () => {
    bodies = img;
    draw();
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

let t = 0;
let playing = true;
let last = 0;
let seed = 1;

function draw(): void {
  const effect = EFFECTS.get(sel.value)!;
  const ctx = standInContext(facing);
  const f = evaluate(effect, ctx, t, seed, tierSel.value as Tier, { reduced: reduced.checked });
  g.clearRect(0, 0, VIEW.w, VIEW.h);
  g.fillStyle = '#1b1d24';
  g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.save();
  let dx = 0;
  let dy = 0;
  for (const p of f.prims) if (p.k === 'offset') { dx += p.dx; dy += p.dy; }
  g.translate(dx, dy);
  if (bodies) g.drawImage(bodies, 0, 0);
  g.restore();
  drawPrims(g, f.prims, VIEW);
  scrub.max = String(Math.round(effect.duration * 1000));
  scrub.value = String(Math.round(t * 1000));
  info.textContent =
    `${effect.effect}  t=${t.toFixed(2)}s / ${effect.duration}s  primitives: ${f.prims.length} / ${TIER_CAPS[tierSel.value as Tier]}` +
    (f.dropped ? `  (dropped ${f.dropped})` : '');
}

function tick(now: number): void {
  const effect = EFFECTS.get(sel.value)!;
  if (playing) {
    t += ((now - last) / 1000) * Number(speedSel.value);
    if (t >= effect.duration + 0.25) {
      t = 0;
      seed++;
    }
    draw();
  }
  last = now;
  requestAnimationFrame(tick);
}

sel.onchange = () => { t = 0; draw(); };
tierSel.onchange = draw;
reduced.onchange = draw;
mirror.onchange = () => { facing = mirror.checked ? -1 : 1; loadBodies(); };
speedSel.onchange = () => {};
scrub.oninput = () => { playing = false; playBtn.textContent = 'Play'; t = Number(scrub.value) / 1000; draw(); };
playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play'; };
$<HTMLButtonElement>('fx-replay').onclick = () => { t = 0; seed++; playing = true; playBtn.textContent = 'Pause'; };
loadBodies();
requestAnimationFrame(tick);
