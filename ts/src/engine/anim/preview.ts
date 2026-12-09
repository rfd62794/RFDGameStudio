// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { svgWorldTransforms } from './adapters';
import { evaluate } from './evaluate';
import type { Clip, ClipSet, Joint, Profile, Rig } from './types';

const n = (v: number) => String(Math.round(v * 100) / 100);

export function shapeSvg(j: Joint): string {
  const s = j.shape;
  if (!s) return '<circle r="2" fill="#888"/>';
  const dx = s.dx ?? 0, dy = s.dy ?? 0, fill = s.fill ?? '#999';
  if (s.kind === 'ellipse') {
    return `<ellipse cx="${n(dx)}" cy="${n(dy)}" rx="${n(s.w / 2)}" ry="${n(s.h / 2)}" fill="${fill}" stroke="#222" stroke-width="0.8"/>`;
  }
  return `<rect x="${n(dx)}" y="${n(dy)}" width="${n(s.w)}" height="${n(s.h)}" rx="2" fill="${fill}" stroke="#222" stroke-width="0.8"/>`;
}

export function frameTimes(clip: Clip, count: number): number[] {
  return Array.from({ length: count }, (_, i) => (clip.loop ? i / count : count <= 1 ? 0 : i / (count - 1)));
}

/** pose frames as per-joint transform strings, for the preview page */
export function sampleFrames(rig: Rig, clip: Clip, count: number, seed = 1): { tf: string[]; vis: number[] }[] {
  return frameTimes(clip, count).map((t) => {
    const w = svgWorldTransforms(rig, evaluate(rig, clip, t, seed));
    return { tf: rig.joints.map((j) => w[j.id].transform), vis: rig.joints.map((j) => (w[j.id].visible ? 1 : 0)) };
  });
}

function rigGroup(rig: Rig, frame: { tf: string[]; vis: number[] }): string {
  return rig.joints
    .map((j, i) => (frame.vis[i] ? `<g transform="${frame.tf[i]}">${shapeSvg(j)}</g>` : ''))
    .join('');
}

/** static SVG filmstrip: `cells` frames side by side, event frames marked */
export function filmstripSvg(rig: Rig, clip: Clip, cells = 8): string {
  const cw = 100, ch = 100, label = 14;
  const frames = sampleFrames(rig, clip, cells);
  const times = frameTimes(clip, cells);
  const evAt = (t: number, i: number) => (clip.events ?? []).filter((e) => {
    const next = i + 1 < cells ? times[i + 1] : Infinity;
    return e.t >= t && e.t < next;
  }).map((e) => e.name);
  const parts: string[] = [];
  frames.forEach((f, i) => {
    const ev = evAt(times[i], i);
    parts.push(
      `<g transform="translate(${i * cw} 0)"><rect width="${cw}" height="${ch}" fill="#fafafa" stroke="#ccc"/>` +
      `<line x1="0" y1="92" x2="${cw}" y2="92" stroke="#ddd"/>` +
      `${rigGroup(rig, f)}` +
      `<text x="3" y="${ch + 11}" font-size="9" font-family="monospace" fill="#555">t=${n(times[i])}</text>` +
      (ev.length ? `<text x="3" y="10" font-size="9" font-family="monospace" fill="#c0392b">${ev.join(',')}</text>` : '') +
      `</g>`,
    );
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cells * cw} ${ch + label}" width="${cells * cw}" height="${ch + label}">` +
    `<title>${clip.clip}</title>${parts.join('')}</svg>\n`;
}

export interface PreviewInput { rigs: Record<Profile, Rig>; sets: Record<Profile, ClipSet> }

export function previewHtml(input: PreviewInput, frameCount = 32): string {
  const data: Record<string, unknown> = {};
  for (const p of Object.keys(input.rigs) as Profile[]) {
    const rig = input.rigs[p];
    const set = input.sets[p];
    const names = new Set([...Object.keys(set.clips), ...Object.keys(set.aliases ?? {})]);
    const clips: Record<string, unknown> = {};
    for (const name of names) {
      let c: Clip | undefined = set.clips[name];
      const aliasOf = c ? undefined : set.aliases?.[name];
      if (!c && aliasOf) c = set.clips[aliasOf];
      if (!c) continue;
      clips[name] = {
        duration: c.duration, loop: c.loop, aliasOf,
        events: (c.events ?? []).map((e) => [e.t, e.name]),
        frames: sampleFrames(rig, c, frameCount).map((f) => f.tf.map((t, i) => (f.vis[i] ? t.slice(7, -1) : '')))
      };
    }
    data[p] = { shapes: rig.joints.map(shapeSvg), clips };
  }
  const json = JSON.stringify(data);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Animation skeleton preview</title>
<style>
body{font-family:system-ui,sans-serif;margin:0;padding:12px;max-width:400px;background:#f4f4f6;color:#222}
h1{font-size:16px;margin:0 0 8px}
label{display:block;font-size:12px;margin:6px 0 2px}
select,button{font-size:14px;padding:6px;width:100%;box-sizing:border-box}
.row{display:flex;gap:6px;margin-top:8px}.row button{flex:1}
#stage{width:100%;aspect-ratio:1;background:#fff;border:1px solid #ccc;margin-top:8px}
#info{font:11px monospace;min-height:2.6em;margin-top:6px;color:#555}
#ev{color:#c0392b;font-weight:bold}
#strip{width:100%;height:auto;margin-top:8px;border:1px solid #ccc;background:#fff}
</style></head><body>
<h1>Animation skeleton preview</h1>
<label for="rig">Rig</label><select id="rig"></select>
<label for="clip">Clip</label><select id="clip"></select>
<label for="speed">Speed</label>
<select id="speed"><option value="1">1x</option><option value="0.5">0.5x</option><option value="0.25">0.25x</option><option value="0.1">0.1x</option></select>
<div class="row"><button id="play">Pause</button><button id="step">Step</button></div>
<svg id="stage" viewBox="0 0 100 100"><line x1="0" y1="92" x2="100" y2="92" stroke="#ddd"/><g id="body"></g></svg>
<div id="info"></div><div id="ev"></div>
<svg id="strip" viewBox="0 0 800 114"></svg>
<script>
const D=${json};
const $=id=>document.getElementById(id);
const rigSel=$('rig'),clipSel=$('clip'),body=$('body'),info=$('info'),evEl=$('ev'),strip=$('strip');
let playing=true,time=0,last=performance.now(),flash=0;
Object.keys(D).forEach(k=>rigSel.add(new Option(k,k)));
function cur(){return D[rigSel.value].clips[clipSel.value]}
function fillClips(){const keep=clipSel.value;clipSel.innerHTML='';Object.keys(D[rigSel.value].clips).forEach(k=>clipSel.add(new Option(k+(D[rigSel.value].clips[k].aliasOf?' (= '+D[rigSel.value].clips[k].aliasOf+')':''),k)));if(D[rigSel.value].clips[keep])clipSel.value=keep;time=0;drawStrip()}
function frameIndex(c,u){const n=c.frames.length;return c.loop?Math.floor(u*n)%n:Math.min(n-1,Math.round(u*(n-1)))}
function draw(u){const r=D[rigSel.value],c=cur();const f=c.frames[frameIndex(c,u)];
body.innerHTML=r.shapes.map((s,i)=>f[i]?'<g transform="matrix('+f[i]+')">'+s+'</g>':'').join('');
info.textContent=clipSel.value+'  t='+u.toFixed(2)+'  '+c.duration+'s '+(c.loop?'loop':'one-shot')}
function drawStrip(){const r=D[rigSel.value],c=cur();let h='';const cells=8;
for(let i=0;i<cells;i++){const u=c.loop?i/cells:i/(cells-1);const f=c.frames[frameIndex(c,u)];
h+='<g transform="translate('+i*100+' 0)"><rect width="100" height="100" fill="#fafafa" stroke="#ccc"/>'+r.shapes.map((s,k)=>f[k]?'<g transform="matrix('+f[k]+')">'+s+'</g>':'').join('')+'<text x="3" y="111" font-size="9" font-family="monospace" fill="#555">t='+u.toFixed(2)+'</text></g>'}
strip.innerHTML=h}
function tick(now){const dt=Math.max(0,(now-last)/1000);last=now;const c=cur();
if(playing){const prev=time;time+=dt*parseFloat($('speed').value)/c.duration;
if(time>=1){if(c.loop){time-=1;}else{time=1;if(prev<1)setTimeout(()=>{time=0},400)}}
c.events.forEach(e=>{if((prev<e[0]&&time>=e[0])||(c.loop&&time<prev&&(e[0]>prev||e[0]<=time))){evEl.textContent='event: '+e[1];flash=0.6}})}
if(flash>0){flash-=dt;if(flash<=0)evEl.textContent=''}
draw(Math.min(time,1));requestAnimationFrame(tick)}
rigSel.onchange=fillClips;clipSel.onchange=()=>{time=0;drawStrip()};
$('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pause':'Play'};
$('step').onclick=()=>{playing=false;$('play').textContent='Play';const c=cur();time=Math.min(1,time+1/c.frames.length)};
fillClips();requestAnimationFrame(tick);
</script></body></html>
`;
}
