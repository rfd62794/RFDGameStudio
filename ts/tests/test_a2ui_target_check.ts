import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkScreen } from '../src/ui/a2ui/build';

const settings = readFileSync(resolve(__dirname, '../src/standalone/a2ui_demo/ui/settings.yaml'), 'utf8');

describe('A2UI build: renderer target check', () => {
  it('test_a2ui_target_check_settings_fits_web_and_canvas', () => {
    expect(checkScreen(settings, 'settings.yaml').issues).toEqual([]);
    expect(checkScreen(settings, 'settings.yaml', { targets: ['web'] }).issues).toEqual([]);
    expect(checkScreen(settings, 'settings.yaml', { targets: ['canvas'] }).issues).toEqual([]);
  });

  it('test_a2ui_target_check_rejects_web_only_parts_on_native', () => {
    const { issues, messages } = checkScreen(settings, 'settings.yaml', { targets: ['native'] });
    expect(messages).toEqual([]);
    expect(issues.map((i) => i.code)).toEqual(['TARGET', 'TARGET', 'TARGET']);
    expect(issues.map((i) => /id '(\w+)'/.exec(i.message)![1])).toEqual(['sound', 'volume', 'reducedMotion']);
    for (const i of issues) expect(settings.split('\n')[i.line - 1]).toMatch(/component: (CheckBox|Slider)/);
  });

  it('test_a2ui_target_check_reads_file_targets', () => {
    const native = `surfaceId: hud
targets: [native]
components:
  - id: root
    component: Panel
    title: HUD
    child: hp
  - id: hp
    component: StatBar
    label: HP
    value: {'@path': /hp}
`;
    expect(checkScreen(native, 'hud.yaml').issues).toEqual([]);
    const withSlider = native.replace('component: StatBar', 'component: Slider').replace('    label: HP\n', '    label: HP\n    max: 10\n');
    expect(checkScreen(withSlider, 'hud.yaml').issues[0]).toMatchObject({ code: 'TARGET', line: 9 });
    expect(checkScreen(native.replace('[native]', '[web, phone]'), 'hud.yaml').issues[0]).toMatchObject({ code: 'SHAPE', line: 2 });
  });
});
