// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  vectorFromKeys, vectorFromStick, actionForKey, createInput,
  createHud, HUD_ZONES, HUD_ROOT_ID, HUD_STYLE_ID, HUD_CSS, LADDER, COACH_PREFIX,
  enrollGame, kitButtons, manifestClasses, validateManifest, type StudioUiManifest,
} from '../src/mobile';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.className = '';
});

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
  it('clears held keys and actions on window blur and visibilitychange', () => {
    const onAction = vi.fn(); const onVector = vi.fn();
    const inp = createInput({ actions: [{ id: 'fire', keys: [' '] }], onAction, onVector });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(inp.held('fire')).toBe(true);
    expect(inp.vector()).toEqual([0, -1]);

    window.dispatchEvent(new Event('blur'));
    expect(inp.held('fire')).toBe(false);
    expect(inp.vector()).toEqual([0, 0]);
    expect(onAction).toHaveBeenLastCalledWith('fire', 'up', 'key');
    expect(onVector).toHaveBeenLastCalledWith(0, 0);

    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(inp.held('fire')).toBe(false);
    expect(inp.vector()).toEqual([0, 0]);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    inp.destroy();
  });
  it('polls already-connected gamepads and releases state on disconnect', () => {
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { rafQueue.push(cb); return rafQueue.length; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    let connected = true;
    const gp = {
      connected: true,
      axes: [1, 0],
      buttons: [{ pressed: true }],
    };
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => (connected ? [gp] : [null]),
    });
    const onAction = vi.fn(); const onVector = vi.fn();
    const inp = createInput({
      actions: [
        { id: 'fire', pad: [0] },
        { id: 'confirm', pad: [0] },
      ],
      onAction,
      onVector,
    });
    expect(rafQueue.length).toBe(1);
    rafQueue.shift()!(16);
    expect(inp.held('fire')).toBe(true);
    expect(inp.held('confirm')).toBe(true);
    expect(inp.vector()[0]).toBeCloseTo(1);

    connected = false;
    gp.connected = false;
    window.dispatchEvent(new Event('gamepaddisconnected'));
    expect(inp.held('fire')).toBe(false);
    expect(inp.held('confirm')).toBe(false);
    expect(inp.vector()).toEqual([0, 0]);
    expect(onAction).toHaveBeenCalledWith('fire', 'up', 'pad');
    expect(onAction).toHaveBeenCalledWith('confirm', 'up', 'pad');
    expect(onVector).toHaveBeenLastCalledWith(0, 0);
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
  it('places zones directly in root stacking context above .mk-pad for modals', () => {
    const hud = createHud({ storage: null });
    const style = document.getElementById(HUD_STYLE_ID);
    expect(style?.textContent).toBe(HUD_CSS);
    expect(HUD_CSS).not.toContain(`#${HUD_ROOT_ID}{position:fixed`);
    expect(HUD_CSS).toContain(`#${HUD_ROOT_ID} [data-zone]{position:fixed;z-index:${LADDER.hud}`);
    expect(HUD_CSS).toContain(`[data-zone=center]{inset:0;margin:auto;align-items:center;justify-content:center;z-index:${LADDER.modals}}`);
    expect(HUD_CSS).toContain(`[data-zone=toast]{bottom:calc(`);
    expect(HUD_CSS).toContain(`z-index:${LADDER.toasts}}`);
    expect(LADDER.modals).toBeGreaterThan(35);
    hud.destroy();
  });
  it('tracks and cancels toast timers on clear, destroy, and completion', () => {
    vi.useFakeTimers();
    const hud = createHud({ storage: null });
    const t1 = hud.toast('Saved', 1000);
    expect(hud.zone('toast').contains(t1)).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(t1.style.opacity).toBe('0');
    vi.advanceTimersByTime(300);
    expect(t1.isConnected).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    const t2 = hud.toast('First', 2000);
    const t3 = hud.toast('Second', 2000);
    expect(vi.getTimerCount()).toBe(2);
    hud.clear();
    expect(vi.getTimerCount()).toBe(0);
    expect(t2.isConnected).toBe(false);
    expect(t3.isConnected).toBe(false);

    const t4 = hud.toast('Closing', 500);
    vi.advanceTimersByTime(500);
    expect(t4.style.opacity).toBe('0');
    expect(vi.getTimerCount()).toBe(1);
    hud.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('ignores throwing storage.getItem in coach', () => {
    const hud = createHud({ storage: { getItem() { throw new Error('blocked'); }, setItem() {} } });
    expect(hud.coach('safe', 'Hello')).not.toBeNull();
    hud.destroy();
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
