/** Text fitting without a DOM: widths are estimated generously, never measured. */

const NARROW = new Set([..."ijlI.,:;|!'"]);
const WIDE = new Set([...'mwMW@%']);

export function textWidth(text: string, size: number, display = false): number {
  let units = 0;
  for (const ch of text) {
    if (NARROW.has(ch)) units += 0.32;
    else if (ch === ' ') units += 0.3;
    else if (WIDE.has(ch)) units += 0.9;
    else if (ch >= 'A' && ch <= 'Z') units += 0.7;
    else if (ch >= '0' && ch <= '9') units += 0.63;
    else units += 0.57;
  }
  return units * size * (display ? 1.05 : 1);
}

/** The text, cut with an ellipsis when it would not fit. */
export function fitText(text: string, width: number, size: number, display = false): string {
  if (textWidth(text, size, display) <= width) return text;
  let cut = text;
  while (cut.length > 0 && textWidth(`${cut}…`, size, display) > width) cut = cut.slice(0, -1);
  return cut.length ? `${cut.trimEnd()}…` : '';
}

/** Greedy word wrap into at most `maxLines`; the last line is cut if needed. */
export function wrapText(text: string, width: number, size: number, maxLines: number): string[] {
  if (maxLines < 1) return [];
  const lines: string[] = [];
  let line = '';
  const words = text.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (textWidth(next, size) <= width || !line) {
      line = next;
      continue;
    }
    if (lines.length === maxLines - 1) {
      line = `${line} ${words.slice(i).join(' ')}`;
      break;
    }
    lines.push(line);
    line = words[i];
  }
  if (line) lines.push(fitText(line, width, size));
  return lines.map(l => fitText(l, width, size));
}

export const escapeXml = (text: string): string =>
  text.replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
