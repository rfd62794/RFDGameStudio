/**
 * Pure text measuring and wrapping for the A2UI canvas adapter.
 *
 * - Greedy line breaking on spaces; a word wider than the line is broken by character.
 * - Runs of white space collapse to one space (CSS `white-space: normal`).
 * - Ellipsis ("…") on the last kept line when `maxLines` cuts text off.
 * - Widths come from an injected `measure(text, font)`, cached per font by `createMeasureCache`.
 * - Markdown subset: `#`/`##`/`###` headings at line start, `**bold**` runs, `\n` line breaks.
 */

export type MeasureFn = (text: string, font: string) => number;

export interface CachedMeasure extends MeasureFn {
  clear(): void;
  /** Number of distinct (font, text) pairs measured so far. */
  size(): number;
}

/** Entries a measure cache holds before it starts over (a long-lived adapter with changing text stays bounded). */
export const MEASURE_CACHE_LIMIT = 2000;

/** Wraps `measure` with a width cache keyed by font, then by text. Cleared whenever it passes `limit` entries. */
export function createMeasureCache(measure: MeasureFn, limit: number = MEASURE_CACHE_LIMIT): CachedMeasure {
  const byFont = new Map<string, Map<string, number>>();
  let count = 0;
  const fn = ((text: string, font: string): number => {
    let m = byFont.get(font);
    if (!m) {
      m = new Map();
      byFont.set(font, m);
    }
    const hit = m.get(text);
    if (hit !== undefined) return hit;
    const w = measure(text, font);
    if (count >= limit) {
      byFont.clear();
      count = 0;
      m = new Map();
      byFont.set(font, m);
    }
    m.set(text, w);
    count++;
    return w;
  }) as CachedMeasure;
  fn.clear = () => {
    byFont.clear();
    count = 0;
  };
  fn.size = () => count;
  return fn;
}

export interface TextRun {
  text: string;
  font: string;
}

export interface LineSeg {
  text: string;
  font: string;
  /** Offset from the line start, CSS px. */
  x: number;
  width: number;
}

export interface WrappedLine {
  segs: LineSeg[];
  width: number;
}

export const ELLIPSIS = '…';
const EPS = 0.01;

interface Word {
  text: string;
  font: string;
  spaceBefore: boolean;
}

function toWords(runs: TextRun[]): Word[] {
  const words: Word[] = [];
  let pendingSpace = false;
  for (const run of runs) {
    const parts = run.text.split(/(\s+)/);
    for (const p of parts) {
      if (p === '') continue;
      if (/^\s+$/.test(p)) {
        pendingSpace = true;
        continue;
      }
      words.push({ text: p, font: run.font, spaceBefore: pendingSpace && words.length > 0 });
      pendingSpace = false;
    }
  }
  return words;
}

interface Building {
  segs: { text: string; font: string }[];
  width: number;
}

function finishLine(b: Building, measure: MeasureFn): WrappedLine {
  let x = 0;
  const segs: LineSeg[] = [];
  for (const s of b.segs) {
    const width = measure(s.text, s.font);
    segs.push({ text: s.text, font: s.font, x, width });
    x += width;
  }
  return { segs, width: x };
}

function appendText(b: Building, text: string, font: string): void {
  const last = b.segs[b.segs.length - 1];
  if (last && last.font === font) last.text += text;
  else b.segs.push({ text, font });
}

/**
 * Greedy wrap of styled runs into lines no wider than `maxWidth`.
 * `maxWidth` of Infinity (or <= 0) disables wrapping by width.
 */
export function wrapRuns(
  runs: TextRun[],
  maxWidth: number,
  measure: MeasureFn,
  maxLines?: number,
): WrappedLine[] {
  const limit = maxWidth > 0 ? maxWidth : Infinity;
  const words = toWords(runs);
  const done: Building[] = [];
  let cur: Building = { segs: [], width: 0 };

  const pushCur = () => {
    done.push(cur);
    cur = { segs: [], width: 0 };
  };

  const placeLong = (w: Word) => {
    for (const ch of Array.from(w.text)) {
      const cw = measure(ch, w.font);
      if (cur.segs.length > 0 && cur.width + cw > limit + EPS) pushCur();
      appendText(cur, ch, w.font);
      cur.width += cw;
    }
  };

  for (const w of words) {
    const ww = measure(w.text, w.font);
    if (cur.segs.length === 0) {
      if (ww <= limit + EPS) {
        appendText(cur, w.text, w.font);
        cur.width = ww;
      } else {
        placeLong(w);
      }
      continue;
    }
    const sw = w.spaceBefore ? measure(' ', w.font) : 0;
    if (cur.width + sw + ww <= limit + EPS) {
      appendText(cur, (w.spaceBefore ? ' ' : '') + w.text, w.font);
      cur.width += sw + ww;
      continue;
    }
    pushCur();
    if (ww <= limit + EPS) {
      appendText(cur, w.text, w.font);
      cur.width = ww;
    } else {
      placeLong(w);
    }
  }
  if (cur.segs.length > 0) pushCur();

  let lines = done.map((b) => finishLine(b, measure));
  if (maxLines !== undefined && maxLines > 0 && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = ellipsize(lines[maxLines - 1], limit, measure);
  }
  return lines;
}

/** Cuts characters off the end of `line` until it plus "…" fits in `maxWidth`, then adds "…". */
export function ellipsize(line: WrappedLine, maxWidth: number, measure: MeasureFn): WrappedLine {
  const segs = line.segs.map((s) => ({ text: s.text, font: s.font }));
  const lastFont = segs.length > 0 ? segs[segs.length - 1].font : '';
  const width = () => segs.reduce((a, s) => a + measure(s.text, s.font), 0);
  const ellW = measure(ELLIPSIS, lastFont);
  while (segs.length > 0 && width() + ellW > maxWidth + EPS) {
    const last = segs[segs.length - 1];
    const chars = Array.from(last.text);
    chars.pop();
    last.text = chars.join('');
    if (last.text === '') segs.pop();
  }
  if (segs.length > 0) {
    const last = segs[segs.length - 1];
    last.text = last.text.replace(/\s+$/, '');
    if (last.text === '') segs.pop();
  }
  if (segs.length > 0) segs[segs.length - 1].text += ELLIPSIS;
  else segs.push({ text: ELLIPSIS, font: lastFont });
  return finishLine({ segs, width: 0 }, measure);
}

/** Plain single-font wrap; returns the line strings. */
export function wrapText(
  text: string,
  font: string,
  maxWidth: number,
  measure: MeasureFn,
  maxLines?: number,
): string[] {
  return wrapRuns([{ text, font }], maxWidth, measure, maxLines).map((l) =>
    l.segs.map((s) => s.text).join(''),
  );
}

/** Single line, cut with "…" when wider than `maxWidth`. */
export function fitLine(text: string, font: string, maxWidth: number, measure: MeasureFn): string {
  if (measure(text, font) <= maxWidth + EPS) return text;
  const line: WrappedLine = { segs: [{ text, font, x: 0, width: measure(text, font) }], width: 0 };
  return ellipsize(line, maxWidth, measure).segs.map((s) => s.text).join('');
}

export interface MdSpan {
  text: string;
  bold: boolean;
}

export interface MdParagraph {
  /** 0 for body text, 1 for `#`, 2 for `##`, 3 for `###`. */
  heading: 0 | 1 | 2 | 3;
  spans: MdSpan[];
}

/** Parses the Markdown subset: one paragraph per `\n`-separated line. */
export function parseMarkdown(src: string): MdParagraph[] {
  const out: MdParagraph[] = [];
  for (const raw of src.split(/\r?\n/)) {
    let line = raw;
    let heading: 0 | 1 | 2 | 3 = 0;
    const m = /^(#{1,3})\s+(.*)$/.exec(line);
    if (m) {
      heading = m[1].length as 1 | 2 | 3;
      line = m[2];
    }
    const spans: MdSpan[] = [];
    const parts = line.split('**');
    const balanced = parts.length % 2 === 1;
    if (!balanced) {
      spans.push({ text: line, bold: false });
    } else {
      parts.forEach((p, i) => {
        if (p !== '') spans.push({ text: p, bold: i % 2 === 1 });
      });
    }
    out.push({ heading, spans });
  }
  return out;
}
