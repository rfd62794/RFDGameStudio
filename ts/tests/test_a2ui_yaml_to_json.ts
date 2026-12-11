import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileScreen, screenJson } from '../src/ui/a2ui/build';
import { STUDIO_CATALOG_ID, validateMessages } from '../src/ui/a2ui/core';

const UI = resolve(__dirname, '../src/standalone/a2ui_demo/ui');
const yamlText = readFileSync(resolve(UI, 'settings.yaml'), 'utf8').replace(/\r\n/g, '\n');

describe('A2UI screen build: YAML to 1.0 JSON', () => {
  it('test_a2ui_yaml_to_json_message_shape', () => {
    const msgs = compileScreen(yamlText, 'settings.yaml') as Record<string, any>[];
    expect(msgs.map((m) => Object.keys(m).filter((k) => k !== 'version')[0])).toEqual(['createSurface', 'updateComponents', 'updateDataModel']);
    for (const m of msgs) expect(m.version).toBe('1.0');
    expect(msgs[0].createSurface).toEqual({ surfaceId: 'settings', catalogId: STUDIO_CATALOG_ID });
    const ids = msgs[1].updateComponents.components.map((c: { id: string }) => c.id);
    expect(ids).toContain('root');
    expect(msgs[2].updateDataModel).toEqual({
      surfaceId: 'settings',
      path: '/',
      value: { settings: { sound: true, volume: 80, controls: ['auto'], reducedMotion: false } },
    });
  });

  it('test_a2ui_yaml_to_json_settings_contents', () => {
    const comps = (compileScreen(yamlText, 'settings.yaml')[1] as any).updateComponents.components as Record<string, any>[];
    const byId = Object.fromEntries(comps.map((c) => [c.id, c]));
    expect(byId.root.component).toBe('Modal');
    expect(byId.panel).toMatchObject({ component: 'Panel', title: 'Settings' });
    expect(byId.sound).toMatchObject({ component: 'CheckBox', value: { '@path': '/settings/sound' } });
    expect(byId.volume).toMatchObject({ component: 'Slider', min: 0, max: 100, value: { '@path': '/settings/volume' } });
    expect(byId.controls.options.map((o: { value: string }) => o.value)).toEqual(['auto', 'touch', 'mouse']);
    expect(byId.controls.value).toEqual({ '@path': '/settings/controls' });
    expect(byId.reducedMotion).toMatchObject({ component: 'CheckBox', value: { '@path': '/settings/reducedMotion' } });
    expect(byId.close.action).toEqual({ event: { name: 'close' } });
  });

  it('test_a2ui_yaml_to_json_compiled_file_is_current', () => {
    for (const dir of [UI, resolve(__dirname, '../src/games/shoal/ui')]) {
      const yaml = readFileSync(resolve(dir, 'settings.yaml'), 'utf8').replace(/\r\n/g, '\n');
      const committed = readFileSync(resolve(dir, 'settings.json'), 'utf8').replace(/\r\n/g, '\n');
      expect(committed).toBe(screenJson(compileScreen(yaml, 'settings.yaml')));
    }
  });

  it('test_a2ui_yaml_to_json_output_passes_web_core', () => {
    const committed = JSON.parse(readFileSync(resolve(UI, 'settings.json'), 'utf8'));
    expect(validateMessages(committed)).toEqual([]);
  });

  it('test_a2ui_yaml_to_json_schema_error_names_line', () => {
    const bad = yamlText.replace('    max: 100\n', '    max: loud\n');
    expect(() => compileScreen(bad, 'settings.yaml')).toThrow(/^settings\.yaml:\d+: VALIDATION_FAILED: .*max/m);
    const line = Number(/settings\.yaml:(\d+):/.exec(String((() => { try { compileScreen(bad, 'settings.yaml'); } catch (e) { return e; } })()))![1]);
    expect(bad.split('\n')[line - 1]).toMatch(/- id: volume/);
  });
});
