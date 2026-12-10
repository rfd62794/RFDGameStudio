/**
 * Screen build (plan §7.1): a `ui/<screen>.yaml` file becomes an A2UI 1.0 message list
 * (createSurface, updateComponents, updateDataModel), checked against the rfd-studio catalog.
 * Pure: text in, messages or issues out. The YAML is the 1.0 JSON written as YAML, plus a
 * header (surfaceId, catalogId, targets, dataModel).
 */
import yaml from 'js-yaml';
import { STUDIO_CATALOG, validateMessages, type A2uiCatalogDocument, type A2uiMessage } from './core';

export type RendererTarget = 'web' | 'canvas' | 'native';
export const RENDERER_TARGETS: readonly RendererTarget[] = ['web', 'canvas', 'native'];

export interface A2uiBuildIssue {
  file: string;
  line: number;
  code: 'YAML' | 'SHAPE' | 'UNKNOWN_COMPONENT' | 'TARGET' | 'SCHEMA';
  message: string;
}

export class A2uiBuildError extends Error {
  constructor(readonly issues: A2uiBuildIssue[]) {
    super(issues.map((i) => `${i.file}:${i.line}: ${i.message}`).join('\n'));
    this.name = 'A2uiBuildError';
  }
}

export interface BuildOptions {
  catalog?: A2uiCatalogDocument;
  /** Renderer targets that use this screen. Default: the file's `targets`, else ['web']. */
  targets?: RendererTarget[];
}

const HEADER_KEYS = new Set(['surfaceId', 'catalogId', 'targets', 'dataModel', 'components']);

/** Targets a catalog component lists in its `x-rfd` block. */
export function componentTargets(catalog: A2uiCatalogDocument, name: string): RendererTarget[] {
  const ext = catalog.components[name]?.['x-rfd'] as { targets?: RendererTarget[] } | undefined;
  return ext?.targets ?? [];
}

/** 1-based line of each item of the top-level `components:` list, and of its `component:` key. */
function componentLines(text: string): { item: number; type: number }[] {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^components\s*:/.test(l));
  if (start < 0) return [];
  const out: { item: number; type: number }[] = [];
  let indent = -1;
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^\S/.test(l) && !l.startsWith('#')) break;
    const m = /^(\s*)-\s/.exec(l);
    if (m && (indent < 0 || m[1].length === indent)) {
      indent = m[1].length;
      out.push({ item: i + 1, type: i + 1 });
    }
    if (out.length && /^\s*(-\s+)?component\s*:/.test(l) && out[out.length - 1].type === out[out.length - 1].item) {
      out[out.length - 1].type = i + 1;
    }
  }
  return out;
}

/** Compile and check one screen. Returns the messages and every issue found (empty when it is clean). */
export function checkScreen(text: string, file: string, opts: BuildOptions = {}): { messages: A2uiMessage[]; issues: A2uiBuildIssue[] } {
  const catalog = opts.catalog ?? STUDIO_CATALOG;
  const issues: A2uiBuildIssue[] = [];
  const issue = (line: number, code: A2uiBuildIssue['code'], message: string) => issues.push({ file, line, code, message });
  let doc: Record<string, unknown>;
  try {
    doc = yaml.load(text) as Record<string, unknown>;
  } catch (e) {
    const mark = (e as { mark?: { line?: number } }).mark;
    issue((mark?.line ?? 0) + 1, 'YAML', (e as Error).message.split('\n')[0]);
    return { messages: [], issues };
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    issue(1, 'SHAPE', 'a screen file is a mapping with surfaceId and components');
    return { messages: [], issues };
  }
  const lineOfKey = (key: string) => text.split(/\r?\n/).findIndex((l) => l.startsWith(key + ':')) + 1 || 1;
  for (const key of Object.keys(doc)) if (!HEADER_KEYS.has(key)) issue(lineOfKey(key), 'SHAPE', `unknown key '${key}'`);
  if (typeof doc.surfaceId !== 'string' || !doc.surfaceId) issue(lineOfKey('surfaceId'), 'SHAPE', 'surfaceId is required');
  const components = doc.components;
  if (!Array.isArray(components) || !components.length) {
    issue(lineOfKey('components'), 'SHAPE', 'components must be a non-empty list');
    return { messages: [], issues };
  }
  const fileTargets = doc.targets as RendererTarget[] | undefined;
  if (fileTargets !== undefined && (!Array.isArray(fileTargets) || fileTargets.some((t) => !RENDERER_TARGETS.includes(t)))) {
    issue(lineOfKey('targets'), 'SHAPE', `targets must be a list of ${RENDERER_TARGETS.join(', ')}`);
  }
  const targets = opts.targets ?? (Array.isArray(fileTargets) ? fileTargets : ['web']);
  const lines = componentLines(text);
  const known = new Set(Object.keys(catalog.components));
  components.forEach((c, i) => {
    const at = lines[i] ?? { item: lineOfKey('components'), type: lineOfKey('components') };
    const comp = c as Record<string, unknown>;
    if (!comp || typeof comp !== 'object' || typeof comp.id !== 'string' || typeof comp.component !== 'string') {
      issue(at.item, 'SHAPE', `component #${i + 1} needs a string id and component`);
      return;
    }
    if (!known.has(comp.component)) {
      issue(at.type, 'UNKNOWN_COMPONENT', `unknown component '${comp.component}' (id '${comp.id}'); the catalog ${catalog.catalogId} has: ${[...known].join(', ')}`);
      return;
    }
    const has = componentTargets(catalog, comp.component);
    const missing = targets.filter((t) => !has.includes(t));
    if (missing.length) {
      issue(at.type, 'TARGET', `component '${comp.component}' (id '${comp.id}') is not available on target ${missing.join(', ')}; it lists ${has.join(', ') || 'none'}`);
    }
  });
  const surfaceId = String(doc.surfaceId ?? '');
  const messages: A2uiMessage[] = [
    { version: '1.0', createSurface: { surfaceId, catalogId: (doc.catalogId as string) ?? catalog.catalogId } },
    { version: '1.0', updateComponents: { surfaceId, components } },
  ];
  if (doc.dataModel !== undefined) messages.push({ version: '1.0', updateDataModel: { surfaceId, path: '/', value: doc.dataModel } });
  if (!issues.length) {
    for (const v of validateMessages(messages, catalog)) {
      const m = /^\/components\/(\d+)/.exec(v.path);
      const line = v.messageIndex === 1 && m ? (lines[Number(m[1])]?.item ?? 1) : lineOfKey(v.messageIndex === 2 ? 'dataModel' : 'surfaceId');
      issue(line, 'SCHEMA', `${v.code}: ${v.message}`);
    }
  }
  return { messages: issues.length ? [] : messages, issues };
}

/** Compile one screen or throw an A2uiBuildError listing every issue with its file and line. */
export function compileScreen(text: string, file: string, opts: BuildOptions = {}): A2uiMessage[] {
  const { messages, issues } = checkScreen(text, file, opts);
  if (issues.length) throw new A2uiBuildError(issues);
  return messages;
}

/** The compiled file's text: 2-space JSON with a final newline. */
export function screenJson(messages: A2uiMessage[]): string {
  return JSON.stringify(messages, null, 2) + '\n';
}
