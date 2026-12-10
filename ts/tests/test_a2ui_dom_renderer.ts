import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createA2uiCore, type A2uiCore } from '../src/ui/a2ui/core';
import { mount, type A2uiDomHandle } from '../src/ui/a2ui/dom/mount';
import type { A2uiAction, DeviceClass } from '../src/ui/a2ui/types';

const settings = JSON.parse(readFileSync(resolve(__dirname, '../src/games/shoal/ui/settings.json'), 'utf8'));
let live: { core: A2uiCore; ui: A2uiDomHandle; host: HTMLElement }[] = [];

function setup(deviceClass: DeviceClass = 'mk-desktop') {
  const core = createA2uiCore(settings);
  const host = document.createElement('div');
  document.body.appendChild(host);
  const ui = mount(host, core, { deviceClass });
  const actions: A2uiAction[] = [];
  core.onAction((a) => actions.push(a));
  live.push({ core, ui, host });
  const q = <T extends Element = HTMLElement>(id: string, sel = '') => host.querySelector<T & HTMLElement>(`[data-a2ui-id="${id}"]${sel ? ' ' + sel : ''}`)!;
  return { core, ui, host, actions, q };
}

afterEach(() => {
  for (const { core, ui, host } of live) {
    ui.destroy();
    core.dispose();
    host.remove();
  }
  live = [];
});

describe('A2UI DOM renderer', () => {
  it('test_a2ui_dom_renders_settings_with_ids', () => {
    const { host, q } = setup();
    for (const id of ['root', 'openSettings', 'openSettingsLabel', 'panel', 'fields', 'sound', 'volume', 'controls', 'reducedMotion', 'footer', 'close', 'closeLabel']) {
      expect(host.querySelectorAll(`[data-a2ui-id="${id}"]`), id).toHaveLength(1);
    }
    expect(q('panel', '.a2ui-panel-title').textContent).toBe('Settings');
    expect(q<HTMLInputElement>('sound', 'input').checked).toBe(true);
    expect(q<HTMLInputElement>('volume', 'input').value).toBe('80');
    expect(q('controls').querySelectorAll('input[type=radio]')).toHaveLength(3);
    expect(q<HTMLInputElement>('controls', 'input[value=auto]').checked).toBe(true);
    expect(q('close').tagName).toBe('BUTTON');
    expect(q('close').textContent).toBe('Close');
    expect(document.getElementById('a2ui-dom-styles')).not.toBeNull();
  });

  it('test_a2ui_dom_inputs_write_data_model_at_once', () => {
    const { core, q } = setup();
    q<HTMLInputElement>('sound', 'input').click();
    expect(core.getData('/settings/sound')).toBe(false);
    expect(q<HTMLInputElement>('sound', 'input').checked).toBe(false);
    const slider = q<HTMLInputElement>('volume', 'input');
    slider.value = '25';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(core.getData('/settings/volume')).toBe(25);
    expect(q('volume', '.a2ui-slider-value').textContent).toBe('25');
    q<HTMLInputElement>('controls', 'input[value=touch]').click();
    expect(core.getData('/settings/controls')).toEqual(['touch']);
    expect(q('controls', 'input[value=touch]').parentElement!.hasAttribute('data-checked')).toBe(true);
    core.setData('/settings/reducedMotion', true);
    expect(q<HTMLInputElement>('reducedMotion', 'input').checked).toBe(true);
  });

  it('test_a2ui_dom_close_button_fires_action_and_closes_modal', () => {
    const { ui, actions, q } = setup();
    const layer = q('root', '.a2ui-modal-layer');
    expect(layer.hidden).toBe(true);
    q('openSettings').click();
    expect(actions.map((a) => a.name)).toEqual(['open']);
    expect(layer.hidden).toBe(false);
    q('close').click();
    expect(actions.map((a) => a.name)).toEqual(['open', 'close']);
    expect(actions[1]).toMatchObject({ surfaceId: 'settings', sourceComponentId: 'close' });
    expect(layer.hidden).toBe(true);
    ui.openModal('root');
    expect(layer.hidden).toBe(false);
  });

  it('test_a2ui_dom_phone_modal_is_bottom_sheet', () => {
    const phone = setup('mk-phone');
    const panel = phone.q('root', '[role=dialog]');
    expect(panel.classList.contains('a2ui-sheet')).toBe(true);
    expect(phone.q('root', '.a2ui-modal-layer').hasAttribute('data-sheet')).toBe(true);
    const desk = setup('mk-tablet');
    expect(desk.q('root', '[role=dialog]').classList.contains('a2ui-dialog')).toBe(true);
    desk.ui.setDeviceClass('mk-phone');
    expect(desk.q('root', '[role=dialog]').classList.contains('a2ui-sheet')).toBe(true);
  });

  it('test_a2ui_dom_keyboard_escape_tab_enter', () => {
    const { ui, actions, q } = setup();
    ui.openModal('root');
    const sound = q<HTMLInputElement>('sound', 'input');
    expect(document.activeElement).toBe(sound);
    sound.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(sound.checked).toBe(false);
    const close = q<HTMLButtonElement>('close');
    close.focus();
    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(sound);
    sound.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(close);
    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(q('root', '.a2ui-modal-layer').hidden).toBe(true);
    expect(actions.map((a) => a.name)).toEqual(['close']);
    expect(document.activeElement).toBe(q('openSettings'));
  });

  it('test_a2ui_dom_keeps_elements_across_updates', () => {
    const { core, q } = setup();
    const before = q('volume');
    core.setData('/settings/volume', 10);
    expect(q('volume')).toBe(before);
  });

  it('test_a2ui_dom_studio_components', () => {
    const CID = 'https://rfditservices.com/a2ui/catalogs/studio/v1/catalog.json';
    const core = createA2uiCore([
      { version: '1.0', createSurface: { surfaceId: 'hud', catalogId: CID, dataModel: { hp: 30 } } },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'hud',
          components: [
            { id: 'root', component: 'Row', children: ['hp', 'tag', 'view'], '@metadata': { extensions: { rfd: { wrapOnPhone: true } } } },
            { id: 'hp', component: 'StatBar', label: 'HP', value: { '@path': '/hp' }, max: 60, tone: 'red' },
            { id: 'tag', component: 'Badge', label: 'Boss', variant: 'amber' },
            { id: 'view', component: 'GameView', viewId: 'reef', aspect: 1.5, weight: 2 },
          ],
        },
      },
    ]);
    const host = document.createElement('div');
    const ui = mount(host, core, { deviceClass: 'mk-phone' });
    live.push({ core, ui, host });
    const hp = host.querySelector<HTMLElement>('[data-a2ui-id="hp"]')!;
    expect(hp.getAttribute('aria-valuenow')).toBe('30');
    expect(hp.querySelector<HTMLElement>('.a2ui-statbar-fill')!.style.width).toBe('50%');
    expect(host.querySelector('[data-a2ui-id="tag"]')!.getAttribute('data-variant')).toBe('amber');
    const view = host.querySelector<HTMLElement>('[data-a2ui-id="view"]')!;
    expect(view.dataset.viewId).toBe('reef');
    expect(view.style.flexGrow).toBe('2');
    expect(host.querySelector('[data-a2ui-id="root"]')!.hasAttribute('data-wrap-phone')).toBe(true);
  });
});
