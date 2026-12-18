// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Mobile kit: the stylesheet, injected once by injectMobileStyles(). Ported from the author's own engine-kit
// move-pad.css (MIT, same author; see docs/MOBILE_KIT_PROVENANCE.md). Everything sits inside the safe area and
// above the browser's own bars (--mk-vv-gap). A game lifts the bottom controls over its own bottom bar with
// --mk-lift and moves them with --mk-pad-left / --mk-actions-right. Controls are at least 56 px (44 px minimum).

export const MOBILE_CSS = `
:root{--mk-size:64px;--mk-btn:56px;--mk-lift:0px;--mk-top-reserve:0px}
html.mk-tablet{--mk-size:76px;--mk-btn:64px}
.mk-pad,.mk-actions{position:fixed;z-index:35;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.mk-pad{left:calc(max(14px,env(safe-area-inset-left)) + var(--mk-pad-left,0px));bottom:calc(max(14px,env(safe-area-inset-bottom)) + var(--mk-vv-gap,0px) + var(--mk-lift,0px));
  width:calc(var(--mk-size)*2);height:calc(var(--mk-size)*2);border-radius:50%;
  background:radial-gradient(circle,rgba(15,23,42,.35) 0 55%,rgba(15,23,42,.55) 56%);border:2px solid rgba(148,163,184,.55);box-shadow:0 2px 10px rgba(0,0,0,.45)}
.mk-pad.held{border-color:rgba(56,189,248,.9)}
.mk-pad-knob{position:absolute;left:50%;top:50%;width:calc(var(--mk-size)*.8);height:calc(var(--mk-size)*.8);margin:calc(var(--mk-size)*-.4) 0 0 calc(var(--mk-size)*-.4);
  border-radius:50%;background:rgba(56,189,248,.55);border:2px solid rgba(224,242,254,.8);pointer-events:none;transition:transform 40ms linear}
.mk-pad-word{position:absolute;left:0;right:0;bottom:-18px;text-align:center;font:700 10px/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:rgba(203,213,225,.85);pointer-events:none;text-shadow:0 1px 2px #000}
.mk-actions{right:calc(max(14px,env(safe-area-inset-right)) + var(--mk-actions-right,0px));bottom:calc(max(14px,env(safe-area-inset-bottom)) + var(--mk-vv-gap,0px) + var(--mk-lift,0px));
  display:flex;flex-direction:column-reverse;align-items:flex-end;gap:10px;pointer-events:none}
.mk-action{pointer-events:auto;min-width:var(--mk-btn);height:var(--mk-btn);padding:0 12px;border-radius:calc(var(--mk-btn)/2);border:2px solid rgba(148,163,184,.6);
  background:rgba(15,23,42,.8);color:#e2e8f0;font:700 13px/1 system-ui,sans-serif;letter-spacing:.04em;touch-action:none;box-shadow:0 2px 10px rgba(0,0,0,.45)}
.mk-action:active{background:rgba(56,189,248,.45);border-color:#e0f2fe}
.mk-action:first-child{min-width:calc(var(--mk-btn)*1.25);height:calc(var(--mk-btn)*1.25);border-radius:50%;border-color:rgba(56,189,248,.85)}
html.mk-touch body{overscroll-behavior:none}
/* Below game modals (Systemic Extract's help z-40, result/inspector z-50; Slither Rogue's overlays z-50). A game can also
   hide the controls while a modal is open by putting .mk-modal-open on <html>. */
html.mk-modal-open .mk-pad,html.mk-modal-open .mk-actions,html.mk-modal-open .mk-action{visibility:hidden;pointer-events:none}
/* Responsive HUD scale: --mk-hud-scale is 0.9..1.3 on phone/tablet-size screens and 1 on desktop. A game HUD opts in with .mk-hud. */
.mk-hud{font-size:calc(14px*var(--mk-hud-scale,1))}
.mk-hud-chip{min-height:calc(32px*var(--mk-hud-scale,1));padding:0 calc(10px*var(--mk-hud-scale,1))}
@media (max-height:480px) and (orientation:landscape){:root{--mk-size:52px;--mk-btn:48px}}
/* Arcade return pill: inside the safe area, compact on phones, never over a title (games pad with --mk-top-reserve). */
#rfd-arcade-return{top:max(6px,env(safe-area-inset-top))!important;left:max(6px,env(safe-area-inset-left))!important;
  min-height:32px!important;display:inline-flex!important;align-items:center!important;box-sizing:border-box!important;opacity:.92}
html.mk-phone #rfd-arcade-return{width:36px!important;padding:0!important;justify-content:center!important;font-size:0!important}
html.mk-phone #rfd-arcade-return::before{content:'\\2190';font:700 17px/1 system-ui,sans-serif}
html.mk-own-back #rfd-arcade-return{display:none!important}
html.mk-has-return{--mk-top-reserve:calc(max(6px,env(safe-area-inset-top)) + 38px)}
`;

export function injectMobileStyles(doc: Document = document): HTMLStyleElement {
  const have = doc.getElementById('mk-styles') as HTMLStyleElement | null;
  if (have) return have;
  const s = doc.createElement('style');
  s.id = 'mk-styles';
  s.textContent = MOBILE_CSS;
  doc.head.appendChild(s);
  return s;
}
