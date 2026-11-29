/**
 * Build step: authored YAML to checked, plain JSON-ready objects. Hosts read the
 * compiled form and never need this file (or its schema library).
 */

import { load } from 'js-yaml';
import { z } from 'zod';
import { assetSchema } from './schema/asset';
import type { AssetDef } from './art/types';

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

export function compileAsset(text: string, file = 'asset.yaml'): AssetDef {
  return parseYaml(assetSchema as unknown as z.ZodType<AssetDef>, text, file);
}
