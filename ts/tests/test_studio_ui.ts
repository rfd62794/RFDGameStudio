// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  vectorFromKeys, vectorFromStick, actionForKey, createInput,
  createHud, HUD_ZONES, HUD_ROOT_ID, COACH_PREFIX,
  enrollGame, kitButtons, manifestClasses, validateManifest, type StudioUiManifest,
} from '../src/mobile';

afterEach(() => { document.body.innerHTML = ''; document.documentElement.className = ''; });

describe('input layer', () => {
  it('turns held movement keys into a normalised vector', () => {
    expect(vectorFromKeys(['w'])).toEqual([0, -1]);
    const [x, y] = vectorFromKeys(['ArrowRight', 's']);
    expect(Math.hypot(x, y)).toBeCloseTo(1);
    expect(vectorFromKeys(['a', 'd'])).toEqual([0, 0]);
  });
  it('applies a radial dead zone to the stick', () => {
    expect(vectorFromStick(0.1, 0.1)).toEqual([0, 0]);
    const [x] = vectorFromStick(1, 0);
    expect(x).toBeCloseTo(1);
  });
  it('maps keys to actions case-insensitively and emits down/up once', () => {
    const actions = [{ id: 'fire', keys: [' '] }, { id: 'pause', keys: ['Escape', 'P'] }];
    expect(actionForKey(actions, 'p')?.id).toBe('pause');
    const onAction = vi.fn(); const onVector = vi.fn();
    const inp = createInput({ actions, onAction, onVector });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); // auto-repeat
    expect(inp.held('fire')).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
    expect(onAction.mock.calls).toEqual([['fire', 'down', 'key'], ['fire', 'up', 'key']]);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
    expect(onVector).toHaveBeenLastCalledWith(1, 0);
    inp.destroy();
  });
});

describe('HUD manager', () => {
  it('creates every named zone once and adopts an existing root', () => {
    const a = createHud({ storage: null });
    expect(document.querySelectorAll(`#${HUD_ROOT_ID} [data-zone]`).length).toBe(HUD_ZONES.length);
    const b = createHud({ storage: null });
    expect(document.querySelectorAll(`#${HUD_ROOT_ID}`).length).toBe(1);
    const el = document.createElement('span');
    const off = b.mount('top-right', el, { order: 2 });
    expect(a.zone('top-right').contains(el)).toBe(true);
    off();
    expect(a.zone('top-right').contains(el)).toBe(false);
  });
  it('shows a coach hint once per browser', () => {
    const m = new Map<string, string>();
    const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const hud = createHud({ storage });
    const c = hud.coach('demo', 'Tap to move')!;
    c.click();
    expect(m.get(COACH_PREFIX + 'demo')).toBe('1');
    expect(hud.coach('demo', 'Tap to move')).toBeNull();
  });
  it('sound toggle flips and labels itself', () => {
    let muted = false;
    const b = createHud({ storage: null }).soundToggle({ muted: () => muted, set: (v) => { muted = v; } });
    expect(b.getAttribute('aria-label')).toBe('Sound on');
    b.click();
    expect(muted).toBe(true);
    expect(b.getAttribute('aria-label')).toBe('Sound off');
  });
  it('banner replaces itself and clears', () => {
    const hud = createHud({ storage: null });
    hud.banner('one'); hud.banner('two');
    expect(hud.zone('banner').textContent).toBe('two');
    hud.banner(null);
    expect(hud.zone('banner').textContent).toBe('');
  });
});

describe('enrollment', () => {
  const m: StudioUiManifest = {
    gameId: 'demo_game', controls: 'pad+actions',
    actions: [{ id: 'fire', keys: [' '], touch: 'button', label: 'FIRE' }, { id: 'pause', keys: ['Escape'] }],
    hud: { coach: 'Click to start', coachTouch: 'Tap to start' }, layout: { boardFirstOnPhone: true },
  };
  it('derives kit buttons, classes and validates', () => {
    expect(kitButtons(m)).toEqual([{ id: 'fire', label: 'FIRE', key: ' ' }]);
    expect(manifestClasses(m)).toEqual(['su-enrolled', 'su-controls-pad-actions', 'su-board-first-on-phone']);
    expect(validateManifest(m)).toEqual([]);
    expect(validateManifest({ gameId: 'Bad Id', controls: 'pad+actions' })).toHaveLength(2);
  });
  it('mounts and tears down cleanly, with touch controls when forced to touch', () => {
    localStorage.clear();
    const g = enrollGame(m, { override: 'touch' });
    const root = document.documentElement;
    expect(root.dataset.studioGame).toBe('demo_game');
    expect(root.classList.contains('su-enrolled')).toBe(true);
    expect(document.querySelector('.mk-pad')).not.toBeNull();
    expect(document.querySelector(`#${HUD_ROOT_ID} .su-coach`)?.textContent).toBe('Tap to start');
    g.destroy();
    expect(root.classList.contains('su-enrolled')).toBe(false);
    expect(root.dataset.studioGame).toBeUndefined();
    expect(document.querySelector('.mk-pad')).toBeNull();
    expect(document.getElementById(HUD_ROOT_ID)).toBeNull();
  });
  it('reports the scheme and forwards onScheme', () => {
    const onScheme = vi.fn();
    const g = enrollGame({ gameId: 'padder', controls: 'pad' }, { override: 'touch', onScheme });
    expect(g.scheme()).toBe('touch');
    g.destroy();
    const t = enrollGame({ gameId: 'tapper2', controls: 'tap' }, { override: 'mouse' });
    expect(t.scheme()).toBe('mouse');
    t.destroy();
  });
  it('a tap game gets the light shell and no pad', () => {
    const g = enrollGame({ gameId: 'tapper', controls: 'tap' }, { override: 'touch' });
    expect(document.querySelector('.mk-pad')).toBeNull();
    expect(document.documentElement.classList.contains('su-controls-tap')).toBe(true);
    g.destroy();
  });
});

describe('manifest discovery', () => {
  it('finds games by studio-ui.ts and ignores unknown ids', async () => {
    const { manifestFor, enrolledGameIds } = await import('../src/mobile/manifests');
    expect(manifestFor('no_such_game')).toBeUndefined();
    expect(manifestFor(undefined)).toBeUndefined();
    for (const id of enrolledGameIds()) expect(manifestFor(id)?.gameId).toBe(id);
  });
});

describe('manifest discovery covers both enrollment locations', () => {
  // every studio-ui.ts under ts/src/games/<id>/ or examples/<id>/src/ must be discovered; Systemic Extract's lives in examples/
  const onDisk = import.meta.glob<{ STUDIO_UI?: StudioUiManifest }>(
    ['../src/games/*/studio-ui.ts', '../../examples/*/src/studio-ui.ts'], { eager: true });
  it('discovers every manifest on disk, including examples/systemic-extract', async () => {
    const { enrolledGameIds } = await import('../src/mobile/manifests');
    const want = Object.values(onDisk).map((m) => m.STUDIO_UI!.gameId).sort();
    expect(enrolledGameIds()).toEqual(want);
    if ('../../examples/systemic-extract/src/studio-ui.ts' in onDisk) expect(enrolledGameIds()).toContain('systemic_extract');
  });
});
