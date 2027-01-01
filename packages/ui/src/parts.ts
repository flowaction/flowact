// Every component that is one element, a class and a few attributes. The four framework packages turn each
// constant into a component, so what stands here is the whole component. Rules read `--fs-*` tokens only.
// The framework lists are generated from these constants.
import { BADGE_CSS, SURFACE_CSS } from '@flowact/ui-css';
import { ATTACHMENT_CSS } from './attachment.ts';
import { BUBBLE_CSS, MARKER_CSS, MESSAGE_CSS, SHIMMER_CSS, TRACE_CSS, type BubbleVariant, type Side } from './chat.ts';
import { FORM_FIELD_CSS } from './field.ts';
import { INPUT_GROUP_CSS } from './input.ts';
import { LABEL_MESSAGES, type LabelMessages } from './labels.ts';
import { ICON_SLOT_CSS } from './style.ts';
import type { Attrs, ButtonSize, ButtonVariant, Tone } from './types.ts';

/** One value, or one value per container width: `{ base: 1, md: 2, lg: 4 }`. The widths are 480, 640 and 960 px. */
export type Responsive<T> = T | { readonly base?: T; readonly sm?: T; readonly md?: T; readonly lg?: T };
/** Steps of 4 px. */
export type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;
export type Columns = 1 | 2 | 3 | 4 | 5 | 6 | 8 | 12;

export interface Part<P extends object = object> {
  readonly tag: string;
  readonly class: string;
  /** Props that become a `data-` attribute of the same name. */
  readonly data: readonly (keyof P & string)[];
  /** Props `attrs` reads. They do not reach the element by themselves. */
  readonly own: readonly (keyof P & string)[];
  readonly css: readonly string[];
  readonly attrs?: (props: P) => Attrs;
  /** What its `label` says without one. */
  readonly word?: keyof LabelMessages;
}

/** The props of a part, `PartProps<typeof BadgePart>`. */
export type PartProps<T> = T extends Part<infer P> ? P : never;

const WIDTHS = { sm: 480, md: 640, lg: 960 } as const;
/** The rules of one responsive attribute: the plain value, then the value per container width. */
const steps = (cls: string, name: string, values: readonly number[], rule: (value: number) => string): string =>
  values.map((v) => `.${cls}[data-${name}="${v}"]{${rule(v)}}`).join('') +
  Object.entries(WIDTHS)
    .map(([width, px]) => `@container (min-width:${px}px){${values.map((v) => `.${cls}[data-${name}-${width}="${v}"]{${rule(v)}}`).join('')}}`)
    .join('');

const GAPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12];
const COLUMNS = [1, 2, 3, 4, 5, 6, 8, 12];
const gap = (v: number) => `gap:${v * 4}px`;

const HIDDEN = '.fs-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}';

export const SPINNER_CSS =
  '.fs-spinner{display:inline-block;flex:none;box-sizing:border-box;width:16px;height:16px;border:2px solid currentColor;border-inline-end-color:transparent;border-radius:50%;animation:fs-spinner 800ms linear infinite}' +
  '.fs-spinner[data-size="sm"]{width:12px;height:12px}.fs-spinner[data-size="lg"]{width:24px;height:24px;border-width:3px}' +
  '@keyframes fs-spinner{to{transform:rotate(360deg)}}@keyframes fs-spinner-fade{50%{opacity:.35}}' +
  '@media (prefers-reduced-motion:reduce){.fs-spinner{animation:fs-spinner-fade 2s ease-in-out infinite}}';

const LAYOUT_CSS = /* @__PURE__ */ (() =>
  '.fs-stack{display:flex;flex-direction:column;gap:12px;min-width:0}.fs-stack[data-direction="row"]{flex-direction:row}.fs-stack[data-wrap]{flex-wrap:wrap}' +
  Object.entries(WIDTHS).map(([w, px]) => `@container (min-width:${px}px){.fs-stack[data-direction-${w}="row"]{flex-direction:row}.fs-stack[data-direction-${w}="column"]{flex-direction:column}}`).join('') +
  '.fs-stack[data-align="start"]{align-items:flex-start}.fs-stack[data-align="center"]{align-items:center}.fs-stack[data-align="end"]{align-items:flex-end}.fs-stack[data-align="baseline"]{align-items:baseline}' +
  '.fs-stack[data-justify="center"]{justify-content:center}.fs-stack[data-justify="end"]{justify-content:flex-end}.fs-stack[data-justify="between"]{justify-content:space-between}' +
  steps('fs-stack', 'gap', GAPS, gap) +
  '.fs-columns{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);min-width:0}' +
  steps('fs-columns', 'columns', COLUMNS, (v) => `grid-template-columns:repeat(${v},minmax(0,1fr))`) +
  steps('fs-columns', 'gap', GAPS, gap) +
  '.fs-column{min-width:0}' +
  steps('fs-column', 'span', COLUMNS, (v) => `grid-column:span ${v}`) +
  '.fs-container{container-type:inline-size;box-sizing:border-box;width:100%;max-width:1200px;margin-inline:auto;padding-inline:16px}' +
  '.fs-container[data-size="sm"]{max-width:480px}.fs-container[data-size="md"]{max-width:768px}.fs-container[data-size="full"]{max-width:none}' +
  '.fs-ratio{position:relative;overflow:hidden;aspect-ratio:16/9}.fs-ratio > *{width:100%;height:100%;object-fit:cover}' +
  ['1/1', '4/3', '3/4', '21/9'].map((r) => `.fs-ratio[data-ratio="${r}"]{aspect-ratio:${r}}`).join(''))();

const TEXT_CSS = /* @__PURE__ */ (() =>
  '.fs-heading{margin:0;color:var(--fs-fg);font-family:var(--fs-font-heading);font-size:20px;font-weight:600;line-height:1.3;text-wrap:balance}' +
  '.fs-heading[data-size="1"]{font-size:32px;line-height:1.15}.fs-heading[data-size="2"]{font-size:24px;line-height:1.25}.fs-heading[data-size="4"]{font-size:16px}' +
  '.fs-text{margin:0;color:var(--fs-fg);font-size:14px;line-height:1.55}.fs-text[data-size="xs"]{font-size:12px}.fs-text[data-size="sm"]{font-size:13px}.fs-text[data-size="lg"]{font-size:18px}' +
  '.fs-text[data-tone="muted"]{color:var(--fs-muted-fg)}.fs-text[data-tone="danger"]{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}.fs-text[data-weight="medium"]{font-weight:500}.fs-text[data-weight="bold"]{font-weight:600}' +
  '.fs-text[data-clamp]{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden}' +
  [1, 2, 3, 4, 5, 6].map((n) => `.fs-text[data-clamp="${n}"]{-webkit-line-clamp:${n}}`).join('') +
  '.fs-code,.fs-prose code{padding:1px 4px;border-radius:4px;background:var(--fs-muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em}' +
  '.fs-prose{color:var(--fs-fg);font-size:14px;line-height:1.65}.fs-prose > * + *{margin-block-start:1em}.fs-prose :is(h1,h2,h3,h4){font-family:var(--fs-font-heading);font-weight:600;line-height:1.3;margin-block:1.5em .5em}' +
  '.fs-prose h1{font-size:32px}.fs-prose h2{font-size:24px}.fs-prose h3{font-size:20px}.fs-prose h4{font-size:16px}.fs-prose :is(ul,ol){padding-inline-start:1.5em}.fs-prose a{color:var(--fs-accent)}' +
  '.fs-prose blockquote{margin-inline:0;padding-inline-start:1em;border-inline-start:3px solid var(--fs-border-strong);color:var(--fs-muted-fg)}.fs-prose pre{overflow:auto;padding:12px;border-radius:var(--fs-radius-card);background:var(--fs-muted)}.fs-prose pre code{padding:0;background:none}' +
  '.fs-prose table{border-collapse:collapse}.fs-prose :is(th,td){padding:6px 10px;border:1px solid var(--fs-border);text-align:start}' +
  '.fs-link{color:var(--fs-accent);text-decoration:underline;text-underline-offset:3px;border-radius:2px}.fs-link[data-underline="hover"]:not(:hover),.fs-link[data-underline="none"]{text-decoration:none}.fs-link:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
  '.fs-link[target="_blank"]::after{content:"\\2197" / "";margin-inline-start:2px;font-size:.85em}')();

const LINE_CSS =
  '.fs-separator{flex:none;align-self:stretch;border:0;margin:0;height:1px;background:var(--fs-border)}.fs-separator[data-orientation="vertical"]{width:1px;height:auto;min-height:16px}' +
  '.fs-separator:not(:empty){display:flex;align-items:center;gap:12px;height:auto;background:none;color:var(--fs-muted-fg);font-size:12px}.fs-separator:not(:empty)::before,.fs-separator:not(:empty)::after{content:"";flex:1;height:1px;background:var(--fs-border)}' +
  '.fs-separator[data-dashed]{height:0;background:none;border-block-start:1px dashed var(--fs-border-strong)}@media (forced-colors:active){.fs-separator:empty{background:CanvasText}}';

const GROUP_CSS =
  '.fs-group > *{position:relative}.fs-group > :is(.fs-field,.fs-select-root):not(:first-child),.fs-group > .fs-select-root:not(:first-child) > .fs-select{margin-inline-start:calc(-1 * var(--fs-control-border-width));border-start-start-radius:0;border-end-start-radius:0}' +
  '.fs-group > .fs-field:not(:last-child),.fs-group > .fs-select-root:not(:last-child) > .fs-select{border-start-end-radius:0;border-end-end-radius:0}' +
  '.fs-group[data-orientation="vertical"]{flex-direction:column}.fs-group[data-orientation="vertical"] > .fs-btn{margin-inline-start:0;border-radius:0}.fs-group[data-orientation="vertical"] > .fs-btn:not(:first-child){margin-block-start:calc(-1 * var(--fs-control-border-width))}' +
  '.fs-group[data-orientation="vertical"] > .fs-btn:first-child{border-start-start-radius:var(--fs-radius-control);border-start-end-radius:var(--fs-radius-control)}.fs-group[data-orientation="vertical"] > .fs-btn:last-child{border-end-start-radius:var(--fs-radius-control);border-end-end-radius:var(--fs-radius-control)}' +
  '.fs-group-text{display:inline-flex;align-items:center;padding-inline:var(--fs-control-pad-md);border:var(--fs-control-border-width) solid var(--fs-outline-border);background:var(--fs-addon-bg);color:var(--fs-muted-fg);font-size:var(--fs-control-font-size)}.fs-group-text:first-child{border-inline-end:0;border-start-start-radius:var(--fs-radius-control);border-end-start-radius:var(--fs-radius-control)}.fs-group-text:last-child{border-inline-start:0;border-start-end-radius:var(--fs-radius-control);border-end-end-radius:var(--fs-radius-control)}';

const BADGE_LOOKS = /* @__PURE__ */ (() =>
  'a.fs-badge{text-decoration:none}a.fs-badge:hover{text-decoration:underline}.fs-badge[data-size="sm"]{height:18px;padding-inline:5px;font-size:11px}' +
  (['success', 'warning', 'danger', 'info'] as const).map((t) => `.fs-badge[data-tone="${t}"][data-variant="outline"]{color:var(--fs-on-${t}-subtle);box-shadow:inset 0 0 0 1px var(--fs-${t})}`).join('') +
  '.fs-badge[data-tone="primary"][data-variant="outline"]{color:var(--fs-accent);box-shadow:inset 0 0 0 1px var(--fs-primary)}.fs-badge[data-variant="outline"]:not([data-tone]){box-shadow:inset 0 0 0 1px var(--fs-border-strong)}.fs-badge[data-variant="outline"]{background:transparent}' +
  '.fs-badge[data-tone="danger"][data-variant="solid"]{background:var(--fs-danger);color:var(--fs-on-danger)}.fs-badge[data-variant="solid"]:is([data-tone="success"],[data-tone="warning"],[data-tone="info"]){background:color-mix(in oklab,var(--_t) 60%,#000);color:#fff}')();

const CARD_CSS =
  '.fs-card{overflow:clip}.fs-card[data-size="sm"]{--fs-card-pad:12px}.fs-card > .fs-card-head{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:12px;row-gap:0}.fs-card > .fs-card-body:first-child{padding-block-start:var(--fs-card-pad)}.fs-card-head > *{grid-column:1}.fs-card-head > .fs-card-action{grid-column:2;grid-row:1 / span 2}.fs-card-title{margin:0}.fs-card-desc{margin-block-end:0}.fs-card-media{display:block;width:100%;object-fit:cover}' +
  '.fs-card:has(.fs-card-cover){position:relative}.fs-card-cover::after{content:"";position:absolute;inset:0}.fs-card:has(.fs-card-cover) :is(button,a:not(.fs-card-cover)){position:relative;z-index:1}';

const ALERT_CSS = /* @__PURE__ */ (() =>
  '.fs-alert{--_t:var(--fs-border-strong);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;padding:12px 14px;border:1px solid var(--fs-border);border-inline-start:3px solid var(--_t);border-radius:var(--fs-radius-card);background:var(--fs-card-bg);color:var(--fs-fg);font-size:13px;line-height:1.5}' +
  '.fs-alert:has(> .fs-icon:first-child){grid-template-columns:auto minmax(0,1fr) auto}.fs-alert > .fs-icon{margin-block-start:2px;color:var(--_t)}.fs-alert > :is(.fs-alert-title,.fs-alert-desc){grid-column:1}.fs-alert:has(> .fs-icon:first-child) > :is(.fs-alert-title,.fs-alert-desc){grid-column:2}.fs-alert-title{font-weight:600}.fs-alert-desc{color:var(--fs-muted-fg)}.fs-alert > .fs-alert-actions{grid-column:-2;grid-row:1 / span 2;display:flex;flex-wrap:wrap;align-items:center;gap:8px}' +
  // Limit: the window's width, not the alert's; `container-type` would give an alert in a shrink-to-fit box no width.
  '@media (max-width:480px){.fs-alert > .fs-alert-actions{grid-column:1 / -1;grid-row:auto;margin-block-start:4px}}' +
  (['success', 'warning', 'danger', 'info'] as const).map((t) => `.fs-alert[data-tone="${t}"]{--_t:var(--fs-${t});background:var(--fs-${t}-subtle)}.fs-alert[data-tone="${t}"] .fs-alert-desc{color:inherit}`).join(''))();

const BANNER_CSS = /* @__PURE__ */ (() =>
  '.fs-banner{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 12px;box-sizing:border-box;width:100%;min-height:var(--fs-control-lg);padding:6px 16px;border-block-end:1px solid var(--fs-border);background:var(--fs-muted);color:var(--fs-fg);font-size:13px;line-height:1.45}.fs-banner[data-sticky]{position:sticky;inset-block-start:0;z-index:2}' +
  '.fs-banner-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.fs-banner .fs-link{color:inherit;text-decoration:underline}' +
  '.fs-banner[data-tone="primary"]{border-color:transparent;background:var(--fs-primary);color:var(--fs-on-primary)}.fs-banner[data-tone="primary"] .fs-btn[data-variant="ghost"]{--_fg:currentColor}' +
  // A preset's subtle color may let the page through, and a sticky banner has the page under it.
  (['success', 'warning', 'danger', 'info'] as const).map((t) => `.fs-banner[data-tone="${t}"]{background:linear-gradient(var(--fs-${t}-subtle),var(--fs-${t}-subtle)) var(--fs-bg)}`).join(''))();

const SKELETON_CSS =
  '.fs-skeleton{display:block;min-height:14px;border-radius:var(--fs-radius-item);background:var(--fs-muted);color:transparent;animation:fs-skeleton 1.6s ease-in-out infinite}.fs-skeleton > *{visibility:hidden}.fs-skeleton[data-shape="circle"]{width:36px;height:36px;border-radius:50%}.fs-skeleton[data-still]{animation:none}@keyframes fs-skeleton{50%{opacity:.5}}@media (prefers-reduced-motion:reduce){.fs-skeleton{animation:none}}@media (forced-colors:active){.fs-skeleton{border:1px solid GrayText}}';

const TABLE_CSS =
  '.fs-table-scroll{position:relative;overflow:auto;max-width:100%}.fs-table{width:100%;border-collapse:separate;border-spacing:0;color:var(--fs-fg);font-size:13px}.fs-table :is(th,td){padding:10px 12px;border-block-end:1px solid var(--fs-border);text-align:start;vertical-align:middle}.fs-table[data-size="sm"] :is(th,td){padding:6px 10px}.fs-table th{color:var(--fs-muted-fg);font-weight:500;white-space:nowrap}' +
  '.fs-table tbody tr:hover{background:var(--fs-item-active-bg)}.fs-table tr[data-selected],.fs-table tr[aria-selected="true"]{background:var(--fs-selected-bg)}.fs-table tr:is([data-selected],[aria-selected="true"]) > :first-child{box-shadow:inset var(--fs-selected-bar) 0 var(--fs-selection-line,var(--fs-primary))}.fs-table tr:is([data-selected],[aria-selected="true"]) > :first-child:dir(rtl){box-shadow:inset calc(-1 * var(--fs-selected-bar)) 0 var(--fs-selection-line,var(--fs-primary))}@media (forced-colors:active){.fs-table tr:is([data-selected],[aria-selected="true"]){outline:2px solid Highlight;outline-offset:-2px}}.fs-table[data-sticky] thead th{position:sticky;inset-block-start:0;z-index:1;background:var(--fs-bg)}.fs-table caption{padding:8px 12px;color:var(--fs-muted-fg);caption-side:bottom;text-align:start}.fs-table :is(th,td)[data-align="end"]{text-align:end;font-variant-numeric:tabular-nums}.fs-table :is(th,td)[data-align="center"]{text-align:center}.fs-table th[aria-sort="ascending"]::after{content:" \\2191" / ""}.fs-table th[aria-sort="descending"]::after{content:" \\2193" / ""}.fs-table tfoot td{font-weight:500}.fs-table th > .fs-btn{padding-inline:6px;margin-inline:-7px}';

const CRUMB_CSS =
  '.fs-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0;padding:0;list-style:none;color:var(--fs-muted-fg);font-size:13px}.fs-crumb{display:inline-flex;align-items:center;gap:6px}.fs-crumb:not(:last-child)::after{content:"/" / "";opacity:.6}.fs-crumb a{color:inherit;text-decoration:none}.fs-crumb a:hover{color:var(--fs-fg);text-decoration:underline}.fs-crumb [aria-current]{color:var(--fs-fg)}';

const ITEM_CSS =
  '.fs-entry{position:relative;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:12px;width:100%;min-width:0;padding:12px 14px;border:1px solid transparent;border-radius:var(--fs-radius-card);color:var(--fs-fg);font-size:14px;line-height:1.4;text-align:start;text-decoration:none}' +
  '.fs-entry[data-size="sm"]{gap:10px;padding:8px 10px;font-size:13px}.fs-entry[data-size="xs"]{gap:8px;padding:4px 8px;font-size:13px}.fs-entry[data-variant="outline"]{border-color:var(--fs-border);background:var(--fs-card-bg)}.fs-entry[data-variant="muted"]{background:var(--fs-muted)}' +
  'a.fs-entry:hover,.fs-entry:has(.fs-entry-cover):hover{background:var(--fs-item-active-bg)}a.fs-entry:focus-visible,.fs-entry:has(.fs-entry-cover:focus-visible){outline:2px solid var(--fs-ring);outline-offset:-2px}' +
  '.fs-entry-cover{color:inherit;text-decoration:none;outline:none}.fs-entry-cover::after{content:"";position:absolute;inset:0}.fs-entry:has(.fs-entry-cover) :is(button,input,a:not(.fs-entry-cover)){position:relative;z-index:1}' +
  '.fs-entry-media{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:8px}.fs-entry:has(.fs-entry-desc) > .fs-entry-media{align-self:flex-start}.fs-entry-media:is([data-variant="icon"],[data-variant="image"]){box-sizing:border-box;width:36px;height:36px;border-radius:var(--fs-radius-control);overflow:hidden}.fs-entry-media[data-variant="icon"]{border:1px solid var(--fs-border);background:var(--fs-muted)}.fs-entry-media[data-variant="image"] img{width:100%;height:100%;object-fit:cover}.fs-entry[data-size="xs"] > .fs-entry-media[data-variant]{width:24px;height:24px}' +
  '.fs-entry-body{flex:1 1 0;display:grid;gap:2px;min-width:0}.fs-entry-body + .fs-entry-body{flex:none}.fs-entry-title{display:flex;align-items:center;gap:8px;min-width:0;font-weight:500}.fs-entry-desc{margin:0;color:var(--fs-muted-fg);font-size:13px}p.fs-entry-desc{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.fs-entry-actions{display:flex;align-items:center;gap:8px}.fs-entry-edge{flex:1 0 100%;display:flex;align-items:center;justify-content:space-between;gap:8px}' +
  '.fs-entries{display:grid;gap:8px;min-width:0;margin:0;padding:0;list-style:none}.fs-entries[data-divided]{gap:0;border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);overflow:clip}.fs-entries[data-divided] > :not(:first-child){border-block-start:1px solid var(--fs-border)}.fs-entries[data-divided] .fs-entry{border-width:0;border-radius:0}';

const DATA_CSS =
  '.fs-data{display:grid;grid-template-columns:minmax(auto,max-content) minmax(0,1fr);gap:10px 24px;min-width:0;margin:0;color:var(--fs-fg);font-size:14px;line-height:1.45}.fs-data[data-size="sm"]{gap:6px 16px;font-size:13px}.fs-data[data-size="lg"]{gap:14px 32px;font-size:16px}' +
  '.fs-data-row{grid-column:1/-1;display:grid;grid-template-columns:subgrid;align-items:baseline;min-width:0}.fs-data-label{color:var(--fs-muted-fg)}.fs-data-value{min-width:0;margin:0;overflow-wrap:anywhere}' +
  '.fs-data[data-orientation="vertical"]{grid-template-columns:minmax(0,1fr)}.fs-data[data-orientation="vertical"] > .fs-data-row{row-gap:2px}.fs-data[data-orientation="vertical"] .fs-data-label{font-size:.9em}' +
  '.fs-data[data-divided]{row-gap:0}.fs-data[data-divided] > .fs-data-row{padding-block:10px}.fs-data[data-divided][data-size="sm"] > .fs-data-row{padding-block:6px}.fs-data[data-divided] > .fs-data-row:not(:last-child){border-block-end:1px solid var(--fs-border)}';

const STAT_CSS =
  '.fs-stat{display:grid;justify-items:start;gap:4px;min-width:0;margin:0;color:var(--fs-fg)}.fs-stat > dd{margin:0}.fs-stat-label{display:flex;align-items:center;gap:6px;color:var(--fs-muted-fg);font-size:13px;font-weight:500}.fs-stat-value{display:flex;align-items:baseline;gap:4px;font-family:var(--fs-font-heading);font-size:28px;font-weight:600;line-height:1.15;font-variant-numeric:tabular-nums}.fs-stat-unit{color:var(--fs-muted-fg);font-size:.5em;font-weight:500}.fs-stat-desc{color:var(--fs-muted-fg);font-size:12px}' +
  '.fs-stat[data-size="sm"] > .fs-stat-value{font-size:20px}.fs-stat[data-size="lg"] > .fs-stat-value{font-size:36px}' +
  '.fs-stat-change{color:var(--fs-muted-fg);font-size:13px;font-weight:500;font-variant-numeric:tabular-nums}.fs-stat-change[data-tone="success"]{color:color-mix(in oklab,var(--fs-success) 60%,var(--fs-fg))}.fs-stat-change[data-tone="danger"]{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}.fs-stat-change[data-direction="up"]::before{content:"\\2191 " / ""}.fs-stat-change[data-direction="down"]::before{content:"\\2193 " / ""}';

// Three places per event, by number: the marker, the text and what stands across from it. Turned sideways the same numbers are rows.
const EVENT_CSS = /* @__PURE__ */ (() =>
  '.fs-evts{display:grid;min-width:0;margin:0;padding:0;list-style:none;color:var(--fs-fg);font-size:14px;line-height:1.45}.fs-evt{--_t:var(--fs-border-strong);--_mark:1;--_body:2;--_side:1;--_cols:24px minmax(0,1fr);--_from:18px;position:relative;display:grid;grid-template-columns:var(--_cols);column-gap:12px;padding-block-end:20px}.fs-evt:last-child{padding-block-end:0}.fs-evt:has(> .fs-evt-mark:not(:empty)){--_from:28px}' +
  '.fs-evts[data-align="end"] > .fs-evt{--_mark:2;--_body:1;--_side:3;--_cols:minmax(0,1fr) 24px}.fs-evts:is([data-align="alternate"],:has(> .fs-evt > .fs-evt-side)) > .fs-evt{--_mark:2;--_cols:minmax(0,1fr) 24px minmax(0,1fr)}.fs-evts:is([data-align="alternate"],:not([data-align="end"]):has(> .fs-evt > .fs-evt-side)) > .fs-evt{--_body:3;--_side:1}.fs-evts[data-align="alternate"][data-align] > .fs-evt:nth-child(even){--_body:1;--_side:3}' +
  '.fs-evt::before{content:"";grid-column:var(--_mark);grid-row:1;justify-self:center;width:2px;margin-block:var(--_from) -16px;border-radius:1px;background:var(--fs-border)}.fs-evt:last-child::before{display:none}' +
  '.fs-evt-mark{grid-column:var(--_mark);grid-row:1;justify-self:center;align-self:start;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;border:2px solid var(--_t);border-radius:99px;background:var(--fs-bg);color:var(--fs-fg);font-size:11px;font-weight:600}.fs-evt-mark:empty{min-width:0;width:10px;height:10px;margin-block-start:5px;background:var(--_t)}.fs-evt-mark > .fs-icon{--fs-icon-size:14px}.fs-evt-mark:has(> .fs-avatar){border:0}.fs-evt-mark > .fs-avatar{width:24px;height:24px}' +
  '.fs-evt-body{grid-column:var(--_body);grid-row:1;display:grid;align-content:start;gap:2px;min-width:0}.fs-evt-side{grid-column:var(--_side);grid-row:1;min-width:0;color:var(--fs-muted-fg);font-size:13px;text-align:end}.fs-evts[data-align="end"] > .fs-evt > .fs-evt-body,.fs-evts[data-align="alternate"] > .fs-evt:nth-child(even) > .fs-evt-body{text-align:end}.fs-evts[data-align="end"] > .fs-evt > .fs-evt-side,.fs-evts[data-align="alternate"] > .fs-evt:nth-child(even) > .fs-evt-side{text-align:start}' +
  '.fs-evt-title{font-weight:500}.fs-evt-time{color:var(--fs-muted-fg);font-size:12px;font-variant-numeric:tabular-nums}.fs-evt-desc{margin:0;color:var(--fs-muted-fg);font-size:13px}' +
  (['primary', 'success', 'warning', 'danger', 'info'] as const).map((t) => `.fs-evt[data-tone="${t}"]{--_t:var(--fs-${t})}`).join('') +
  '.fs-evts[data-orientation="horizontal"]{grid-auto-flow:column;grid-auto-columns:minmax(140px,1fr);grid-template-rows:auto 24px auto;row-gap:6px;overflow-x:auto;scrollbar-width:thin}.fs-evts[data-orientation="horizontal"]:focus-visible{outline:2px solid var(--fs-ring);outline-offset:2px}.fs-evts[data-orientation="horizontal"] > .fs-evt{grid-template-columns:minmax(0,1fr);--_from:16px;grid-row:1/-1;grid-template-rows:subgrid;padding:0}.fs-evts[data-orientation="horizontal"] > .fs-evt:has(> .fs-evt-mark:not(:empty)){--_from:30px}' +
  '.fs-evts[data-orientation="horizontal"] > .fs-evt::before{grid-area:2/1;align-self:center;justify-self:stretch;width:auto;height:2px;margin:0;margin-inline:var(--_from) 6px}.fs-evts[data-orientation="horizontal"] > .fs-evt > .fs-evt-mark{grid-area:2/1;justify-self:start;align-self:center;margin:0}' +
  '.fs-evts[data-orientation="horizontal"] > .fs-evt > .fs-evt-body{grid-area:3/1;padding-inline-end:16px;text-align:start}.fs-evts[data-orientation="horizontal"] > .fs-evt > .fs-evt-side{grid-area:1/1;align-self:end;padding-inline-end:16px;text-align:start}.fs-evts[data-orientation="horizontal"]:is([data-align="end"]) > .fs-evt > .fs-evt-body,.fs-evts[data-orientation="horizontal"][data-align="alternate"] > .fs-evt:nth-child(even) > .fs-evt-body{grid-row:1;align-self:end}.fs-evts[data-orientation="horizontal"]:is([data-align="end"]) > .fs-evt > .fs-evt-side,.fs-evts[data-orientation="horizontal"][data-align="alternate"] > .fs-evt:nth-child(even) > .fs-evt-side{grid-row:3;align-self:start}' +
  '@media (forced-colors:active){.fs-evt::before,.fs-evt-mark:empty{forced-color-adjust:none;background:CanvasText}}')();


type Options<P extends object> = Partial<Pick<Part<P>, 'data' | 'own' | 'css' | 'attrs' | 'word'>>;
/** `part<Props>()('span', 'fs-badge', …)`: the props come first, the rest is inferred. */
const part =
  <P extends object = object>() =>
  (tag: string, cls: string, options: Options<P> = {}): Part<P> => ({ data: [], own: [], css: [], ...options, tag, class: cls });

const named = (props: { label?: string }): Attrs => (props.label ? { role: 'img', 'aria-label': props.label } : { 'aria-hidden': 'true' });
const card = { css: [CARD_CSS] };
const badge = { css: [BADGE_CSS] };
const table = { css: [TABLE_CSS] };
const entry = { css: [ITEM_CSS] };
const moment = { css: [EVENT_CSS] };
const message = { css: [MESSAGE_CSS] };
const live = (props: { live?: 'polite' | 'assertive' }): Attrs => ({ role: props.live === 'assertive' ? 'alert' : props.live === 'polite' ? 'status' : undefined });
type Align = { align?: 'start' | 'center' | 'end' };

// One constant per component, so an app carries only the ones it draws.
// Pressing
export const ButtonLinkPart = /* @__PURE__ */ part<{ variant?: ButtonVariant; size?: ButtonSize; tone?: 'danger' }>()('a', 'fs-btn', {
  own: ['variant', 'size', 'tone'],
  attrs: (props) => buttonLook(props),
});
export const ButtonGroupPart = /* @__PURE__ */ part<{ orientation?: 'horizontal' | 'vertical' }>()('div', 'fs-group', { data: ['orientation'], css: [GROUP_CSS], attrs: () => ({ role: 'group' }) });
export const ButtonGroupTextPart = /* @__PURE__ */ part()('span', 'fs-group-text', { css: [GROUP_CSS] });
export const LinkPart = /* @__PURE__ */ part<{ underline?: 'always' | 'hover' | 'none' }>()('a', 'fs-link', { data: ['underline'], css: [TEXT_CSS] });

// Ground
export const IconPart = /* @__PURE__ */ part<{ size?: 'sm' | 'md' | 'lg' | 'xl'; label?: string; flip?: boolean }>()('span', 'fs-icon fs-icon-slot', { data: ['size', 'flip'], own: ['label'], css: [ICON_SLOT_CSS], attrs: named });
export const SpinnerPart = /* @__PURE__ */ part<{ size?: 'sm' | 'md' | 'lg'; label?: string }>()('span', 'fs-spinner', {
  data: ['size'],
  own: ['label'],
  css: [SPINNER_CSS],
  // `label=""` hides it, for a spinner beside a text that already says so.
  word: 'loading',
  attrs: (props) => named({ label: props.label ?? LABEL_MESSAGES.loading }),
});
export const SeparatorPart = /* @__PURE__ */ part<{ orientation?: 'horizontal' | 'vertical'; decorative?: boolean; dashed?: boolean }>()('div', 'fs-separator', {
  data: ['orientation', 'dashed'],
  own: ['decorative'],
  css: [LINE_CSS],
  // A decorative line says nothing by itself; hiding it would hide the text a line can carry.
  attrs: (props) => (props.decorative === false ? { role: 'separator', 'aria-orientation': props.orientation === 'vertical' ? 'vertical' : undefined } : {}),
});
export const KbdPart = /* @__PURE__ */ part()('kbd', 'fs-kbd', badge);
export const KbdGroupPart = /* @__PURE__ */ part()('kbd', 'fs-kbds', badge);
export const VisuallyHiddenPart = /* @__PURE__ */ part()('span', 'fs-sr', { css: [HIDDEN] });

// Text
export const HeadingPart = /* @__PURE__ */ part<{ size?: 1 | 2 | 3 | 4 }>()('h2', 'fs-heading', { data: ['size'], css: [TEXT_CSS] });
export const TextPart = /* @__PURE__ */ part<{ size?: 'xs' | 'sm' | 'md' | 'lg'; tone?: 'muted' | 'danger'; weight?: 'medium' | 'bold'; clamp?: 1 | 2 | 3 | 4 | 5 | 6 }>()('p', 'fs-text', { data: ['size', 'tone', 'weight', 'clamp'], css: [TEXT_CSS] });
export const CodePart = /* @__PURE__ */ part()('code', 'fs-code', { css: [TEXT_CSS] });
export const ProsePart = /* @__PURE__ */ part()('div', 'fs-prose', { css: [TEXT_CSS] });

// Layout. `Columns`, not `Grid`: the product already has a data grid of that name.
export const StackPart = /* @__PURE__ */ part<{ direction?: Responsive<'row' | 'column'>; gap?: Responsive<Gap>; align?: 'start' | 'center' | 'end' | 'baseline'; justify?: 'center' | 'end' | 'between'; wrap?: boolean }>()('div', 'fs-stack', {
  data: ['direction', 'gap', 'align', 'justify', 'wrap'],
  css: [LAYOUT_CSS],
});
export const ColumnsPart = /* @__PURE__ */ part<{ columns?: Responsive<Columns>; gap?: Responsive<Gap> }>()('div', 'fs-columns', { data: ['columns', 'gap'], css: [LAYOUT_CSS] });
export const ColumnPart = /* @__PURE__ */ part<{ span?: Responsive<Columns> }>()('div', 'fs-column', { data: ['span'], css: [LAYOUT_CSS] });
/** Also the box the responsive values of `Stack` and `Columns` measure. */
export const ContainerPart = /* @__PURE__ */ part<{ size?: 'sm' | 'md' | 'lg' | 'full' }>()('div', 'fs-container', { data: ['size'], css: [LAYOUT_CSS] });
export const AspectRatioPart = /* @__PURE__ */ part<{ ratio?: '1/1' | '4/3' | '3/4' | '16/9' | '21/9' }>()('div', 'fs-ratio', { data: ['ratio'], css: [LAYOUT_CSS] });

// Content
export const BadgePart = /* @__PURE__ */ part<{ tone?: Tone; variant?: 'solid' | 'soft' | 'outline'; size?: 'sm' | 'md' }>()('span', 'fs-badge', { data: ['tone', 'variant', 'size'], css: [BADGE_CSS, BADGE_LOOKS] });
export const CardPart = /* @__PURE__ */ part<{ size?: 'sm' | 'md' }>()('div', 'fs-card', { data: ['size'], css: [SURFACE_CSS, CARD_CSS] });
export const CardHeaderPart = /* @__PURE__ */ part()('div', 'fs-card-head', card);
export const CardTitlePart = /* @__PURE__ */ part()('h3', 'fs-card-title', card);
export const CardDescriptionPart = /* @__PURE__ */ part()('p', 'fs-card-desc', card);
export const CardActionPart = /* @__PURE__ */ part()('div', 'fs-card-action', card);
export const CardContentPart = /* @__PURE__ */ part()('div', 'fs-card-body', card);
export const CardFooterPart = /* @__PURE__ */ part()('div', 'fs-card-foot', card);
export const CardMediaPart = /* @__PURE__ */ part()('img', 'fs-card-media', card);
/** The one link of a card. Its press area covers the card, and its name stays its own text. */
export const CardLinkPart = /* @__PURE__ */ part()('a', 'fs-card-cover', card);
export const EmptyPart = /* @__PURE__ */ part()('div', 'fs-empty', badge);
export const EmptyIconPart = /* @__PURE__ */ part()('div', 'fs-empty-icon', badge);
export const EmptyTitlePart = /* @__PURE__ */ part()('div', 'fs-empty-title', badge);
export const EmptyDescriptionPart = /* @__PURE__ */ part()('div', 'fs-empty-desc', badge);
export const EmptyActionsPart = /* @__PURE__ */ part()('div', 'fs-empty-actions', badge);
/** `live` reads it out when it appears: `assertive` for an error, `polite` for the rest. */
export const AlertPart = /* @__PURE__ */ part<{ tone?: Exclude<Tone, 'primary'>; live?: 'polite' | 'assertive' }>()('div', 'fs-alert', {
  data: ['tone'],
  own: ['live'],
  css: [ALERT_CSS],
  attrs: (props) => ({ role: props.live === 'assertive' ? 'alert' : props.live === 'polite' ? 'status' : undefined }),
});
export const AlertTitlePart = /* @__PURE__ */ part()('div', 'fs-alert-title', { css: [ALERT_CSS] });
export const AlertDescriptionPart = /* @__PURE__ */ part()('div', 'fs-alert-desc', { css: [ALERT_CSS] });
export const AlertActionsPart = /* @__PURE__ */ part()('div', 'fs-alert-actions', { css: [ALERT_CSS] });
/** A line across the page. `sticky` keeps it in view, and `live` reads it out when it appears. */
export const BannerPart = /* @__PURE__ */ part<{ tone?: Tone; sticky?: boolean; live?: 'polite' | 'assertive' }>()('div', 'fs-banner', {
  data: ['tone', 'sticky'],
  own: ['live'],
  css: [BANNER_CSS],
  attrs: (props) => ({ role: props.live === 'assertive' ? 'alert' : props.live === 'polite' ? 'status' : undefined }),
});
export const BannerActionsPart = /* @__PURE__ */ part()('div', 'fs-banner-actions', { css: [BANNER_CSS] });
export const SkeletonPart = /* @__PURE__ */ part<{ shape?: 'text' | 'circle'; still?: boolean }>()('div', 'fs-skeleton', { data: ['shape', 'still'], css: [SKELETON_CSS], attrs: () => ({ 'aria-hidden': 'true' }) });

// Table
/** Name it with `label` when the page has more than one table: it is a region that takes focus. */
export const TableScrollPart = /* @__PURE__ */ part<{ label?: string }>()('div', 'fs-table-scroll', { own: ['label'], css: [TABLE_CSS], attrs: (props) => ({ tabindex: '0', role: 'region', 'aria-label': props.label ?? 'Table' }) });
export const TablePart = /* @__PURE__ */ part<{ size?: 'sm' | 'md'; sticky?: boolean }>()('table', 'fs-table', { data: ['size', 'sticky'], css: [TABLE_CSS] });
export const TableCaptionPart = /* @__PURE__ */ part()('caption', 'fs-table-caption', table);
export const TableHeaderPart = /* @__PURE__ */ part()('thead', 'fs-table-header', table);
export const TableBodyPart = /* @__PURE__ */ part()('tbody', 'fs-table-body', table);
export const TableFooterPart = /* @__PURE__ */ part()('tfoot', 'fs-table-footer', table);
export const TableRowPart = /* @__PURE__ */ part<{ selected?: boolean }>()('tr', 'fs-table-row', { data: ['selected'], css: [TABLE_CSS] });
export const TableHeadPart = /* @__PURE__ */ part<Align & { sort?: 'ascending' | 'descending' | 'none' }>()('th', 'fs-table-head', { data: ['align'], own: ['sort'], css: [TABLE_CSS], attrs: (props) => ({ scope: 'col', 'aria-sort': props.sort }) });
export const TableCellPart = /* @__PURE__ */ part<Align>()('td', 'fs-table-cell', { data: ['align'], css: [TABLE_CSS] });

// Way back
export const BreadcrumbPart = /* @__PURE__ */ part<{ label?: string }>()('nav', 'fs-breadcrumb', { own: ['label'], css: [CRUMB_CSS], word: 'breadcrumb', attrs: (props) => ({ 'aria-label': props.label ?? LABEL_MESSAGES.breadcrumb }) });
export const BreadcrumbListPart = /* @__PURE__ */ part()('ol', 'fs-crumbs', { css: [CRUMB_CSS] });
export const BreadcrumbItemPart = /* @__PURE__ */ part()('li', 'fs-crumb', { css: [CRUMB_CSS] });

// Fields
/** Stacks fields, and is what their `responsive` orientation measures. */
export const FieldGroupPart = /* @__PURE__ */ part()('div', 'fs-field-group', { css: [FORM_FIELD_CSS] });
/** Text, an icon or buttons beside the input of an InputGroup. `block` gives it a row of its own, above or below. */
export const InputGroupAddonPart = /* @__PURE__ */ part<{ block?: boolean; variant?: 'plain' | 'solid' }>()('span', 'fs-input-addon', { data: ['block', 'variant'], css: [INPUT_GROUP_CSS] });

// Rows of content
/** A list of items. Each child is an `li` that holds an `Item`. `divided` draws one box with a line between them. */
export const ItemListPart = /* @__PURE__ */ part<{ divided?: boolean }>()('ul', 'fs-entries', { data: ['divided'], css: [ITEM_CSS], attrs: () => ({ role: 'list' }) });
export const ItemPart = /* @__PURE__ */ part<{ variant?: 'plain' | 'outline' | 'muted'; size?: 'xs' | 'sm' | 'md' }>()('div', 'fs-entry', { data: ['variant', 'size'], css: [ITEM_CSS] });
export const ItemMediaPart = /* @__PURE__ */ part<{ variant?: 'plain' | 'icon' | 'image' }>()('div', 'fs-entry-media', { data: [], own: ['variant'], css: [ITEM_CSS], attrs: (props) => ({ 'data-variant': props.variant === 'plain' ? undefined : props.variant }) });
export const ItemContentPart = /* @__PURE__ */ part()('div', 'fs-entry-body', entry);
export const ItemTitlePart = /* @__PURE__ */ part()('div', 'fs-entry-title', entry);
export const ItemDescriptionPart = /* @__PURE__ */ part()('p', 'fs-entry-desc', entry);
export const ItemActionsPart = /* @__PURE__ */ part()('div', 'fs-entry-actions', entry);
/** A row of its own above the rest. */
export const ItemHeaderPart = /* @__PURE__ */ part()('div', 'fs-entry-edge', entry);
/** A row of its own below the rest. */
export const ItemFooterPart = /* @__PURE__ */ part()('div', 'fs-entry-edge', entry);
/** The one link of an item. Its press area covers the item, and buttons in `ItemActions` stay their own. */
export const ItemLinkPart = /* @__PURE__ */ part()('a', 'fs-entry-cover', entry);

// Pairs and numbers
/** Labels and values side by side, or with `vertical` the label above its value. */
export const DataListPart = /* @__PURE__ */ part<{ orientation?: 'horizontal' | 'vertical'; size?: 'sm' | 'md' | 'lg'; divided?: boolean }>()('dl', 'fs-data', { data: ['orientation', 'size', 'divided'], css: [DATA_CSS] });
export const DataListItemPart = /* @__PURE__ */ part()('div', 'fs-data-row', { css: [DATA_CSS] });
export const DataListLabelPart = /* @__PURE__ */ part()('dt', 'fs-data-label', { css: [DATA_CSS] });
export const DataListValuePart = /* @__PURE__ */ part()('dd', 'fs-data-value', { css: [DATA_CSS] });
export const StatPart = /* @__PURE__ */ part<{ size?: 'sm' | 'md' | 'lg' }>()('dl', 'fs-stat', { data: ['size'], css: [STAT_CSS] });
export const StatLabelPart = /* @__PURE__ */ part()('dt', 'fs-stat-label', { css: [STAT_CSS] });
export const StatValuePart = /* @__PURE__ */ part()('dd', 'fs-stat-value', { css: [STAT_CSS] });
export const StatUnitPart = /* @__PURE__ */ part()('span', 'fs-stat-unit', { css: [STAT_CSS] });
/** The arrow is only drawn, so the text says which way it went: `+12%`. `tone` says whether that is good. */
export const StatChangePart = /* @__PURE__ */ part<{ direction?: 'up' | 'down'; tone?: 'success' | 'danger' }>()('dd', 'fs-stat-change', { data: ['direction', 'tone'], css: [STAT_CSS] });
export const StatDescriptionPart = /* @__PURE__ */ part()('dd', 'fs-stat-desc', { css: [STAT_CSS] });

// Events over time. `EventTimeline`, not `Timeline`: the product already has a schedule of that name.
export const EventTimelinePart = /* @__PURE__ */ part<{ orientation?: 'horizontal' | 'vertical'; align?: 'start' | 'end' | 'alternate' }>()('ol', 'fs-evts', {
  data: ['orientation', 'align'],
  css: [EVENT_CSS],
  // A row that scrolls has to take focus to be scrolled with the keyboard.
  attrs: (props) => ({ role: 'list', tabindex: props.orientation === 'horizontal' ? '0' : undefined }),
});
export const EventTimelineItemPart = /* @__PURE__ */ part<{ tone?: Tone }>()('li', 'fs-evt', { data: ['tone'], css: [EVENT_CSS] });
/** Empty it is a dot. An icon, a number, a spinner or an avatar inside takes its place. */
export const EventTimelineMarkerPart = /* @__PURE__ */ part()('span', 'fs-evt-mark', moment);
export const EventTimelineContentPart = /* @__PURE__ */ part()('div', 'fs-evt-body', moment);
export const EventTimelineTitlePart = /* @__PURE__ */ part()('div', 'fs-evt-title', moment);
export const EventTimelineTimePart = /* @__PURE__ */ part()('time', 'fs-evt-time', moment);
export const EventTimelineDescriptionPart = /* @__PURE__ */ part()('p', 'fs-evt-desc', moment);
/** What stands across the line from the content, a date for instance. */
export const EventTimelineAsidePart = /* @__PURE__ */ part()('div', 'fs-evt-side', moment);

// Conversation
/** `turn` starts a turn: a MessageScroller puts it near the top. `busy` while its text still comes in, so it is read out once and whole. */
export const MessagePart = /* @__PURE__ */ part<{ side?: Side; turn?: boolean; busy?: boolean }>()('article', 'fs-message', { data: ['side', 'turn'], own: ['busy'], css: [MESSAGE_CSS], attrs: (props) => ({ 'aria-busy': props.busy ? 'true' : undefined }) });
/** Holds an avatar. Empty, it keeps the place of one. */
export const MessageAvatarPart = /* @__PURE__ */ part<{ align?: Side }>()('div', 'fs-message-avatar', { data: ['align'], css: [MESSAGE_CSS] });
export const MessageContentPart = /* @__PURE__ */ part()('div', 'fs-message-body', message);
export const MessageHeaderPart = /* @__PURE__ */ part()('div', 'fs-message-head', message);
export const MessageNamePart = /* @__PURE__ */ part()('span', 'fs-message-name', message);
export const MessageTimePart = /* @__PURE__ */ part()('time', 'fs-message-time', message);
export const MessageFooterPart = /* @__PURE__ */ part()('div', 'fs-message-foot', message);
/** Sent, read, failed: the app's own words. */
export const MessageStatusPart = /* @__PURE__ */ part<{ tone?: 'danger'; live?: 'polite' | 'assertive' }>()('span', 'fs-message-status', { data: ['tone'], own: ['live'], css: [MESSAGE_CSS], attrs: live });
/** `reveal="hover"` shows them under the pointer, on focus, and always where nothing can hover. */
export const MessageActionsPart = /* @__PURE__ */ part<{ reveal?: 'hover' | 'always' }>()('span', 'fs-message-actions', { data: ['reveal'], css: [MESSAGE_CSS], attrs: () => ({ role: 'group' }) });
/** Messages of one sender in a row. */
export const MessageGroupPart = /* @__PURE__ */ part<{ turn?: boolean }>()('div', 'fs-messages', { data: ['turn'], css: [MESSAGE_CSS] });
export const BubblePart = /* @__PURE__ */ part<{ variant?: BubbleVariant; side?: Side }>()('div', 'fs-bubble', { data: ['variant', 'side'], css: [BUBBLE_CSS] });
export const BubbleGroupPart = /* @__PURE__ */ part()('div', 'fs-bubbles', { css: [BUBBLE_CSS] });
/** Inside a bubble, on its edge. `label` names a row of signs, which is then one picture. Leave it out for buttons. */
export const BubbleReactionsPart = /* @__PURE__ */ part<{ side?: 'top' | 'bottom'; align?: Side; label?: string }>()('div', 'fs-reactions', { data: ['side', 'align'], own: ['label'], css: [BUBBLE_CSS], attrs: (props) => (props.label ? { role: 'img', 'aria-label': props.label } : {}) });
/** A date, the unread line, a system note. It carries its text between two lines unless `variant` says otherwise. */
export const MarkerPart = /* @__PURE__ */ part<{ variant?: 'plain' | 'border'; tone?: 'primary' | 'danger'; live?: 'polite' | 'assertive' }>()('div', 'fs-marker', { data: ['variant', 'tone'], own: ['live'], css: [MARKER_CSS], attrs: live });
/** A text that shines while work goes on. */
export const ShimmerPart = /* @__PURE__ */ part()('span', 'fs-shimmer', { css: [SHIMMER_CSS] });
/** Three dots while someone writes. */
export const TypingIndicatorPart = /* @__PURE__ */ part<{ label?: string }>()('span', 'fs-typing', { own: ['label'], css: [SHIMMER_CSS], word: 'typing', attrs: (props) => named({ label: props.label ?? LABEL_MESSAGES.typing }) });
/** A row of attachments that scrolls, or wraps. */
export const AttachmentGroupPart = /* @__PURE__ */ part<{ wrap?: boolean; label?: string }>()('div', 'fs-attachments', { data: ['wrap'], own: ['label'], css: [ATTACHMENT_CSS], attrs: (props) => ({ role: 'group', 'aria-label': props.label }) });
/** A list of TraceStep. */
export const TracePart = /* @__PURE__ */ part()('ol', 'fs-trace', { css: [TRACE_CSS] });

/** The look of a button, for a real button and for a link drawn as one. */
export function buttonLook(props: { variant?: ButtonVariant; size?: ButtonSize; tone?: 'danger' }): Attrs {
  const variant = props.variant ?? 'outline';
  return {
    // No data-variant is the primary look in @flowact/ui-css, as in every other component of the suite.
    'data-variant': variant === 'primary' ? (props.tone === 'danger' ? 'destructive' : undefined) : variant,
    'data-tone': props.tone,
    'data-size': props.size === 'md' ? undefined : props.size,
  };
}

/** A `data-` value: true is an empty attribute, false and undefined are none. */
const written = (value: unknown): string | true | undefined => (value === undefined || value === null || value === false ? undefined : value === true || value === '' ? true : String(value));

/** What the element of a part carries, without its class. */
export function partAttrs<P extends object>(spec: Part<P>, props: P, words?: Partial<LabelMessages>): Attrs {
  const label = spec.word && words?.[spec.word];
  const out: Record<string, string | true | undefined> = { ...spec.attrs?.(label !== undefined && (props as { label?: string }).label === undefined ? { ...props, label } : props) };
  for (const name of spec.data) {
    const value: unknown = props[name];
    if (typeof value === 'object' && value !== null) for (const [width, one] of Object.entries(value)) out[width === 'base' ? `data-${name}` : `data-${name}-${width}`] = written(one);
    else out[`data-${name}`] = written(value);
  }
  return out;
}

/** What is left for the element once the part has read its own props. */
export function partRest<P extends object>(spec: Part<P>, props: P): Record<string, unknown> {
  // A copy, and not `Object.entries`: a Svelte attachment is a prop under a symbol.
  const rest = { ...props } as Record<string, unknown>;
  for (const name of [...spec.data, ...spec.own]) delete rest[name];
  return rest;
}
