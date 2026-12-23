// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// A short, stacked message banner (new best, dusk, "tap again"). Generalized from:
//   - rfd62794/elderichor games/ready-hands day / dusk / night / dawn banners (view.js + style.css, @595e3ca)
//   - Studio Planet of Greed AlertQueue.tsx is a useful *idea* but too branded to copy
//   - orblingConquest-master ships a shadcn toast — do not vendor that
// Written new under MIT, same author. See docs/design/studio-component-harvest.md (H7).

export type ToastTone = 'info' | 'warn' | 'good' | 'night';

export interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
  /** Epoch ms when this toast should dismiss; 0 means it stays until dismissed. */
  until: number;
}

export const TOAST_DEFAULT_MS = 2400;

export function createToasts(opts: { now?: () => number; defaultMs?: number } = {}) {
  const now = opts.now ?? (() => Date.now());
  const defaultMs = opts.defaultMs ?? TOAST_DEFAULT_MS;
  let seq = 0;
  let items: ToastItem[] = [];
  const listeners = new Set<(items: ToastItem[]) => void>();
  const emit = () => {
    for (const fn of listeners) fn(items);
  };
  return {
    items: () => items,
    subscribe(fn: (items: ToastItem[]) => void) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    /**
     * Push a message. `timeoutMs` 0 keeps it until dismiss. Returns the id.
     * Caps the stack at 3 so a burst cannot cover the playfield on a phone.
     */
    push(text: string, tone: ToastTone = 'info', timeoutMs?: number): number {
      const ms = timeoutMs === undefined ? defaultMs : timeoutMs;
      const id = ++seq;
      const until = ms > 0 ? now() + ms : 0;
      items = [...items, { id, text: String(text ?? ''), tone, until }].slice(-3);
      emit();
      return id;
    },
    dismiss(id: number) {
      const next = items.filter((t) => t.id !== id);
      if (next.length !== items.length) {
        items = next;
        emit();
      }
    },
    /** Drop toasts whose window has elapsed. Call from the game loop or a timer. */
    watch(t?: number) {
      const at = t ?? now();
      const next = items.filter((item) => item.until === 0 || item.until > at);
      if (next.length !== items.length) {
        items = next;
        emit();
      }
    },
    clear() {
      if (items.length) {
        items = [];
        emit();
      }
    },
  };
}

/** Token CSS for a host to inject once. Sits below the arcade pill / safe area, 44px min height, narrow-screen friendly. */
export const TOAST_STYLE = `
.hud-toast-host{position:fixed;top:max(12px,env(safe-area-inset-top,0px),var(--mk-top-reserve,0px));left:50%;transform:translateX(-50%);z-index:8;width:min(440px,calc(100% - 24px));display:flex;flex-direction:column;gap:8px;pointer-events:none;}
.hud-toast{pointer-events:auto;min-height:44px;padding:10px 14px;border-radius:var(--radius-md,8px);background:var(--surface,#1a1d27);color:var(--text,#e8eaf0);border:1px solid var(--border,#2e3350);font:600 var(--font-size-sm,0.8rem)/1.3 var(--font,system-ui,sans-serif);box-shadow:0 6px 24px rgba(0,0,0,.35);}
.hud-toast[data-tone="good"]{background:var(--accent-bg,rgba(52,211,153,.12));border-color:var(--accent,#34d399);color:var(--green,#34d399);}
.hud-toast[data-tone="warn"]{border-color:var(--amber,#f59e0b);color:var(--amber,#f59e0b);}
.hud-toast[data-tone="night"]{background:#0c1524;border-color:#2a3a7a;color:#c9d4f0;}
@media (max-width:599px){.hud-toast{font-size:var(--font-size-md,0.95rem);}}
`;
