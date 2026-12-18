// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Share a finished run: a picture, a text summary, and the device's share sheet,
// with clipboard and download fallbacks. Generalized from:
//   - rfd62794/elderichor games/ready-hands/src/share.js
//     (@595e3ca, PR #367; MIT, same author) — summarize, drawCard, shareRun, saveCard
// The Ready Hands painted fire is a game theme, not the default card. This helper
// draws a token-coloured 4:5 card any demo can use, or accepts a canvas the game
// already painted. See docs/design/studio-component-harvest.md (H2).

export interface ShareSummary {
  headline: string;
  line: string;
  rows: [string, string][];
  text: string;
  isBest?: boolean;
  title?: string;
  tag?: string;
  won?: boolean;
}

export function summarizeRun(input: {
  title?: string;
  tag?: string;
  won?: boolean;
  headline: string;
  line: string;
  rows: [string, string][];
  text?: string;
  isBest?: boolean;
}): ShareSummary {
  const text = input.text ?? (input.line + (input.rows.length ? '\n' + input.rows.map(([k, v]) => `${k}: ${v}`).join('\n') : ''));
  return {
    title: input.title,
    tag: input.tag,
    won: input.won,
    headline: input.headline,
    line: input.line,
    rows: input.rows,
    text,
    isBest: !!input.isBest,
  };
}

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

export interface ShareCardLook {
  winTop?: string;
  winMid?: string;
  winBot?: string;
  loseTop?: string;
  loseMid?: string;
  loseBot?: string;
  inkWin?: string;
  inkLose?: string;
  bestFill?: string;
  bestInk?: string;
}

/** Paint a generic 1080×1350 (4:5) card from shapes only. No outside art. */
export function drawCard(
  doc: Pick<Document, 'createElement'>,
  sum: ShareSummary,
  look: ShareCardLook = {},
): HTMLCanvasElement {
  const c = doc.createElement('canvas');
  c.width = SHARE_CARD_WIDTH;
  c.height = SHARE_CARD_HEIGHT;
  const g = c.getContext('2d');
  if (!g) return c;
  const won = !!sum.won;
  const sky = g.createLinearGradient(0, 0, 0, SHARE_CARD_HEIGHT);
  if (won) {
    sky.addColorStop(0, look.winTop || '#ecfdf5');
    sky.addColorStop(0.55, look.winMid || '#a7f3d0');
    sky.addColorStop(1, look.winBot || '#059669');
  } else {
    sky.addColorStop(0, look.loseTop || '#0f1117');
    sky.addColorStop(0.6, look.loseMid || '#1a1d27');
    sky.addColorStop(1, look.loseBot || '#22263a');
  }
  g.fillStyle = sky;
  g.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  const ink = won ? look.inkWin || '#022c22' : look.inkLose || '#e8eaf0';
  const sub = won ? 'rgba(2,44,34,0.75)' : 'rgba(232,234,240,0.75)';
  g.textAlign = 'center';
  if (sum.title) {
    g.fillStyle = ink;
    g.font = '800 84px system-ui, sans-serif';
    g.fillText(sum.title, 540, 180);
  }
  if (sum.tag) {
    g.fillStyle = sub;
    g.font = '600 36px system-ui, sans-serif';
    g.fillText(sum.tag, 540, 240);
  }
  g.fillStyle = ink;
  g.font = '800 72px system-ui, sans-serif';
  g.fillText(sum.headline, 540, sum.title ? 400 : 280);
  g.font = '600 40px system-ui, sans-serif';
  g.fillStyle = sub;
  wrapLine(g, sum.line, 540, sum.title ? 470 : 350, 900);
  const rows = sum.rows.slice(0, 4);
  const chips = statChipLayout(rows.length);
  rows.forEach(([label, value], i) => {
    const x = chips.centers[i];
    const y = 900;
    g.fillStyle = 'rgba(0,0,0,0.42)';
    roundRect(g, x - chips.width / 2, y, chips.width, 160, 24);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '800 64px system-ui, sans-serif';
    g.fillText(String(value), x, y + 80);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.font = '600 28px system-ui, sans-serif';
    g.fillText(String(label), x, y + 130);
  });
  if (sum.isBest) {
    g.fillStyle = look.bestFill || '#ffe14a';
    roundRect(g, 380, 620, 320, 62, 31);
    g.fill();
    g.fillStyle = look.bestInk || '#022c22';
    g.font = '800 34px system-ui, sans-serif';
    g.fillText('New best', 540, 664);
  }
  return c;
}

/** Side margin and gap kept between stat chips on the 1080px card. */
const STAT_CHIP_MARGIN = 48;
const STAT_CHIP_GAP = 24;
const STAT_CHIP_MAX_WIDTH = 280;

/**
 * Horizontal layout for up to 4 stat chips, centred as a group and kept inside
 * the card: every chip stays within [STAT_CHIP_MARGIN, cardWidth - STAT_CHIP_MARGIN]
 * and neighbouring chips keep STAT_CHIP_GAP between them. Chips shrink below
 * STAT_CHIP_MAX_WIDTH only when they would not fit (4 chips).
 */
export function statChipLayout(
  count: number,
  cardWidth: number = SHARE_CARD_WIDTH,
): { centers: number[]; width: number } {
  const n = Math.max(0, Math.min(4, Math.floor(count)));
  if (n === 0) return { centers: [], width: STAT_CHIP_MAX_WIDTH };
  const usable = cardWidth - STAT_CHIP_MARGIN * 2;
  const width = Math.min(STAT_CHIP_MAX_WIDTH, (usable - STAT_CHIP_GAP * (n - 1)) / n);
  const total = n * width + (n - 1) * STAT_CHIP_GAP;
  const first = (cardWidth - total) / 2 + width / 2;
  const centers = Array.from({ length: n }, (_, i) => first + i * (width + STAT_CHIP_GAP));
  return { centers, width };
}

function wrapLine(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let yy = y;
  for (const w of words) {
    const next = line ? line + ' ' + w : w;
    if (g.measureText(next).width > max && line) {
      g.fillText(line, x, yy);
      line = w;
      yy += 48;
    } else line = next;
  }
  if (line) g.fillText(line, x, yy);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>((res) => {
    try {
      canvas.toBlob((b) => res(b), 'image/png');
    } catch {
      res(null);
    }
  });

export const shareUrl = (loc?: { origin?: string; pathname?: string } | null): string =>
  loc && loc.origin && loc.origin !== 'null' ? loc.origin + (loc.pathname || '') : '';

export type ShareResult = 'shared' | 'copied' | 'saved' | 'cancelled' | 'failed';

export interface ShareRunOpts {
  canvas?: HTMLCanvasElement | null;
  text: string;
  url?: string;
  title?: string;
  filename?: string;
  nav?: Pick<Navigator, 'share' | 'canShare' | 'clipboard'> | null;
  doc?: Pick<Document, 'createElement' | 'body'>;
}

/**
 * Share the run: the picture with the text when the device can, else the text,
 * else save the picture and copy the text. Never throws.
 * Returns "shared" | "copied" | "saved" | "failed" | "cancelled".
 */
export async function shareRun(opts: ShareRunOpts): Promise<ShareResult> {
  const nav = (opts.nav ?? (typeof navigator !== 'undefined' ? navigator : null)) as ShareRunOpts['nav'];
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const name = opts.filename || 'run.png';
  const text = opts.text;
  const url = opts.url;
  try {
    if (opts.canvas && nav && typeof nav.canShare === 'function' && typeof File === 'function') {
      const blob = await toBlob(opts.canvas);
      if (blob) {
        const f = new File([blob], name, { type: 'image/png' });
        if (nav.canShare({ files: [f] })) {
          await nav.share({ files: [f], text, ...(url ? { url } : {}), ...(opts.title ? { title: opts.title } : {}) });
          return 'shared';
        }
      }
    }
    if (nav && typeof nav.share === 'function') {
      await nav.share({ text, ...(url ? { url } : {}), ...(opts.title ? { title: opts.title } : {}) });
      return 'shared';
    }
  } catch (e) {
    if (e && (e as { name?: string }).name === 'AbortError') return 'cancelled';
  }
  let copied = false;
  try {
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      await nav.clipboard.writeText(url ? `${text} ${url}` : text);
      copied = true;
    }
  } catch {
    /* no clipboard */
  }
  if (copied) return 'copied';
  if (opts.canvas && doc) return saveCard({ canvas: opts.canvas, doc, filename: name }) ? 'saved' : 'failed';
  return 'failed';
}

/** Download the card as a PNG. Returns false if the download cannot be started. */
export function saveCard(opts: {
  canvas: HTMLCanvasElement;
  doc?: Pick<Document, 'createElement' | 'body'>;
  filename?: string;
}): boolean {
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) return false;
  try {
    const a = doc.createElement('a') as HTMLAnchorElement;
    a.download = opts.filename || 'run.png';
    a.href = opts.canvas.toDataURL('image/png');
    doc.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}
