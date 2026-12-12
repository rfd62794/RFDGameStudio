/**
 * Shoal's A2UI Settings panel (pilot): the DOM renderer by default, the canvas adapter with
 * ?a2ui=canvas; Sound and Volume drive Shoal's sound engine and follow the header's mute button;
 * presses on the panel do not reach the reef; the device class follows the window size.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import ShoalSettings, { applySoundSettings } from '../src/games/shoal/components/ShoalSettings';
import { settingsRendererFrom } from '../src/games/shoal/components/settingsRenderer';
import { sound } from '../src/games/shoal/utils/sound';
import { stubContext } from './_shared/a2uiCanvas';

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
}

let host: HTMLDivElement;
let root: Root;
const realGetContext = HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  sound.setEnabled(true);
  sound.setVolume(1);
  setViewport(1280, 800);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return stubContext(this).ctx;
  } as unknown as HTMLCanvasElement['getContext'];
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
  HTMLCanvasElement.prototype.getContext = realGetContext;
  sound.setEnabled(true);
  sound.setVolume(1);
});

const q = <T extends HTMLElement = HTMLElement>(sel: string) => host.querySelector<T>(sel);

describe('settingsRendererFrom', () => {
  it('picks the canvas adapter only for ?a2ui=canvas', () => {
    expect(settingsRendererFrom('')).toBe('dom');
    expect(settingsRendererFrom('?a2ui=dom')).toBe('dom');
    expect(settingsRendererFrom('?seed=3&a2ui=canvas')).toBe('canvas');
  });
});

describe("Shoal's Settings screen", () => {
  it('offers only inputs that Shoal reads (Sound and Volume reach the sound engine)', () => {
    const msgs = JSON.parse(readFileSync(resolve(__dirname, '../src/games/shoal/ui/settings.json'), 'utf8')) as Record<string, any>[];
    const comps = msgs.find((m) => m.updateComponents)!.updateComponents.components as Record<string, any>[];
    const bound = comps.filter((c) => c.value && typeof c.value === 'object' && '@path' in c.value).map((c) => c.value['@path']).sort();
    const read: string[] = [];
    applySoundSettings({ getData: (path: string) => (read.push(path), path === '/settings/volume' ? 40 : true) });
    expect(bound).toEqual([...new Set(read)].sort());
    expect(bound).toEqual(['/settings/sound', '/settings/volume']);
    expect(comps.map((c) => c.id)).not.toContain('controls');
    expect(comps.map((c) => c.id)).not.toContain('reducedMotion');
    expect(sound.getVolume()).toBe(0.4);
  });
});

describe('Shoal A2UI settings, DOM renderer', () => {
  it('opens from its Settings button and drives the sound engine', () => {
    const onSound = vi.fn();
    act(() => root.render(<ShoalSettings renderer="dom" soundOn onSoundChange={onSound} />));
    const layer = q('.shoal-a2ui-layer')!;
    expect(layer.dataset.a2uiRenderer).toBe('dom');
    const trigger = q('[data-a2ui-id="openSettings"]')!;
    expect(trigger.textContent).toBe('Settings');
    const modalLayer = q('.a2ui-modal-layer')!;
    expect(modalLayer.hidden).toBe(true);
    act(() => trigger.click());
    expect(modalLayer.hidden).toBe(false);

    const soundBox = q<HTMLInputElement>('[data-a2ui-id="sound"] input')!;
    expect(soundBox.checked).toBe(true);
    act(() => soundBox.click());
    expect(sound.isSoundEnabled()).toBe(false);
    expect(onSound).toHaveBeenLastCalledWith(false);

    const volume = q<HTMLInputElement>('[data-a2ui-id="volume"] input')!;
    expect(volume.value).toBe('100');
    act(() => {
      volume.value = '25';
      volume.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(sound.getVolume()).toBe(0.25);

    act(() => q('[data-a2ui-id="close"]')!.click());
    expect(modalLayer.hidden).toBe(true);
  });

  it("follows the header's mute button", () => {
    const onSound = vi.fn();
    act(() => root.render(<ShoalSettings renderer="dom" soundOn onSoundChange={onSound} />));
    sound.setEnabled(false);
    act(() => root.render(<ShoalSettings renderer="dom" soundOn={false} onSoundChange={onSound} />));
    expect(q<HTMLInputElement>('[data-a2ui-id="sound"] input')!.checked).toBe(false);
    sound.setEnabled(true);
    act(() => root.render(<ShoalSettings renderer="dom" soundOn onSoundChange={onSound} />));
    expect(q<HTMLInputElement>('[data-a2ui-id="sound"] input')!.checked).toBe(true);
    expect(sound.isSoundEnabled()).toBe(true);
  });

  it('keeps presses on the panel off the reef', () => {
    act(() => root.render(<ShoalSettings renderer="dom" soundOn onSoundChange={() => {}} />));
    const reef = vi.fn();
    window.addEventListener('pointerdown', reef);
    try {
      q('[data-a2ui-id="openSettings"]')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      expect(reef).not.toHaveBeenCalled();
      host.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      expect(reef).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('pointerdown', reef);
    }
  });

  it('takes its device class from the window size and re-evaluates on resize', () => {
    act(() => root.render(<ShoalSettings renderer="dom" soundOn onSoundChange={() => {}} />));
    // deviceClassFor: short side 800 is over 600 and up to 1024, so a 1280x800 window is a tablet.
    expect(q('.a2ui-root')!.classList.contains('a2ui-mk-tablet')).toBe(true);
    setViewport(390, 844);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(q('.a2ui-root')!.classList.contains('a2ui-mk-phone')).toBe(true);
  });
});

describe('Shoal A2UI settings, canvas adapter (?a2ui=canvas)', () => {
  it('draws on an overlay canvas that covers the trigger when closed and the reef when open', () => {
    const onSound = vi.fn();
    act(() => root.render(<ShoalSettings renderer="canvas" soundOn onSoundChange={onSound} />));
    const layer = q('.shoal-a2ui-layer')!;
    expect(layer.dataset.a2uiRenderer).toBe('canvas');
    expect(layer.querySelector('canvas.shoal-a2ui-surface')).not.toBeNull();
    expect(layer.classList.contains('shoal-a2ui-open')).toBe(false);
    expect(layer.style.width).toMatch(/^\d+px$/);
    expect(layer.style.height).toMatch(/^\d+px$/);

    const mirrorButton = (id: string) => layer.querySelector<HTMLElement>(`[data-a2ui-mirror] [data-a2ui-id="${id}"]`)!;
    act(() => mirrorButton('openSettings').click());
    expect(layer.classList.contains('shoal-a2ui-open')).toBe(true);
    expect(layer.style.width).toBe('');

    const soundBox = mirrorButton('sound') as HTMLInputElement;
    act(() => soundBox.click());
    expect(sound.isSoundEnabled()).toBe(false);
    expect(onSound).toHaveBeenLastCalledWith(false);

    act(() => mirrorButton('close').click());
    expect(layer.classList.contains('shoal-a2ui-open')).toBe(false);
    expect(layer.style.width).toMatch(/^\d+px$/);
  });
});
