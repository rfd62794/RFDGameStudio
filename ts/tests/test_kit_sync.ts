// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkVendor } from '../../tools/kit-sync/sync.mjs';

describe('kit sync', () => {
  it('vendored ElderIchor files match the pin and lock hashes', () => {
    const pin = JSON.parse(readFileSync(resolve(__dirname, '../../tools/kit-sync/elderichor.pin.json'), 'utf8'));
    expect(pin.source_commit).toBe('4a82c8d33074bd5a90f262caf9f8df01ac16203f');
    expect(checkVendor(pin)).toEqual([]);
  });
});
