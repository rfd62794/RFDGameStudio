/**
 * Build step: authored YAML to checked, plain JSON-ready objects. Hosts read the
 * compiled form and never need this file (or its schema library).
 */

import { load } from 'js-yaml';
import { z } from 'zod';
import { assetSchema } from './schema/asset';
import { componentDocSchema, layoutSchema, themeSchema } from './schema/ui';
import type { AssetDef } from './art/types';
import type { ComponentDoc, LayoutFile, ThemeFile } from './ui/types';

export function formatIssues(file: string, error: z.ZodError): string {
  return error.issues
    .map(issue => `${file}: ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
}

export function parseYaml<T>(schema: z.ZodType<T>, text: string, file: string): T {
  const result = schema.safeParse(load(text, { filename: file }));
  if (!result.success) throw new Error(formatIssues(file, result.error));
  return result.data;
}

/** Paint names the asset uses that one of its palettes does not define. */
export function unknownPaints(def: AssetDef): string[] {
  const used = new Set<string>(def.mark);
  const visit = (parts: AssetDef['parts']) => parts.forEach(part => {
    if (part.paint) used.add(part.paint);
    if (part.view2d?.type === 'eye' && part.view2d.iris) used.add(part.view2d.iris);
    visit(part.tex ?? []);
  });
  visit(def.parts);
  Object.values(def.views ?? {}).forEach(spec => {
    if (typeof spec === 'object') visit(spec.parts ?? []);
  });
  return Object.entries(def.palettes).flatMap(([variant, palette]) => [...used]
    .filter(name => name !== 'ink' && !name.startsWith('#'))
    .filter(name => !(name in def.palettes.default) && !(name in palette))
    .map(name => `${variant}: ${name}`));
}

export function compileAsset(text: string, file = 'asset.yaml'): AssetDef {
  const def = parseYaml(assetSchema as unknown as z.ZodType<AssetDef>, text, file);
  const missing = unknownPaints(def);
  if (missing.length) throw new Error(`${file}: unknown paint ${missing.join(', ')}`);
  return def;
}

export function compileTheme(text: string, file = 'theme.yaml'): ThemeFile {
  return parseYaml(themeSchema as unknown as z.ZodType<ThemeFile>, text, file);
}

export function compileComponentDoc(text: string, file = 'component.yaml'): ComponentDoc {
  return parseYaml(componentDocSchema as unknown as z.ZodType<ComponentDoc>, text, file);
}

export function compileLayout(text: string, file = 'layout.yaml'): LayoutFile {
  return parseYaml(layoutSchema as unknown as z.ZodType<LayoutFile>, text, file);
}
