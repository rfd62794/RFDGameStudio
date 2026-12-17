// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/share: summarize, share-sheet / clipboard / download fallbacks, cancel, shareUrl.
import { describe, it, expect } from 'vitest';
import { summarizeRun, shareRun, saveCard, shareUrl, statChipLayout, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT } from '../src/ui/hud/share';

describe('summarizeRun', () => {
  it('builds a text block from the headline and rows', () => {
    const s = summarizeRun({
      title: 'Slime Coin',
      won: true,
      headline: 'New best',
      line: 'You held 7 nights',
      rows: [['Score', '1200'], ['Best', '1200']],
      isBest: true,
    });
    expect(s.text).toContain('You held 7 nights');
    expect(s.text).toContain('Score: 1200');
    expect(s.isBest).toBe(true);
    expect(s.won).toBe(true);
  });
  it('keeps an explicit text string', () => {
    expect(summarizeRun({ headline: 'A', line: 'B', rows: [], text: 'hello' }).text).toBe('hello');
  });
});

describe('shareUrl', () => {
  it('drops a null origin and keeps origin + path', () => {
    expect(shareUrl({ origin: 'null', pathname: '/x' })).toBe('');
    expect(shareUrl(null)).toBe('');
    expect(shareUrl({ origin: 'https://games.example', pathname: '/arcade/slime_coin/' }))
      .toBe('https://games.example/arcade/slime_coin/');
  });
});

describe('shareRun fallbacks', () => {
  it('shares a file when canShare says yes', async () => {
    const calls: unknown[] = [];
    const canvas = { toBlob: (cb: (b: Blob | null) => void) => cb(new Blob(['x'], { type: 'image/png' })) } as unknown as HTMLCanvasElement;
    const result = await shareRun({
      canvas,
      text: 'hello',
      url: 'https://ex/game',
      nav: {
        canShare: (o: { files?: File[] }) => !!o.files,
        share: async (o: unknown) => { calls.push(o); },
        clipboard: { writeText: async () => {} } as unknown as Clipboard,
      } as unknown as Navigator,
    });
    expect(result).toBe('shared');
    expect(calls).toHaveLength(1);
  });
  it('falls back to text share, then clipboard, then download', async () => {
    const textOnly = await shareRun({
      text: 'hello',
      nav: { share: async () => {}, canShare: () => false, clipboard: { writeText: async () => {} } as unknown as Clipboard } as unknown as Navigator,
    });
    expect(textOnly).toBe('shared');

    const copied = await shareRun({
      text: 'hello',
      url: 'https://ex',
      nav: { clipboard: { writeText: async (t: string) => { if (!t.includes('hello')) throw new Error(t); } } as unknown as Clipboard } as unknown as Navigator,
    });
    expect(copied).toBe('copied');

    const clicks: string[] = [];
    const canvas = { toDataURL: () => 'data:image/png;base64,xx' } as unknown as HTMLCanvasElement;
    const body = { appendChild(a: HTMLAnchorElement) { return a; } } as unknown as HTMLElement;
    const doc = {
      body,
      createElement(tag: string) {
        if (tag !== 'a') throw new Error(tag);
        return { download: '', href: '', click() { clicks.push(this.href); }, remove() {} };
      },
    } as unknown as Document;
    expect(saveCard({ canvas, doc, filename: 'run.png' })).toBe(true);
    expect(clicks).toEqual(['data:image/png;base64,xx']);
  });
  it('returns cancelled on AbortError and failed when nothing works', async () => {
    const abort = await shareRun({
      text: 'x',
      nav: { share: async () => { const e = new Error('no'); e.name = 'AbortError'; throw e; }, canShare: () => false } as unknown as Navigator,
    });
    expect(abort).toBe('cancelled');
    expect(await shareRun({ text: 'x', nav: null })).toBe('failed');
  });
});

describe('card size', () => {
  it('is a 4:5 post (1080×1350)', () => {
    expect(SHARE_CARD_WIDTH / SHARE_CARD_HEIGHT).toBeCloseTo(4 / 5);
  });
});

describe('statChipLayout', () => {
  const margin = 48;
  for (const n of [1, 2, 3, 4]) {
    it(`keeps ${n} chip(s) inside the card with no overlap`, () => {
      const { centers, width } = statChipLayout(n);
      expect(centers).toHaveLength(n);
      expect(centers[0] - width / 2).toBeGreaterThanOrEqual(margin);
      expect(centers[n - 1] + width / 2).toBeLessThanOrEqual(SHARE_CARD_WIDTH - margin);
      for (let i = 1; i < n; i++) {
        const gap = centers[i] - width / 2 - (centers[i - 1] + width / 2);
        expect(gap).toBeGreaterThanOrEqual(24 - 1e-9);
      }
      // centred as a group
      expect((centers[0] + centers[n - 1]) / 2).toBeCloseTo(SHARE_CARD_WIDTH / 2);
    });
  }

  it('keeps the 280px chip for 1-3 rows and shrinks only for 4', () => {
    expect(statChipLayout(1).width).toBe(280);
    expect(statChipLayout(2).width).toBe(280);
    expect(statChipLayout(3).width).toBe(280);
    expect(statChipLayout(4).width).toBeLessThan(280);
  });

  it('centres a single chip', () => {
    expect(statChipLayout(1).centers).toEqual([540]);
  });
});
