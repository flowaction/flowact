/**
 * Board styles, adopted once per root node after the `@flowact/ui-css` primitives (`.fs-btn`, `.fs-badge`,
 * `.fs-avatar`, `.fs-dialog`) and the default tokens. Board colors are custom properties so a page can theme them; their
 * defaults read the shared theme tokens and fall back to the board's own values. `kanbanScene` reads
 * the `--fs-kb-*` colors computed, so each token chain ends in a hex value. Cells and the drop slot are data surfaces
 * on the style axis tokens; cards, headers, and the editor follow the UI kit primitives and anatomy.
 */
export const STYLE = `
.fs-kb{--fs-kb-bg:var(--fs-surface-1,#f4f5f7);--fs-kb-cell:var(--fs-surface-2,#e9ebef);--fs-kb-card:var(--fs-bg,#fff);--fs-kb-text:var(--fs-fg,#172b4d);--fs-kb-muted:var(--fs-muted-fg,#44546f);--fs-kb-accent:var(--fs-primary,#0c5bd0);--fs-kb-warn:var(--fs-warning,#8f3d00);--fs-kb-over:var(--fs-danger,#ae2e24);--fs-kb-late:var(--fs-on-danger-subtle,#ae2e24);
position:relative;overflow:auto;height:100%;box-sizing:border-box;background:var(--fs-kb-bg);color:var(--fs-kb-text);font:calc(13px * var(--fs-text-scale,1))/1.35 var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing)}
.fs-kb *{box-sizing:border-box}
.fs-kb-grid{display:grid;column-gap:8px;padding:0 8px 8px;width:max-content;min-width:100%}
.fs-kb-colhead{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:4px;height:40px;padding:0 4px;overflow:hidden;background:var(--fs-kb-bg);border-bottom:3px solid transparent;min-width:0}
.fs-kb-colhead[data-wip=at]{border-color:var(--fs-kb-warn)}
.fs-kb-colhead:is([data-wip=over],[data-wip=blocked]){border-color:var(--fs-kb-over)}
.fs-kb-title{display:flex;gap:6px;align-items:center;min-width:0;margin:0;font:inherit;font-weight:600;white-space:nowrap}
/* Space goes to the column label first: the WIP note shrinks to nothing (its full text in the title and the heading's
   name) before the label ellipsizes; the count never shrinks. */
.fs-kb-label{overflow:hidden;text-overflow:ellipsis}
[data-wip=at] .fs-kb-count{background:var(--fs-warning-subtle);color:var(--fs-on-warning-subtle)}
:is([data-wip=over],[data-wip=blocked]) .fs-kb-count{background:var(--fs-danger-subtle);color:var(--fs-on-danger-subtle)}
.fs-kb-state{flex:0 99999 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:calc(11px * var(--fs-text-scale,1));font-weight:500;color:var(--fs-on-warning-subtle,var(--fs-kb-warn))}
:is([data-wip=over],[data-wip=blocked]) .fs-kb-state{color:var(--fs-on-danger-subtle,var(--fs-kb-over))}
.fs-kb-colhead.fs-collapsed :is(.fs-kb-label,.fs-kb-state){display:none}
.fs-kb-toggle.fs-btn{flex:none;width:24px;height:24px;min-width:24px;color:var(--fs-kb-muted)}
.fs-kb-card:focus-visible,.fs-kb-slot:focus,.fs-kb-cell:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-kb-accent));outline-offset:var(--fs-focus-offset,2px)}
.fs-kb-lanehead{height:36px;padding-top:8px}
.fs-kb-lanehead>div{position:sticky;inset-inline-start:8px;display:inline-flex;align-items:center;gap:4px}
.fs-kb-cell{position:relative;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;border-radius:var(--fs-radius,6px);background:var(--fs-kb-cell)}
.fs-kb-cell[data-wip=at]{box-shadow:inset 0 0 0 2px var(--fs-kb-warn)}
.fs-kb-cell[data-wip=over],.fs-kb-cell[data-drop=blocked]{box-shadow:inset 0 0 0 2px var(--fs-kb-over);background-image:var(--fs-status-pattern,none)}
.fs-kb-cell[data-drop=blocked],.fs-kb-cell[data-drop=blocked] .fs-kb-card{cursor:not-allowed}
.fs-kb-cell.fs-collapsed{overflow:hidden}
.fs-kb-canvas{position:relative}
.fs-kb-card{position:absolute;top:0;inset-inline:8px;overflow:hidden;padding:6px 8px;border:var(--fs-card-border-width,0) solid var(--fs-border,transparent);border-radius:var(--fs-radius-card,4px);background:var(--fs-kb-card);box-shadow:var(--fs-elev-card,0 1px 2px rgba(9,30,66,.3));cursor:grab;touch-action:manipulation;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
/* The selection fill lies over the card color, so a transparent --fs-selection (outline or bar style) keeps the card. */
.fs-kb-card.fs-selected{background:linear-gradient(var(--fs-selection,transparent),var(--fs-selection,transparent)) var(--fs-kb-card);color:var(--fs-on-selection,var(--fs-kb-text));box-shadow:0 0 0 2px var(--fs-kb-accent),var(--fs-elev-card,0 0 #0000)}
.fs-kb-card:has(>.fs-kb-top){display:flex;flex-direction:column;gap:8px;padding:12px}
.fs-kb-top{display:flex;align-items:center;gap:6px;flex:none;height:20px}
.fs-kb-key{color:var(--fs-kb-muted);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
.fs-kb-flag{display:inline-flex;margin-inline-start:auto}
.fs-kb-flag .fs-icon{width:calc(var(--fs-icon-size,16px) - 2px);height:calc(var(--fs-icon-size,16px) - 2px)}
.fs-kb-flag[data-tone=danger]{color:color-mix(in oklab,var(--fs-danger) 80%,var(--fs-fg))}
.fs-kb-flag[data-tone=warning]{color:color-mix(in oklab,var(--fs-warning) 80%,var(--fs-fg))}
.fs-kb-flag[data-tone=neutral]{color:var(--fs-kb-muted)}
.fs-kb-top>.fs-btn{margin-inline-end:-6px;color:var(--fs-kb-muted)}
.fs-kb-top>.fs-kb-key+.fs-btn,.fs-kb-top>.fs-btn:first-child{margin-inline-start:auto}
.fs-kb-name{flex:none;font-size:14px;font-weight:500;line-height:1.35;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.fs-kb-labels{display:flex;flex-wrap:wrap;gap:4px;flex:none;max-height:var(--fs-badge-h,20px);overflow:hidden}
.fs-kb-tag{--_t:var(--_c,var(--fs-kb-muted));background:color-mix(in oklab,var(--_t) 15%,var(--fs-kb-card));color:color-mix(in oklab,var(--_t) 48%,var(--fs-tag-ink,var(--fs-kb-text)))}
/* The board keeps the place itself while it measures. The gutter stays, so a bar that comes does not wrap the cards anew. */
.fs-kb-auto .fs-kb-cell{overflow-anchor:none;scrollbar-gutter:stable}
.fs-kb-auto .fs-kb-name{-webkit-line-clamp:none}
.fs-kb-auto .fs-kb-labels{max-height:none}
.fs-kb-progress{flex:none;height:4px;border-radius:2px;background:var(--fs-muted,var(--fs-kb-cell));overflow:hidden}
.fs-kb-progress>i{display:block;height:100%;border-radius:inherit;background:var(--fs-kb-accent)}
.fs-kb-meta{display:flex;align-items:center;gap:12px;flex:none;min-height:24px;margin-top:auto}
.fs-kb-due{font-variant-numeric:tabular-nums}
.fs-kb-stat{display:inline-flex;align-items:center;gap:4px;color:var(--fs-kb-muted);font-size:12px;font-variant-numeric:tabular-nums}
.fs-kb-stat .fs-icon{width:12px;height:12px}
.fs-kb-meta>.fs-avatars{margin-inline-start:auto}
.fs-kb-card:has(>.fs-kb-rel){padding-inline-end:44px}
.fs-kb-rel{position:absolute;top:6px;inset-inline-end:8px;color:var(--fs-kb-muted);font-size:calc(11px * var(--fs-text-scale,1));white-space:nowrap}
.fs-kb-card:has(>.fs-kb-date){padding-bottom:20px}
.fs-kb-date{position:absolute;inset-inline:8px;bottom:4px;overflow:hidden;color:var(--fs-kb-muted);font-size:calc(11px * var(--fs-text-scale,1));white-space:nowrap;text-overflow:ellipsis;text-align:left}
.fs-kb-card:dir(rtl)>.fs-kb-date{text-align:right}
.fs-kb-card[data-overdue]>.fs-kb-date{color:var(--fs-kb-late)}
.fs-kb-late{display:inline-flex;vertical-align:-2px;margin-inline-end:4px}
.fs-kb-late .fs-icon{width:12px;height:12px}
.fs-kb-rel::before{content:"\\21C4\\a0" attr(data-count)}
.fs-kb-card.fs-kb-related:not(:focus-visible){outline:2px dashed var(--fs-kb-accent);outline-offset:-4px}
.fs-kb-slot{position:absolute;top:0;inset-inline:8px;display:flex;align-items:center;justify-content:center;border:2px dashed var(--fs-kb-accent);border-radius:var(--fs-radius-card,4px);background:color-mix(in srgb,var(--fs-kb-accent) 8%,transparent);color:var(--fs-kb-accent);font-weight:600}
.fs-kb-cell[data-drop=blocked] .fs-kb-slot{border-color:var(--fs-kb-over);background:color-mix(in srgb,var(--fs-kb-over) 8%,transparent);color:var(--fs-kb-over)}
.fs-kb-ghost{position:fixed;top:0;left:0;z-index:10;pointer-events:none;opacity:.92}
.fs-kb-ghost>.fs-kb-card{position:relative;inset-inline:0;transform:none!important;box-shadow:var(--fs-elev-popover,0 8px 16px rgba(9,30,66,.3));cursor:grabbing}
.fs-kb-badge{position:absolute;top:-8px;inset-inline-end:-8px;padding:0 6px;border-radius:var(--fs-radius-badge,10px);background:var(--fs-kb-accent);color:var(--fs-on-primary,#fff);font-size:calc(11px * var(--fs-text-scale,1));font-weight:600}
.fs-kb-notice{position:sticky;inset-inline-start:8px;bottom:8px;z-index:3;width:fit-content;max-width:calc(100% - 16px);margin:0 8px 8px;padding:8px 12px;border-radius:var(--fs-radius-popover,4px);background:var(--fs-kb-over);color:var(--fs-on-danger,#fff);box-shadow:var(--fs-elev-popover,none)}
dialog.fs-kb-editor{width:400px;max-width:calc(100vw - 32px);margin:auto;color:var(--fs-kb-text);font:inherit;font-size:14px}
dialog.fs-kb-editor:not([open]){display:none}
.fs-kb-editor::backdrop{background:rgba(9,30,66,.4)}
.fs-kb-editor>form,.fs-kb-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.fs-kb-editor h2{margin:0}
.fs-kb-field{display:grid;gap:6px;min-width:0}
.fs-kb-fields :is(.fs-time-editor,.fs-time-range){flex-wrap:wrap}
.fs-kb-field .fs-field:has([aria-invalid=true]){border-color:var(--fs-danger);--_shadow:var(--fs-field-invalid)}
.fs-kb-field>[role=group]{display:grid;gap:4px}
.fs-kb-rels{display:grid;gap:2px;margin:0;padding:0;list-style:none}
.fs-kb-rels>li{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:var(--fs-control-sm);padding-inline-start:8px;border-radius:var(--fs-radius-item);background:var(--fs-muted)}
.fs-kb-options{max-height:160px;overflow:auto;margin:0;padding:4px;list-style:none;border:var(--fs-pop-border-width) solid var(--fs-border);border-radius:var(--fs-radius-popover);background:var(--fs-pop-bg);box-shadow:var(--fs-elev-popover)}
.fs-kb-options>li{display:flex;align-items:center;height:var(--fs-control-sm);padding:0 8px;border-radius:var(--fs-radius-item);cursor:pointer}
.fs-kb-options>li:hover{background:var(--fs-item-active-bg)}
.fs-kb-options>[aria-selected=true]{background:var(--fs-primary);color:var(--fs-on-primary)}
.fs-kb-error{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}
.fs-kb-error:empty{display:none}
.fs-kb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (forced-colors:active){.fs-kb-options>[aria-selected=true]{forced-color-adjust:none;background:Highlight;color:HighlightText}.fs-kb-card.fs-selected{border:2px solid Highlight}}
`;
