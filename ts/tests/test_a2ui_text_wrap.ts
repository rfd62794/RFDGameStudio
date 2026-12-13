import { describe, expect, it, vi } from 'vitest';
import { ELLIPSIS, MEASURE_CACHE_LIMIT, createMeasureCache, fitLine, parseMarkdown, wrapRuns, wrapText } from '../src/ui/a2ui/canvas/text';
import { n, lay, mockMeasure, rectOf } from './_shared/a2uiCanvas';

const F = '400 16px sans-serif'; // 8px per character with the mock

describe('A2UI canvas text: greedy wrapping with a mocked measure', () => {
  it('breaks on spaces, greedily', () => {
    expect(wrapText('the quick brown fox', F, 80, mockMeasure)).toEqual(['the quick', 'brown fox']);
    expect(wrapText('the quick brown fox', F, 1000, mockMeasure)).toEqual(['the quick brown fox']);
  });

  it('collapses runs of white space', () => {
    expect(wrapText('  a   b  ', F, 1000, mockMeasure)).toEqual(['a b']);
  });

  it('breaks a word wider than the line by character', () => {
    expect(wrapText('abcdefghijkl', F, 40, mockMeasure)).toEqual(['abcde', 'fghij', 'kl']);
    expect(wrapText('ab abcdefghijkl', F, 40, mockMeasure)).toEqual(['ab', 'abcde', 'fghij', 'kl']);
  });

  it('puts an ellipsis on the last kept line at maxLines', () => {
    expect(wrapText('the quick brown fox jumps', F, 80, mockMeasure, 1)).toEqual([`the quick${ELLIPSIS}`]);
    expect(wrapText('the quick brown fox jumps', F, 80, mockMeasure, 2)).toEqual(['the quick', `brown fox${ELLIPSIS}`]);
    const cut = wrapText('abcdefghij klm', F, 80, mockMeasure, 1)[0];
    expect(cut).toBe(`abcdefghi${ELLIPSIS}`);
    expect(mockMeasure(cut, F)).toBeLessThanOrEqual(80);
  });

  it('fitLine ellipsizes a single line and leaves short text alone', () => {
    expect(fitLine('short', F, 80, mockMeasure)).toBe('short');
    expect(fitLine('much too long label', F, 80, mockMeasure)).toBe(`much too${ELLIPSIS}`);
  });

  it('keeps per-run fonts and segment offsets', () => {
    const B = '700 16px sans-serif';
    const [line] = wrapRuns([{ text: 'go ', font: F }, { text: 'now', font: B }], 1000, mockMeasure);
    expect(line.segs).toEqual([
      { text: 'go', font: F, x: 0, width: 16 },
      { text: ' now', font: B, x: 16, width: 32 },
    ]);
    expect(line.width).toBe(48);
  });

  it('caches widths per font', () => {
    const raw = vi.fn(mockMeasure);
    const m = createMeasureCache(raw);
    m('abc', F);
    m('abc', F);
    m('abc', '700 16px sans-serif');
    expect(raw).toHaveBeenCalledTimes(2);
    expect(m.size()).toBe(2);
    m.clear();
    m('abc', F);
    expect(raw).toHaveBeenCalledTimes(3);
  });

  it('starts over once it passes its entry limit (default about 2000)', () => {
    expect(MEASURE_CACHE_LIMIT).toBe(2000);
    const raw = vi.fn(mockMeasure);
    const m = createMeasureCache(raw);
    for (let i = 0; i < MEASURE_CACHE_LIMIT; i++) m(`t${i}`, F);
    expect(m.size()).toBe(MEASURE_CACHE_LIMIT);
    m('one more', F);
    expect(m.size()).toBe(1);
    m('one more', F);
    expect(raw).toHaveBeenCalledTimes(MEASURE_CACHE_LIMIT + 1);
    m('t0', F);
    expect(raw).toHaveBeenCalledTimes(MEASURE_CACHE_LIMIT + 2);
    const small = createMeasureCache(raw, 3);
    for (const t of ['a', 'b', 'c', 'd', 'e']) small(t, F);
    expect(small.size()).toBeLessThanOrEqual(3);
  });
});

describe('A2UI canvas text: Markdown subset', () => {
  it('parses # / ## headings, **bold** and line breaks', () => {
    expect(parseMarkdown('# Title\nplain **bold** end\n## Sub')).toEqual([
      { heading: 1, spans: [{ text: 'Title', bold: false }] },
      {
        heading: 0,
        spans: [
          { text: 'plain ', bold: false },
          { text: 'bold', bold: true },
          { text: ' end', bold: false },
        ],
      },
      { heading: 2, spans: [{ text: 'Sub', bold: false }] },
    ]);
  });

  it('leaves unbalanced ** as plain text', () => {
    expect(parseMarkdown('a ** b')[0].spans).toEqual([{ text: 'a ** b', bold: false }]);
  });

  it('Text layout: heading sizes, line height 1.25, bold font', () => {
    const l = lay(n('Column', 'root', { align: 'start' }, [n('Text', 't', { text: '# Settings\nVolume is **on**' })]), [400, 600]);
    const b = l.byId.get('t')!.text!;
    expect(b.lines.map((x) => x.height)).toEqual([26.25, 20]);
    expect(rectOf(l, 't')).toEqual({ x: 0, y: 0, w: 96, h: 46.25 });
    expect(b.lines[0].segs[0].font).toContain('700 21px');
    expect(b.lines[1].segs.map((s) => s.font.startsWith('700'))).toEqual([false, true]);
  });

  it('Text layout: caption variant, wrapping at the given width, maxLines from metadata', () => {
    const l = lay(
      n('Column', 'root', {}, [
        n('Text', 'cap', { text: 'small', variant: 'caption' }),
        n('Text', 'w', { text: 'the quick brown fox' }),
        n('Text', 'm', { text: 'the quick brown fox' }, [], { rfd: { maxLines: 1 } }),
        n('Text', 'empty', { text: '' }),
      ]),
      [80, 600],
    );
    expect(rectOf(l, 'cap').h).toBe(16.25);
    expect(l.byId.get('cap')!.text!.lines[0].muted).toBe(true);
    expect(rectOf(l, 'w').h).toBe(40);
    expect(rectOf(l, 'm').h).toBe(20);
    expect(l.byId.get('m')!.text!.lines[0].segs[0].text).toBe(`the quick${ELLIPSIS}`);
    expect(rectOf(l, 'empty').h).toBe(0);
  });
});
