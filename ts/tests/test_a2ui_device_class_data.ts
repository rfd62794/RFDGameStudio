import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createA2uiCore } from '../src/ui/a2ui/core';
import { mount } from '../src/ui/a2ui/dom/mount';
import { A2UI_TOKENS, deviceClassFor, tokenCssVars } from '../src/ui/a2ui/tokens';

const settings = JSON.parse(readFileSync(resolve(__dirname, '../src/standalone/a2ui_demo/ui/settings.json'), 'utf8'));

describe('A2UI device classes and tokens', () => {
  it('test_a2ui_device_class_rule', () => {
    expect(deviceClassFor(390, 844)).toBe('mk-phone');
    expect(deviceClassFor(844, 390)).toBe('mk-phone');
    expect(deviceClassFor(599, 2000)).toBe('mk-phone');
    expect(deviceClassFor(600, 800)).toBe('mk-tablet');
    expect(deviceClassFor(820, 1180)).toBe('mk-tablet');
    expect(deviceClassFor(1280, 1024)).toBe('mk-tablet');
    expect(deviceClassFor(1280, 1025)).toBe('mk-desktop');
    expect(deviceClassFor(1920, 1080)).toBe('mk-desktop');
    expect(deviceClassFor(0, 0)).toBe('mk-desktop');
    expect(deviceClassFor(NaN, 500)).toBe('mk-desktop');
  });

  it('test_a2ui_device_class_tokens', () => {
    expect(A2UI_TOKENS['mk-phone'].touchTarget).toBe(44);
    expect(A2UI_TOKENS['mk-tablet'].touchTarget).toBe(44);
    expect(A2UI_TOKENS['mk-desktop'].fontSize.body).toBe(16);
    expect(A2UI_TOKENS['mk-desktop'].space.sm).toBe(8);
    expect(A2UI_TOKENS['mk-desktop'].space.md).toBe(16);
    expect(A2UI_TOKENS['mk-desktop'].color.accent).toBe('#34d399');
    const vars = tokenCssVars(A2UI_TOKENS['mk-phone']);
    expect(vars['--a2ui-touch-target']).toBe('44px');
    expect(vars['--a2ui-color-surface-raised']).toBe('#1a2540');
    expect(vars['--a2ui-space-md']).toBe('16px');
  });

  it('test_a2ui_device_class_written_to_data_model', () => {
    const core = createA2uiCore(settings);
    const host = document.createElement('div');
    const ui = mount(host, core, { deviceClass: 'mk-phone', touch: true });
    expect(core.getData('/device/class')).toBe('mk-phone');
    expect(core.getData('/device/touch')).toBe(true);
    expect(ui.element.classList.contains('a2ui-mk-phone')).toBe(true);
    expect(ui.element.style.getPropertyValue('--a2ui-touch-target')).toBe('44px');
    ui.setDeviceClass('mk-desktop');
    expect(core.getData('/device/class')).toBe('mk-desktop');
    expect(ui.element.classList.contains('a2ui-mk-desktop')).toBe(true);
    expect(ui.element.style.getPropertyValue('--a2ui-touch-target')).toBe('32px');
    ui.destroy();
    core.dispose();
  });
});
