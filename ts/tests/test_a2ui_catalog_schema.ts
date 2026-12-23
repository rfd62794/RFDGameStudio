import { describe, expect, it } from 'vitest';
import { STUDIO_CATALOG, basicCatalogDocument, catalogComponentNames } from '../src/ui/a2ui/core';
import { RENDERER_TARGETS, componentTargets } from '../src/ui/a2ui/build';

const BASIC_USED = ['Text', 'Row', 'Column', 'Card', 'Divider', 'Button', 'CheckBox', 'ChoicePicker', 'Slider', 'Modal'];
const STUDIO = ['Panel', 'StatBar', 'Badge', 'GameView'];

describe('rfd-studio A2UI catalog', () => {
  it('test_a2ui_catalog_identity', () => {
    expect(STUDIO_CATALOG.catalogId).toBe('https://rfditservices.com/a2ui/catalogs/studio/v1/catalog.json');
    expect(STUDIO_CATALOG.$id).toBe(STUDIO_CATALOG.catalogId);
    expect(STUDIO_CATALOG.protocolVersion).toBe('1.0');
  });

  it('test_a2ui_catalog_loads_in_web_core', () => {
    expect(catalogComponentNames().sort()).toEqual([...BASIC_USED, ...STUDIO].sort());
  });

  it('test_a2ui_catalog_basic_components_match_spec', () => {
    const basic = basicCatalogDocument();
    expect(basic.protocolVersion).toBe('1.0');
    for (const name of BASIC_USED) {
      const { ['x-rfd']: _ext, ...schema } = STUDIO_CATALOG.components[name];
      expect(schema, name).toEqual(basic.components[name]);
    }
  });

  it('test_a2ui_catalog_every_component_lists_targets', () => {
    for (const name of Object.keys(STUDIO_CATALOG.components)) {
      const targets = componentTargets(STUDIO_CATALOG, name);
      expect(targets.length, name).toBeGreaterThan(0);
      for (const t of targets) expect(RENDERER_TARGETS).toContain(t);
    }
    expect(componentTargets(STUDIO_CATALOG, 'Slider')).not.toContain('native');
    expect(componentTargets(STUDIO_CATALOG, 'Panel')).toEqual(['web', 'canvas', 'native']);
  });

  it('test_a2ui_catalog_studio_fallbacks_use_basic_components', () => {
    const basicNames = new Set(Object.keys(basicCatalogDocument().components));
    for (const name of STUDIO) {
      const fallback = (STUDIO_CATALOG.components[name]['x-rfd'] as { fallback?: { id: string; component: string }[] }).fallback;
      expect(fallback?.length, name).toBeGreaterThan(0);
      expect(fallback![0].id, name).toBe('$self');
      for (const c of fallback!) expect(basicNames.has(c.component), `${name} -> ${c.component}`).toBe(true);
      const props = Object.keys((STUDIO_CATALOG.components[name].properties as Record<string, unknown>));
      for (const ref of JSON.stringify(fallback).match(/\$prop:\w+/g) ?? []) expect(props, name).toContain(ref.slice(6));
    }
  });

  it('test_a2ui_catalog_keeps_gameview_out_of_modal_and_list', () => {
    const parents = STUDIO_CATALOG.components.GameView.allowedParents as string[];
    expect(parents).toContain('Surface');
    expect(parents).not.toContain('Modal');
    expect(parents).not.toContain('List');
  });
});
