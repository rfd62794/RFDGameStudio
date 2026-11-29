/**
 * Library effects: the conversion to the effects module's format, the checks,
 * and a still preview. Motion belongs to the effects module.
 */

import { fmt, pointsAttr, polar, starPoints, type Pt } from '../../artGen/primitives';
import { mulberry32, hashStringToSeed } from '../../shared/seededRandom';
import { EFFECT_CAPS, MAX_FLASHES_PER_SECOND, type EffectBody, type EffectLayer } from '../schema/library';

export type EffectTier = keyof typeof EFFECT_CAPS;

/** Colour names the effects module knows. */
export const EFFECT_COLOURS: Record<string, string> = {
  flash: '#ffffff', spark: '#ffd24a', ember: '#ff7a2a', smoke: '#8a8a94', steel: '#a9bccf',
  oil: '#26262c', dust: '#b59a72', danger: '#ff4040', heal: '#5cf08a', shield: '#4aa8ff',
  status: '#b46cff', gold: '#ffc83d', confetti_a: '#ff5c8a', confetti_b: '#5cd6ff',
};

/** The effects module's shape: `category/name` plus the layers, without `loop`. */
export function toFxEffect(id: string, body: EffectBody) {
  const [, category, name] = id.split('/');
  return { effect: `${category}/${name}`, duration: body.duration, impact: body.impact, layers: body.layers };
}

const longest = (life: number | [number, number]) => (Array.isArray(life) ? life[1] : life);

export function particleCount(layer: EffectLayer, tier: EffectTier): number {
  const counts = 'count' in layer ? layer.count : 'links' in layer ? layer.links : undefined;
  if (!counts) return 'type' in layer && !['shake', 'tint', 'flash'].includes(layer.type) ? 1 : 0;
  const order: EffectTier[] = ['q0', 'q1', 'q2', 'q3'];
  for (let i = order.indexOf(tier); i >= 0; i--) {
    const found = counts[order[i]];
    if (found !== undefined) return found;
  }
  return 0;
}

const tierIndex = (tier: string) => Number(tier.slice(1));

export function effectCost(body: EffectBody, tier: EffectTier): number {
  return body.layers
    .filter(layer => tierIndex(layer.tier_min ?? 'q0') <= tierIndex(tier))
    .reduce((n, layer) => n + particleCount(layer, tier), 0);
}

export function effectProblems(id: string, body: EffectBody): string[] {
  const out: string[] = [];
  for (const layer of body.layers) {
    const start = (layer.start === 'impact' ? body.impact : 0) + (layer.offset ?? 0);
    const end = start + longest(layer.life);
    if (start < 0) out.push(`${id}: a ${layer.type} layer starts before 0s`);
    if (!body.loop && end > body.duration + 1e-9) {
      out.push(`${id}: a ${layer.type} layer ends after ${body.duration}s and the effect is not marked looping`);
    }
    if ('colour' in layer) {
      const names = Array.isArray(layer.colour) ? layer.colour : [layer.colour];
      for (const n of names.filter(c => !c.startsWith('#') && !EFFECT_COLOURS[c])) {
        out.push(`${id}: unknown colour "${n}"`);
      }
    }
  }
  const flashes = body.layers.filter(layer => layer.type === 'flash').length;
  const window = body.loop ? Math.min(1, body.duration) : 1;
  if (flashes / window > MAX_FLASHES_PER_SECOND) {
    out.push(`${id}: more than ${MAX_FLASHES_PER_SECOND} flashes a second`);
  }
  for (const tier of Object.keys(EFFECT_CAPS) as EffectTier[]) {
    const cost = effectCost(body, tier);
    if (cost > EFFECT_CAPS[tier]) out.push(`${id} ${tier}: ${cost} particles, cap ${EFFECT_CAPS[tier]}`);
  }
  return out;
}

const pick = (colour: string | string[], rng: () => number) => {
  const name = Array.isArray(colour) ? colour[Math.floor(rng() * colour.length)] : colour;
  return name.startsWith('#') ? name : EFFECT_COLOURS[name];
};
const between = (range: [number, number], t: number) => range[0] + (range[1] - range[0]) * t;

/** One frozen moment of an effect around a point, for catalogues and prefab previews. */
export function effectStill(
  id: string, body: EffectBody, at: Pt, tier: EffectTier = 'q2', scale = 1,
): string {
  const rng = mulberry32(hashStringToSeed(id));
  let out = '';
  for (const layer of body.layers) {
    if (tierIndex(layer.tier_min ?? 'q0') > tierIndex(tier)) continue;
    const shift = 'shift' in layer ? layer.shift ?? [0, 0] : [0, 0];
    const x = at[0] + shift[0] * scale;
    const y = at[1] + shift[1] * scale;
    if (layer.type === 'emitter') {
      for (let i = 0; i < particleCount(layer, tier); i++) {
        const age = rng();
        const life = between(layer.life, rng());
        const t = age * life;
        const a = (between(layer.angle, rng()) * Math.PI) / 180;
        const speed = between(layer.speed, rng()) * (1 / (1 + (layer.drag ?? 0) * t));
        const box = (layer.scatter ?? 0) * 2;
        const px = x + ((rng() - 0.5) * (layer.spread ?? 0) + (rng() - 0.5) * box + Math.cos(a) * speed * t) * scale;
        const py = y + ((rng() - 0.5) * box * 0.7 + Math.sin(a) * speed * t + 0.5 * (layer.gravity ?? 0) * t * t) * scale;
        const grow = 1 + ((layer.end_scale ?? 0.3) - 1) * age;
        const r = Math.max(0.6, between(layer.size ?? [2, 3], rng()) * grow * scale);
        const fill = pick(layer.colour, rng);
        const alpha = Math.round((layer.alpha ?? 1) * (1 - age * 0.6) * 100) / 100;
        const common = `fill="${fill}" opacity="${alpha}"`;
        if (layer.shape === 'square') {
          out += `<rect x="${fmt(px - r)}" y="${fmt(py - r)}" width="${fmt(r * 2)}" height="${fmt(r * 2)}" transform="rotate(${fmt(rng() * 90)} ${fmt(px)} ${fmt(py)})" ${common}/>`;
        } else if (layer.shape === 'spark' || layer.shape === 'plus') {
          out += `<polygon points="${pointsAttr(starPoints(px, py, r * 2, r * 0.5, 4, layer.shape === 'spark' ? a : -Math.PI / 2))}" ${common}/>`;
        } else if (layer.shape === 'triangle') {
          out += `<polygon points="${pointsAttr([0, 1, 2].map(k => polar(px, py, r * 1.5, a + (k * Math.PI * 2) / 3)))}" ${common}/>`;
        } else {
          out += `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="${fmt(r)}" ${common}/>`;
        }
      }
    } else if (layer.type === 'ring' || layer.type === 'shield' || layer.type === 'reticle') {
      const r = (typeof layer.radius === 'number' ? layer.radius : between(layer.radius, 0.6)) * scale;
      const w = ('width' in layer ? between(layer.width, 0.5) : 2.5) * scale;
      out += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="none" stroke="${pick(layer.colour, rng)}" stroke-width="${fmt(w)}" opacity="0.8"/>`;
    } else if (layer.type === 'slash') {
      const [a0, a1] = layer.angle.map(d => (d * Math.PI) / 180);
      const r = layer.radius * scale;
      const from = polar(x, y, r, a0);
      const to = polar(x, y, r, a1);
      out += `<path d="M${fmt(from[0])} ${fmt(from[1])}A${fmt(r)} ${fmt(r)} 0 0 ${a1 > a0 ? 1 : 0} ${fmt(to[0])} ${fmt(to[1])}" fill="none" stroke="${pick(layer.colour, rng)}" stroke-width="${fmt(layer.width * scale)}" stroke-linecap="round"/>`;
    } else if (layer.type === 'speedlines') {
      const a = (layer.angle * Math.PI) / 180;
      for (let i = 0; i < particleCount(layer, tier); i++) {
        const across = (rng() - 0.5) * (layer.across ?? 50);
        const along = rng() * (layer.travel ?? 80) - (layer.travel ?? 80) / 2;
        const len = between(layer.length, rng()) * scale;
        const px = x + (Math.cos(a) * along - Math.sin(a) * across) * scale;
        const py = y + (Math.sin(a) * along + Math.cos(a) * across) * scale;
        out += `<line x1="${fmt(px)}" y1="${fmt(py)}" x2="${fmt(px + Math.cos(a) * len)}" y2="${fmt(py + Math.sin(a) * len)}" stroke="${pick(layer.colour, rng)}" stroke-width="${fmt(1.6 * scale)}" opacity="0.8"/>`;
      }
    } else if (layer.type === 'beam' || layer.type === 'chain') {
      const w = ('width' in layer ? layer.width : 3) * scale;
      out += `<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + 60 * scale)}" y2="${fmt(y)}" stroke="${pick(layer.colour, rng)}" stroke-width="${fmt(w)}" stroke-linecap="round"/>`;
    }
  }
  return out;
}
