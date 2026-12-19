// @vitest-environment node
//
// Engine kit boundary: no file under ts/src/engine/kit/ may mention a term
// from a private project. The patterns are base64 encoded so that this file
// does not spell them out.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const KIT_DIR = resolve(__dirname, '..', 'src', 'engine', 'kit');

const decode = (value: string): string => Buffer.from(value, 'base64').toString('utf8');

// [encoded regular expression, flags]
const PATTERNS: ReadonlyArray<readonly [string, string]> = [
  ['Yml0W1xzXy1dP2NyYWZ0', 'i'],
  ['c3BhY2V0aW1l', 'i'],
  ['c3RkYg==', 'i'],
  ['bGFuZHNbXHNfLV0/b2ZbXHNfLV0/aG9wZQ==', 'i'],
  ['XGJsb2hcYg==', 'i'],
  ['KD88IVthLXpdKWJjbA==', 'i'],
  ['KD88PVthLXowLTlfXSlCY2w=', ''],
];

// encoded strings the patterns must catch
const MUST_MATCH: readonly string[] = [
  'Qml0Q3JhZnQ=',
  'Yml0X2NyYWZ0',
  'U3BhY2V0aW1lREI=',
  'dGhlIHN0ZGIgbW9kdWxl',
  'TGFuZHMgb2YgSG9wZQ==',
  'YSBMb0ggaXRlbQ==',
  'QmNsVGhpbmc=',
  'Y29uc3QgQkNMX1ggPSAx',
  'bXlCY2xUaGluZw==',
];

// ordinary words the patterns must leave alone
const MUST_NOT_MATCH: readonly string[] = ['subclass', 'tabCls', 'SubClass', 'aloha', 'hexPlot', 'odd-r offset'];

const walk = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
};

const kitFiles = (): string[] =>
  walk(KIT_DIR).map((file) => relative(KIT_DIR, file).split(sep).join('/'));

const matches = (text: string): number[] => {
  const hits: number[] = [];
  PATTERNS.forEach(([source, flags], index) => {
    if (new RegExp(decode(source), flags).test(text)) hits.push(index);
  });
  return hits;
};

describe('engine kit: private terms', () => {
  it('walks the kit folder and finds plots.ts', () => {
    expect(kitFiles()).toContain('plots.ts');
  });

  it('finds no private term in any kit file or path', () => {
    const offences: string[] = [];
    for (const rel of kitFiles()) {
      for (const index of matches(rel)) offences.push(`${rel}:0 pattern ${index}`);
      readFileSync(join(KIT_DIR, rel), 'utf8')
        .split(/\r?\n/)
        .forEach((line, i) => {
          for (const index of matches(line)) offences.push(`${rel}:${i + 1} pattern ${index}`);
        });
    }
    expect(offences).toStrictEqual([]);
  });

  it('catches every encoded must-match string', () => {
    for (const value of MUST_MATCH) {
      expect(matches(decode(value)).length).toBeGreaterThan(0);
    }
  });

  it('leaves ordinary words alone', () => {
    for (const word of MUST_NOT_MATCH) {
      expect(matches(word)).toStrictEqual([]);
    }
  });
});
