/**
 * Stylesheet for the A2UI DOM renderer. Every colour, space and size is a `--a2ui-*` variable
 * from tokens.ts, set on the renderer's root element per device class.
 *
 * Box model: the one documented at the top of canvas/layout.ts, so both renderers place every
 * component in the same rect (checked by the e2e test_a2ui_canvas_parity_layout):
 * - The root component fills the renderer's root box; Row/Column/Card/Panel children are
 *   `flex: 0 0 auto` (never shrink) and at most 100% of their parent; weight is `flex: w 1 0%`
 *   and the size hint `flex: 0 0 N%` (set inline by mount.ts).
 * - All text has line-height 1.25 and no margins; headings and Panel titles use the display font.
 * - Borders are drawn as inset box-shadows so they take no space (canvas strokes inside rects).
 * - One-line controls (Button, CheckBox, chip, slider row) are `--a2ui-control-height` tall.
 * - An open Modal's dialog has no padding of its own: its content (a Panel) is the visible box.
 * Every rule is scoped under `.a2ui-root`, so the sheet styles nothing outside a mounted renderer.
 */
export const A2UI_DOM_CSS = `
.a2ui-root{display:flex;flex-direction:column;width:100%;height:100%;font-family:var(--a2ui-font-family);font-size:var(--a2ui-font-size-body);font-weight:400;line-height:var(--a2ui-line-height-body);color:var(--a2ui-color-text)}
.a2ui-root>*{flex:1 1 auto;min-height:0;min-width:0}
.a2ui-root *,.a2ui-root *::before,.a2ui-root *::after{box-sizing:border-box}
.a2ui-root :focus-visible{outline:var(--a2ui-focus-ring-width) solid var(--a2ui-color-focus);outline-offset:var(--a2ui-focus-ring-width)}
.a2ui-root .a2ui-text{display:block;margin:0;white-space:normal;overflow-wrap:anywhere}
.a2ui-root .a2ui-text[data-variant=caption]{font-size:var(--a2ui-font-size-caption);color:var(--a2ui-color-text-muted)}
.a2ui-root .a2ui-text[role=heading]{font-family:var(--a2ui-font-display);font-weight:700;font-size:var(--a2ui-font-size-title);line-height:var(--a2ui-line-height-tight)}
.a2ui-root .a2ui-text[aria-level="1"]{font-size:var(--a2ui-font-size-heading)}
.a2ui-root .a2ui-row,.a2ui-root .a2ui-column,.a2ui-root .a2ui-card,.a2ui-root .a2ui-panel,.a2ui-root .a2ui-panel-body{display:flex;gap:var(--a2ui-space-sm);min-width:0}
.a2ui-root .a2ui-row{flex-direction:row}
.a2ui-root .a2ui-column,.a2ui-root .a2ui-card,.a2ui-root .a2ui-panel,.a2ui-root .a2ui-panel-body{flex-direction:column}
.a2ui-root .a2ui-row>*,.a2ui-root .a2ui-column>*,.a2ui-root .a2ui-card>*,.a2ui-root .a2ui-panel-body>*{flex:0 0 auto;max-width:100%;min-width:0}
.a2ui-root.a2ui-mk-phone .a2ui-row[data-wrap-phone]{flex-direction:column}
.a2ui-root [data-justify=start],.a2ui-root [data-justify=stretch]{justify-content:flex-start}
.a2ui-root [data-justify=center]{justify-content:center}
.a2ui-root [data-justify=end]{justify-content:flex-end}
.a2ui-root [data-justify=spaceBetween]{justify-content:space-between}
.a2ui-root [data-justify=spaceAround]{justify-content:space-around}
.a2ui-root [data-justify=spaceEvenly]{justify-content:space-evenly}
.a2ui-root [data-align=start]{align-items:flex-start}
.a2ui-root [data-align=center]{align-items:center}
.a2ui-root [data-align=end]{align-items:flex-end}
.a2ui-root [data-align=stretch]{align-items:stretch}
.a2ui-root .a2ui-card{background:var(--a2ui-color-surface-raised);box-shadow:inset 0 0 0 1px var(--a2ui-color-border);border-radius:var(--a2ui-radius-lg);padding:var(--a2ui-space-md)}
.a2ui-root .a2ui-panel{background:var(--a2ui-color-surface);box-shadow:inset 0 0 0 1px var(--a2ui-color-border);border-radius:var(--a2ui-radius-lg);padding:var(--a2ui-space-md)}
.a2ui-root .a2ui-panel>*{flex:0 0 auto}
.a2ui-root .a2ui-panel>.a2ui-panel-body{flex:1 1 auto;min-height:0}
.a2ui-root .a2ui-panel-body:empty{display:none}
.a2ui-root .a2ui-panel[data-padding=sm]{padding:var(--a2ui-space-sm)}
.a2ui-root .a2ui-panel[data-padding=lg]{padding:var(--a2ui-space-lg)}
.a2ui-root .a2ui-panel-title{margin:0;font-family:var(--a2ui-font-display);font-weight:700;font-size:var(--a2ui-font-size-title);line-height:var(--a2ui-line-height-tight);overflow-wrap:anywhere}
.a2ui-root .a2ui-panel-title:empty{display:none}
.a2ui-root .a2ui-divider{border:0;margin:0;width:100%;height:1px;background:var(--a2ui-color-border)}
.a2ui-root .a2ui-divider[data-axis=vertical]{width:1px;height:auto;align-self:stretch}
.a2ui-root .a2ui-button{display:inline-flex;align-items:center;justify-content:center;gap:var(--a2ui-space-xs);min-height:var(--a2ui-control-height);min-width:var(--a2ui-touch-target);margin:0;padding:var(--a2ui-control-pad-y) var(--a2ui-space-md);border:0;box-shadow:inset 0 0 0 1px var(--a2ui-color-border);border-radius:var(--a2ui-radius-md);background:var(--a2ui-color-surface-raised);color:var(--a2ui-color-text);font:inherit;cursor:pointer}
.a2ui-root .a2ui-button>*{flex:0 1 auto;min-width:0}
.a2ui-root .a2ui-button[data-variant=primary]{background:var(--a2ui-color-accent);box-shadow:none;color:var(--a2ui-color-on-accent)}
.a2ui-root .a2ui-button[data-variant=borderless]{background:none;box-shadow:none;color:var(--a2ui-color-accent)}
.a2ui-root .a2ui-checkbox{display:flex;align-items:center;gap:var(--a2ui-space-sm);height:var(--a2ui-control-height);cursor:pointer}
.a2ui-root .a2ui-checkbox input{flex:0 0 auto;width:var(--a2ui-control-box);height:var(--a2ui-control-box);margin:0;accent-color:var(--a2ui-color-accent)}
.a2ui-root .a2ui-checkbox-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a2ui-root .a2ui-slider{display:flex;flex-direction:column;gap:var(--a2ui-space-xs);min-width:min(100%,var(--a2ui-control-min-track))}
.a2ui-root .a2ui-slider-head{display:flex;justify-content:space-between;gap:var(--a2ui-space-sm);white-space:nowrap}
.a2ui-root .a2ui-slider-head[hidden]{display:none}
.a2ui-root .a2ui-slider-value{color:var(--a2ui-color-text-muted)}
.a2ui-root .a2ui-slider input{-webkit-appearance:none;appearance:none;display:block;width:100%;height:var(--a2ui-control-height);margin:0;padding:0;background:transparent;cursor:pointer}
.a2ui-root .a2ui-slider input::-webkit-slider-runnable-track{height:var(--a2ui-control-track);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised)}
.a2ui-root .a2ui-slider input::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:var(--a2ui-control-thumb);height:var(--a2ui-control-thumb);margin-top:calc((var(--a2ui-control-track) - var(--a2ui-control-thumb)) / 2);border:0;border-radius:50%;background:var(--a2ui-color-text)}
.a2ui-root .a2ui-slider input::-moz-range-track{height:var(--a2ui-control-track);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised)}
.a2ui-root .a2ui-slider input::-moz-range-progress{height:var(--a2ui-control-track);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-accent)}
.a2ui-root .a2ui-slider input::-moz-range-thumb{width:var(--a2ui-control-thumb);height:var(--a2ui-control-thumb);border:0;border-radius:50%;background:var(--a2ui-color-text)}
.a2ui-root .a2ui-choice{display:flex;flex-direction:column;gap:var(--a2ui-space-xs);min-width:0}
.a2ui-root .a2ui-choice-label:empty{display:none}
.a2ui-root .a2ui-choice-options{display:flex;flex-wrap:wrap;gap:var(--a2ui-space-sm)}
.a2ui-root .a2ui-choice-option{position:relative;display:inline-flex;align-items:center;gap:var(--a2ui-space-xs);flex:0 0 auto;height:var(--a2ui-control-height);white-space:nowrap;cursor:pointer}
.a2ui-root .a2ui-choice-option input{margin:0;accent-color:var(--a2ui-color-accent)}
.a2ui-root .a2ui-choice[data-display=chips] .a2ui-choice-option{justify-content:center;padding:0 var(--a2ui-control-chip-pad-x);box-shadow:inset 0 0 0 1px var(--a2ui-color-border);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised)}
.a2ui-root .a2ui-choice[data-display=chips] .a2ui-choice-option[data-checked]{background:var(--a2ui-color-accent);box-shadow:none;color:var(--a2ui-color-on-accent)}
.a2ui-root .a2ui-choice[data-display=chips] .a2ui-choice-option input{position:absolute;opacity:0;pointer-events:none}
.a2ui-root .a2ui-choice[data-display=chips] .a2ui-choice-option:focus-within{outline:var(--a2ui-focus-ring-width) solid var(--a2ui-color-focus);outline-offset:var(--a2ui-focus-ring-width)}
.a2ui-root .a2ui-statbar{display:grid;grid-template-columns:1fr auto;gap:var(--a2ui-space-xs) var(--a2ui-space-sm);min-width:min(100%,var(--a2ui-control-stat-bar-min))}
.a2ui-root .a2ui-statbar-track{grid-column:1/-1;height:var(--a2ui-control-track);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised);overflow:hidden}
.a2ui-root .a2ui-statbar-fill{height:100%;background:var(--a2ui-color-accent)}
.a2ui-root .a2ui-statbar[data-tone=green] .a2ui-statbar-fill{background:var(--a2ui-color-green)}
.a2ui-root .a2ui-statbar[data-tone=red] .a2ui-statbar-fill{background:var(--a2ui-color-red)}
.a2ui-root .a2ui-statbar[data-tone=yellow] .a2ui-statbar-fill{background:var(--a2ui-color-yellow)}
.a2ui-root .a2ui-statbar[data-tone=amber] .a2ui-statbar-fill{background:var(--a2ui-color-amber)}
.a2ui-root .a2ui-badge{display:inline-flex;align-items:center;padding:2px var(--a2ui-space-sm);box-shadow:inset 0 0 0 1px var(--a2ui-color-border);border-radius:var(--a2ui-radius-full);background:var(--a2ui-color-surface-raised);color:var(--a2ui-color-text-muted);font-size:var(--a2ui-font-size-caption);font-weight:700;white-space:nowrap}
.a2ui-root .a2ui-badge[data-variant=accent]{background:var(--a2ui-color-accent);box-shadow:none;color:var(--a2ui-color-on-accent)}
.a2ui-root .a2ui-badge[data-variant=green]{color:var(--a2ui-color-green)}
.a2ui-root .a2ui-badge[data-variant=red]{color:var(--a2ui-color-red)}
.a2ui-root .a2ui-badge[data-variant=yellow]{color:var(--a2ui-color-yellow)}
.a2ui-root .a2ui-badge[data-variant=amber]{color:var(--a2ui-color-amber)}
.a2ui-root .a2ui-gameview{position:relative;min-width:0;min-height:0}
.a2ui-root .a2ui-unknown{color:var(--a2ui-color-text-muted);font-size:var(--a2ui-font-size-caption)}
.a2ui-root .a2ui-modal{display:flex;flex-direction:column;align-items:flex-start}
.a2ui-root .a2ui-modal-trigger{display:flex;align-items:flex-start;max-width:100%}
.a2ui-root .a2ui-modal-trigger>*{flex:0 0 auto;max-width:100%}
.a2ui-root .a2ui-modal-layer{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:var(--a2ui-modal-margin);background:var(--a2ui-color-backdrop)}
.a2ui-root .a2ui-modal-layer[hidden]{display:none}
.a2ui-root .a2ui-modal-layer[data-sheet]{align-items:flex-end;padding:0}
.a2ui-root .a2ui-dialog{width:100%;max-width:var(--a2ui-modal-max-width);max-height:100%;overflow:auto}
.a2ui-root .a2ui-sheet{width:100%;max-width:var(--a2ui-modal-max-width);max-height:var(--a2ui-sheet-max-height);overflow:auto;padding-bottom:env(safe-area-inset-bottom)}
.a2ui-root .a2ui-sheet>.a2ui-panel,.a2ui-root .a2ui-sheet>.a2ui-card{border-radius:var(--a2ui-sheet-radius) var(--a2ui-sheet-radius) 0 0}
.a2ui-root .a2ui-modal-panel:focus{outline:none}
`;
