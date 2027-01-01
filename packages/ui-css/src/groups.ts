/**
 * Primitive rules of the UI kit, one string per group. Rules read only `--fs-*` tokens: a theme preset or
 * `TOKENS_CSS` sets them, so one text serves every interface style. States come from ARIA attributes, with `.is-hover`,
 * `.is-press`, `.is-focus` for static pictures. Composable shadow tokens are `0 0 #0000` rather than `none`.
 */

/**
 * Base and button: icon size and stroke, the letter spacing token on native controls inside `fs-` markup (the browser
 * resets it there), the state layer of every interactive part, the line under a pressed or current one, spinner, separators, forced
 * colors, then `.fs-btn` (six variants, four sizes, icon only, toggle, busy) and the attached `.fs-group`. Every
 * other group needs it.
 */
export const BASE_CSS: string = `.fs-icon{flex:none;width:var(--fs-icon-size);height:var(--fs-icon-size);stroke-width:var(--fs-icon-stroke)}
.is-num{font-variant-numeric:tabular-nums}
:where([class^=fs-],[class*=" fs-"]) :where(button,input,select,textarea){letter-spacing:var(--fs-letter-spacing,normal)}
.fs-spin{animation:fs-spin 900ms linear infinite}
@keyframes fs-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.fs-spin{animation-duration:3s}}
:is(.fs-btn,.fs-seg-item,.fs-tab,.fs-item,.fs-day,.fs-time){position:relative;isolation:isolate}
:is(.fs-btn,.fs-seg-item,.fs-tab,.fs-item,.fs-day,.fs-time)::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;background:var(--fs-layer-color);opacity:0;transition:opacity var(--fs-duration) var(--fs-ease);pointer-events:none}
:is(.fs-btn,.fs-seg-item,.fs-tab,.fs-day,.fs-time):is(:hover,.is-hover)::before,.fs-item.is-active::before{opacity:var(--fs-hover-layer)}
:is(.fs-btn,.fs-seg-item,.fs-tab,.fs-day,.fs-time):is(:active,.is-press)::before{opacity:var(--fs-press-layer)}
.fs-item.is-active::before{opacity:0}
:is(.fs-btn:is([aria-pressed="true"],[aria-current="page"]),.fs-seg-item:is([aria-checked="true"],[aria-pressed="true"],[aria-current="page"]),.fs-tab:is([aria-selected="true"],[aria-current="page"]))::after{content:"";position:absolute;inset-inline:min(12px,25%);bottom:0;height:var(--_bar,var(--fs-selected-bar));border-radius:1px;background:var(--fs-selection-line,var(--fs-primary));pointer-events:none}
.fs-btn{--_h:var(--fs-control-md);--_px:var(--fs-control-pad-md);--_bg:var(--fs-primary);--_fg:var(--fs-on-primary);--_bd:transparent;--_shadow:var(--fs-primary-shadow);--_focus:0 0 #0000;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:var(--fs-control-gap);flex:none;height:var(--_h);min-width:var(--_h);padding:0 var(--_px);margin:0;border:var(--fs-control-border-width) solid var(--_bd);border-radius:var(--fs-radius-control);background:var(--_bg);color:var(--_fg);box-shadow:var(--_focus),var(--_shadow);font:inherit;font-size:var(--fs-control-font-size);font-weight:var(--fs-control-weight);letter-spacing:var(--fs-control-tracking);line-height:1;white-space:nowrap;text-decoration:none;cursor:pointer;user-select:none;outline:none;transition:background-color var(--fs-duration) var(--fs-ease),box-shadow var(--fs-duration) var(--fs-ease),transform var(--fs-duration) var(--fs-ease),color var(--fs-duration) var(--fs-ease)}
.fs-btn:not([data-icon]) > .fs-icon:first-child{margin-inline-start:-4px}
.fs-btn:not([data-icon]) > .fs-icon:last-child:not(:first-child){margin-inline-end:-4px}
.fs-btn[data-icon]{width:var(--_h);padding:0}
.fs-btn[data-size="xs"]{--_h:var(--fs-control-xs);--_px:var(--fs-control-pad-xs);gap:4px;font-size:calc(var(--fs-control-font-size) - 1px)}
.fs-btn[data-size="xs"] .fs-icon{width:calc(var(--fs-icon-size) - 2px);height:calc(var(--fs-icon-size) - 2px)}
.fs-field .fs-btn .fs-icon{width:var(--fs-icon-size);height:var(--fs-icon-size)}
.fs-btn[data-size="sm"]{--_h:var(--fs-control-sm);--_px:var(--fs-control-pad-sm)}
.fs-btn[data-size="lg"]{--_h:var(--fs-control-lg);--_px:var(--fs-control-pad-lg)}
.fs-btn:not([data-variant]):is(:hover,.is-hover){--_shadow:var(--fs-primary-hover-shadow)}
.fs-btn[data-variant="secondary"]{--_bg:var(--fs-secondary-bg);--_fg:var(--fs-secondary-fg);--_bd:var(--fs-secondary-border);--_shadow:var(--fs-secondary-shadow)}
.fs-btn[data-variant="outline"]{--_bg:var(--fs-outline-bg);--_fg:var(--fs-fg);--_bd:var(--fs-outline-border);--_shadow:var(--fs-outline-shadow)}
.fs-btn[data-variant="ghost"]{--_bg:var(--fs-button-fill);--_fg:var(--fs-fg);--_shadow:0 0 #0000}
.fs-btn[data-variant="destructive"]{--_bg:var(--fs-danger);--_fg:var(--fs-on-danger);--_shadow:0 0 #0000}
.fs-btn[data-variant="link"]{--_bg:transparent;--_fg:var(--fs-accent);--_shadow:0 0 #0000;min-width:0;padding:0;text-decoration:var(--fs-link-decoration);text-underline-offset:4px}
.fs-btn[data-variant="link"]::before{display:none}
.fs-btn[data-variant="link"]:is(:hover,.is-hover){text-decoration:underline}
.fs-btn[aria-pressed="true"]{--_bg:var(--fs-selected-bg);--_fg:var(--fs-selected-fg)}
.fs-btn:is(:active,.is-press):not(:disabled){transform:translateY(var(--fs-press-shift))}
.fs-btn:is(:focus-visible,.is-focus){--_focus:var(--fs-focus-ring)}
.fs-btn:disabled{opacity:0.5;cursor:not-allowed}
.fs-btn:disabled::before{display:none}
.fs-btn[aria-busy="true"]{cursor:progress}
.fs-btn-count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:var(--fs-radius-badge);background:var(--fs-primary);color:var(--fs-on-primary);font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}
.fs-btn:not([data-variant]) .fs-btn-count{background:var(--fs-on-primary);color:var(--fs-primary)}
.fs-btn[data-icon]:has(.fs-btn-count){width:auto;padding:0 6px;gap:4px}
.fs-btn[data-icon] .fs-btn-count{min-width:16px;height:16px;padding:0 4px;font-size:10px}
.fs-group{display:inline-flex}
.fs-group > .fs-btn:not(:first-child){margin-inline-start:calc(-1 * var(--fs-control-border-width));border-start-start-radius:0;border-end-start-radius:0}
.fs-group > .fs-btn:not(:last-child){border-start-end-radius:0;border-end-end-radius:0}
.fs-group > .fs-btn:is(:hover,:focus-visible,.is-focus){z-index:1}
.fs-sep{height:1px;background:var(--fs-border)}
.fs-vsep{flex:none;align-self:center;width:1px;height:16px;margin:0 4px;background:var(--fs-border)}
@media (forced-colors:active){td.in-range::after{forced-color-adjust:none;background:Highlight}:is(.fs-btn,.fs-seg-item,.fs-tab,.fs-item,.fs-day,.fs-time)::before{display:none}:is(.fs-btn,.fs-seg-item,.fs-tab,.fs-day,.fs-check,.fs-radio,.fs-switch):is(:focus-visible,.is-focus),.fs-field:is(:focus-within,.is-focus){outline:2px solid Highlight;outline-offset:2px}:is(.fs-btn:not([data-variant]),.fs-btn[data-variant="destructive"],.fs-btn[aria-pressed="true"],.fs-seg-item:is([aria-checked="true"],[aria-pressed="true"]),.fs-tab[aria-selected="true"],.fs-check:is([aria-checked="true"],[aria-checked="mixed"]),.fs-switch[aria-checked="true"],.fs-item[aria-selected="true"],.fs-time.is-selected,td:is(.is-start,.is-end,.is-selected) .fs-day){forced-color-adjust:none;background:Highlight;color:HighlightText}.fs-item.is-active{outline:2px solid Highlight;outline-offset:-2px}.fs-item.is-active[aria-selected="true"]{outline-color:HighlightText;outline-offset:-4px}:is(.fs-btn,.fs-field,.fs-seg,.fs-switch,.fs-check,.fs-radio){border-color:ButtonText}.fs-radio[aria-checked="true"]::after{forced-color-adjust:none;background:Highlight}}`;

/**
 * Field: `.fs-form-item`, `.fs-label`, `.fs-help`, the `.fs-field` input group with addons, separator, and the
 * `.fs-select` trigger with its `.fs-select-root` box.
 */
export const FIELD_CSS: string = `.fs-form-item{display:grid;gap:6px;width:264px;max-width:100%}
.fs-label{display:block;font-size:var(--fs-label-size);font-weight:var(--fs-label-weight);line-height:1.3;color:var(--fs-fg)}
.fs-help{display:flex;align-items:center;gap:6px;color:var(--fs-muted-fg);font-size:12px;line-height:1.35}
.fs-help.is-error{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}
.fs-help .fs-icon{width:14px;height:14px}
.fs-field{--_focus:0 0 #0000;--_shadow:var(--fs-field-shadow);box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;height:var(--fs-control-md);padding:0 var(--fs-field-pad);margin:0;border-style:solid;border-width:var(--fs-field-border-width);border-color:var(--fs-field-border);border-bottom-color:var(--fs-field-border-bottom);border-radius:var(--fs-radius-field);background:var(--fs-field-bg);color:var(--fs-fg);box-shadow:var(--_focus),var(--_shadow);font:inherit;font-size:var(--fs-control-font-size);text-align:start;transition:border-color var(--fs-duration) var(--fs-ease),box-shadow var(--fs-duration) var(--fs-ease)}
.fs-field > .fs-icon{color:var(--fs-muted-fg)}
.fs-field :is(input,select){flex:1;min-width:0;height:100%;padding:0;margin:0;border:0;background:transparent;color:inherit;font:inherit;outline:none;appearance:none}
.fs-field select{cursor:pointer;margin-inline-end:calc(-1 * (var(--fs-icon-size) + 8px));padding-inline-end:calc(var(--fs-icon-size) + 8px)}
.fs-field select option{background:var(--fs-bg);color:var(--fs-fg)}
.fs-field input::placeholder{color:var(--fs-muted-fg);opacity:1}
.fs-field > .fs-btn[data-size="xs"]:is(:last-child,:has(+ textarea)){margin-inline-end:-4px}
.fs-field:is(:focus-within,.is-focus){border-color:var(--fs-field-focus-border);--_focus:var(--fs-field-focus)}
.fs-field.is-invalid{border-color:var(--fs-danger);--_focus:0 0 #0000;--_shadow:var(--fs-field-invalid)}
.fs-field.is-disabled{opacity:0.5;cursor:not-allowed}
.fs-field.has-addon{overflow:hidden}
.fs-addon{align-self:stretch;display:flex;align-items:center;padding:0 var(--fs-field-pad);background:var(--fs-addon-bg);color:var(--fs-muted-fg);font-size:calc(var(--fs-control-font-size) - 1px);white-space:nowrap}
.fs-addon:first-child{margin-inline-start:calc(-1 * var(--fs-field-pad));border-inline-end:1px solid var(--fs-border)}
.fs-addon:last-child{margin-inline-end:calc(-1 * var(--fs-field-pad));border-inline-start:1px solid var(--fs-border)}
.fs-field-sep{flex:none;width:1px;height:16px;background:var(--fs-border)}
.fs-select{cursor:pointer;justify-content:space-between;position:relative;user-select:none}
.fs-select > span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fs-select-chev{display:flex;flex:none;color:var(--fs-muted-fg);pointer-events:none}
.fs-select-root{display:inline-block;max-width:100%}
.fs-select-root > .fs-select{width:auto;max-width:100%}`;

// `align-content:start` on `.fs-menu` and `.fs-dialog-layer`: without it WebKit stretches a grid in the top layer from
// `height:fit-content` to the whole screen.
/** Menu, listbox, and combobox: `.fs-menu`, `.fs-item` with hint, kbd, end check or chevron, group label. */
export const MENU_CSS: string = `.fs-menu{display:grid;align-content:start;gap:1px}
.fs-item{--_bar:0px;display:flex;align-items:center;gap:8px;height:var(--fs-control-sm);padding:0 8px;border-radius:var(--fs-radius-item);color:var(--fs-fg);font-size:var(--fs-control-font-size);line-height:1;cursor:default;white-space:nowrap;box-shadow:inset var(--_bar) 0 0 var(--fs-primary)}
.fs-item > .fs-icon{color:var(--fs-muted-fg)}
.fs-item.is-active,.fs-item:not([aria-disabled="true"]):is(:hover,:focus-visible,:has(:focus-visible)){background:var(--fs-item-active-bg)}
.fs-item[aria-selected="true"]{--_bar:var(--fs-item-selected-bar);font-weight:500}
.fs-item[aria-selected="true"] > .fs-item-end{color:var(--fs-accent)}
.fs-item.is-danger,.fs-item.is-danger > .fs-icon{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}
.fs-item[aria-disabled="true"]{opacity:0.5}
.fs-item-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.fs-item-label mark{background:none;color:inherit;font-weight:700}
.fs-item-hint{color:var(--fs-muted-fg);font-size:12px;font-variant-numeric:tabular-nums}
.fs-item-end{flex:none;width:var(--fs-icon-size);height:var(--fs-icon-size)}
.fs-menu-label{padding:8px 8px 4px;color:var(--fs-muted-fg);font-size:12px;font-weight:500;line-height:1}
.fs-menu > .fs-sep{margin:4px -4px}`;

/** Choice: `.fs-choice` label, `.fs-check` (on, mixed), `.fs-radio`, `.fs-switch`. */
export const CHOICE_CSS: string = `.fs-choice{display:inline-flex;align-items:center;gap:8px;font-size:var(--fs-control-font-size);line-height:1.3;cursor:pointer}
.fs-choice.is-disabled{color:var(--fs-muted-fg);cursor:not-allowed}
.fs-choice.is-disabled > :first-child{opacity:0.5}
.fs-check,.fs-radio{--_focus:0 0 #0000;--_shadow:var(--fs-check-shadow);display:inline-flex;align-items:center;justify-content:center;flex:none;width:var(--fs-check-size);height:var(--fs-check-size);border:var(--fs-check-border-width) solid var(--fs-border-strong);border-radius:var(--fs-radius-check);background:var(--fs-input);color:var(--fs-on-primary);box-shadow:var(--_focus),var(--_shadow);outline:none;transition:background-color var(--fs-duration) var(--fs-ease),border-color var(--fs-duration) var(--fs-ease),box-shadow var(--fs-duration) var(--fs-ease)}
.fs-check .fs-icon{width:calc(var(--fs-check-size) - 4px);height:calc(var(--fs-check-size) - 4px);stroke-width:2px}
.fs-check:is([aria-checked="true"],[aria-checked="mixed"]){background:var(--fs-primary);border-color:var(--fs-primary);--_shadow:0 0 #0000}
.fs-radio{border-radius:50%;position:relative}
.fs-radio[aria-checked="true"]{border-color:var(--fs-primary);background:var(--fs-radio-on-fill);--_shadow:0 0 #0000}
.fs-radio[aria-checked="true"]::after{content:"";width:45%;height:45%;border-radius:50%;background:var(--fs-radio-on-dot)}
.fs-switch{--_focus:0 0 #0000;position:relative;display:inline-block;flex:none;width:var(--fs-switch-w);height:var(--fs-switch-h);border-radius:var(--fs-radius-switch);background:var(--fs-switch-off-bg);box-shadow:var(--_focus),var(--fs-switch-off-ring);outline:none;transition:background-color var(--fs-duration) var(--fs-ease),box-shadow var(--fs-duration) var(--fs-ease)}
.fs-switch > i{position:absolute;top:50%;inset-inline-start:calc((var(--fs-switch-h) - var(--fs-switch-thumb-off)) / 2);width:var(--fs-switch-thumb-off);height:var(--fs-switch-thumb-off);border-radius:var(--fs-radius-switch);background:var(--fs-switch-thumb-off-bg);box-shadow:var(--fs-switch-thumb-shadow);transform:translateY(-50%);transition:inset-inline-start var(--fs-duration) var(--fs-ease),width var(--fs-duration) var(--fs-ease),height var(--fs-duration) var(--fs-ease),background-color var(--fs-duration) var(--fs-ease)}
.fs-switch[aria-checked="true"]{background:var(--fs-primary);box-shadow:var(--_focus)}
.fs-switch[aria-checked="true"] > i{inset-inline-start:calc(100% - (var(--fs-switch-h) - var(--fs-switch-thumb-on)) / 2 - var(--fs-switch-thumb-on));width:var(--fs-switch-thumb-on);height:var(--fs-switch-thumb-on);background:var(--fs-on-primary)}
:is(.fs-check,.fs-radio,.fs-switch):is(:focus-visible,.is-focus){--_focus:var(--fs-focus-ring)}`;

/** Surfaces: `.fs-card`, `.fs-pop` and its menu, calendar, time, and content paddings, `.fs-tooltip`, `.fs-dialog` and its `.fs-dialog-layer` placement in the top layer. */
export const SURFACE_CSS: string = `.fs-card{border:var(--fs-card-border-width) solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-card-bg);color:var(--fs-fg);box-shadow:var(--fs-elev-card)}
.fs-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:var(--fs-card-pad) var(--fs-card-pad) 12px}
.fs-card-head .fs-btn{margin:-4px -8px 0 0}
.fs-card-title{font-size:16px;font-weight:600;line-height:1.3;font-family:var(--fs-font-heading)}
.fs-card-desc{margin-top:4px;color:var(--fs-muted-fg);font-size:13px}
.fs-card-body{display:grid;gap:12px;padding:4px var(--fs-card-pad) var(--fs-card-pad)}
.fs-card-foot{display:flex;justify-content:flex-end;gap:8px;padding:12px var(--fs-card-pad);border-top:1px solid var(--fs-border)}
.fs-pop{border:var(--fs-pop-border-width) solid var(--fs-border);border-radius:var(--fs-radius-popover);background:var(--fs-pop-bg);color:var(--fs-fg);box-shadow:var(--fs-elev-popover)}
.fs-pop-menu{width:248px;max-width:100%;padding:4px}
.fs-pop-cal{padding:12px}
.fs-pop-times{width:112px;padding:4px}
.fs-pop-content{display:grid;gap:12px;width:296px;max-width:100%;padding:16px}
.fs-pop-content .fs-form-item{width:100%}
.fs-pop-title{font-size:14px;font-weight:600}
.fs-pop-desc{margin-top:-8px;color:var(--fs-muted-fg);font-size:13px}
.fs-pop-actions{display:flex;justify-content:flex-end;gap:8px}
.fs-tooltip{display:inline-flex;align-items:center;gap:8px;padding:6px 8px;border-radius:var(--fs-radius-tooltip);background:var(--fs-fg);color:var(--fs-bg);font-size:12px;font-weight:500;line-height:1;box-shadow:var(--fs-elev-popover)}
.fs-tooltip .fs-kbd{border-color:transparent;background:color-mix(in oklab,var(--fs-bg) 18%,var(--fs-fg));color:var(--fs-bg);box-shadow:none;height:18px;min-width:18px}
.fs-dialog{display:grid;gap:16px;width:400px;max-width:100%;padding:calc(var(--fs-card-pad) + 4px);border:var(--fs-pop-border-width) solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-pop-bg);box-shadow:var(--fs-elev-dialog)}
.fs-dialog .fs-card-desc{margin-top:-8px}
.fs-dialog .fs-form-item{width:100%}
.fs-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.fs-dialog-head .fs-btn{margin:-6px -8px 0 0}
.fs-dialog-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.fs-dialog-layer{box-sizing:border-box;align-content:start;inset:0;margin:auto;width:min(400px,calc(100vw - 2rem));height:fit-content;max-height:calc(100dvh - 2rem);overflow:auto}
.fs-dialog-layer::backdrop{background:rgb(0 0 0/.32)}`;

/** Segmented control, tabs, and toolbar: `.fs-seg`, `.fs-tabs`, `.fs-tab`, `.fs-toolbar`. */
export const TABS_CSS: string = `.fs-seg{box-sizing:border-box;display:inline-flex;height:var(--fs-control-md);padding:var(--fs-seg-pad);border:1px solid var(--fs-seg-border);border-radius:var(--fs-radius-control);background:var(--fs-seg-bg);overflow:hidden}
.fs-seg-item{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:100%;min-width:32px;padding:0 var(--fs-control-pad-sm);margin:0;border:0;border-radius:min(max(0px,calc(var(--fs-radius-control) - var(--fs-seg-pad) - 1px)),calc(var(--fs-seg-pad) * 1000));background:transparent;color:var(--fs-on-muted,var(--fs-muted-fg));font:inherit;font-size:var(--fs-control-font-size);font-weight:var(--fs-control-weight);line-height:1;text-decoration:none;white-space:nowrap;cursor:pointer;outline:none;transition:background-color var(--fs-duration) var(--fs-ease),box-shadow var(--fs-duration) var(--fs-ease),color var(--fs-duration) var(--fs-ease)}
.fs-seg-item + .fs-seg-item{border-inline-start:var(--fs-seg-divider) solid var(--fs-seg-border)}
.fs-seg-item:is([aria-checked="true"],[aria-current="page"],[aria-pressed="true"]){background:var(--fs-seg-active-bg);color:var(--fs-seg-active-fg);box-shadow:var(--fs-seg-active-shadow)}
.fs-seg-item:focus-visible{box-shadow:var(--fs-focus-ring);z-index:1}
.fs-seg-check{display:var(--fs-seg-check)}
.fs-seg-item:not([aria-checked="true"],[aria-current="page"],[aria-pressed="true"]) .fs-seg-check{display:none}
.fs-seg-item:has(.fs-seg-check + .fs-icon) .fs-seg-check{display:none}
.fs-tabs{display:inline-flex;align-items:center;gap:var(--fs-tab-gap);max-width:100%;padding:var(--fs-tab-list-pad);border-radius:var(--fs-radius-tab-list);background:var(--fs-tab-list-bg);box-shadow:var(--fs-tab-list-shadow);overflow-x:auto}
.fs-tab{display:inline-flex;align-items:center;gap:6px;flex:none;height:var(--fs-tab-h);padding:0 12px;margin:0;border:0;border-radius:var(--fs-radius-tab);background:transparent;color:var(--fs-on-muted,var(--fs-muted-fg));font:inherit;font-size:var(--fs-control-font-size);font-weight:var(--fs-control-weight);line-height:1;cursor:pointer;outline:none;transition:background-color var(--fs-duration) var(--fs-ease),color var(--fs-duration) var(--fs-ease),box-shadow var(--fs-duration) var(--fs-ease)}
.fs-tab{--_bar:var(--fs-tab-indicator)}
.fs-tab[aria-selected="true"]{background:var(--fs-tab-active-bg);color:var(--fs-tab-active-fg);box-shadow:var(--fs-tab-active-shadow)}
.fs-tab:focus-visible{box-shadow:var(--fs-focus-ring)}
.fs-tab-count{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:var(--fs-radius-badge);background:color-mix(in oklab,var(--fs-fg) 10%,transparent);color:var(--fs-fg);font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}
.fs-toolbar{display:flex;align-items:center;gap:4px;width:100%;padding:var(--fs-toolbar-pad);border:var(--fs-toolbar-border-width) solid var(--fs-border);border-radius:var(--fs-toolbar-radius);background:var(--fs-toolbar-bg);box-shadow:var(--fs-toolbar-shadow)}
.fs-toolbar-title{padding:0 8px;font-size:var(--fs-control-font-size);font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.fs-toolbar-fill{flex:1}
.fs-toolbar .fs-seg{height:var(--fs-control-sm)}
.fs-toolbar .fs-seg-item{padding:0 var(--fs-control-pad-xs);min-width:calc(var(--fs-control-sm) + 8px)}`;

/**
 * Calendar: `.fs-cal` head, caption, ISO week column, and `.fs-day` with today, selected, range, outside, disabled,
 * and focus.
 */
export const CALENDAR_CSS: string = `.fs-cal{display:grid;gap:8px;width:max-content;max-width:100%}
.fs-cal-head{display:flex;align-items:center;justify-content:space-between;gap:4px}
.fs-cal-caption{display:flex;align-items:center;gap:2px}
.fs-cal-title{font-size:14px;font-weight:600}
.fs-cal-caption .fs-btn{--_px:var(--fs-control-pad-xs);font-weight:600}
.fs-cal-grid{border-collapse:separate;border-spacing:0 2px;margin:-2px 0}
.fs-cal-grid th{height:calc(var(--fs-cell-size) * 0.75);padding:0;color:var(--fs-muted-fg);font-size:12px;font-weight:500;text-align:center}
.fs-cal-grid td{padding:0;width:var(--fs-cell-size);height:var(--fs-cell-size)}
.fs-cal-grid .fs-cal-week{width:calc(var(--fs-cell-size) * 0.85);padding-inline-end:4px;color:var(--fs-muted-fg);font-size:11px;font-weight:400;font-variant-numeric:tabular-nums;border-inline-end:1px solid var(--fs-border)}
.fs-cal-grid td:nth-child(2):has(+ td){padding-inline-start:0}
.fs-day{--_focus:0 0 #0000;--_ring:0 0 #0000;display:inline-flex;align-items:center;justify-content:center;width:var(--fs-cell-size);height:var(--fs-cell-size);padding:0;margin:0;border:0;border-radius:var(--fs-radius-cell);background:transparent;color:var(--fs-fg);box-shadow:var(--_focus),var(--_ring);font:inherit;font-size:13px;font-variant-numeric:tabular-nums;line-height:1;cursor:pointer;outline:none}
.fs-day::after{content:"";position:absolute;bottom:calc(var(--fs-cell-size) * 0.14);left:50%;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:currentColor;opacity:0}
td.is-outside .fs-day{color:var(--fs-muted-fg)}
td.in-range{background:var(--fs-range-bg)}
td.in-range .fs-day{color:var(--fs-range-fg)}
td.in-range:not(.is-start,.is-end){position:relative}
td.in-range:not(.is-start,.is-end)::after{content:"";position:absolute;inset:auto 0 0;height:var(--fs-selected-bar);background:var(--fs-selection-line,var(--fs-primary));pointer-events:none}
td.in-range.is-start{background:linear-gradient(to right,transparent 50%,var(--fs-range-bg) 50%)}
td.in-range.is-end{background:linear-gradient(to left,transparent 50%,var(--fs-range-bg) 50%)}
td.in-range.is-start:dir(rtl){background:linear-gradient(to left,transparent 50%,var(--fs-range-bg) 50%)}
td.in-range.is-end:dir(rtl){background:linear-gradient(to right,transparent 50%,var(--fs-range-bg) 50%)}
td.in-range.is-start.is-end{background:none}
td.is-today .fs-day{--_ring:var(--fs-today-ring);background:var(--fs-today-bg);color:var(--fs-today-fg);font-weight:600}
td.is-today .fs-day::after{opacity:var(--fs-today-dot)}
td:is(.is-start,.is-end,.is-selected) .fs-day{background:var(--fs-primary);color:var(--fs-on-primary);font-weight:600;box-shadow:var(--_focus),var(--_ring),var(--fs-range-end-shadow)}
td.is-disabled .fs-day{color:var(--fs-muted-fg);text-decoration:line-through;opacity:0.5;cursor:not-allowed}
td.is-disabled .fs-day::before{display:none}
td.is-focus .fs-day,.fs-day:focus-visible{--_focus:var(--fs-focus-ring);z-index:1}`;

/** Time list: `.fs-timelist`, `.fs-time`. */
export const TIMELIST_CSS: string = `.fs-timelist{display:grid;gap:1px;max-height:232px;overflow-y:auto;padding:2px;scrollbar-width:thin}
.fs-time{display:flex;align-items:center;justify-content:center;flex:none;height:var(--fs-control-sm);padding:0 12px;border-radius:var(--fs-radius-item);font-size:var(--fs-control-font-size);font-variant-numeric:tabular-nums;cursor:default}
.fs-time.is-selected{background:var(--fs-primary);color:var(--fs-on-primary);font-weight:600}`;

/**
 * Badge, kbd, avatar, and empty state: `.fs-badge` tones, `.fs-dot`, `.fs-kbd`, `.fs-avatar` and `.fs-avatars`,
 * `.fs-empty`.
 */
export const BADGE_CSS: string = `.fs-badge{display:inline-flex;align-items:center;gap:4px;flex:none;height:var(--fs-badge-h);padding:0 var(--fs-badge-pad);border-radius:var(--fs-radius-badge);background:var(--fs-muted);color:var(--fs-fg);font-size:var(--fs-badge-font-size);font-weight:var(--fs-badge-weight);line-height:1;white-space:nowrap}
.fs-badge .fs-icon{width:12px;height:12px}
.fs-badge[data-tone="outline"]{background:transparent;box-shadow:inset 0 0 0 1px var(--fs-border-strong)}
.fs-badge[data-tone="primary"]{background:var(--fs-primary);color:var(--fs-on-primary)}
.fs-badge[data-tone="success"]{--_t:var(--fs-success);background:var(--fs-success-subtle);color:var(--fs-on-success-subtle)}
.fs-badge[data-tone="warning"]{--_t:var(--fs-warning);background:var(--fs-warning-subtle);color:var(--fs-on-warning-subtle)}
.fs-badge[data-tone="danger"]{--_t:var(--fs-danger);background:var(--fs-danger-subtle);color:var(--fs-on-danger-subtle)}
.fs-badge[data-tone="info"]{--_t:var(--fs-info);background:var(--fs-info-subtle);color:var(--fs-on-info-subtle)}
.fs-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--_t,currentColor)}
.fs-kbds{display:inline-flex;gap:2px}
.fs-kbd{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 4px;border:var(--fs-kbd-border-width) solid var(--fs-border);border-radius:var(--fs-radius-kbd);background:var(--fs-kbd-bg);box-shadow:var(--fs-kbd-shadow);color:var(--fs-muted-fg);font-family:var(--fs-font);font-size:11px;font-weight:500;line-height:1}
.fs-avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;border-radius:var(--fs-radius-avatar);background:var(--_c,var(--fs-muted));color:var(--_on,var(--fs-fg));font-size:11px;font-weight:600;letter-spacing:0.02em;line-height:1;user-select:none}
.fs-avatar[data-size="xs"]{width:20px;height:20px;font-size:9px}
.fs-avatar[data-size="sm"]{width:24px;height:24px;font-size:10px}
.fs-avatar[data-size="lg"]{width:36px;height:36px;font-size:13px}
.fs-avatar.is-more{background:var(--fs-muted);color:var(--fs-fg)}
.fs-avatars{display:inline-flex}
.fs-avatars > .fs-avatar{box-shadow:0 0 0 2px var(--fs-card-bg,var(--fs-bg))}
.fs-avatars > .fs-avatar + .fs-avatar{margin-inline-start:max(var(--fs-avatar-overlap),min(calc(var(--fs-avatar-overlap) + 2px),0px))}
.fs-empty{box-sizing:border-box;display:grid;justify-items:center;gap:8px;width:100%;max-width:338px;padding:24px;border:1px dashed var(--fs-border-strong);border-radius:var(--fs-radius-card);text-align:center}
.fs-empty-icon{width:40px;height:40px;padding:10px;margin-bottom:4px;border-radius:var(--fs-radius-control);background:var(--fs-muted);color:var(--fs-muted-fg)}
.fs-empty-title{font-size:14px;font-weight:600}
.fs-empty-desc{color:var(--fs-muted-fg);font-size:13px}
.fs-empty-actions{display:flex;gap:8px;margin-top:8px}`;
