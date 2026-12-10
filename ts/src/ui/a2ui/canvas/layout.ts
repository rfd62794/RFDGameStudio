/**
 * A2UI canvas adapter: pure layout pass (no DOM, no canvas).
 *
 * Ported from engine/ui/resolver.lua (fixed fractions first, then flex shares the rest,
 * children placed one after another on the main axis), plus the intrinsic-size pass the
 * resolver lacks. Two passes: measure intrinsic sizes bottom-up, then place top-down.
 *
 * Box model (all CSS px). One box model for both renderers: every number below comes from
 * tokens.ts through `canvasThemeFor(deviceClass)`, and the DOM renderer's stylesheet
 * (dom/styles.ts) uses the same tokens as CSS variables. Parity is checked in headless Chromium by
 * the e2e test_a2ui_canvas_parity_layout (within 2px or 2%) at 390x844, 820x1180 and 1280x800.
 * Values shown are desktop (D), tablet (T) and phone (P) where they differ.
 * - Root: fills the viewport rect it is given (resolver root rule). DOM: the root component is
 *   `flex: 1 1 auto` in a 100% x 100% column.
 * - Row, Column, List: padding 0, gap space.sm = 8 between children (CSS `gap: 8px`). List lays
 *   out like a Column (or a Row when `direction: horizontal`) and does not scroll on canvas.
 *   `@metadata.rfd.wrapOnPhone` Rows become Columns on mk-phone.
 * - Card: padding space.md = 16, radius 12, children stacked as a Column (gap 8).
 * - Panel: padding 16, radius 12; `title` is a heading line (title size 18, bold, display font,
 *   wraps), then gap 8, then children stacked as a Column (gap 8).
 * - Borders take no space (DOM draws them as inset box-shadows).
 * - justify (main axis): start, center, end, spaceBetween, spaceAround, spaceEvenly as CSS
 *   flexbox with the gap included; `stretch` behaves as start (the official Lit renderer maps
 *   it to CSS `justify-content: stretch`, which flexbox treats as flex-start). Negative free
 *   space: spaceBetween falls back to start, spaceAround/spaceEvenly to center. Default start.
 * - align (cross axis): start, center, end, stretch. Default stretch. A non-stretched child is
 *   at most as wide as its parent's content box.
 * - Child main size, in priority order:
 *   1. `@metadata.rfd.size` = fraction of the parent's content main size (CSS
 *      `flex: 0 0 <size*100>%`); gaps come on top.
 *   2. `weight` = share of the free space left after fixed children and gaps (CSS
 *      `flex: <weight> 1 0%`, `min-width/min-height: 0`), like the resolver's `flex`.
 *   3. otherwise its intrinsic size (CSS `flex: 0 0 auto`, never shrinks; in a Row it is measured
 *      against the Row's full content width, i.e. `max-width: 100%`).
 * - Text: font `<weight> <size>px <family>`, lineHeight = 1.25 * fontSize for all text, height =
 *   lines * lineHeight (no paragraph margins). Sizes: body 16, caption 13, Markdown `#` (and
 *   variant h1) heading 21 (P 20), `##`..`#####` (h2..h5) title 18; headings bold in the display
 *   font. Width = widest wrapped line (then stretched by align like any child). Empty text is
 *   0 x 0. `maxLines` (prop or `@metadata.rfd.maxLines`) ellipsizes.
 * - controlHeight = max(touchTarget, bodyLineHeight + 2 * control.padY 6) = 32 D, 44 T and P.
 * - Button: height controlHeight, width = max(touchTarget, label width + 2 * 16), radius 8; its
 *   child (usually a Text) is centered inside. Labels are one line, ellipsized.
 * - CheckBox: control.box (18 D, 22 T/P) + 8 + label width, height controlHeight.
 * - Slider: optional label line (20) + 4, then a control row of controlHeight; width =
 *   max(label width, 160). Track control.track = 6 tall, inset by the thumb radius (9 D, 12 T/P).
 * - ChoicePicker: optional label line (20) + 4, then option chips (label + 2 * 12 wide,
 *   controlHeight tall, gap 8) that wrap greedily like CSS `flex-wrap: wrap`.
 * - StatBar: label/value line (20) + 4 + 6px bar = 30 tall; width max(120, label + 8 + value).
 * - Badge: caption font bold (13, line 16.25) + 2 * 2 vertical, text + 2 * 8 horizontal.
 * - Divider: 1px thick, 0 long (stretch gives it the cross size).
 * - GameView: `minSize` {w,h} (or [w,h]); with `aspect` (w/h) it fills the width offered and
 *   height = width / aspect. Usually sized by weight or the size hint.
 * - Icon 24 x 24; Image from `width`/`height` props or 0.
 * - Modal: in flow it takes its trigger's size (0 x 0 without one); the trigger sits at the
 *   Modal rect's top-left at its own size. When open its content (usually a Panel, which frames
 *   itself; the overlay adds no padding) sits above a scrim over the whole viewport:
 *   mk-tablet/mk-desktop a dialog centered, width min(modal.maxWidth 480 D / 560 T,
 *   viewport - 2 * 16), height min(content, viewport - 32); mk-phone a bottom sheet, width
 *   min(600, viewport) centered, height min(content, 90% of viewport), at the bottom.
 *   The Modal's id maps to the dialog rect while open (DOM: its `[role=dialog]` element).
 * No rounding: rects are fractional CSS px. Sub-parts (ChoicePicker chips `<id>#<i>`, Slider
 * track `<id>#track`) are in `parts`, not in `rects`.
 */
import type { A2uiNode, DeviceClass, Rect } from '../types';
import { A2UI_TOKENS, type A2uiTokens } from '../tokens';
import { createMeasureCache, parseMarkdown, wrapRuns, ellipsize, type MeasureFn, type WrappedLine } from './text';

export type { MeasureFn } from './text';

export interface CanvasTheme {
  fontFamily: string;
  /** Font for Markdown headings, `h*` variants and Panel titles (the DOM renderer's display font). */
  displayFamily: string;
  fontSize: { body: number; caption: number; h1: number; h2: number; h3: number; h4: number; h5: number };
  /** Line height as a multiple of the font size. */
  lineHeight: number;
  gap: number;
  padding: number;
  cardRadius: number;
  minTouch: Record<DeviceClass, number>;
  control: {
    padX: number;
    padY: number;
    radius: number;
    checkSize: number;
    inlineGap: number;
    labelGap: number;
    minTrackWidth: number;
    trackHeight: number;
    thumbRadius: number;
    chipPadX: number;
    statBarHeight: number;
    statBarMinWidth: number;
    badgePadX: number;
    badgePadY: number;
    iconSize: number;
  };
  /** Dialog width cap and the gap kept around it; bottom sheet height cap as a fraction of the viewport. */
  modal: { maxWidth: number; margin: number; sheetMaxHeight: number };
  colors: {
    text: string;
    textMuted: string;
    surface: string;
    surfaceRaised: string;
    border: string;
    accent: string;
    accentText: string;
    track: string;
    focus: string;
    scrim: string;
    gameViewOutline: string;
  };
}

/**
 * The canvas theme for a device class, read from the one token file (tokens.ts) that also feeds the
 * DOM renderer's CSS variables, so both renderers share one box model. `tokens` overrides (a game's)
 * are merged over the class's tokens.
 */
export function canvasThemeFor(deviceClass: DeviceClass = 'mk-desktop', tokens?: Partial<A2uiTokens>): CanvasTheme {
  const t = { ...A2UI_TOKENS[deviceClass], ...tokens } as A2uiTokens;
  const c = t.color;
  return {
    fontFamily: t.font.family,
    displayFamily: t.font.display,
    fontSize: {
      body: t.fontSize.body,
      caption: t.fontSize.caption,
      h1: t.fontSize.heading,
      h2: t.fontSize.title,
      h3: t.fontSize.title,
      h4: t.fontSize.title,
      h5: t.fontSize.title,
    },
    lineHeight: t.lineHeight.body,
    gap: t.space.sm,
    padding: t.space.md,
    cardRadius: t.radius.lg,
    minTouch: {
      'mk-phone': A2UI_TOKENS['mk-phone'].touchTarget,
      'mk-tablet': A2UI_TOKENS['mk-tablet'].touchTarget,
      'mk-desktop': A2UI_TOKENS['mk-desktop'].touchTarget,
      [deviceClass]: t.touchTarget,
    },
    control: {
      padX: t.space.md,
      padY: t.control.padY,
      radius: t.radius.md,
      checkSize: t.control.box,
      inlineGap: t.space.sm,
      labelGap: t.space.xs,
      minTrackWidth: t.control.minTrack,
      trackHeight: t.control.track,
      thumbRadius: t.control.thumb / 2,
      chipPadX: t.control.chipPadX,
      statBarHeight: t.control.track,
      statBarMinWidth: t.control.statBarMin,
      badgePadX: t.space.sm,
      badgePadY: 2,
      iconSize: t.control.icon,
    },
    modal: { maxWidth: t.modal.maxWidth, margin: t.modal.margin, sheetMaxHeight: t.modal.sheetMaxHeight },
    colors: {
      text: c.text,
      textMuted: c.textMuted,
      surface: c.surface,
      surfaceRaised: c.surfaceRaised,
      border: c.border,
      accent: c.accent,
      accentText: c.onAccent,
      track: c.surfaceRaised,
      focus: c.focus,
      scrim: c.backdrop,
      gameViewOutline: 'rgba(52, 211, 153, 0.5)',
    },
  };
}

/** The desktop theme; the adapter uses `canvasThemeFor(deviceClass)` unless given a theme. */
export const DEFAULT_CANVAS_THEME: CanvasTheme = canvasThemeFor('mk-desktop');

export type TextKind = 'body' | 'caption' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5';

export interface TextStyle {
  font: string;
  size: number;
  lineHeight: number;
  bold: boolean;
  muted: boolean;
}

export function textStyle(theme: CanvasTheme, kind: TextKind, bold = false): TextStyle {
  const size = theme.fontSize[kind];
  const isHeading = kind !== 'body' && kind !== 'caption';
  const b = bold || isHeading;
  return {
    font: `${b ? 700 : 400} ${size}px ${isHeading ? theme.displayFamily : theme.fontFamily}`,
    size,
    lineHeight: size * theme.lineHeight,
    bold: b,
    muted: kind === 'caption',
  };
}

export function controlHeight(theme: CanvasTheme, deviceClass: DeviceClass): number {
  const line = theme.fontSize.body * theme.lineHeight;
  return Math.max(theme.minTouch[deviceClass], line + 2 * theme.control.padY);
}

export const INTERACTIVE_TYPES: ReadonlySet<string> = new Set(['Button', 'CheckBox', 'Slider', 'ChoicePicker']);

export interface TextLine extends WrappedLine {
  height: number;
  size: number;
  muted: boolean;
}

export interface TextBlock {
  lines: TextLine[];
  width: number;
  height: number;
}

export interface ModalOverlay {
  id: string;
  panel: Rect;
  scrim: Rect;
  sheet: boolean;
  layer: number;
}

export interface LayoutEntry {
  id: string;
  node: A2uiNode;
  rect: Rect;
  /** Paint order; higher is on top. */
  z: number;
  /** 0 for the main tree, n for content of the n-th nested open Modal. */
  layer: number;
  parentId: string | null;
  /** Wrapped lines for Text nodes. */
  text?: TextBlock;
  /** Wrapped heading for Panel `title`. */
  title?: TextBlock;
  /** Paint and hit clip (open Modal panel). */
  clip?: Rect;
  /** Set on a Modal entry while it is open. */
  overlay?: ModalOverlay;
  /** Set on the root entry of a Modal's trigger: the Modal's id. */
  triggerOf?: string;
}

export interface LayoutResult {
  viewport: Rect;
  rects: Map<string, Rect>;
  parts: Map<string, Rect>;
  /** Every entry in paint order (z ascending). */
  order: LayoutEntry[];
  byId: Map<string, LayoutEntry>;
  overlays: ModalOverlay[];
}

export interface LayoutOptions {
  /** Default: `canvasThemeFor(deviceClass)`. */
  theme?: CanvasTheme;
  deviceClass: DeviceClass;
  measure: MeasureFn;
  viewport: Rect;
  /** Local open state of Modals with a trigger (set by the adapter when the trigger is tapped). */
  modalOpen?: Record<string, boolean>;
}

export function str(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v === null || v === undefined) return '';
  return String(v);
}

export function num(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

export function weightOf(node: A2uiNode): number {
  const w = node.props.weight;
  return typeof w === 'number' && w > 0 ? w : 0;
}

export function sizeHint(node: A2uiNode): number | null {
  const rfd = node.metadata?.rfd as Record<string, unknown> | undefined;
  const s = rfd?.size;
  return typeof s === 'number' && s > 0 && s <= 1 ? s : null;
}

/**
 * The JSON Pointer a two-way prop writes to: the core's `bindings[prop]` (set for every `@path`
 * binding, plan §8.1), else a hand-made node's `props.valuePath` for `value`. Null when read-only.
 */
export function boundPath(node: A2uiNode, prop = 'value'): string | null {
  const b = node.bindings?.[prop];
  if (typeof b === 'string' && b !== '') return b;
  const p = prop === 'value' ? node.props.valuePath : undefined;
  return typeof p === 'string' && p !== '' ? p : null;
}

/**
 * Id of the Button that dismisses a Modal: `@metadata.extensions.rfd.dismiss` (the core and DOM
 * renderer convention), else null; callers fall back to a Button whose action name is "close".
 */
export function dismissIdOf(modal: A2uiNode): string | null {
  const rfd = modal.metadata?.rfd as Record<string, unknown> | undefined;
  return typeof rfd?.dismiss === 'string' && rfd.dismiss !== '' ? rfd.dismiss : null;
}

/** The action name of a Button: `action.event.name`, `action.name` or a string action. */
export function actionName(node: A2uiNode): string | null {
  const a = node.props.action as unknown;
  if (typeof a === 'string') return a;
  if (a && typeof a === 'object') {
    const o = a as Record<string, unknown>;
    const ev = o.event as Record<string, unknown> | undefined;
    if (ev && typeof ev.name === 'string') return ev.name;
    if (typeof o.name === 'string') return o.name;
  }
  return null;
}

export interface ChoiceOption {
  label: string;
  value: string;
}

export function choiceOptions(node: A2uiNode): ChoiceOption[] {
  const raw = node.props.options;
  if (!Array.isArray(raw)) return [];
  return raw.map((o) => {
    if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>;
      const value = str(r.value);
      return { label: str(r.label ?? value), value };
    }
    return { label: str(o), value: str(o) };
  });
}

export function choiceSelected(node: A2uiNode): string[] {
  const v = node.props.value;
  if (Array.isArray(v)) return v.map(str);
  if (v === null || v === undefined || v === '') return [];
  return [str(v)];
}

export function buttonLabel(node: A2uiNode): string {
  return str(node.props.text ?? node.props.label ?? node.accessibility?.label);
}

export interface ModalParts {
  trigger?: A2uiNode;
  content?: A2uiNode;
}

export function modalParts(node: A2uiNode): ModalParts {
  const kids = node.children;
  const byId = (id: unknown) => (typeof id === 'string' ? kids.find((c) => c.id === id) : undefined);
  let content = byId(node.props.content);
  let trigger = byId(node.props.trigger);
  if (!content && !trigger) {
    if (kids.length >= 2) {
      trigger = kids[0];
      content = kids[kids.length - 1];
    } else {
      content = kids[0];
    }
  } else if (!content) {
    content = kids.find((c) => c !== trigger);
  } else if (!trigger && kids.length >= 2) {
    trigger = kids.find((c) => c !== content);
  }
  return { trigger, content };
}

export function modalIsOpen(node: A2uiNode, modalOpen?: Record<string, boolean>): boolean {
  if (typeof node.props.open === 'boolean') return node.props.open;
  const local = modalOpen?.[node.id];
  if (local !== undefined) return local;
  return !modalParts(node).trigger;
}

interface Size {
  w: number;
  h: number;
}

type Dir = 'row' | 'column';

const CONTAINERS = new Set(['Row', 'Column', 'List', 'Card', 'Panel']);

/** Runs both passes and returns rects by id plus the z-ordered entry list. */
export function layoutA2ui(root: A2uiNode | null, opts: LayoutOptions): LayoutResult {
  const dc = opts.deviceClass;
  const theme = opts.theme ?? canvasThemeFor(dc);
  const measure = createMeasureCache(opts.measure);
  const vp = opts.viewport;
  const ctlH = controlHeight(theme, dc);
  const body = textStyle(theme, 'body');
  const gap = theme.gap;
  const C = theme.control;

  const result: LayoutResult = {
    viewport: { ...vp },
    rects: new Map(),
    parts: new Map(),
    order: [],
    byId: new Map(),
    overlays: [],
  };
  if (!root) return result;

  const memo = new Map<A2uiNode, Map<number, Size>>();
  const textMemo = new Map<A2uiNode, Map<number, TextBlock>>();

  const lineW = (text: string, font: string) => (text === '' ? 0 : measure(text, font));

  function dirOf(node: A2uiNode): Dir {
    if (node.type === 'Row') {
      const rfd = node.metadata?.rfd as Record<string, unknown> | undefined;
      if (dc === 'mk-phone' && rfd?.wrapOnPhone === true) return 'column';
      return 'row';
    }
    if (node.type === 'List' && node.props.direction === 'horizontal') return 'row';
    return 'column';
  }

  function padOf(node: A2uiNode): number {
    return node.type === 'Card' || node.type === 'Panel' ? theme.padding : 0;
  }

  function isContainer(node: A2uiNode): boolean {
    if (CONTAINERS.has(node.type)) return true;
    return !KNOWN_LEAVES.has(node.type) && node.children.length > 0;
  }

  function buildTextBlock(src: string, baseKind: TextKind, maxW: number, maxLines?: number): TextBlock {
    if (src === '') return { lines: [], width: 0, height: 0 };
    const paras = parseMarkdown(src);
    const lines: TextLine[] = [];
    for (const p of paras) {
      const kind: TextKind = p.heading === 1 ? 'h1' : p.heading === 2 ? 'h2' : p.heading === 3 ? 'h3' : baseKind;
      const st = textStyle(theme, kind);
      const bold = textStyle(theme, kind, true);
      const runs = p.spans.map((s) => ({ text: s.text, font: s.bold ? bold.font : st.font }));
      const wrapped = wrapRuns(runs, maxW, measure);
      if (wrapped.length === 0) {
        lines.push({ segs: [], width: 0, height: st.lineHeight, size: st.size, muted: st.muted });
      } else {
        for (const l of wrapped) lines.push({ ...l, height: st.lineHeight, size: st.size, muted: st.muted });
      }
    }
    let kept = lines;
    if (maxLines !== undefined && maxLines > 0 && lines.length > maxLines) {
      kept = lines.slice(0, maxLines);
      const last = kept[maxLines - 1];
      const cut = ellipsize(last, maxW > 0 ? maxW : Infinity, measure);
      kept[maxLines - 1] = { ...last, ...cut };
    }
    let width = 0;
    let height = 0;
    for (const l of kept) {
      width = Math.max(width, l.width);
      height += l.height;
    }
    return { lines: kept, width, height };
  }

  function textKindOf(node: A2uiNode): TextKind {
    const v = node.props.variant;
    if (v === 'caption' || v === 'h1' || v === 'h2' || v === 'h3' || v === 'h4' || v === 'h5') return v;
    return 'body';
  }

  function maxLinesOf(node: A2uiNode): number | undefined {
    const rfd = node.metadata?.rfd as Record<string, unknown> | undefined;
    const m = node.props.maxLines ?? rfd?.maxLines;
    return typeof m === 'number' && m > 0 ? Math.floor(m) : undefined;
  }

  function textBlockFor(node: A2uiNode, maxW: number): TextBlock {
    let m = textMemo.get(node);
    if (!m) {
      m = new Map();
      textMemo.set(node, m);
    }
    const hit = m.get(maxW);
    if (hit) return hit;
    const b = buildTextBlock(str(node.props.text), textKindOf(node), maxW, maxLinesOf(node));
    m.set(maxW, b);
    return b;
  }

  function panelTitle(node: A2uiNode, maxW: number): TextBlock | null {
    const t = str(node.props.title);
    if (node.type !== 'Panel' || t === '') return null;
    return buildTextBlock(t, 'h3', maxW);
  }

  function labelOf(node: A2uiNode): string {
    return str(node.props.label);
  }

  function chipRows(node: A2uiNode, maxW: number): { rects: Rect[]; w: number; h: number } {
    const opts = choiceOptions(node);
    const rects: Rect[] = [];
    let x = 0;
    let y = 0;
    let rowW = 0;
    let w = 0;
    for (const o of opts) {
      const cw = lineW(o.label, body.font) + 2 * C.chipPadX;
      if (x > 0 && x + cw > maxW + 0.01) {
        y += ctlH + gap;
        x = 0;
        rowW = 0;
      }
      rects.push({ x, y, w: cw, h: ctlH });
      x += cw + gap;
      rowW = x - gap;
      w = Math.max(w, rowW);
    }
    return { rects, w, h: opts.length ? y + ctlH : 0 };
  }

  function measureLeaf(node: A2uiNode, maxW: number): Size {
    switch (node.type) {
      case 'Text': {
        const b = textBlockFor(node, maxW);
        return { w: b.width, h: b.height };
      }
      case 'Button': {
        const inner = Math.max(0, maxW - 2 * C.padX);
        let cw: number;
        let ch: number;
        if (node.children.length > 0) {
          const s = measureNode(node.children[0], inner);
          cw = s.w;
          ch = s.h;
        } else {
          cw = Math.min(lineW(buttonLabel(node), body.font), inner);
          ch = body.lineHeight;
        }
        return { w: Math.max(theme.minTouch[dc], cw + 2 * C.padX), h: Math.max(ctlH, ch + 2 * C.padY) };
      }
      case 'CheckBox': {
        const l = labelOf(node);
        const lw = l === '' ? 0 : C.inlineGap + lineW(l, body.font);
        return { w: Math.min(C.checkSize + lw, maxW), h: ctlH };
      }
      case 'Slider': {
        const l = labelOf(node);
        const labelH = l === '' ? 0 : body.lineHeight + C.labelGap;
        return { w: Math.min(Math.max(lineW(l, body.font), C.minTrackWidth), maxW), h: labelH + ctlH };
      }
      case 'ChoicePicker': {
        const l = labelOf(node);
        const labelH = l === '' ? 0 : body.lineHeight + C.labelGap;
        const chips = chipRows(node, maxW);
        return { w: Math.min(Math.max(lineW(l, body.font), chips.w), maxW), h: labelH + chips.h };
      }
      case 'StatBar': {
        const valueText = statValueText(node);
        const w = lineW(labelOf(node), body.font) + gap + lineW(valueText, body.font);
        return { w: Math.min(Math.max(C.statBarMinWidth, w), maxW), h: body.lineHeight + C.labelGap + C.statBarHeight };
      }
      case 'Badge': {
        const cap = textStyle(theme, 'caption', true);
        const t = str(node.props.text ?? node.props.label);
        return { w: lineW(t, cap.font) + 2 * C.badgePadX, h: cap.lineHeight + 2 * C.badgePadY };
      }
      case 'Divider':
        return node.props.axis === 'vertical' ? { w: 1, h: 0 } : { w: 0, h: 1 };
      case 'GameView': {
        const min = minSizeOf(node);
        const aspect = num(node.props.aspect, 0);
        if (aspect > 0 && Number.isFinite(maxW)) {
          const w = Math.max(min.w, maxW);
          return { w, h: Math.max(min.h, w / aspect) };
        }
        return { w: min.w, h: min.h };
      }
      case 'Icon':
        return { w: C.iconSize, h: C.iconSize };
      case 'Image':
        return { w: num(node.props.width, 0), h: num(node.props.height, 0) };
      case 'Modal': {
        const { trigger } = modalParts(node);
        return trigger ? measureNode(trigger, maxW) : { w: 0, h: 0 };
      }
      default:
        return { w: 0, h: 0 };
    }
  }

  function measureContainer(node: A2uiNode, maxW: number): Size {
    const p = padOf(node);
    const innerMax = Math.max(0, maxW - 2 * p);
    const title = panelTitle(node, innerMax);
    const kids = node.children;
    const dir = dirOf(node);
    let w = 0;
    let h = 0;
    if (dir === 'column') {
      for (const k of kids) {
        const s = measureNode(k, innerMax);
        w = Math.max(w, s.w);
        h += s.h;
      }
      if (kids.length > 1) h += gap * (kids.length - 1);
    } else {
      for (const k of kids) {
        const s = measureNode(k, innerMax);
        w += s.w;
        h = Math.max(h, s.h);
      }
      if (kids.length > 1) w += gap * (kids.length - 1);
    }
    if (title) {
      w = Math.max(w, title.width);
      h += title.height + (kids.length > 0 ? gap : 0);
    }
    w += 2 * p;
    h += 2 * p;
    return { w: Math.min(w, maxW), h };
  }

  function measureNode(node: A2uiNode, maxW: number): Size {
    let m = memo.get(node);
    if (!m) {
      m = new Map();
      memo.set(node, m);
    }
    const hit = m.get(maxW);
    if (hit) return hit;
    const s = isContainer(node) ? measureContainer(node, maxW) : measureLeaf(node, maxW);
    m.set(maxW, s);
    return s;
  }

  // ---- place pass -------------------------------------------------------

  const pendingOverlays: { node: A2uiNode; content: A2uiNode | undefined; layer: number; parentId: string | null }[] = [];

  function record(node: A2uiNode, rect: Rect, layer: number, parentId: string | null, clip?: Rect): LayoutEntry {
    const e: LayoutEntry = { id: node.id, node, rect, z: result.order.length, layer, parentId };
    if (clip) e.clip = clip;
    result.order.push(e);
    result.byId.set(node.id, e);
    result.rects.set(node.id, rect);
    return e;
  }

  function place(node: A2uiNode, rect: Rect, layer: number, parentId: string | null, clip?: Rect): void {
    if (node.type === 'Modal') {
      placeModal(node, rect, layer, parentId, clip);
      return;
    }
    const e = record(node, rect, layer, parentId, clip);
    if (isContainer(node)) {
      const p = padOf(node);
      const inner: Rect = { x: rect.x + p, y: rect.y + p, w: Math.max(0, rect.w - 2 * p), h: Math.max(0, rect.h - 2 * p) };
      const title = panelTitle(node, inner.w);
      if (title) {
        e.title = title;
        const used = title.height + (node.children.length > 0 ? gap : 0);
        inner.y += used;
        inner.h = Math.max(0, inner.h - used);
      }
      layoutFlex(node, inner, layer, clip);
      return;
    }
    switch (node.type) {
      case 'Text':
        e.text = textBlockFor(node, rect.w);
        break;
      case 'Button': {
        const child = node.children[0];
        if (child) {
          const innerW = Math.max(0, rect.w - 2 * C.padX);
          const s = measureNode(child, innerW);
          const cw = Math.min(s.w, innerW);
          place(child, { x: rect.x + (rect.w - cw) / 2, y: rect.y + (rect.h - s.h) / 2, w: cw, h: s.h }, layer, node.id, clip);
        }
        break;
      }
      case 'Slider': {
        const labelH = labelOf(node) === '' ? 0 : body.lineHeight + C.labelGap;
        const cy = rect.y + labelH + ctlH / 2;
        result.parts.set(`${node.id}#track`, {
          x: rect.x + C.thumbRadius,
          y: cy - C.trackHeight / 2,
          w: Math.max(0, rect.w - 2 * C.thumbRadius),
          h: C.trackHeight,
        });
        break;
      }
      case 'ChoicePicker': {
        const labelH = labelOf(node) === '' ? 0 : body.lineHeight + C.labelGap;
        const chips = chipRows(node, rect.w);
        chips.rects.forEach((r, i) => {
          result.parts.set(`${node.id}#${i}`, { x: rect.x + r.x, y: rect.y + labelH + r.y, w: r.w, h: r.h });
        });
        break;
      }
      default:
        break;
    }
  }

  function placeModal(node: A2uiNode, rect: Rect, layer: number, parentId: string | null, clip?: Rect): void {
    const { trigger, content } = modalParts(node);
    const open = modalIsOpen(node, opts.modalOpen);
    if (!open) record(node, rect, layer, parentId, clip);
    if (trigger) {
      const ts = measureNode(trigger, rect.w);
      place(trigger, { x: rect.x, y: rect.y, w: Math.min(ts.w, rect.w), h: ts.h }, layer, node.id, clip);
      const te = result.byId.get(trigger.id);
      if (te) te.triggerOf = node.id;
    }
    if (open) pendingOverlays.push({ node, content, layer: layer + 1, parentId });
  }

  function placeOverlay(o: (typeof pendingOverlays)[number]): void {
    const { node, content, layer } = o;
    const sheet = dc === 'mk-phone';
    const M = theme.modal;
    const panelW = sheet ? Math.min(M.maxWidth, vp.w) : Math.max(0, Math.min(M.maxWidth, vp.w - 2 * M.margin));
    const contentH = content ? measureNode(content, panelW).h : 0;
    const maxH = sheet ? vp.h * M.sheetMaxHeight : Math.max(0, vp.h - 2 * M.margin);
    const panelH = Math.min(contentH, maxH);
    const panel: Rect = sheet
      ? { x: vp.x + (vp.w - panelW) / 2, y: vp.y + vp.h - panelH, w: panelW, h: panelH }
      : { x: vp.x + (vp.w - panelW) / 2, y: vp.y + (vp.h - panelH) / 2, w: panelW, h: panelH };
    const overlay: ModalOverlay = { id: node.id, panel, scrim: { ...vp }, sheet, layer };
    const e = record(node, panel, layer, o.parentId);
    e.overlay = overlay;
    result.overlays.push(overlay);
    if (content) {
      place(content, { ...panel }, layer, node.id, panel);
    }
  }

  function layoutFlex(node: A2uiNode, inner: Rect, layer: number, clip?: Rect): void {
    const kids = node.children;
    const n = kids.length;
    if (n === 0) return;
    const dir = dirOf(node);
    const isCol = dir === 'column';
    const forceColumn = !CONTAINERS.has(node.type);
    const justify = forceColumn ? 'start' : str(node.props.justify) || 'start';
    const align = forceColumn ? 'stretch' : str(node.props.align) || 'stretch';
    const mainSize = isCol ? inner.h : inner.w;
    const crossSize = isCol ? inner.w : inner.h;

    const mains: number[] = [];
    const crosses: number[] = [];
    let totalWeight = 0;
    for (const k of kids) {
      const hint = sizeHint(k);
      const wt = hint === null ? weightOf(k) : 0;
      totalWeight += wt;
      if (isCol) {
        const cw = align === 'stretch' ? crossSize : Math.min(measureNode(k, crossSize).w, crossSize);
        crosses.push(cw);
        mains.push(hint !== null ? hint * mainSize : wt > 0 ? 0 : measureNode(k, cw).h);
      } else {
        mains.push(hint !== null ? hint * mainSize : wt > 0 ? 0 : measureNode(k, mainSize).w);
        crosses.push(0);
      }
    }
    const gaps = gap * (n - 1);
    let free = mainSize - mains.reduce((a, b) => a + b, 0) - gaps;
    if (totalWeight > 0) {
      const share = Math.max(0, free);
      kids.forEach((k, i) => {
        const wt = sizeHint(k) === null ? weightOf(k) : 0;
        if (wt > 0) mains[i] = (share * wt) / totalWeight;
      });
      free = mainSize - mains.reduce((a, b) => a + b, 0) - gaps;
    }
    if (!isCol) {
      kids.forEach((k, i) => {
        crosses[i] = align === 'stretch' ? crossSize : measureNode(k, mains[i]).h;
      });
    }

    let lead = 0;
    let between = gap;
    switch (justify) {
      case 'center':
        lead = free / 2;
        break;
      case 'end':
        lead = free;
        break;
      case 'spaceBetween':
        if (free > 0 && n > 1) between = gap + free / (n - 1);
        break;
      case 'spaceAround':
        if (free > 0) {
          lead = free / (2 * n);
          between = gap + free / n;
        } else lead = free / 2;
        break;
      case 'spaceEvenly':
        if (free > 0) {
          lead = free / (n + 1);
          between = gap + free / (n + 1);
        } else lead = free / 2;
        break;
      default:
        break;
    }

    let cursor = lead;
    kids.forEach((k, i) => {
      const m = mains[i];
      const c = crosses[i];
      const off = align === 'center' ? (crossSize - c) / 2 : align === 'end' ? crossSize - c : 0;
      const r: Rect = isCol
        ? { x: inner.x + off, y: inner.y + cursor, w: c, h: m }
        : { x: inner.x + cursor, y: inner.y + off, w: m, h: c };
      place(k, r, layer, node.id, clip);
      cursor += m + between;
    });
  }

  place(root, { ...vp }, 0, null);
  while (pendingOverlays.length > 0) {
    const o = pendingOverlays.shift()!;
    placeOverlay(o);
  }
  return result;
}

const KNOWN_LEAVES = new Set([
  'Text',
  'Button',
  'CheckBox',
  'Slider',
  'ChoicePicker',
  'StatBar',
  'Badge',
  'Divider',
  'GameView',
  'Icon',
  'Image',
  'Modal',
]);

export function statValueText(node: A2uiNode): string {
  const v = num(node.props.value, 0);
  const max = node.props.max;
  return max === undefined || max === null ? str(v) : `${v}/${num(max, 0)}`;
}

export function minSizeOf(node: A2uiNode): { w: number; h: number } {
  const m = node.props.minSize as unknown;
  if (Array.isArray(m)) return { w: num(m[0], 0), h: num(m[1], 0) };
  if (m && typeof m === 'object') {
    const o = m as Record<string, unknown>;
    return { w: num(o.w ?? o.width, 0), h: num(o.h ?? o.height, 0) };
  }
  return { w: 0, h: 0 };
}

/** Rects as a plain object, for `window.__a2uiCanvasRects` and parity tests. */
export function rectsToObject(rects: Map<string, Rect>): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  for (const [k, v] of rects) out[k] = { ...v };
  return out;
}
