/** The SVG renderer for UI components. Each draws inside the rectangle it is given. */

import { createIdScope, fmt, type IdScope } from '../../artGen/primitives';
import type { Library } from '../art/library';
import type { Tier, View } from '../art/types';
import { escapeXml, fitText, textWidth, wrapText } from './text';
import type { Component, Rarity, RiskLevel, Slot, Theme, ThemeFile, Tone } from './types';

export interface UiContext {
  library: Library;
  theme: ThemeFile;
  /** Which palette of the theme file to use. */
  mode?: string;
  ids?: IdScope;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Of<N extends Component['component']> = Extract<Component, { component: N }>;

interface Kit {
  w: number;
  h: number;
  s: number;
  c: Theme['colours'];
  f: ThemeFile['font'];
  r: number;
  box(x: number, y: number, w: number, h: number, fill: string, o?: { stroke?: string; sw?: number; r?: number; o?: number }): string;
  text(x: number, y: number, text: string, o?: TextOpts): string;
  icon(id: string, x: number, y: number, size: number, colour: string, cut?: string): string;
  art(id: string, x: number, y: number, w: number, h: number, o?: { pose?: string; variant?: string; view?: View; tier?: Tier; crop?: boolean }): string;
  toneColour(tone?: Tone): string;
}

interface TextOpts {
  size?: number;
  colour?: string;
  anchor?: 'start' | 'middle' | 'end';
  width?: number;
  display?: boolean;
  bold?: boolean;
}

/** The smallest text the studio's screens use. */
export const MIN_TEXT = 14;

export const tierForSize = (px: number): Tier => (px <= 40 ? 0 : px <= 72 ? 1 : px <= 220 ? 2 : 3);

const RARITY: Record<Rarity, string> = {
  common: '#8b96ad', rare: '#4aa8ff', epic: '#b87cff', legend: '#ffb52e',
};
const RISK: Record<RiskLevel, { pips: number; tone: Tone; word: string }> = {
  low: { pips: 1, tone: 'good', word: 'Low risk' },
  medium: { pips: 2, tone: 'warn', word: 'Medium risk' },
  high: { pips: 3, tone: 'bad', word: 'High risk' },
  extreme: { pips: 4, tone: 'bad', word: 'Extreme risk' },
};

function makeKit(ctx: UiContext, rect: Rect, ids: IdScope): Kit {
  const theme = ctx.theme.themes[ctx.mode ?? 'dark'];
  const c = theme.colours;
  const family = ctx.theme.family;
  const kit: Kit = {
    w: rect.w,
    h: rect.h,
    s: ctx.theme.spacing,
    c,
    f: ctx.theme.font,
    r: ctx.theme.radius,
    box(x, y, w, h, fill, o = {}) {
      if (w <= 0 || h <= 0) return '';
      const stroke = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw ?? 1.5}"` : '';
      return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(Math.min(o.r ?? ctx.theme.radius, h / 2, w / 2))}" fill="${fill}"${stroke}${o.o === undefined ? '' : ` opacity="${o.o}"`}/>`;
    },
    /** y is the vertical centre of the line. */
    text(x, y, text, o = {}) {
      const size = Math.max(MIN_TEXT, o.size ?? ctx.theme.font.sm);
      const anchor = o.anchor ?? 'start';
      const room = o.width ?? (anchor === 'start' ? rect.w - x : anchor === 'end' ? x : Math.min(x, rect.w - x) * 2);
      const shown = fitText(text, room, size, o.display);
      if (!shown) return '';
      return `<text x="${fmt(x)}" y="${fmt(y + size * 0.35)}" font-family="${o.display ? family.display : family.body}" font-size="${size}"${o.bold || o.display ? ' font-weight="700"' : ''} text-anchor="${anchor}" fill="${o.colour ?? c.text}">${escapeXml(shown)}</text>`;
    },
    icon(id, x, y, size, colour, cut = c.surface) {
      return ctx.library.svg(`icon/ui/${id}`, {
        x, y, width: size, height: size, tier: 2, halo: false, ids,
        colours: { fg: colour, accent: colour, cut },
      });
    },
    art(id, x, y, w, h, o = {}) {
      if (w < 8 || h < 8) return '';
      return ctx.library.svg(id, {
        x, y, width: w, height: h, ids, pose: o.pose, variant: o.variant, view: o.view,
        crop: o.crop,
        tier: o.tier ?? tierForSize(Math.min(w, h)),
      });
    },
    toneColour(tone) {
      return tone === 'muted' ? c.muted : tone ? c[tone] : c.accent;
    },
  };
  return kit;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** First visible row so the cursor stays on screen. */
export function scrollStart(count: number, visible: number, cursor = 0): number {
  return clamp(cursor - Math.floor(visible / 2), 0, Math.max(0, count - visible));
}

function frame(k: Kit, title?: string): { body: string; top: number } {
  const pad = k.s / 2;
  let body = k.box(pad, pad, k.w - pad * 2, k.h - pad * 2, k.c.surface, { stroke: k.c.border });
  if (!title) return { body, top: pad + k.s };
  body += k.text(pad + k.s * 1.5, pad + k.s * 2, title, { size: k.f.md, display: true, width: k.w - k.s * 4 });
  return { body, top: pad + k.s * 4 };
}

function slotDrawing(k: Kit, slot: Slot, x: number, y: number, size: number, selected: boolean): string {
  let out = k.box(x, y, size, size, k.c.surface2, {
    stroke: selected ? k.c.focus : slot.rarity ? RARITY[slot.rarity] : k.c.border,
    sw: selected ? 4 : slot.rarity ? 2.5 : 1.5,
  });
  const inner = size * 0.78;
  const off = (size - inner) / 2;
  if (slot.locked) out += k.icon('lock', x + size * 0.28, y + size * 0.28, size * 0.44, k.c.muted, k.c.surface2);
  else if (slot.art) out += k.art(slot.art, x + off, y + off, inner, inner, { variant: slot.variant, crop: true });
  else if (slot.icon) out += k.icon(slot.icon, x + size * 0.22, y + size * 0.22, size * 0.56, k.c.text, k.c.surface2);
  if (slot.count !== undefined && size >= 40) {
    const label = String(slot.count);
    const w = Math.max(22, textWidth(label, MIN_TEXT) + 10);
    out += k.box(x + size - w - 3, y + size - 21, w, 18, k.c.bg, { o: 0.88, r: 6 });
    out += k.text(x + size - 3 - w / 2, y + size - 12, label, { anchor: 'middle', bold: true, width: w });
  }
  return out;
}

function pips(k: Kit, x: number, y: number, level: RiskLevel, size: number): string {
  const risk = RISK[level];
  return [0, 1, 2, 3].map(i => k.box(
    x + i * (size + 3), y - size / 2, size, size,
    i < risk.pips ? k.toneColour(risk.tone) : k.c.surface2, { stroke: k.c.border, r: 2 })).join('');
}

const renderers: { [N in Component['component']]: (k: Kit, p: Of<N>, ctx: UiContext, ids: IdScope) => string } = {
  titleBar(k, p) {
    let out = k.box(0, 0, k.w, k.h, k.c.surface, { r: 0 });
    out += k.box(0, k.h - 3, k.w, 3, k.c.accent, { r: 0 });
    const mid = k.h / 2 - 1;
    let right = k.w - k.s * 1.5;
    const size = clamp(k.h * 0.46, MIN_TEXT, k.f.lg);
    const titleRoom = Math.min(textWidth(p.title, size, true) + k.s * 2, k.w * 0.7);
    for (const stat of [...(p.stats ?? [])].reverse()) {
      const w = textWidth(stat.value, k.f.sm) + 38;
      if (right - w < titleRoom + k.s) break;
      const h = Math.min(28, k.h - 10);
      out += k.box(right - w, mid - h / 2, w, h, k.c.surface2, { r: h / 2 });
      out += k.icon(stat.icon, right - w + 8, mid - 9, 18, k.toneColour(stat.tone), k.c.surface2);
      out += k.text(right - w + 30, mid, stat.value, { bold: true, width: w - 32 });
      right -= w + k.s;
    }
    const room = right - k.s * 1.5;
    if (p.subtitle && k.h >= 52) {
      out += k.text(k.s * 1.5, mid - 10, p.title, { size, display: true, width: room });
      out += k.text(k.s * 1.5, mid + 13, p.subtitle, { colour: k.c.muted, width: room });
    } else {
      out += k.text(k.s * 1.5, mid, p.title, { size, display: true, width: room });
    }
    return out;
  },

  footerHints(k, p) {
    let out = k.box(0, 0, k.w, k.h, k.c.surface, { r: 0 }) + k.box(0, 0, k.w, 1.5, k.c.border, { r: 0 });
    const rows = k.h >= 56 ? 2 : 1;
    let x = k.s;
    let row = 0;
    for (const hint of p.hints) {
      const key = hint.key === 'DPAD' ? '' : hint.key;
      const kw = Math.max(24, textWidth(key, MIN_TEXT) + 12);
      const lw = textWidth(hint.label, k.f.sm);
      const total = kw + 6 + lw + k.s * 2;
      if (x + total - k.s * 2 > k.w - k.s) {
        row += 1;
        x = k.s;
        if (row >= rows || total - k.s * 2 > k.w - k.s * 2) break;
      }
      const y = (k.h / rows) * (row + 0.5);
      if (hint.key === 'DPAD') out += k.icon('dpad', x, y - 12, 24, k.c.text, k.c.surface);
      else {
        out += k.box(x, y - 11, kw, 22, k.c.text, { r: 11 });
        out += k.text(x + kw / 2, y, key, { anchor: 'middle', bold: true, colour: k.c.bg, width: kw });
      }
      out += k.text(x + kw + 6, y, hint.label, { colour: k.c.muted, width: lw + 2 });
      x += total;
    }
    return out;
  },

  panel(k, p) {
    const f = frame(k, p.title);
    let out = f.body;
    let left = k.s * 2;
    if (p.icon && k.w > 120) {
      out += k.icon(p.icon, left, f.top, 28, k.toneColour(p.tone));
      left += 36;
    }
    let y = f.top + 12;
    for (const line of p.lines ?? []) {
      for (const part of wrapText(line, k.w - left - k.s * 2, k.f.sm, Math.floor((k.h - y - k.s) / 20) + 1)) {
        if (y > k.h - k.s * 1.5) return out;
        out += k.text(left, y, part, { colour: k.c.muted, width: k.w - left - k.s * 1.5 });
        y += 20;
      }
      y += 4;
    }
    return out;
  },

  buttons(k, p) {
    const column = p.direction === 'column';
    const n = p.buttons.length;
    const gap = k.s;
    const bw = column ? k.w - k.s * 2 : (k.w - k.s * 2 - gap * (n - 1)) / n;
    const bh = clamp(column ? (k.h - k.s * 2 - gap * (n - 1)) / n : k.h - k.s * 2, 20, 52);
    const total = column ? bh * n + gap * (n - 1) : bh;
    const top = (k.h - total) / 2;
    return p.buttons.map((b, i) => {
      const x = column ? k.s : k.s + i * (bw + gap);
      const y = column ? top + i * (bh + gap) : top;
      const focus = p.cursor === i;
      const fill = focus ? (b.danger ? k.c.bad : k.c.accent) : k.c.surface2;
      const ink = b.disabled ? k.c.muted : focus ? k.c.onAccent : b.danger ? k.c.bad : k.c.text;
      const size = k.f.md;
      const iw = b.icon && bw > 90 ? 26 : 0;
      const tw = Math.min(textWidth(b.label, size), bw - iw - 12);
      const start = x + (bw - tw - iw) / 2;
      return (
        k.box(x, y, bw, bh, fill, { stroke: focus ? k.c.focus : k.c.border, sw: focus ? 3 : 1.5, o: b.disabled ? 0.6 : undefined }) +
        (iw && b.icon ? k.icon(b.icon, start, y + bh / 2 - 10, 20, ink, fill) : '') +
        k.text(start + iw, y + bh / 2, b.label, { size, bold: true, colour: ink, width: bw - iw - 10 })
      );
    }).join('');
  },

  list(k, p) {
    const f = frame(k, p.title);
    let out = f.body;
    const two = p.items.some(i => i.detail);
    const rowH = two ? 52 : 40;
    const visible = Math.max(1, Math.floor((k.h - f.top - k.s) / rowH));
    const start = scrollStart(p.items.length, visible, p.cursor);
    const scrolls = p.items.length > visible;
    p.items.slice(start, start + visible).forEach((item, row) => {
      const i = start + row;
      const y = f.top + row * rowH;
      const h = Math.min(rowH - 4, k.h - y - k.s);
      const x = k.s;
      const w = k.w - k.s * 2 - (scrolls ? 8 : 0);
      const focus = p.cursor === i;
      const back = focus ? k.c.surface2 : k.c.surface;
      if (focus) {
        out += k.box(x, y, w, h, back, { stroke: k.c.focus, sw: 2.5 });
        out += `<path d="M${x + 5} ${fmt(y + h / 2 - 6)}l8 6l-8 6z" fill="${k.c.focus}"/>`;
      }
      let left = x + 18;
      const pic = Math.min(h - 4, 40);
      if (item.art) {
        out += k.art(item.art, left, y + (h - pic) / 2, pic, pic, { crop: true });
        left += pic + k.s;
      } else if (item.icon) {
        out += k.icon(item.icon, left, y + h / 2 - 11, 22, k.toneColour(item.tone), back);
        left += 30;
      }
      let right = x + w - k.s;
      const ink = item.disabled ? k.c.muted : k.c.text;
      if (item.toggle !== undefined) {
        out += k.box(right - 40, y + h / 2 - 10, 40, 20, item.toggle ? k.c.good : k.c.border, { r: 10 });
        out += `<circle cx="${right - (item.toggle ? 10 : 30)}" cy="${fmt(y + h / 2)}" r="7.5" fill="${k.c.text}"/>`;
        right -= 48;
      } else if (item.slider !== undefined) {
        const sw = Math.min(110, w * 0.3);
        out += k.box(right - sw, y + h / 2 - 4, sw, 8, k.c.border);
        out += k.box(right - sw, y + h / 2 - 4, sw * clamp(item.slider, 0, 1), 8, k.c.accent);
        out += `<circle cx="${fmt(right - sw + sw * clamp(item.slider, 0, 1))}" cy="${fmt(y + h / 2)}" r="8" fill="${k.c.text}"/>`;
        right -= sw + k.s * 2;
      } else if (item.value) {
        const vw = Math.min(textWidth(item.value, k.f.sm), w * 0.4);
        out += k.text(right, y + h / 2, item.value, { anchor: 'end', bold: true, colour: item.tone ? k.toneColour(item.tone) : k.c.text, width: vw + 2 });
        right -= vw + k.s;
      }
      const room = right - left;
      if (item.detail) {
        out += k.text(left, y + h / 2 - 10, item.label, { size: k.f.md, bold: true, colour: ink, width: room });
        out += k.text(left, y + h / 2 + 11, item.detail, { colour: k.c.muted, width: room });
      } else {
        out += k.text(left, y + h / 2, item.label, { size: k.f.md, colour: ink, width: room });
      }
    });
    if (scrolls) {
      const track = visible * rowH - 4;
      out += k.box(k.w - k.s - 4, f.top, 4, track, k.c.border);
      out += k.box(k.w - k.s - 4, f.top + (track * start) / p.items.length, 4, (track * visible) / p.items.length, k.c.accent);
    }
    return out;
  },

  grid(k, p) {
    const f = frame(k, p.title);
    let out = f.body;
    const gap = k.s;
    const cols = Math.max(1, p.columns);
    const availW = k.w - k.s * 3;
    const availH = k.h - f.top - k.s * 1.5;
    const size = Math.max(24, Math.min((availW - gap * (cols - 1)) / cols, availH, 128));
    const rows = Math.max(1, Math.floor((availH + gap) / (size + gap)));
    const total = Math.ceil(p.cells.length / cols);
    const start = scrollStart(total, rows, Math.floor((p.cursor ?? 0) / cols));
    const left = (k.w - (cols * size + gap * (cols - 1))) / 2;
    p.cells.forEach((slot, i) => {
      const row = Math.floor(i / cols) - start;
      if (row < 0 || row >= rows) return;
      out += slotDrawing(k, slot, left + (i % cols) * (size + gap), f.top + row * (size + gap), size, p.cursor === i);
    });
    return out;
  },

  tabs(k, p) {
    let out = k.box(0, 0, k.w, k.h, k.c.bg, { r: 0 });
    const side = p.shoulders ? 40 : k.s;
    if (p.shoulders) {
      for (const [key, x] of [['L', 8], ['R', k.w - 36]] as const) {
        out += k.box(x, k.h / 2 - 11, 28, 22, k.c.border, { r: 6 });
        out += k.text(x + 14, k.h / 2, key, { anchor: 'middle', bold: true, width: 24 });
      }
    }
    const w = (k.w - side * 2) / p.tabs.length;
    p.tabs.forEach((tab, i) => {
      const x = side + i * w;
      const on = i === p.active;
      if (on) out += k.box(x + 2, 4, w - 4, k.h - 8, k.c.surface2) + k.box(x + 10, k.h - 7, w - 20, 3, k.c.accent);
      out += k.text(x + w / 2, k.h / 2 - 1, tab, { anchor: 'middle', bold: on, colour: on ? k.c.text : k.c.muted, width: w - 8 });
    });
    return out;
  },

  statBars(k, p) {
    const f = frame(k, p.title);
    let out = f.body;
    const rowH = clamp((k.h - f.top - k.s) / p.stats.length, 22, 40);
    const labelW = clamp(Math.max(...p.stats.map(s => textWidth(s.label, k.f.sm))) + 8, 36, k.w * 0.4);
    p.stats.forEach((stat, i) => {
      const y = f.top + rowH * (i + 0.5) - 2;
      if (y + 10 > k.h - 4) return;
      const delta = stat.delta ? `${stat.delta > 0 ? '+' : ''}${stat.delta}` : '';
      const valueW = textWidth(`${stat.value}`, k.f.sm) + (delta ? textWidth(delta, k.f.sm) + 8 : 0) + 6;
      const x = k.s * 2 + labelW;
      const w = k.w - x - valueW - k.s * 2;
      out += k.text(k.s * 2, y, stat.label, { colour: k.c.muted, width: labelW - 4 });
      out += k.box(x, y - 6, w, 12, k.c.surface2, { stroke: k.c.border, sw: 1 });
      out += k.box(x, y - 6, w * clamp(stat.value / stat.max, 0, 1), 12, k.toneColour(stat.tone));
      let right = k.w - k.s * 2;
      if (delta) {
        out += k.text(right, y, delta, { anchor: 'end', bold: true, colour: (stat.delta ?? 0) > 0 ? k.c.good : k.c.bad, width: valueW });
        right -= textWidth(delta, k.f.sm) + 8;
      }
      out += k.text(right, y, `${stat.value}`, { anchor: 'end', bold: true, width: valueW });
    });
    return out;
  },

  budgetMeter(k, p) {
    const f = frame(k);
    let out = f.body;
    const pending = p.pending ?? 0;
    const over = p.used + pending > p.limit;
    const y = k.h / 2;
    const figure = `${p.used}${pending ? ` +${pending}` : ''} / ${p.limit}${p.unit ? ` ${p.unit}` : ''}`;
    const top = k.h >= 56 ? y - 11 : y;
    const figureW = Math.min(textWidth(figure, k.f.sm) + 4, k.w * 0.6);
    out += k.text(k.s * 2, top, p.label, { bold: true, width: k.w - figureW - k.s * 5 });
    out += k.text(k.w - k.s * 2, top, figure, { anchor: 'end', colour: over ? k.c.bad : k.c.muted, width: figureW });
    if (k.h >= 56) {
      const x = k.s * 2;
      const w = k.w - k.s * 4;
      const a = clamp(p.used / p.limit, 0, 1);
      const b = clamp((p.used + pending) / p.limit, 0, 1);
      out += k.box(x, y + 5, w, 12, k.c.surface2, { stroke: k.c.border, sw: 1 });
      if (pending) out += k.box(x, y + 5, w * b, 12, over ? k.c.bad : k.c.warn, { o: 0.65 });
      out += k.box(x, y + 5, w * a, 12, over ? k.c.bad : k.c.accent);
    }
    return out;
  },

  riskBadge(k, p) {
    const risk = RISK[p.level];
    const colour = k.toneColour(risk.tone);
    const word = p.note ? `${risk.word}: ${p.note}` : risk.word;
    const w = Math.min(k.w - k.s, textWidth(word, k.f.sm) + 100);
    const h = Math.min(36, k.h - 4);
    const x = (k.w - w) / 2;
    const y = k.h / 2;
    return (
      k.box(x, y - h / 2, w, h, k.c.surface, { stroke: colour, sw: 2.5, r: h / 2 }) +
      (w > 130 ? pips(k, x + 14, y, p.level, 10) : '') +
      k.text(x + (w > 130 ? 72 : 10), y, word, { bold: true, colour, width: w - (w > 130 ? 82 : 18) })
    );
  },

  comparison(k, p) {
    const f = frame(k);
    let out = f.body;
    const col = (k.w - k.s * 4) / 3;
    const x = [k.s * 2 + col / 2, k.s * 2 + col * 1.5, k.s * 2 + col * 2.5];
    const head = f.top + 8;
    out += k.text(x[0], head, p.left, { anchor: 'middle', bold: true, width: col - 4 });
    out += k.text(x[2], head, p.right, { anchor: 'middle', bold: true, colour: k.c.accent, width: col - 4 });
    out += k.box(k.s * 2, head + 14, k.w - k.s * 4, 1.5, k.c.border, { r: 0 });
    const rowH = clamp((k.h - head - 26) / p.rows.length, 20, 32);
    p.rows.forEach((row, i) => {
      const y = head + 18 + rowH * (i + 0.5);
      if (y + 9 > k.h - 4) return;
      const diff = (row.b - row.a) * (row.lowerBetter ? -1 : 1);
      out += k.text(x[1], y, row.label, { anchor: 'middle', colour: k.c.muted, width: col - 4 });
      out += k.text(x[0], y, `${row.a}`, { anchor: 'middle', width: col });
      const mark = diff > 0 ? ' ▲' : diff < 0 ? ' ▼' : '';
      out += k.text(x[2], y, `${row.b}${mark}`, { anchor: 'middle', bold: diff !== 0, colour: diff > 0 ? k.c.good : diff < 0 ? k.c.bad : k.c.text, width: col });
    });
    return out;
  },

  modal(k, p) {
    const w = Math.min(k.w - k.s * 2, 360);
    const lines = p.text ? wrapText(p.text, w - k.s * 4, k.f.sm, 3) : [];
    const rowH = 44;
    const head = 52 + lines.length * 20;
    const h = Math.min(k.h - 4, head + p.options.length * rowH + k.s);
    const x = (k.w - w) / 2;
    const y = (k.h - h) / 2;
    let out = k.box(0, 0, k.w, k.h, '#000000', { o: 0.45, r: 0 });
    out += k.box(x, y, w, h, k.c.surface, { stroke: k.c.accent, sw: 2.5, r: k.r * 1.5 });
    out += k.text(k.w / 2, y + 28, p.title, { anchor: 'middle', size: k.f.lg, display: true, width: w - k.s * 3 });
    lines.forEach((line, i) => {
      out += k.text(k.w / 2, y + 56 + i * 20, line, { anchor: 'middle', colour: k.c.muted, width: w - k.s * 2 });
    });
    const visible = Math.max(1, Math.floor((h - head - 4) / rowH));
    const start = scrollStart(p.options.length, visible, p.cursor);
    p.options.slice(start, start + visible).forEach((option, row) => {
      const i = start + row;
      const oy = y + head + row * rowH;
      const focus = p.cursor === i;
      const fill = focus ? k.c.accent : k.c.surface2;
      const ink = focus ? k.c.onAccent : k.c.text;
      out += k.box(x + k.s * 2, oy, w - k.s * 4, rowH - 8, fill, { stroke: focus ? k.c.focus : k.c.border });
      if (option.icon) out += k.icon(option.icon, x + k.s * 3, oy + 8, 20, ink, fill);
      out += k.text(k.w / 2, oy + 18, option.label, { anchor: 'middle', size: k.f.md, bold: true, colour: ink, width: w - k.s * 12 });
    });
    return out;
  },

  toast(k, p) {
    const colour = k.toneColour(p.tone);
    const h = Math.min(48, k.h - 4);
    const w = Math.min(k.w - k.s, textWidth(p.text, k.f.sm) + 68);
    const x = (k.w - w) / 2;
    const y = (k.h - h) / 2;
    return (
      k.box(x, y, w, h, k.c.surface, { stroke: colour, sw: 2 }) +
      k.box(x, y + 6, 5, h - 12, colour, { r: 2 }) +
      k.icon(p.icon ?? 'info', x + 16, y + h / 2 - 11, 22, colour) +
      k.text(x + 46, y + h / 2, p.text, { width: w - 54 })
    );
  },

  tooltip(k, p) {
    const m = 10;
    const x = p.pointer === 'left' ? m : 2;
    const y = p.pointer === 'top' ? m : 2;
    const w = k.w - 4 - (p.pointer === 'left' || p.pointer === 'right' ? m - 2 : 0);
    const h = k.h - 4 - (p.pointer === 'top' || p.pointer === 'bottom' ? m - 2 : 0);
    const mx = x + w / 2;
    const my = y + h / 2;
    const tip = {
      left: `M${x} ${my - 8}L1 ${my}L${x} ${my + 8}z`,
      right: `M${x + w} ${my - 8}L${k.w - 1} ${my}L${x + w} ${my + 8}z`,
      top: `M${mx - 8} ${y}L${mx} 1L${mx + 8} ${y}z`,
      bottom: `M${mx - 8} ${y + h}L${mx} ${k.h - 1}L${mx + 8} ${y + h}z`,
    };
    let out = k.box(x, y, w, h, k.c.surface2, { stroke: k.c.focus });
    if (p.pointer) out += `<path d="${tip[p.pointer]}" fill="${k.c.focus}"/>`;
    let line = y + 16;
    if (p.title) {
      out += k.text(x + 10, line, p.title, { bold: true, width: w - 18 });
      line += 21;
    }
    for (const part of wrapText(p.text, w - 20, k.f.sm, Math.max(1, Math.floor((y + h - line + 6) / 19)))) {
      out += k.text(x + 10, line, part, { colour: k.c.muted, width: w - 18 });
      line += 19;
    }
    return out;
  },

  map(k, p) {
    let out = frame(k).body;
    const r = clamp(Math.min(k.w, k.h) * 0.075, 16, 28);
    const px = (at: [number, number]): [number, number] =>
      [r + k.s * 2 + at[0] * (k.w - 2 * (r + k.s * 2)), r + k.s * 2 + at[1] * (k.h - 2 * (r + k.s * 2) - 26)];
    const byId = new Map(p.nodes.map(n => [n.id, n]));
    for (const edge of p.edges) {
      const a = byId.get(edge.from);
      const b = byId.get(edge.to);
      if (!a || !b) continue;
      const [x1, y1] = px(a.at);
      const [x2, y2] = px(b.at);
      const walked = a.state === 'done' && (b.state === 'done' || b.state === 'current');
      const dim = b.state === 'locked';
      out += `<path d="M${fmt(x1)} ${fmt(y1)}C${fmt((x1 + x2) / 2)} ${fmt(y1)} ${fmt((x1 + x2) / 2)} ${fmt(y2)} ${fmt(x2)} ${fmt(y2)}" fill="none" stroke="${walked ? k.c.good : dim ? k.c.border : k.c.muted}" stroke-width="${walked ? 6 : 4}" stroke-linecap="round"${walked ? '' : ' stroke-dasharray="2 10"'}/>`;
    }
    for (const node of p.nodes) {
      const [x, y] = px(node.at);
      const fill = node.state === 'done' ? k.c.good : node.state === 'current' ? k.c.accent
        : node.state === 'open' ? k.c.surface2 : k.c.bg;
      const ink = node.state === 'done' || node.state === 'current' ? k.c.onAccent
        : node.state === 'open' ? k.c.text : k.c.muted;
      if (p.cursor === node.id) {
        out += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r + 7)}" fill="none" stroke="${k.c.focus}" stroke-width="3.5"/>`;
      }
      out += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${fill}" stroke="${node.risk ? k.toneColour(RISK[node.risk].tone) : k.c.border}" stroke-width="3"/>`;
      out += k.icon(node.state === 'locked' ? 'lock' : node.icon, x - r * 0.62, y - r * 0.62, r * 1.24, ink, fill);
      if (node.label) {
        out += k.text(clamp(x, 44, k.w - 44), y + r + 19, node.label, { anchor: 'middle', colour: node.state === 'locked' ? k.c.muted : k.c.text, width: 84 });
      }
      if (node.risk && y - r - 12 > 6) out += pips(k, x - 20, y - r - 9, node.risk, 8);
    }
    return out;
  },

  slot(k, p) {
    const size = Math.min(k.w, k.h - (p.label ? 22 : 0)) - 8;
    let out = slotDrawing(k, p, (k.w - size) / 2, 4, size, p.selected === true);
    if (p.label) out += k.text(k.w / 2, size + 16, p.label, { anchor: 'middle', width: k.w - 4 });
    return out;
  },

  dialogue(k, p) {
    const f = frame(k);
    let out = f.body;
    const pic = p.portrait && k.w > 300 ? Math.min(k.h - k.s * 3, 150, k.w * 0.28) : 0;
    if (pic && p.portrait) {
      out += k.box(k.s * 1.5, k.s * 1.5, pic, pic, k.c.surface2);
      out += k.art(p.portrait.art, k.s * 2, k.s * 2, pic - k.s, pic - k.s, { pose: p.portrait.pose, variant: p.portrait.variant });
    }
    const x = k.s * 2 + (pic ? pic + k.s : 0);
    const w = k.w - x - k.s * 2;
    const nameW = Math.min(textWidth(p.speaker, k.f.md, true) + 24, w);
    out += k.box(x, k.s * 1.5, nameW, 26, k.c.accent, { r: 6 });
    out += k.text(x + 12, k.s * 1.5 + 13, p.speaker, { size: k.f.md, display: true, colour: k.c.onAccent, width: nameW - 18 });
    const choices = p.choices ?? [];
    const choiceH = 28;
    const textTop = k.s * 1.5 + 44;
    const room = k.h - textTop - choices.length * choiceH - k.s;
    let y = textTop;
    for (const line of wrapText(p.text, w, k.f.md, Math.max(1, Math.floor(room / 22)))) {
      out += k.text(x, y, line, { size: k.f.md, width: w });
      y += 22;
    }
    choices.forEach((choice, i) => {
      const cy = k.h - k.s * 1.5 - (choices.length - i) * choiceH;
      const focus = p.cursor === i;
      if (focus) out += k.box(x - 4, cy, w + 8, choiceH - 3, k.c.surface2, { stroke: k.c.focus, sw: 2 });
      out += k.text(x + 8, cy + 12, `${focus ? '▶ ' : '· '}${choice}`, { bold: focus, width: w - 14 });
    });
    return out;
  },

  resources(k, p) {
    let out = frame(k).body;
    const n = p.items.length;
    const column = k.w < n * 110 && k.h >= n * 32 + 12;
    const cellW = column ? k.w - k.s * 3 : (k.w - k.s * 3) / n;
    const cellH = column ? (k.h - k.s * 2) / n : k.h - k.s * 2;
    p.items.forEach((item, i) => {
      const x = k.s * 1.5 + (column ? 0 : i * cellW);
      const y = k.s + (column ? i * cellH : 0) + cellH / 2;
      const colour = k.toneColour(item.tone);
      out += k.icon(item.icon, x + 4, y - 12, 24, colour);
      const label = item.max === undefined ? `${item.label ? `${item.label} ` : ''}${item.value}` : `${item.value}/${item.max}`;
      const room = cellW - 38;
      if (item.max !== undefined && cellH >= 32) {
        out += k.text(x + 34, y - 8, item.label ? `${item.label} ${label}` : label, { bold: true, width: room });
        out += k.box(x + 34, y + 5, room - 6, 7, k.c.surface2, { stroke: k.c.border, sw: 1 });
        out += k.box(x + 34, y + 5, (room - 6) * clamp(item.value / item.max, 0, 1), 7, colour);
      } else {
        out += k.text(x + 34, y, label, { bold: true, width: room });
      }
    });
    return out;
  },

  stage(k, p, ctx, ids) {
    const sky = p.sky ?? k.c.surface2;
    let out = k.box(4, 4, k.w - 8, k.h - 8, sky, { stroke: k.c.border });
    const floorY = k.h * 0.74;
    const size = Math.max(32, Math.min(k.w, k.h) / 7);
    if (p.floor) {
      for (let y = floorY, row = 0; y < k.h - 4; y += size, row++) {
        for (let x = 4; x < k.w - 4; x += size) {
          const w = Math.min(size, k.w - 4 - x);
          const h = Math.min(size, k.h - 4 - y);
          out += `<svg x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" viewBox="0 0 ${fmt(w)} ${fmt(h)}">${ctx.library.svg(p.floor, { width: size, height: size, tier: row ? 1 : 2, ids })}</svg>`;
        }
      }
    }
    for (const actor of p.actors) {
      const def = ctx.library.get(actor.art);
      const box = Math.min(k.w * actor.size, (k.h - 12) * Math.min(1, actor.size * 1.6));
      const scale = box / Math.max(def.design.width, def.design.height);
      const w = def.design.width * scale;
      const h = def.design.height * scale;
      const pivotY = def.design.origin[1] * scale;
      const x = clamp(actor.at[0] * k.w - w / 2, 4, Math.max(4, k.w - w - 4));
      const y = clamp(actor.at[1] * k.h - pivotY, 4, Math.max(4, k.h - h - 4));
      out += k.art(actor.art, x, y, w, h, { pose: actor.pose, variant: actor.variant, view: actor.view });
    }
    if (p.caption) {
      const w = Math.min(k.w - k.s * 2, textWidth(p.caption, k.f.md) + 28);
      out += k.box((k.w - w) / 2, k.s * 1.5, w, 28, k.c.bg, { o: 0.82 });
      out += k.text(k.w / 2, k.s * 1.5 + 14, p.caption, { anchor: 'middle', size: k.f.md, bold: true, width: w - 12 });
    }
    return out;
  },

  scene(k, p, ctx, ids) {
    const cols = Math.max(...p.map.map(row => row.length));
    const rows = p.map.length;
    const size = Math.ceil(Math.max(k.w / cols, k.h / rows));
    const ox = (k.w - cols * size) / 2;
    const oy = (k.h - rows * size) / 2;
    let out = k.box(0, 0, k.w, k.h, k.c.surface, { r: 0 });
    p.map.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const id = p.legend[ch];
        const px = ox + x * size;
        const py = oy + y * size;
        if (!id || px > k.w || py > k.h || px + size < 0 || py + size < 0) return;
        out += ctx.library.svg(id, { x: px, y: py, width: size + 0.5, height: size + 0.5, tier: 1, ids });
      });
    });
    for (const sprite of p.sprites ?? []) {
      const def = ctx.library.get(sprite.art);
      const box = size * (sprite.scale ?? 1.4);
      const scale = box / Math.max(def.design.width, def.design.height);
      const w = def.design.width * scale;
      const h = def.design.height * scale;
      const x = clamp(ox + (sprite.at[0] + 0.5) * size - w / 2, 0, k.w - w);
      const y = clamp(oy + (sprite.at[1] + 0.85) * size - def.design.origin[1] * scale, 0, k.h - h);
      out += k.art(sprite.art, x, y, w, h, { pose: sprite.pose, variant: sprite.variant });
    }
    if (p.cursor) {
      out += k.box(ox + p.cursor[0] * size + 2, oy + p.cursor[1] * size + 2, size - 4, size - 4, 'none', { stroke: k.c.focus, sw: 4 });
    }
    return out;
  },

  banner(k, p) {
    const size = clamp(Math.min(k.h * 0.42, (k.w * 1.5) / Math.max(6, p.title.length)), MIN_TEXT, k.f.xxl);
    const y = p.subtitle ? k.h / 2 - 12 : k.h / 2;
    let out = k.text(k.w / 2, y, p.title, { anchor: 'middle', size, display: true, colour: p.tone ? k.toneColour(p.tone) : k.c.text, width: k.w - k.s * 2 });
    if (p.subtitle) {
      out += k.text(k.w / 2, y + size / 2 + 18, p.subtitle, { anchor: 'middle', size: k.f.md, colour: k.c.muted, width: k.w - k.s * 2 });
    }
    return out;
  },

  text(k, p) {
    const size = k.f[p.size ?? 'sm'];
    const anchor = p.align ?? 'start';
    const x = anchor === 'start' ? k.s * 1.5 : anchor === 'end' ? k.w - k.s * 1.5 : k.w / 2;
    const lines = wrapText(p.text, k.w - k.s * 3, size, Math.max(1, Math.floor(k.h / (size * 1.4))));
    const top = k.h / 2 - ((lines.length - 1) * size * 1.35) / 2;
    return lines.map((line, i) => k.text(x, top + i * size * 1.35, line, {
      size, anchor, colour: p.tone ? k.toneColour(p.tone) : k.c.text, width: k.w - k.s * 2,
    })).join('');
  },

  stack(k, p, ctx, ids) {
    const column = (p.direction ?? 'column') === 'column';
    const total = p.items.reduce((sum, item) => sum + item.flex, 0);
    let cursor = 0;
    return p.items.map(item => {
      const share = ((column ? k.h : k.w) * item.flex) / total;
      const rect = column
        ? { x: 0, y: cursor, w: k.w, h: share }
        : { x: cursor, y: 0, w: share, h: k.h };
      cursor += share;
      return renderComponent(item.node, rect, { ...ctx, ids });
    }).join('');
  },
};

/** One component as a nested SVG that clips to its rectangle. */
export function renderComponent(node: Component, rect: Rect, ctx: UiContext): string {
  const ids = ctx.ids ?? createIdScope('ui');
  const kit = makeKit(ctx, rect, ids);
  const draw = renderers[node.component] as (k: Kit, p: Component, c: UiContext, i: IdScope) => string;
  const body = draw(kit, node, ctx, ids);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-component="${node.component}" x="${fmt(rect.x)}" y="${fmt(rect.y)}" ` +
    `width="${fmt(rect.w)}" height="${fmt(rect.h)}" viewBox="0 0 ${fmt(rect.w)} ${fmt(rect.h)}">${body}</svg>`
  );
}

export const COMPONENT_NAMES = Object.keys(renderers) as Component['component'][];
