import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { MessageProcessor } from '@a2ui/web_core';
import { createA2uiCore } from '../src/ui/a2ui/core';
import type { A2uiAction, A2uiNode } from '../src/ui/a2ui/types';

// Runs the real @a2ui/web_core 0.17.0 (no mock): MessageProcessor, NodeResolver and DataModel work under vitest.
const settings = JSON.parse(readFileSync(resolve(__dirname, '../src/standalone/a2ui_demo/ui/settings.json'), 'utf8'));
const CID = 'https://rfditservices.com/a2ui/catalogs/studio/v1/catalog.json';

function find(node: A2uiNode | null, id: string): A2uiNode | undefined {
  if (!node) return undefined;
  if (node.id === id) return node;
  for (const c of node.children) {
    const hit = find(c, id);
    if (hit) return hit;
  }
  return undefined;
}

describe('A2uiCore over @a2ui/web_core', () => {
  it('test_a2ui_core_wrapper_resolves_tree', () => {
    const core = createA2uiCore(settings);
    const root = core.root()!;
    expect(core.surfaceId).toBe('settings');
    expect(root).toMatchObject({ id: 'root', type: 'Modal', props: { trigger: 'openSettings', content: 'panel' } });
    expect(root.children.map((c) => c.id)).toEqual(['openSettings', 'panel']);
    expect(root.metadata).toEqual({ rfd: { dismiss: 'close' } });
    expect(find(root, 'panel')!.props.title).toBe('Settings');
    expect(find(root, 'fields')!.children.map((c) => c.id)).toEqual(['sound', 'volume', 'controls', 'reducedMotion', 'footer']);
    expect(find(root, 'sound')).toMatchObject({ type: 'CheckBox', props: { label: 'Sound', value: true }, bindings: { value: '/settings/sound' } });
    expect(find(root, 'volume')!.props.value).toBe(80);
    expect(find(root, 'controls')!.props.value).toEqual(['auto']);
    expect(find(root, 'close')!.props.action).toEqual({ name: 'close' });
    core.dispose();
  });

  it('test_a2ui_core_wrapper_data_model_round_trip', () => {
    const core = createA2uiCore(settings);
    let changes = 0;
    const off = core.subscribe(() => changes++);
    core.setData('/settings/volume', 35);
    expect(core.getData('/settings/volume')).toBe(35);
    expect(find(core.root(), 'volume')!.props.value).toBe(35);
    expect(changes).toBeGreaterThan(0);
    off();
    const seen = changes;
    core.setData('/settings/sound', false);
    expect(changes).toBe(seen);
    expect(find(core.root(), 'sound')!.props.value).toBe(false);
    core.dispose();
  });

  it('test_a2ui_core_wrapper_actions_out', () => {
    const core = createA2uiCore(settings);
    const got: A2uiAction[] = [];
    core.onAction((a) => got.push(a));
    core.dispatchAction('close');
    core.dispatchAction('volume');
    expect(got).toEqual([{ name: 'close', surfaceId: 'settings', sourceComponentId: 'close', context: {} }]);
    core.dispose();
  });

  it('test_a2ui_core_wrapper_formatstring_context_and_templates', () => {
    const core = createA2uiCore([
      { version: '1.0', createSurface: { surfaceId: 's', catalogId: CID, dataModel: { name: 'Reef', fish: [{ n: 'a' }, { n: 'b' }] } } },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 's',
          components: [
            { id: 'root', component: 'Column', children: ['title', 'list', 'go'] },
            { id: 'title', component: 'Text', text: { '@call': 'formatString', args: { value: 'Hello ${/name}' } }, '@accessibility': { label: 'Greeting' } },
            { id: 'list', component: 'Column', children: { componentId: 'fish', path: '/fish' } },
            { id: 'fish', component: 'Badge', label: { '@path': 'n' } },
            { id: 'goLabel', component: 'Text', text: 'Go' },
            { id: 'go', component: 'Button', child: 'goLabel', action: { event: { name: 'go', context: { who: { '@path': '/name' } } } } },
          ],
        },
      },
    ]);
    const root = core.root()!;
    expect(find(root, 'title')).toMatchObject({ props: { text: 'Hello Reef' }, accessibility: { label: 'Greeting' } });
    expect(find(root, 'list')!.children.map((c) => c.props.label)).toEqual(['a', 'b']);
    core.setData('/name', 'Shoal');
    expect(find(core.root(), 'title')!.props.text).toBe('Hello Shoal');
    const got: A2uiAction[] = [];
    core.onAction((a) => got.push(a));
    core.dispatchAction('go');
    expect(got[0]).toMatchObject({ name: 'go', context: { who: 'Shoal' } });
    core.process({ version: '1.0', updateDataModel: { surfaceId: 's', path: '/fish', value: [{ n: 'c' }] } });
    expect(find(core.root(), 'list')!.children.map((c) => c.props.label)).toEqual(['c']);
    core.dispose();
  });

  it('test_a2ui_core_wrapper_rejects_invalid_messages', () => {
    const bad = JSON.parse(JSON.stringify(settings));
    bad[1].updateComponents.components.find((c: { id: string }) => c.id === 'volume').max = 'loud';
    expect(() => createA2uiCore(bad)).toThrow(/VALIDATION_FAILED/);
    expect(() => createA2uiCore([{ version: '1.0', updateDataModel: { surfaceId: 'x', value: {} } }])).toThrow(/createSurface/);
  });

  it('test_a2ui_core_wrapper_names_the_failing_message_and_disposes_on_error', () => {
    const bad = JSON.parse(JSON.stringify(settings));
    bad[1].updateComponents.components.find((c: { id: string }) => c.id === 'volume').max = 'loud';
    const dispose = vi.spyOn(MessageProcessor.prototype, 'dispose');
    try {
      expect(() => createA2uiCore(bad)).toThrow(/#1 \S* ?VALIDATION_FAILED/);
      expect(dispose).toHaveBeenCalledTimes(1);
    } finally {
      dispose.mockRestore();
    }
    const core = createA2uiCore(settings);
    expect(() => core.process([
      { version: '1.0', updateDataModel: { surfaceId: 'settings', path: '/settings/volume', value: 5 } },
      bad[1],
    ])).toThrow(/^A2UI: #1 /);
    core.dispose();
  });
});
