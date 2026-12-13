/**
 * Shared contract between the A2UI core wrapper (core.ts, the only file that
 * imports @a2ui/web_core), the DOM renderer and the canvas adapter.
 * See docs/design/a2ui-studio-ui-plan.md (PR #405) sections 8 and 9.
 */

/** Device classes from the Studio UI framework (#365): phone when the short side is under 600. */
export type DeviceClass = 'mk-phone' | 'mk-tablet' | 'mk-desktop';

/** A resolved component: bindings already evaluated against the data model. */
export interface A2uiNode {
  id: string;
  /** Component type name from the rfd-studio catalog, e.g. 'Column', 'Slider', 'Panel'. */
  type: string;
  /** Props with every binding resolved to a plain value. */
  props: Record<string, unknown>;
  /** Resolved children in order (templates already expanded). */
  children: A2uiNode[];
  /** Envelope metadata, e.g. { rfd: { size: 0.12, wrapOnPhone: true } }. */
  metadata?: Record<string, unknown>;
  accessibility?: { label?: string; description?: string; live?: string; hidden?: boolean };
  /** Two-way props: prop name to the absolute JSON Pointer it is bound to, e.g. { value: '/settings/volume' }. */
  bindings?: Record<string, string>;
}

/** An action sent back from a renderer (A2UI `action` message, already resolved). */
export interface A2uiAction {
  name: string;
  surfaceId: string;
  sourceComponentId: string;
  context: Record<string, unknown>;
}

/** What renderers need from the core. Implemented by core.ts over @a2ui/web_core. */
export interface A2uiCoreLike {
  /** The surface id this core instance holds. */
  readonly surfaceId: string;
  /** Current resolved tree (root node), or null before load. */
  root(): A2uiNode | null;
  /** Called whenever the resolved tree or data model changes. Returns an unsubscribe. */
  subscribe(fn: () => void): () => void;
  /** Read a JSON Pointer from the data model. */
  getData(path: string): unknown;
  /** Write a JSON Pointer in the data model (inputs write here at once). */
  setData(path: string, value: unknown): void;
  /** Fire a component's action (Button press etc.). */
  dispatchAction(sourceComponentId: string): void;
  /** Listen for actions. Returns an unsubscribe. */
  onAction(fn: (a: A2uiAction) => void): () => void;
}

export interface Rect { x: number; y: number; w: number; h: number }
