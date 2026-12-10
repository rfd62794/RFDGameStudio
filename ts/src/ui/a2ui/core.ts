/**
 * A2uiCore: the one file that imports @a2ui/web_core (plan §8.1). It wraps web_core 0.17.0's
 * v1.0 MessageProcessor (parse, validate, data model, actions) and NodeResolver (bindings,
 * formatString, templates) and turns the resolved tree into plain A2uiNode objects for the
 * DOM renderer and the canvas adapter.
 */
import {
  Catalog,
  DataModel,
  MessageProcessor,
  NodeResolver,
  ResolvedBinding,
  effect,
  getValue,
  isComponentNode,
  isWritable,
  type ActionPayload,
  type ComponentApi,
  type ComponentNode,
  type ProcessableMessagePayload,
  type SurfaceModel,
} from '@a2ui/web_core';
import { BASIC_FUNCTIONS, basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';
import studioCatalogJson from './catalog/rfd-studio.catalog.json';
import type { A2uiAction, A2uiCoreLike, A2uiNode } from './types';

export type A2uiMessage = Record<string, unknown>;
export type A2uiCatalogDocument = Record<string, unknown> & { catalogId: string; components: Record<string, Record<string, unknown>> };

export const STUDIO_CATALOG = studioCatalogJson as unknown as A2uiCatalogDocument;
export const STUDIO_CATALOG_ID = STUDIO_CATALOG.catalogId;

/** One problem web_core found in a message list. `path` is a JSON Pointer into the message, e.g. /components/4. */
export interface A2uiIssue {
  messageIndex: number;
  path: string;
  code: string;
  message: string;
}

/** The basic catalog document web_core ships (the catalog the studio's basic components copy). */
export function basicCatalogDocument(): A2uiCatalogDocument {
  return basicCatalog.toJson() as A2uiCatalogDocument;
}

type StudioCatalog = Catalog<ComponentApi>;

const executable = new WeakMap<A2uiCatalogDocument, StudioCatalog>();

/** Load a catalog document with web_core and attach the basic function implementations it names. */
function loadCatalog(doc: A2uiCatalogDocument): StudioCatalog {
  let cat = executable.get(doc);
  if (!cat) {
    const schemaOnly = Catalog.fromJson(doc) as StudioCatalog;
    const fns = BASIC_FUNCTIONS.filter((f) => schemaOnly.functions.has(f.name));
    cat = schemaOnly.withEntries([...schemaOnly.components.values()], fns) as StudioCatalog;
    executable.set(doc, cat);
  }
  return cat;
}

/** Names of the components a catalog document declares. Loaded through web_core, so a broken document throws. */
export function catalogComponentNames(doc: A2uiCatalogDocument = STUDIO_CATALOG): string[] {
  return [...loadCatalog(doc).components.keys()];
}

function toList(input: unknown): A2uiMessage[] {
  if (Array.isArray(input)) return input as A2uiMessage[];
  if (input && typeof input === 'object' && Array.isArray((input as { messages?: unknown }).messages)) {
    return (input as { messages: A2uiMessage[] }).messages;
  }
  return [input as A2uiMessage];
}

function issuesFrom(errors: unknown[], messageIndex: number): A2uiIssue[] {
  return errors.map((e) => {
    const err = (e as { error?: { path?: string; code?: string; message?: string } }).error ?? {};
    return { messageIndex, path: err.path ?? '', code: err.code ?? 'ERROR', message: err.message ?? String(e) };
  });
}

/**
 * Check a 1.0 message list against a catalog with web_core's own validation (schemas, references,
 * allowedParents). Messages are processed one by one so each issue names its message.
 */
export function validateMessages(messages: unknown, catalog: A2uiCatalogDocument = STUDIO_CATALOG): A2uiIssue[] {
  const proc = new MessageProcessor([loadCatalog(catalog)], undefined, { version: 'v1.0' });
  const out: A2uiIssue[] = [];
  toList(messages).forEach((m, i) => out.push(...issuesFrom(proc.processMessagesWithErrors([m]), i)));
  proc.dispose();
  return out;
}

const CHILD_PROPS_ORDER = ['children', 'trigger', 'content', 'child', 'tabs'];

function unwrap(v: unknown): unknown {
  if (v instanceof ResolvedBinding) return unwrap(v.value);
  if (Array.isArray(v)) return v.map(unwrap);
  if (v && typeof v === 'object' && !isComponentNode(v)) {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, unwrap(x)]));
  }
  return v;
}

function actionSummary(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const a = raw as { event?: { name?: string }; functionCall?: { call?: string }; '@call'?: string };
  if (a.event?.name) return { name: a.event.name };
  const call = a.functionCall?.call ?? a['@call'];
  return call ? { call } : {};
}

class StudioA2uiCore implements A2uiCoreLike {
  readonly surfaceId: string;
  private readonly proc: MessageProcessor;
  private readonly surface: SurfaceModel;
  private readonly resolver: NodeResolver;
  private readonly listeners = new Set<() => void>();
  private readonly actionListeners = new Set<(a: A2uiAction) => void>();
  private readonly actions = new Map<string, () => unknown>();
  private tree: A2uiNode | null = null;
  private readonly stop: () => void;

  constructor(messages: A2uiMessage[], catalog: A2uiCatalogDocument) {
    const create = messages.find((m) => m.createSurface) as { createSurface: { surfaceId: string } } | undefined;
    if (!create) throw new Error('A2UI: no createSurface message');
    this.surfaceId = create.createSurface.surfaceId;
    this.proc = new MessageProcessor([loadCatalog(catalog)], (a) => this.emitAction(a), { version: 'v1.0' });
    let surface: SurfaceModel | undefined;
    try {
      this.process(messages);
      surface = this.proc.model.getSurface(this.surfaceId);
      if (!surface) throw new Error(`A2UI: surface '${this.surfaceId}' was not created`);
    } catch (e) {
      this.proc.dispose();
      throw e;
    }
    this.surface = surface;
    this.resolver = new NodeResolver(surface);
    this.stop = effect(() => {
      const actions = new Map<string, () => unknown>();
      const root = getValue(this.resolver.rootNode);
      this.tree = root ? this.convert(root, actions) : null;
      this.actions.clear();
      actions.forEach((fn, id) => this.actions.set(id, fn));
      this.listeners.forEach((fn) => fn());
    });
  }

  /**
   * Apply more 1.0 messages (updateComponents, updateDataModel, ...), one at a time so each issue
   * names its message. Throws with every issue web_core reports, as `#<index> <path> <code>: <message>`.
   */
  process(messages: unknown): void {
    const issues: A2uiIssue[] = [];
    toList(messages).forEach((m, i) => {
      issues.push(...issuesFrom(this.proc.processMessagesWithErrors([m] as unknown as ProcessableMessagePayload), i));
    });
    if (issues.length) throw new Error('A2UI: ' + issues.map((i) => `#${i.messageIndex} ${i.path} ${i.code}: ${i.message}`).join('; '));
  }

  private convert(node: ComponentNode, actions: Map<string, () => unknown>): A2uiNode {
    const raw = getValue(node.props) as Record<string, unknown>;
    const meta = getValue(node.metadata);
    const props: Record<string, unknown> = {};
    const bindings: Record<string, string> = {};
    const childProps: [string, ComponentNode[]][] = [];
    let accessibility: A2uiNode['accessibility'];
    for (const [key, value] of Object.entries(raw)) {
      if (isComponentNode(value)) {
        props[key] = value.instanceId;
        childProps.push([key, [value]]);
      } else if (Array.isArray(value) && value.length && value.every(isComponentNode)) {
        props[key] = value.map((c) => c.instanceId);
        childProps.push([key, value]);
      } else if (typeof value === 'function') {
        actions.set(node.instanceId, value as () => unknown);
        props[key] = actionSummary(this.surface.componentsModel.get(node.componentId)?.properties[key]);
      } else if (key === 'accessibility') {
        accessibility = unwrap(value) as A2uiNode['accessibility'];
      } else {
        if (value instanceof ResolvedBinding && isWritable(value)) bindings[key] = DataModel.resolvePath(value.path, node.dataPath);
        props[key] = unwrap(value);
      }
    }
    const rank = (k: string) => (CHILD_PROPS_ORDER.indexOf(k) + 1 || 99);
    childProps.sort((a, b) => rank(a[0]) - rank(b[0]));
    const out: A2uiNode = {
      id: node.instanceId,
      type: node.type,
      props,
      children: childProps.flatMap(([, kids]) => kids.map((c) => this.convert(c, actions))),
    };
    if (meta?.extensions && Object.keys(meta.extensions).length) out.metadata = { ...meta.extensions };
    if (accessibility) out.accessibility = accessibility;
    if (Object.keys(bindings).length) out.bindings = bindings;
    return out;
  }

  private emitAction(a: ActionPayload): void {
    const out: A2uiAction = { name: a.name, surfaceId: a.surfaceId, sourceComponentId: a.sourceComponentId, context: a.context ?? {} };
    this.actionListeners.forEach((fn) => fn(out));
  }

  root(): A2uiNode | null {
    return this.tree;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getData(path: string): unknown {
    return this.surface.dataModel.get(path);
  }

  setData(path: string, value: unknown): void {
    this.surface.dataModel.set(path, value);
  }

  dispatchAction(sourceComponentId: string): void {
    void this.actions.get(sourceComponentId)?.();
  }

  onAction(fn: (a: A2uiAction) => void): () => void {
    this.actionListeners.add(fn);
    return () => this.actionListeners.delete(fn);
  }

  /** The whole data model, for saving or for tests. */
  snapshot(): unknown {
    return this.surface.dataModel.get('/');
  }

  dispose(): void {
    this.stop();
    this.resolver.dispose();
    this.proc.dispose();
    this.listeners.clear();
    this.actionListeners.clear();
  }
}

export type A2uiCore = StudioA2uiCore;

/**
 * Build a core from a compiled screen: a 1.0 message list, a `{messages}` wrapper or a single
 * createSurface message. Throws if web_core rejects any message.
 */
export function createA2uiCore(messages: unknown, catalog: A2uiCatalogDocument = STUDIO_CATALOG): A2uiCore {
  return new StudioA2uiCore(toList(messages), catalog);
}
