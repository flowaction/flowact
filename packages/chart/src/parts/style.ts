/**
 * The CSS of the parts: the legend, the zoom slider, the keyboard cursor and focus ring, the live region, and the table.
 * A chart adopts it into its root node before its own CSS.
 */
export const PARTS_STYLE = `
.fs-chart-legend{display:flex;flex-wrap:wrap;gap:calc(4px * var(--fs-density,1)) calc(12px * var(--fs-density,1));margin:0;padding:0 0 calc(4px * var(--fs-density,1));list-style:none;font:calc(12px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-chart-text,var(--fs-muted-fg,#44546f))}
.fs-chart-legend[hidden]{display:none}
.fs-chart-legend li{display:flex;align-items:center;gap:4px}
.fs-chart-swatch{flex:none;width:10px;height:10px;border-radius:50%;forced-color-adjust:none}
.fs-chart-swatch.fs-chart-empty{background:var(--fs-chart-surface,var(--fs-bg,#fff));box-shadow:inset 0 0 0 1px var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))}
.fs-chart-svg:focus-visible,.fs-chart-zoom-window:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-chart-text,var(--fs-muted-fg,#44546f)));outline-offset:-2px}
.fs-chart-zoom{position:relative;flex:none;height:calc(16px * var(--fs-density,1));margin-top:calc(4px * var(--fs-density,1));background:var(--fs-muted,#f1f5f9);box-shadow:inset 0 0 0 1px var(--fs-chart-rule,var(--fs-border,#e2e8f0));border-radius:var(--fs-radius-control,4px);touch-action:none;user-select:none}
.fs-chart-zoom[hidden]{display:none}
.fs-chart-zoom-window{position:absolute;top:0;bottom:0;box-sizing:border-box;min-width:16px;background:var(--fs-chart-surface,var(--fs-bg,#fff));border:1px solid var(--fs-chart-axis,var(--fs-border-strong,#94a3b8));border-radius:var(--fs-radius-control,4px);box-shadow:0 1px 2px #0000001a;cursor:grab}
.fs-chart-zoom-grip{position:absolute;top:0;bottom:0;inset-inline-start:0;width:6px;cursor:ew-resize}
.fs-chart-zoom-grip::after{content:'';position:absolute;inset:3px 2px;border-radius:1px;background:var(--fs-chart-text,var(--fs-muted-fg,#44546f))}
.fs-chart-zoom-grip:last-child{inset-inline:auto 0}
.fs-chart-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fs-chart-cursor{fill:none;stroke:var(--fs-chart-text,var(--fs-muted-fg,#44546f));stroke-width:2;pointer-events:none}
.fs-chart-svg:not(:focus) .fs-chart-cursor{display:none}
.fs-chart-table{font:calc(12px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-chart-text,var(--fs-muted-fg,#44546f))}
.fs-chart-table summary{display:flex;align-items:center;gap:4px;width:max-content;cursor:pointer;padding:calc(4px * var(--fs-density,1)) 0;list-style:none}
.fs-chart-table summary::-webkit-details-marker{display:none}
.fs-chart-table[open]>summary>.fs-icon{rotate:90deg}
.fs-chart-table[open]>summary>.fs-icon:dir(rtl){rotate:-90deg}
.fs-chart-table table{border-collapse:collapse}
.fs-chart-table caption{text-align:start;font-weight:600}
.fs-chart-table th,.fs-chart-table td{padding:calc(2px * var(--fs-density,1)) calc(8px * var(--fs-density,1));text-align:end;border-bottom:1px solid var(--fs-chart-rule,var(--fs-border,#e2e8f0))}
.fs-chart-table th[scope=row],.fs-chart-table thead th:first-child{text-align:start}
`;
