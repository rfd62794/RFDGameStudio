// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// HUD Manager: one pointer-transparent root with named zones on one z-index ladder (from ElderIchor
// content/ui/layers.json). Zones are placed with safe-area insets, the arcade pill reserve (--mk-top-reserve) and the
// browser-bar gap (--mk-vv-gap), so anything mounted in a zone stays visible on phone, tablet and desktop.

export const LADDER = { world: 0, hud: 10, popovers: 20, toasts: 30, nav: 36, sheets: 40, modals: 50, debug: 90 } as const;
export type HudZone = 'top-bar' | 'top-left' | 'top-right' | 'banner' | 'center' | 'bottom-left' | 'bottom-center' | 'bottom-right' | 'toast';
export const HUD_ZONES: HudZone[] = ['top-bar', 'top-left', 'top-right', 'banner', 'center', 'bottom-left', 'bottom-center', 'bottom-right', 'toast'];
export const HUD_ROOT_ID = 'studio-hud';
export const HUD_STYLE_ID = 'studio-hud-css';
export const COACH_PREFIX = 'studio-coach:';

const T = 'calc(env(safe-area-inset-top,0px) + var(--mk-top-reserve,0px) + 8px)';
const B = 'calc(env(safe-area-inset-bottom,0px) + var(--mk-vv-gap,0px) + 8px)';
const L = 'calc(env(safe-area-inset-left,0px) + 8px)';
const R = 'calc(env(safe-area-inset-right,0px) + 8px)';

export const HUD_CSS = `
#${HUD_ROOT_ID}{pointer-events:none;font:500 14px/1.3 system-ui,sans-serif}
#${HUD_ROOT_ID} [data-zone]{position:fixed;z-index:${LADDER.hud};display:flex;gap:8px;pointer-events:none;max-width:calc(100% - 16px)}
#${HUD_ROOT_ID} [data-zone]>*{pointer-events:auto}
#${HUD_ROOT_ID} [data-zone=top-bar]{top:${T};left:${L};right:${R};justify-content:space-between;align-items:center}
#${HUD_ROOT_ID} [data-zone=top-left]{top:${T};left:${L};flex-direction:column;align-items:flex-start}
#${HUD_ROOT_ID} [data-zone=top-right]{top:${T};right:${R};flex-direction:column;align-items:flex-end}
#${HUD_ROOT_ID} [data-zone=banner]{top:calc(${T} + 44px);left:50%;transform:translateX(-50%);flex-direction:column;align-items:center}
#${HUD_ROOT_ID} [data-zone=center]{inset:0;margin:auto;align-items:center;justify-content:center;z-index:${LADDER.modals}}
#${HUD_ROOT_ID} [data-zone=center]:empty{display:none}
#${HUD_ROOT_ID} [data-zone=bottom-left]{bottom:${B};left:${L};align-items:flex-end}
#${HUD_ROOT_ID} [data-zone=bottom-center]{bottom:${B};left:50%;transform:translateX(-50%);align-items:flex-end}
#${HUD_ROOT_ID} [data-zone=bottom-right]{bottom:${B};right:${R};align-items:flex-end}
html.mk-touch #${HUD_ROOT_ID} [data-zone^=bottom]{bottom:calc(${B} + var(--mk-lift,0px))}
#${HUD_ROOT_ID} [data-zone=toast]{bottom:calc(${B} + 72px);left:50%;transform:translateX(-50%);flex-direction:column;align-items:center;z-index:${LADDER.toasts}}
html.mk-touch #${HUD_ROOT_ID} [data-zone=toast]{bottom:calc(${B} + 72px + var(--mk-lift,0px))}
.su-chip{background:rgba(10,14,22,.82);color:#e8eef7;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:6px 12px;backdrop-filter:blur(6px)}
.su-btn{min-width:44px;min-height:44px;border-radius:12px;background:rgba(10,14,22,.82);color:#e8eef7;border:1px solid rgba(255,255,255,.18);font:600 14px system-ui,sans-serif;cursor:pointer}
.su-toast{transition:opacity .25s}
.su-coach{max-width:min(92vw,420px);text-align:center;cursor:pointer}
`;

export interface HudHandle {
  root: HTMLElement;
  zone: (z: HudZone) => HTMLElement;
  mount: (z: HudZone, el: HTMLElement, opts?: { order?: number }) => () => void;
  toast: (text: string, ms?: number) => HTMLElement;
  banner: (text: string | null) => void;
  coach: (id: string, text: string) => HTMLElement | null;
  modal: (el: HTMLElement) => () => void;
  soundToggle: (o: { muted: () => boolean; set: (m: boolean) => void; zone?: HudZone }) => HTMLButtonElement;
  clear: () => void;
  destroy: () => void;
}

export function injectHudStyles(doc: Document): void {
  if (doc.getElementById(HUD_STYLE_ID)) return;
  const s = doc.createElement('style');
  s.id = HUD_STYLE_ID;
  s.textContent = HUD_CSS;
  doc.head.appendChild(s);
}

/** Create (or adopt) the HUD root. A second call returns a handle onto the same root, so enrolment is idempotent. */
export function createHud(o: { doc?: Document; storage?: Pick<Storage, 'getItem' | 'setItem'> | null } = {}): HudHandle {
  const doc = o.doc ?? document;
  const store = o.storage === undefined ? safeStorage(doc) : o.storage;
  injectHudStyles(doc);
  let root = doc.getElementById(HUD_ROOT_ID);
  const owned = !root;
  if (!root) {
    root = doc.createElement('div');
    root.id = HUD_ROOT_ID;
    for (const z of HUD_ZONES) { const d = doc.createElement('div'); d.dataset.zone = z; root.appendChild(d); }
    doc.body.appendChild(root);
  }
  const r = root;
  const zone = (z: HudZone) => r.querySelector(`[data-zone="${z}"]`) as HTMLElement;
  const mount = (z: HudZone, el: HTMLElement, opts: { order?: number } = {}) => {
    if (opts.order != null) el.style.order = String(opts.order);
    zone(z).appendChild(el);
    return () => el.remove();
  };
  const chip = (text: string, cls: string) => { const d = doc.createElement('div'); d.className = `su-chip ${cls}`; d.textContent = text; return d; };
  let bannerEl: HTMLElement | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const schedule = (fn: () => void, delay: number) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, delay);
    timers.add(id);
    return id;
  };
  const clearTimers = () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  };
  return {
    root: r,
    zone,
    mount,
    toast(text, ms = 2200) {
      const t = chip(text, 'su-toast');
      t.setAttribute('role', 'status');
      zone('toast').appendChild(t);
      schedule(() => {
        if (!t.isConnected) return;
        t.style.opacity = '0';
        schedule(() => t.remove(), 300);
      }, ms);
      return t;
    },
    banner(text) {
      bannerEl?.remove(); bannerEl = null;
      if (text) { bannerEl = chip(text, 'su-banner'); zone('banner').appendChild(bannerEl); }
    },
    coach(id, text) {
      const key = COACH_PREFIX + id;
      try { if (store?.getItem(key)) return null; } catch { /* storage blocked */ }
      const c = chip(text, 'su-coach');
      c.setAttribute('role', 'note');
      c.title = 'Tap to dismiss';
      c.addEventListener('click', () => { c.remove(); try { store?.setItem(key, '1'); } catch { /* storage blocked */ } });
      zone('banner').appendChild(c);
      return c;
    },
    modal(el) { zone('center').appendChild(el); return () => el.remove(); },
    soundToggle({ muted, set, zone: z = 'top-right' }) {
      const b = doc.createElement('button');
      b.type = 'button'; b.className = 'su-btn su-sound';
      const paint = () => { const m = muted(); b.textContent = m ? '🔇' : '🔊'; b.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); b.setAttribute('aria-pressed', String(!m)); };
      b.addEventListener('click', () => { set(!muted()); paint(); });
      paint();
      zone(z).appendChild(b);
      return b;
    },
    clear() { clearTimers(); for (const z of HUD_ZONES) zone(z).replaceChildren(); bannerEl = null; },
    destroy() { clearTimers(); if (owned) r.remove(); },
  };
}

function safeStorage(doc: Document): Pick<Storage, 'getItem' | 'setItem'> | null {
  try { return doc.defaultView?.localStorage ?? null; } catch { return null; }
}
