/**
 * Draws a laid-out A2UI tree on a CanvasRenderingContext2D.
 * Layout is in CSS px; the backing store is scaled by devicePixelRatio through the transform.
 * The focus ring is drawn only when `ringVisible` (set after a non-pointer intent).
 */
import type { DeviceClass, Rect } from '../types';
import {
  canvasThemeFor,
  buttonLabel,
  choiceOptions,
  choiceSelected,
  controlHeight,
  num,
  statValueText,
  str,
  textStyle,
  type CanvasTheme,
  type LayoutEntry,
  type LayoutResult,
  type MeasureFn,
  type TextBlock,
} from './layout';
import { fitLine } from './text';
import { sliderRange } from './focus';

export interface PaintOptions {
  theme?: CanvasTheme;
  deviceClass: DeviceClass;
  dpr: number;
  measure: MeasureFn;
  focusedId: string | null;
  ringVisible: boolean;
  /** Clear the whole backing store first (default true). */
  clear?: boolean;
  /** Backing-store size to clear; defaults to ctx.canvas width/height. */
  canvasSize?: { w: number; h: number };
  /** Clear only this area (CSS px) instead of the whole backing store: a surface sharing its canvas with a game. */
  clearRect?: Rect;
}

type Ctx = CanvasRenderingContext2D;

function roundRectPath(ctx: Ctx, r: Rect, radius: number | [number, number, number, number]): void {
  const [tl, tr, br, bl] = Array.isArray(radius) ? radius : [radius, radius, radius, radius];
  const m = Math.min(r.w, r.h) / 2;
  const c = (v: number) => Math.max(0, Math.min(v, m));
  const { x, y, w, h } = r;
  ctx.beginPath();
  ctx.moveTo(x + c(tl), y);
  ctx.lineTo(x + w - c(tr), y);
  ctx.arcTo(x + w, y, x + w, y + c(tr), c(tr));
  ctx.lineTo(x + w, y + h - c(br));
  ctx.arcTo(x + w, y + h, x + w - c(br), y + h, c(br));
  ctx.lineTo(x + c(bl), y + h);
  ctx.arcTo(x, y + h, x, y + h - c(bl), c(bl));
  ctx.lineTo(x, y + c(tl));
  ctx.arcTo(x, y, x + c(tl), y, c(tl));
  ctx.closePath();
}

function drawBlock(ctx: Ctx, block: TextBlock, x: number, y: number, color: string, muted: string): void {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let top = y;
  for (const line of block.lines) {
    ctx.fillStyle = line.muted ? muted : color;
    for (const s of line.segs) {
      ctx.font = s.font;
      ctx.fillText(s.text, x + s.x, top + line.height / 2);
    }
    top += line.height;
  }
}

function label(ctx: Ctx, text: string, font: string, x: number, cy: number, maxW: number, measure: MeasureFn, align: CanvasTextAlign = 'left'): void {
  if (text === '' || maxW <= 0) return;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.fillText(fitLine(text, font, maxW, measure), x, cy);
  ctx.textAlign = 'left';
}

export function paintA2ui(ctx: Ctx, layout: LayoutResult, opts: PaintOptions): void {
  const theme = opts.theme ?? canvasThemeFor(opts.deviceClass);
  const col = theme.colors;
  const C = theme.control;
  const ctlH = controlHeight(theme, opts.deviceClass);
  const body = textStyle(theme, 'body');
  const measure = opts.measure;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (opts.clear !== false && opts.clearRect) {
    const r = opts.clearRect;
    ctx.setTransform(opts.dpr, 0, 0, opts.dpr, 0, 0);
    ctx.clearRect(r.x, r.y, r.w, r.h);
  } else if (opts.clear !== false) {
    const cw = opts.canvasSize?.w ?? ctx.canvas?.width ?? 0;
    const ch = opts.canvasSize?.h ?? ctx.canvas?.height ?? 0;
    ctx.clearRect(0, 0, cw, ch);
  }
  ctx.setTransform(opts.dpr, 0, 0, opts.dpr, 0, 0);

  const parentType = (e: LayoutEntry) => (e.parentId ? layout.byId.get(e.parentId)?.node : undefined);

  for (const e of layout.order) {
    const n = e.node;
    const r = e.rect;
    ctx.save();
    if (e.clip) {
      ctx.beginPath();
      ctx.rect(e.clip.x, e.clip.y, e.clip.w, e.clip.h);
      ctx.clip();
    }
    if (e.overlay) {
      ctx.fillStyle = col.scrim;
      ctx.fillRect(e.overlay.scrim.x, e.overlay.scrim.y, e.overlay.scrim.w, e.overlay.scrim.h);
      ctx.restore();
      continue;
    }
    switch (n.type) {
      case 'Card':
      case 'Panel': {
        const sheet = e.parentId ? layout.byId.get(e.parentId)?.overlay?.sheet : false;
        const rad = theme.cardRadius;
        roundRectPath(ctx, r, sheet ? [rad, rad, 0, 0] : rad);
        ctx.fillStyle = n.type === 'Panel' ? col.surface : col.surfaceRaised;
        ctx.fill();
        ctx.strokeStyle = col.border;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (e.title) drawBlock(ctx, e.title, r.x + theme.padding, r.y + theme.padding, col.text, col.textMuted);
        break;
      }
      case 'Text': {
        const p = parentType(e);
        const onPrimary = p?.type === 'Button' && p.props.variant === 'primary';
        if (e.text) drawBlock(ctx, e.text, r.x, r.y, onPrimary ? col.accentText : col.text, col.textMuted);
        break;
      }
      case 'Button': {
        const variant = str(n.props.variant);
        if (variant !== 'borderless') {
          roundRectPath(ctx, r, C.radius);
          ctx.fillStyle = variant === 'primary' ? col.accent : col.surfaceRaised;
          ctx.fill();
          if (variant !== 'primary') {
            ctx.strokeStyle = col.border;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
        if (n.children.length === 0) {
          ctx.fillStyle = variant === 'primary' ? col.accentText : variant === 'borderless' ? col.accent : col.text;
          label(ctx, buttonLabel(n), body.font, r.x + r.w / 2, r.y + r.h / 2, r.w - 2 * C.padX, measure, 'center');
        }
        break;
      }
      case 'CheckBox': {
        const s = C.checkSize;
        const box: Rect = { x: r.x, y: r.y + (r.h - s) / 2, w: s, h: s };
        roundRectPath(ctx, box, 4);
        const checked = !!n.props.value;
        ctx.fillStyle = checked ? col.accent : col.surface;
        ctx.fill();
        ctx.strokeStyle = checked ? col.accent : col.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (checked) {
          ctx.beginPath();
          ctx.moveTo(box.x + s * 0.22, box.y + s * 0.52);
          ctx.lineTo(box.x + s * 0.42, box.y + s * 0.72);
          ctx.lineTo(box.x + s * 0.78, box.y + s * 0.3);
          ctx.strokeStyle = col.accentText;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = col.text;
        const lx = r.x + s + C.inlineGap;
        label(ctx, str(n.props.label), body.font, lx, r.y + r.h / 2, r.x + r.w - lx, measure);
        break;
      }
      case 'Slider': {
        const l = str(n.props.label);
        const { min, max } = sliderRange(e);
        const v = Math.min(max, Math.max(min, num(n.props.value, min)));
        if (l !== '') {
          ctx.fillStyle = col.text;
          const vt = str(Math.round(v * 100) / 100);
          const vw = measure(vt, body.font);
          label(ctx, l, body.font, r.x, r.y + body.lineHeight / 2, r.w - vw - theme.gap, measure);
          ctx.fillStyle = col.textMuted;
          label(ctx, vt, body.font, r.x + r.w, r.y + body.lineHeight / 2, r.w, measure, 'right');
        }
        const track = layout.parts.get(`${e.id}#track`);
        if (track) {
          const t = max > min ? (v - min) / (max - min) : 0;
          roundRectPath(ctx, track, track.h / 2);
          ctx.fillStyle = col.track;
          ctx.fill();
          roundRectPath(ctx, { ...track, w: track.w * t }, track.h / 2);
          ctx.fillStyle = col.accent;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(track.x + track.w * t, track.y + track.h / 2, C.thumbRadius, 0, Math.PI * 2);
          ctx.fillStyle = col.text;
          ctx.fill();
        }
        break;
      }
      case 'ChoicePicker': {
        const l = str(n.props.label);
        if (l !== '') {
          ctx.fillStyle = col.text;
          label(ctx, l, body.font, r.x, r.y + body.lineHeight / 2, r.w, measure);
        }
        const sel = choiceSelected(n);
        choiceOptions(n).forEach((o, i) => {
          const cr = layout.parts.get(`${e.id}#${i}`);
          if (!cr) return;
          const on = sel.includes(o.value);
          roundRectPath(ctx, cr, ctlH / 2);
          ctx.fillStyle = on ? col.accent : col.surfaceRaised;
          ctx.fill();
          if (!on) {
            ctx.strokeStyle = col.border;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          ctx.fillStyle = on ? col.accentText : col.text;
          label(ctx, o.label, body.font, cr.x + cr.w / 2, cr.y + cr.h / 2, cr.w - 2 * C.chipPadX, measure, 'center');
        });
        break;
      }
      case 'StatBar': {
        const vt = statValueText(n);
        const vw = measure(vt, body.font);
        ctx.fillStyle = col.text;
        label(ctx, str(n.props.label), body.font, r.x, r.y + body.lineHeight / 2, r.w - vw - theme.gap, measure);
        ctx.fillStyle = col.textMuted;
        label(ctx, vt, body.font, r.x + r.w, r.y + body.lineHeight / 2, r.w, measure, 'right');
        const bar: Rect = { x: r.x, y: r.y + body.lineHeight + C.labelGap, w: r.w, h: C.statBarHeight };
        const max = num(n.props.max, 0);
        const t = max > 0 ? Math.min(1, Math.max(0, num(n.props.value, 0) / max)) : 0;
        roundRectPath(ctx, bar, bar.h / 2);
        ctx.fillStyle = col.track;
        ctx.fill();
        roundRectPath(ctx, { ...bar, w: bar.w * t }, bar.h / 2);
        ctx.fillStyle = col.accent;
        ctx.fill();
        break;
      }
      case 'Badge': {
        const cap = textStyle(theme, 'caption', true);
        roundRectPath(ctx, r, r.h / 2);
        ctx.fillStyle = col.border;
        ctx.fill();
        ctx.fillStyle = col.text;
        label(ctx, str(n.props.text ?? n.props.label), cap.font, r.x + r.w / 2, r.y + r.h / 2, r.w, measure, 'center');
        break;
      }
      case 'Divider':
        ctx.fillStyle = col.border;
        ctx.fillRect(r.x, r.y, Math.max(r.w, 1), Math.max(r.h, 1));
        break;
      case 'GameView':
        if (n.props.outline === true) {
          ctx.strokeStyle = col.gameViewOutline;
          ctx.lineWidth = 1;
          ctx.setLineDash?.([6, 4]);
          ctx.strokeRect(r.x + 0.5, r.y + 0.5, Math.max(0, r.w - 1), Math.max(0, r.h - 1));
          ctx.setLineDash?.([]);
        }
        break;
      default:
        break;
    }
    ctx.restore();
  }

  if (opts.ringVisible && opts.focusedId) {
    const e = layout.byId.get(opts.focusedId);
    if (e) {
      const pad = 3;
      const fr: Rect = { x: e.rect.x - pad, y: e.rect.y - pad, w: e.rect.w + 2 * pad, h: e.rect.h + 2 * pad };
      ctx.save();
      roundRectPath(ctx, fr, C.radius + pad);
      ctx.strokeStyle = col.focus;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }
}
