// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// The old kit path must keep exporting the same Shoal Core API after the move into @rfd/shoal-core.
// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as kit from '../src/engine/kit/shoalCore';
import * as pkg from '../../packages/shoal-core/src/index';

describe('shoalCore kit path re-exports @rfd/shoal-core', () => {
  it('createGame, snapshot and SHOAL_CORE_API are the package exports', () => {
    expect(kit.SHOAL_CORE_API).toBe(pkg.SHOAL_CORE_API);
    expect(kit.createGame).toBe(pkg.createGame);
    expect(kit.snapshot).toBe(pkg.snapshot);
    const a = kit.createGame({ seed: 1 });
    const b = pkg.createGame({ seed: 1 });
    a.step({});
    b.step({});
    expect(kit.snapshot(a)).toEqual(pkg.snapshot(b));
  });
});
