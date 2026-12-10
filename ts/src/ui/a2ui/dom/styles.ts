/**
 * Stylesheet for the A2UI DOM renderer. Every colour, space and size is a `--a2ui-*` variable
 * from tokens.ts, set on the renderer's root element per device class.
 */
export const A2UI_DOM_CSS = `
.a2ui-root{font-family:var(--a2ui-font-family);font-size:var(--a2ui-font-size-body);line-height:var(--a2ui-line-height-body);color:var(--a2ui-color-text)}
.a2ui-root *,.a2ui-root *::before,.a2ui-root *::after{box-sizing:border-box}
.a2ui-root :focus-visible{outline:var(--a2ui-focus-ring-width) solid var(--a2ui-color-focus);outline-offset:var(--a2ui-focus-ring-width)}
.a2ui-text{display:block}
.a2ui-text[data-variant=caption]{font-size:var(--a2ui-font-size-caption);color:var(--a2ui-color-text-muted)}
.a2ui-text[role=heading]{font-family:var(--a2ui-font-display);font-weight:700;font-size:var(--a2ui-font-size-title);line-height:var(--a2ui-line-height-tight)}
.a2ui-text[aria-level="1"]{font-size:var(--a2ui-font-size-heading)}
.a2ui-row,.a2ui-column{display:flex;gap:var(--a2ui-space-sm);min-width:0}
.a2ui-row{flex-direction:row}
.a2ui-column{flex-direction:column}
.a2ui-mk-phone .a2ui-row[data-wrap-phone]{flex-direction:column}
[data-justify=start]{justify-content:flex-start}
[data-justify=center]{justify-content:center}
[data-justify=end]{justify-content:flex-end}
[data-justify=spaceBetween]{justify-content:space-between}
[data-justify=spaceAround]{justify-content:space-around}
[data-justify=spaceEvenly]{justify-content:space-evenly}
[data-justify=stretch]>*{flex:1 1 0}
[data-align=start]{align-items:flex-start}
[data-align=center]{align-items:center}
[data-align=end]{align-items:flex-end}
[data-align=stretch]{align-items:stretch}
.a2ui-card{background:var(--a2ui-color-surface-raised);border:1px solid var(--a2ui-color-border);border-radius:var(--a2ui-radius-md);padding:var(--a2ui-space-md)}
.a2ui-panel{display:flex;flex-direction:column;gap:var(--a2ui-space-sm);background:var(--a2ui-color-surface);border:1px solid var(--a2ui-color-border);border-radius:var(--a2ui-radius-lg);padding:var(--a2ui-space-md)}
.a2ui-panel[data-padding=sm]{padding:var(--a2ui-space-sm)}
.a2ui-panel[data-padding=lg]{padding:var(--a2ui-space-lg)}
.a2ui-panel-title{margin:0;font-family:var(--a2ui-font-display);font-size:var(--a2ui-font-size-title);line-height:var(--a2ui-line-height-tight)}
.a2ui-panel-title:empty{display:none}
.a2ui-divider{border:0;margin:0;width:100%;height:1px;background:var(--a2ui-color-border)}
.a2ui-divider[data-axis=vertical]{width:1px;height:auto;align-self:stretch}
.a2ui-button{display:inline-flex;align-items:center;justify-content:center;gap:var(--a2ui-space-xs);min-height:var(--a2ui-touch-target);min-width:var(--a2ui-touch-target);padding:0 var(--a2ui-space-md);border:1px solid var(--a2ui-color-border);border-radius:var(--a2ui-radius-md);background:var(--a2ui-color-surface-raised);color:var(--a2ui-color-text);font:inherit;cursor:pointer}
.a2ui-button[data-variant=primary]{background:var(--a2ui-color-accent);border-color:transparent;color:var(--a2ui-color-on-accent);font-weight:600}
.a2ui-button[data-variant=borderless]{background:none;border-color:transparent;color:var(--a2ui-color-accent);padding:0 var(--a2ui-space-xs)}
.a2ui-checkbox{display:flex;align-items:center;gap:var(--a2ui-space-sm);min-height:var(--a2ui-touch-target);cursor:pointer}
.a2ui-checkbox input{width:var(--a2ui-control-box);height:var(--a2ui-control-box);margin:0;accent-color:var(--a2ui-color-accent)}
.a2ui-slider{display:flex;flex-direction:column;gap:var(--a2ui-space-xs)}
.a2ui-slider-head{display:flex;justify-content:space-between;gap:var(--a2ui-space-sm)}
.a2ui-slider-value{color:var(--a2ui-color-text-muted)}
.a2ui-slider input{width:100%;min-height:var(--a2ui-touch-target);margin:0;accent-color:var(--a2ui-color-accent)}
.a2ui-choice{display:flex;flex-direction:column;gap:var(--a2ui-space-xs);min-width:0}
.a2ui-choice-options{display:flex;flex-wrap:wrap;gap:var(--a2ui-space-sm)}
.a2ui-choice-option{position:relative;display:inline-flex;align-items:center;gap:var(--a2ui-space-xs);min-height:var(--a2ui-touch-target);cursor:pointer}
.a2ui-choice-option input{margin:0;accent-color:var(--a2ui-color-accent)}
.a2ui-choice[data-display=chips] .a2ui-choice-option{padding:0 var(--a2ui-space-md);border:1px solid var(--a2ui-color-border);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised)}
.a2ui-choice[data-display=chips] .a2ui-choice-option[data-checked]{background:var(--a2ui-color-accent);border-color:transparent;color:var(--a2ui-color-on-accent)}
.a2ui-choice[data-display=chips] .a2ui-choice-option input{position:absolute;opacity:0;pointer-events:none}
.a2ui-choice[data-display=chips] .a2ui-choice-option:focus-within{outline:var(--a2ui-focus-ring-width) solid var(--a2ui-color-focus);outline-offset:var(--a2ui-focus-ring-width)}
.a2ui-statbar{display:grid;grid-template-columns:1fr auto;gap:var(--a2ui-space-xs) var(--a2ui-space-sm)}
.a2ui-statbar-track{grid-column:1/-1;height:var(--a2ui-control-track);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised);overflow:hidden}
.a2ui-statbar-fill{height:100%;background:var(--a2ui-color-accent)}
.a2ui-statbar[data-tone=green] .a2ui-statbar-fill{background:var(--a2ui-color-green)}
.a2ui-statbar[data-tone=red] .a2ui-statbar-fill{background:var(--a2ui-color-red)}
.a2ui-statbar[data-tone=yellow] .a2ui-statbar-fill{background:var(--a2ui-color-yellow)}
.a2ui-statbar[data-tone=amber] .a2ui-statbar-fill{background:var(--a2ui-color-amber)}
.a2ui-badge{display:inline-flex;align-items:center;padding:0 var(--a2ui-space-sm);border:1px solid var(--a2ui-color-border);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised);color:var(--a2ui-color-text-muted);font-size:var(--a2ui-font-size-caption)}
.a2ui-badge[data-variant=accent]{background:var(--a2ui-color-accent);border-color:transparent;color:var(--a2ui-color-on-accent)}
.a2ui-badge[data-variant=green]{color:var(--a2ui-color-green)}
.a2ui-badge[data-variant=red]{color:var(--a2ui-color-red)}
.a2ui-badge[data-variant=yellow]{color:var(--a2ui-color-yellow)}
.a2ui-badge[data-variant=amber]{color:var(--a2ui-color-amber)}
.a2ui-gameview{position:relative;min-width:0;min-height:0}
.a2ui-unknown{color:var(--a2ui-color-text-muted);font-size:var(--a2ui-font-size-caption)}
.a2ui-modal-layer{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:var(--a2ui-space-md);background:var(--a2ui-color-backdrop)}
.a2ui-modal-layer[hidden]{display:none}
.a2ui-modal-layer[data-sheet]{align-items:flex-end;padding:0}
.a2ui-dialog{width:100%;max-width:var(--a2ui-modal-max-width);max-height:100%;overflow:auto}
.a2ui-sheet{width:100%;max-width:var(--a2ui-modal-max-width);max-height:85%;overflow:auto;padding-bottom:env(safe-area-inset-bottom)}
.a2ui-sheet>.a2ui-panel{border-radius:var(--a2ui-sheet-radius) var(--a2ui-sheet-radius) 0 0;border-bottom:0}
`;
