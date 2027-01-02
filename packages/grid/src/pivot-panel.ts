/**
 * The pivot settings panel: the grid's columns as fields to place on the row
 * levels, column levels, and values of a `pivot` option, by drag or by keyboard. A component of its own beside the grid:
 * `createGrid` does not reference it, so a bundle without `createPivotPanel` holds none of it.
 */
import { bucketStart, type BucketUnit, type ColumnFilter } from '@flowact/data';
import { activeIn, announce as sayIn, rootOf } from '@flowact/dom/internal';
import type { WallTime } from '@flowact/recurrence';
import type { Calculate } from './calculated.ts';
import { filterOf, localRead, setFilter, type ColumnDef, type ColumnState } from './columns.ts';
import { FILTER_STYLE, filterEditors } from './filters.ts';
import { DEFAULT_MESSAGES, DEFAULT_PIVOT_PANEL_MESSAGES, type CalculatedMessages, type PivotPanelMessages, type PivotPanelZone, type PivotTopPanelMessages } from './messages.ts';
import type { PivotTopSettings, TopSettings } from './pivot-top-settings.ts';
import { pivotCalendar } from './group.ts';
import { FNS, showsOf, type GridPivot, type GridPivotKeep, type GridPivotLevel, type GridPivotValue, type PivotShow } from './pivot.ts';
import type { GridOptions } from './grid.ts';
import { createPopup } from './popup.ts';
import { adoptStyle, THEME_FONT } from './adopt-style.ts';
import { BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { icon, ICON_STYLE, type IconMap } from '@flowact/time-editor/icons';

export interface PivotPanelOptions<R> {
  /** The grid's columns: each one is a field, in this order. */
  readonly columns: readonly ColumnDef<R>[];
  /** The grid's `pivot`, which the panel shows and changes. */
  readonly pivot: GridPivot;
  /** Gets each pivot the panel makes, to pass to the grid as its `pivot`. */
  readonly onPivotChange?: (pivot: GridPivot) => void;
  /**
   * The grid's column state, whose date filters the settings dialog changes. Give it with `onColumnStateChange`:
   * without it the panel starts from an empty state, and its first filter would clear the grid's pins and sort.
   */
  readonly columnState?: ColumnState;
  /** Gets the column state with each filter change, to pass to the grid's `setColumnState`. */
  readonly onColumnStateChange?: (state: ColumnState) => void;
  /** The grid's `locale` and `calendarSystem`: in a calendar without quarters, a date level offers no quarter unit. */
  readonly locale?: string;
  readonly calendarSystem?: string;
  /**
   * Offers running totals, and a column's own `aggregate` function, among what a value can be. Default false. A value
   * that is one of them already shows as it is either way.
   */
  readonly moreValues?: boolean;
  /** `gridCalculated()`: lets the user write values out of aggregates (`GridPivot.calculated`), under Values. Give the grid one too. */
  readonly calculatedColumns?: GridOptions<R>['calculatedColumns'];
  /** `pivotTopSettings`: lets the user show the largest or smallest members of a level (`GridPivotLevel` `keep`). Give the grid's `pivotEngine` `gridPivotTop`. */
  readonly topMembers?: PivotTopSettings;
  /** Replaces some or all of `DEFAULT_PIVOT_PANEL_MESSAGES`. */
  readonly messages?: Partial<PivotPanelMessages & CalculatedMessages & PivotTopPanelMessages>;
  /** Replaces the toolbar icons (`arrow-up`, `arrow-down`, `more-vertical`, `x`) with SVG path data or markup. */
  readonly icons?: IconMap;
}

export interface PivotPanel<R> {
  /** Shows another pivot. Does not fire `onPivotChange`. */
  setPivot(pivot: GridPivot): void;
  setColumns(columns: readonly ColumnDef<R>[]): void;
  /** Takes the grid's column state. Does not fire `onColumnStateChange`. */
  setColumnState(state: ColumnState): void;
  destroy(): void;
}

/** An item: its area and its index there. In Fields the index is the column's. */
export interface Spot {
  readonly zone: PivotPanelZone;
  readonly index: number;
}

type Axis = 'rows' | 'columns';
const AXES: readonly Axis[] = ['rows', 'columns'];
const ZONES: readonly PivotPanelZone[] = ['fields', ...AXES, 'values'];
const sameValue = (a: GridPivotValue, b: GridPivotValue): boolean => a.column === b.column && a.fn === b.fn && a.show === b.show;
const UNITS: readonly BucketUnit[] = ['day', 'week', 'month', 'quarter', 'year'];
const DRAG_START_PX = 5;

const fieldOf = (l: GridPivotLevel | GridPivotValue): string => (typeof l === 'string' ? l : l.column);
/** Which aggregates a field takes and which level it makes: the grid's pivot reads a column's type the same way. */
const kindOf = <R>(d: ColumnDef<R> | undefined): keyof typeof FNS =>
  d?.time !== undefined || d?.type === 'date' ? 'date' : (d?.type ?? (d?.duration ? 'number' : 'text')) === 'number' ? 'number' : 'other';
/** The aggregates a field takes, its column's own function last when that is offered. */
const fnsOf = <R>(d: ColumnDef<R> | undefined, own: boolean): readonly GridPivotValue['fn'][] => [...FNS[kindOf(d)], ...(own && typeof d?.aggregate === 'function' ? (['own'] as const) : [])];

/**
 * The pivot after moving the item at `from` to area `to`, before the item shown at index `at` there (past the end is
 * the end), and the item's index in `to`; null when the move is refused or changes nothing. Fields to an area adds the
 * field: a date column as a month level, another by value, and a value with the first aggregate of its type not in
 * Values yet, the column's own function among them with `own`. Between Rows and Columns the level keeps its unit. To Fields removes. A field sits once across Rows and
 * Columns, so placing it on an axis while it is on one is refused, as is a value when Values has every aggregate.
 */
export function movePivot<R>(pivot: GridPivot, defs: readonly ColumnDef<R>[], from: Spot, to: PivotPanelZone, at: number, own = false): { readonly pivot: GridPivot; readonly index: number } | null {
  const levels: Record<Axis, GridPivotLevel[]> = { rows: [...pivot.rows], columns: [...pivot.columns] };
  const values = [...(pivot.values ?? [])];
  let level: GridPivotLevel | undefined;
  let value: GridPivotValue | undefined;
  let id: string | undefined;
  if (from.zone === 'fields') id = defs[from.index]?.id;
  else if (from.zone === 'values') {
    value = values.splice(from.index, 1)[0];
    id = value?.column;
  } else {
    level = levels[from.zone].splice(from.index, 1)[0];
    id = level === undefined ? undefined : fieldOf(level);
  }
  if (id === undefined || from.index < 0 || (from.zone === 'fields' && to === 'fields')) return null;
  const done = (index: number) => ({ pivot: { ...pivot, rows: levels.rows, columns: levels.columns, values }, index });
  if (to === 'fields') return done(defs.findIndex((d) => d.id === id));
  const place = <T>(list: T[], item: T) => {
    const index = Math.max(0, Math.min(from.zone === to && at > from.index ? at - 1 : at, list.length));
    if (from.zone === to && index === from.index) return null;
    list.splice(index, 0, item);
    return done(index);
  };
  const field = id;
  const kind = kindOf(defs.find((d) => d.id === field));
  if (to === 'values') {
    if (value) return place(values, value);
    const fn = fnsOf(defs.find((d) => d.id === field), own).find((f) => !values.some((v) => sameValue(v, { column: field, fn: f })));
    return fn ? place(values, { column: field, fn }) : null;
  }
  if ([...levels.rows, ...levels.columns].some((l) => fieldOf(l) === field)) return null;
  return place(levels[to], level ?? (kind === 'date' ? { column: field, unit: 'month' } : field));
}

/** `next` with each level's `keep.by` at the value it ranked by in `was`, or at the default when that one is gone. */
function ranked(was: GridPivot, next: GridPivot): GridPivot {
  const list = (p: GridPivot): readonly unknown[] => [...(p.values ?? []), ...(p.calculated ?? [])];
  const [old, now] = [list(was), list(next)];
  const again = (l: GridPivotLevel): GridPivotLevel => {
    if (typeof l === 'string' || !l.keep) return l;
    const { by = 0, ...keep } = l.keep;
    // A value changed in its place is a new object at the same index.
    const at = now.includes(old[by]) ? now.indexOf(old[by]) : now.length === old.length ? by : 0;
    return at === by ? l : { ...l, keep: at ? { ...keep, by: at } : keep };
  };
  return { ...next, rows: next.rows.map(again), columns: next.columns.map(again) };
}

// Controls are the UI kit primitives of @flowact/ui-css: the toolbars' xs ghost icon `.fs-btn`, the
// settings popover's `.fs-pop` with `.fs-item` rows and `.fs-field` selects. An area's fields are chips in a muted well.
const STYLE = `
.fs-pivot-panel{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px calc(8px * var(--fs-density,1));box-sizing:border-box;padding:calc(8px * var(--fs-density,1));background:var(--fs-grid-bg,var(--fs-bg,#fff));color:var(--fs-grid-fg,var(--fs-fg,#1f2328));${THEME_FONT}}
.fs-pivot-zone{display:flex;flex-direction:column;gap:6px;min-width:0}
.fs-pivot-title{font-size:var(--fs-label-size,14px);font-weight:var(--fs-label-weight,500);line-height:1.3}
.fs-pivot-zone>[role=listbox]{display:flex;flex:1 1 auto;flex-direction:column;gap:4px;box-sizing:border-box;height:calc(138px * var(--fs-density,1));min-height:0;overflow:auto;padding:4px;border:1px solid var(--fs-border,#e4e4e7);border-radius:var(--fs-radius-field,8px);background:var(--fs-muted,#f4f4f5);outline:none;scrollbar-width:thin}
.fs-pivot-zone>[role=listbox]:focus-visible{border-color:var(--fs-field-focus-border,var(--fs-ring,#2563eb));box-shadow:var(--fs-focus-ring,none)}
.fs-pivot-zone>[data-drop]{border-style:dashed;border-color:var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-pivot-panel [role=option]{position:relative;display:flex;flex:none;align-items:center;gap:6px;box-sizing:border-box;height:calc(28px * var(--fs-density,1));padding:0 8px 0 4px;border:1px solid var(--fs-border,#e4e4e7);border-radius:var(--fs-radius-control,6px);background:var(--fs-card-bg,var(--fs-bg,#fff));box-shadow:var(--fs-elev-card,none);font-size:calc(var(--fs-control-font-size,14px) - 1px);font-weight:500;line-height:1;white-space:nowrap;cursor:grab;user-select:none}
.fs-pivot-panel [role=option]>:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis}
.fs-pivot-panel [role=option][aria-selected=true]{border-color:var(--fs-border-strong,#a1a1aa);background:var(--fs-selected-bg,var(--fs-surface-3,#e4e4e7));color:var(--fs-selected-fg,inherit)}
.fs-pivot-panel [role=option][aria-selected=true]::after{content:'';position:absolute;inset-block:clamp(5px,var(--fs-radius-control,6px),30%);inset-inline-start:clamp(0px,calc(var(--fs-radius-control,6px) - 10px),3px);width:var(--fs-selected-bar);border-radius:1px;background:var(--fs-selection-line,var(--fs-primary))}
@media (forced-colors:active){.fs-pivot-panel [role=option][aria-selected=true]::after{forced-color-adjust:none;background:Highlight}}
.fs-pivot-zone>:focus [aria-selected=true]{border-color:var(--fs-primary,#2563eb);box-shadow:0 0 0 1px var(--fs-primary,#2563eb)}
.fs-pivot-panel [role=listbox]>[role=option][data-drop=before]{box-shadow:0 -3px 0 -1px var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-pivot-panel [role=listbox]>[role=option][data-drop=after]{box-shadow:0 3px 0 -1px var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-pivot-grip{position:relative;display:inline-flex;flex:none;color:var(--fs-muted-fg,#6b6b73);touch-action:none;cursor:grab}
.fs-pivot-grip>.fs-icon{width:14px;height:14px}
.fs-pivot-grip::before{content:'';position:absolute;inset:-6px -4px}
.fs-pivot-panel [role=toolbar]{display:flex;align-items:center;gap:2px;margin-inline-start:-2px}
.fs-pivot-panel [role=toolbar]>.fs-btn{box-sizing:border-box;color:var(--fs-muted-fg)}
.fs-pivot-panel [role=toolbar]>.fs-btn:not([aria-disabled=true]):hover{color:var(--fs-fg)}
.fs-pivot-panel [data-icon=settings]{margin-inline-start:auto}
.fs-pivot-panel .fs-btn[aria-disabled=true]{opacity:.4;cursor:default}
.fs-pivot-panel .fs-btn[aria-disabled=true]::before{display:none}
.fs-pivot-ghost{position:fixed;z-index:10;display:flex;align-items:center;height:28px;margin:0;padding:0 10px;border:1px solid var(--fs-primary,#2563eb);border-radius:var(--fs-radius-control,6px);background:var(--fs-card-bg,var(--fs-bg,#fff));box-shadow:var(--fs-elev-popover,none);font-size:13px;font-weight:500;pointer-events:none}
.fs-pivot-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fs-pivot-panel .fs-grid-pop:not(:popover-open){display:none}
.fs-pivot-panel .fs-grid-pop.fs-pop{inset:auto;box-sizing:border-box;width:248px;max-width:calc(100vw - 16px);margin:0;font:inherit;${THEME_FONT}}
.fs-pivot-panel .fs-grid-pop .fs-item{box-sizing:border-box;width:100%;margin:0;border:0;background:none;font:inherit;font-size:var(--fs-control-font-size);text-align:start;cursor:pointer;outline:none}
.fs-pivot-panel .fs-grid-pop .fs-item[aria-disabled=true]{cursor:default}
.fs-pivot-choice{display:grid;gap:6px;padding:8px 8px 4px;font-size:12px;font-weight:500;color:var(--fs-muted-fg)}
.fs-pivot-choice[hidden]{display:none}
.fs-pivot-choice>.fs-field{--_h:var(--fs-control-sm);box-sizing:border-box;height:var(--_h);padding-inline-end:8px;color:var(--fs-fg)}
.fs-pivot-choice .fs-select-chev{pointer-events:none}
.fs-pivot-panel .fs-grid-pop .fs-grid-ffield{flex:none;margin:8px 8px 4px;--_h:var(--fs-control-sm)}
`;
let panels = 0;

export function createPivotPanel<R>(container: HTMLElement, options: PivotPanelOptions<R>): PivotPanel<R> {
  const doc = container.ownerDocument;
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [ICON_STYLE, BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, FILTER_STYLE, STYLE]) adoptStyle(container, css);
  const msgs: Required<PivotPanelMessages> = { ...DEFAULT_PIVOT_PANEL_MESSAGES, ...options.messages };
  const more = options.moreValues === true;
  /** An app's text may know the shares alone, and answers nothing for a running total. */
  const share = (show: PivotShow | 'value'): string => msgs.share(show) ?? DEFAULT_PIVOT_PANEL_MESSAGES.share(show);
  const filterMsgs = { ...DEFAULT_MESSAGES, from: msgs.from, to: msgs.to, relativeDates: msgs.relativeDates, filterOperator: msgs.filterOperator, dateRange: msgs.dateRange };
  const quarters = ((): boolean => {
    try {
      const calendarSystem = pivotCalendar({ ...(options.locale !== undefined && { locale: options.locale }), ...(options.calendarSystem !== undefined && { calendarSystem: options.calendarSystem }) });
      bucketStart('quarter', 0 as WallTime, calendarSystem ? { calendarSystem } : {});
      return true;
    } catch {
      return false;
    }
  })();
  const top = (options.topMembers as unknown as TopSettings | undefined)?.({ ...msgs, ...options.messages });
  let defs = options.columns;
  let pivot = options.pivot;
  let state: ColumnState = options.columnState ?? { columns: [], sort: [], filters: {} };
  const uid = `fs-pivot-${++panels}`;
  let destroyed = false;
  /** Each area's active item: the panel's only state of its own. */
  const active: Record<PivotPanelZone, number> = { fields: 0, rows: 0, columns: 0, values: 0 };

  const root = doc.createElement('div');
  root.className = 'fs-pivot-panel';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', msgs.panel);
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  const live = doc.createElement('div');
  live.className = 'fs-pivot-live';
  live.setAttribute('role', 'status');

  const header = (id: string): string => defs.find((d) => d.id === id)?.header ?? id;
  const fnText = (fn: GridPivotValue['fn']): string => (fn === 'own' ? msgs.ownAggregate : msgs.aggregate(fn));
  const zoneName = (zone: PivotPanelZone): string => msgs.zone(zone);
  const itemsOf = (zone: PivotPanelZone): readonly { readonly id: string; readonly text: string }[] => {
    if (zone === 'fields') return defs.map((d) => ({ id: d.id, text: d.header }));
    if (zone === 'values') return (pivot.values ?? []).map((v) => ({ id: v.column, text: msgs.value(header(v.column), fnText(v.fn)) + (v.show ? ` ${share(v.show)}` : '') }));
    return pivot[zone].map((l) => {
      const id = fieldOf(l);
      const text = typeof l === 'string' ? header(id) : 'ranges' in l ? msgs.rangesLevel(header(id)) : 'unit' in l ? msgs.dateLevel(header(id), msgs.unit(l.unit)) : header(id);
      return { id, text: typeof l !== 'string' && l.keep ? (top?.text(text, l.keep) ?? text) : text };
    });
  };

  const button = (label: string, run: () => void): HTMLButtonElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') !== 'true') run();
    });
    return b;
  };
  const disable = (b: HTMLElement, off: boolean): void => {
    if (off) b.setAttribute('aria-disabled', 'true');
    else b.removeAttribute('aria-disabled');
  };

  interface Area {
    readonly list: HTMLElement;
    readonly up?: HTMLButtonElement;
    readonly down?: HTMLButtonElement;
    readonly settings: HTMLButtonElement;
    readonly remove?: HTMLButtonElement;
  }
  const makeArea = (zone: PivotPanelZone): [HTMLElement, Area] => {
    const section = doc.createElement('div');
    section.className = 'fs-pivot-zone';
    section.dataset['zone'] = zone;
    const title = doc.createElement('div');
    title.className = 'fs-pivot-title';
    title.id = `${uid}-${zone}`;
    title.textContent = zoneName(zone);
    const list = doc.createElement('div');
    list.id = `${uid}-${zone}-list`;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-labelledby', title.id);
    list.tabIndex = 0;
    list.dataset['zone'] = zone;
    list.addEventListener('keydown', (e) => onListKey(zone, e));
    const bar = doc.createElement('div');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', msgs.toolbar(zoneName(zone)));
    bar.setAttribute('aria-controls', list.id);
    const settings = button(msgs.settings, () => openSettings(zone, settings));
    settings.setAttribute('aria-haspopup', 'dialog');
    const area: Area =
      zone === 'fields'
        ? { list, settings }
        : { list, settings, up: button(msgs.moveUp, () => step(zone, -1)), down: button(msgs.moveDown, () => step(zone, 1)), remove: button(msgs.remove, () => removeActive(zone)) };
    const buttons = [area.up, area.down, settings, area.remove].filter((b) => b !== undefined);
    // Each shows only its icon: the text moves to the accessible name, and the title shows it on hover.
    for (const [b, key, name] of [[area.up, 'up', 'arrow-up'], [area.down, 'down', 'arrow-down'], [settings, 'settings', 'more-vertical'], [area.remove, 'remove', 'x']] as const) {
      if (!b) continue;
      b.dataset['icon'] = key;
      b.className = 'fs-btn';
      b.dataset['variant'] = 'ghost';
      b.dataset['size'] = 'xs';
      b.title = b.textContent ?? '';
      b.setAttribute('aria-label', b.title);
      b.replaceChildren(icon(container, name, options.icons));
    }
    buttons.forEach((b, i) => (b.tabIndex = i ? -1 : 0));
    // A toolbar is one tab stop: the arrows, Home, and End move between its buttons.
    bar.addEventListener('keydown', (e) => {
      const i = buttons.indexOf(e.target as HTMLButtonElement);
      const key = rtl && e.key.startsWith('Arrow') ? ({ ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' } as Record<string, string>)[e.key] : e.key;
      const to = key === 'ArrowRight' ? i + 1 : key === 'ArrowLeft' ? i - 1 : key === 'Home' ? 0 : key === 'End' ? buttons.length - 1 : null;
      if (to === null || i < 0) return;
      e.preventDefault();
      const b = buttons[(to + buttons.length) % buttons.length]!;
      buttons.forEach((x) => (x.tabIndex = x === b ? 0 : -1));
      b.focus();
    });
    bar.addEventListener('focusin', (e) => buttons.forEach((x) => (x.tabIndex = x === e.target ? 0 : -1)));
    bar.append(...buttons);
    section.append(title, list, bar);
    return [section, area];
  };
  const built = ZONES.map(makeArea);
  const areas = Object.fromEntries(ZONES.map((z, i) => [z, built[i]![1]])) as Record<PivotPanelZone, Area>;
  const pop = createPopup(root, rtl);
  root.prepend(...built.map(([el]) => el), live);
  const calculate = options.calculatedColumns as unknown as Calculate | undefined;
  const calculationOf = () => calculate?.(defs, undefined, { zone: 'UTC', msgs: { ...DEFAULT_MESSAGES, ...options.messages } as never });
  let calculation = calculationOf();
  const formulas = calculation?.locked === false ? calculation.valueList({ container, doc, pop, icons: options.icons, announce: (text) => announce(text), calc: () => calculation!, pivot: () => pivot, change: (next, said) => change(next, said) }) : undefined;
  if (formulas) built.at(-1)![0].append(formulas.el);
  container.append(root);

  const optionAt = (zone: PivotPanelZone, i: number): HTMLElement | undefined => areas[zone].list.children[i] as HTMLElement | undefined;
  /** Marks the area's active item as selected and the listbox's active descendant, and which toolbar buttons apply. */
  const mark = (zone: PivotPanelZone): void => {
    const a = areas[zone];
    const n = a.list.children.length;
    const i = (active[zone] = Math.max(0, Math.min(active[zone], n - 1)));
    [...a.list.children].forEach((o, k) => o.setAttribute('aria-selected', String(k === i)));
    a.list.setAttribute('aria-activedescendant', optionAt(zone, i)?.id ?? '');
    disable(a.settings, !n);
    if (a.up) disable(a.up, i === 0);
    if (a.down) disable(a.down, i >= n - 1);
    if (a.remove) disable(a.remove, !n);
  };
  const render = (): void => {
    for (const zone of ZONES) {
      areas[zone].list.replaceChildren(
        ...itemsOf(zone).map((it, k) => {
          const o = doc.createElement('div');
          o.setAttribute('role', 'option');
          o.id = `${uid}-${zone}-${k}`;
          o.dataset['index'] = String(k);
          const grip = doc.createElement('span');
          grip.className = 'fs-pivot-grip';
          grip.setAttribute('aria-hidden', 'true');
          grip.append(icon(container, 'grip-vertical', options.icons));
          const label = doc.createElement('span');
          label.dir = 'auto';
          label.textContent = it.text;
          o.append(grip, label);
          return o;
        }),
      );
      mark(zone);
    }
    formulas?.draw();
  };
  const select = (zone: PivotPanelZone, i: number): void => {
    active[zone] = i;
    mark(zone);
    optionAt(zone, active[zone])?.scrollIntoView({ block: 'nearest' });
  };
  const announce = (text: string): void => {
    sayIn(live, text);
  };

  /** Applies a move and announces it. Returns the area focus goes to: Fields after an add, else where the item went or was. */
  const move = (from: Spot, to: PivotPanelZone, at: number): PivotPanelZone | null => {
    const r = movePivot(pivot, defs, from, to, at, more);
    if (!r) return null;
    const name = header(itemsOf(from.zone)[from.index]!.id);
    pivot = ranked(pivot, r.pivot);
    const count = itemsOf(to).length;
    let focus: PivotPanelZone = to;
    if (from.zone === 'fields') {
      focus = 'fields';
      announce(msgs.added(name, zoneName(to), r.index + 1, count));
    } else if (to === 'fields') {
      focus = from.zone;
      announce(msgs.removed(name, zoneName(from.zone)));
    } else if (to === from.zone) announce(msgs.reordered(name, r.index < from.index, r.index + 1, count));
    else announce(msgs.moved(name, zoneName(to), r.index + 1, count));
    if (to !== 'fields') active[to] = r.index;
    if (from.zone !== 'fields' && to === 'fields') active[from.zone] = from.index;
    render();
    options.onPivotChange?.(pivot);
    return focus;
  };
  const step = (zone: PivotPanelZone, by: -1 | 1): void => {
    const i = active[zone];
    move({ zone, index: i }, zone, by < 0 ? i - 1 : i + 2);
  };
  const removeActive = (zone: PivotPanelZone): void => {
    move({ zone, index: active[zone] }, 'fields', 0);
  };
  const change = (next: GridPivot, text: string): void => {
    pivot = ranked(pivot, next);
    announce(text);
    render();
    options.onPivotChange?.(pivot);
  };

  const onListKey = (zone: PivotPanelZone, e: KeyboardEvent): void => {
    const i = active[zone];
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      if (zone !== 'fields') step(zone, e.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? Infinity : null;
    if (to !== null) {
      e.preventDefault();
      select(zone, to);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      openSettings(zone, optionAt(zone, i) ?? areas[zone].list);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      if (zone !== 'fields') removeActive(zone);
    } else if (e.key.length === 1 && e.key !== ' ') {
      // Type-ahead: the next item whose text starts with the letter.
      const items = itemsOf(zone);
      const k = items.findIndex((_, d) => items[(i + 1 + d) % items.length]!.text.toLowerCase().startsWith(e.key.toLowerCase()));
      if (k >= 0) select(zone, (i + 1 + k) % items.length);
    }
  };

  const openSettings = (zone: PivotPanelZone, anchor: Element): void => {
    const index = active[zone];
    const item = itemsOf(zone)[index];
    if (!item) return;
    const { id } = item;
    const def = defs.find((d) => d.id === id);
    const kind = kindOf(def);
    const from = { zone, index };
    const children: HTMLElement[] = [];
    const action = (label: string, to: PivotPanelZone): void => {
      const b = button(label, () => {
        pop.close();
        const focus = move(from, to, Infinity);
        if (focus) areas[focus].list.focus();
      });
      b.className = 'fs-item';
      disable(b, movePivot(pivot, defs, from, to, Infinity, more) === null);
      children.push(b);
    };
    const choice = <T extends string>(label: string, all: readonly T[], current: T, name: (v: T) => string, taken: (v: T) => boolean, pick: (v: T) => void): HTMLElement => {
      const row = doc.createElement('label');
      row.className = 'fs-pivot-choice';
      const field = doc.createElement('span');
      field.className = 'fs-field';
      const chev = icon(container, 'chevron-down', options.icons);
      chev.classList.add('fs-select-chev');
      const box = doc.createElement('select');
      for (const v of all) {
        const o = new Option(name(v), v, false, v === current);
        o.disabled = v !== current && taken(v);
        box.add(o);
      }
      box.addEventListener('change', () => pick(box.value as T));
      field.append(box, chev);
      row.append(label, field);
      children.push(row);
      return row;
    };
    if (zone === 'fields') for (const to of [...AXES, 'values'] as const) action(msgs.addTo(zoneName(to)), to);
    else if (zone !== 'values') {
      const other = zone === 'rows' ? 'columns' : 'rows';
      action(msgs.moveTo(zoneName(other)), other);
    }
    if (zone !== 'fields') action(msgs.remove, 'fields');
    if (zone === 'rows' || zone === 'columns') {
      const l = pivot[zone][index];
      if (l !== undefined && typeof l !== 'string' && 'unit' in l) {
        const units = UNITS.filter((u) => quarters || u !== 'quarter' || u === l.unit);
        choice(msgs.groupBy, units, l.unit, msgs.unit, () => false, (unit) => {
          const next = { ...pivot, [zone]: pivot[zone].map((x, k) => (k === index ? { ...l, unit } : x)) };
          change(next, msgs.grouped(header(id), msgs.unit(unit)));
        });
      }
      if (top && l !== undefined) {
        const names = [...(pivot.values ?? []).map((v) => msgs.value(header(v.column), fnText(v.fn))), ...(pivot.calculated ?? []).map((v) => v.header)];
        top.draw({
          doc,
          name: header(id),
          keep: () => {
            const now = pivot[zone][index]!;
            return typeof now === 'string' ? undefined : now.keep;
          },
          names: names.length ? names : [msgs.aggregate('count')],
          choice,
          add: (el) => void children.push(el),
          set(keep, said) {
            const next = pivot[zone].map((x, k): GridPivotLevel => {
              if (k !== index) return x;
              const { keep: _, ...rest } = typeof x === 'string' ? { column: x } : (x as { readonly column: string; readonly keep?: GridPivotKeep });
              return keep ? { ...rest, keep } : Object.keys(rest).length > 1 ? (rest as GridPivotLevel) : rest.column;
            });
            change({ ...pivot, [zone]: next }, said);
          },
        });
      }
    }
    if (zone === 'values') {
      const values = pivot.values ?? [];
      const v = values[index]!;
      const shows = (fn: GridPivotValue['fn']) => showsOf(kind === 'date', fn).filter((s) => more || s === v.show || !s.startsWith('running'));
      const made = (fn: GridPivotValue['fn'], show: GridPivotValue['show']): GridPivotValue => ({ column: id, fn, ...(show && shows(fn).includes(show) && { show }) });
      const taken = (next: GridPivotValue): boolean => values.some((w) => sameValue(w, next));
      const put = (next: GridPivotValue, said: string): void => change({ ...pivot, values: values.map((w, k) => (k === index ? next : w)) }, said);
      choice(msgs.summarizeBy, fnsOf(def, more || v.fn === 'own'), v.fn, fnText, (fn) => taken(made(fn, v.show)), (fn) => put(made(fn, v.show), msgs.summarized(header(id), fnText(fn))));
      const showOf = (s: PivotShow | 'value'): GridPivotValue['show'] => (s === 'value' ? undefined : s);
      if (shows(v.fn).length) choice(msgs.showAs, ['value', ...shows(v.fn)], v.show ?? 'value', share, (s) => taken(made(v.fn, showOf(s))), (s) => put(made(v.fn, showOf(s)), msgs.shownAs(header(id), share(s))));
    }
    // Every date field takes its date filter here. On the row axis the grid's row header filter cell edits the same
    // filter, but only with `headerFilters`; without it a filter set before a move to Rows would have no input.
    if (def && kind === 'date' && def.filterable !== false) {
      const editors = filterEditors(container, { ...def, type: 'date' }, filterOf(state, id), (f: ColumnFilter) => {
        const next = setFilter(state, id, f);
        if (next === state) return;
        state = next;
        options.onColumnStateChange?.(state);
      }, () => {}, filterMsgs, localRead({}), ['date'], options.icons);
      for (const el of editors) for (const c of el.querySelectorAll<HTMLElement>('.fs-grid-fedit')) c.tabIndex = 0;
      children.push(...editors);
    }
    pop.open(anchor, 'dialog', msgs.settingsOf(header(id)), children, () => {
      const a = activeIn(root);
      // A dialog opened by the toolbar's Settings button gives focus back to it, as an APG dialog does.
      if (!destroyed && (!a || a === doc.body || pop.el.contains(a))) (anchor instanceof HTMLButtonElement ? anchor : areas[zone].list).focus();
    });
  };

  // Pointer drag: mouse and pen from anywhere on an item, touch from its grip, so a list full of items still scrolls.
  let drag: { readonly from: Spot; readonly x: number; readonly y: number; readonly pointer: number; ghost: HTMLElement | null; target: { readonly zone: PivotPanelZone; readonly at: number } | null } | null = null;
  const clearDrop = (): void => {
    for (const el of root.querySelectorAll('[data-drop]')) el.removeAttribute('data-drop');
  };
  const targetAt = (x: number, y: number): { readonly zone: PivotPanelZone; readonly at: number } | null => {
    const section = rootOf(root).elementFromPoint(x, y)?.closest<HTMLElement>('.fs-pivot-zone');
    if (!drag || !section || !root.contains(section)) return null;
    const zone = section.dataset['zone'] as PivotPanelZone;
    const items = [...areas[zone].list.children];
    const k = items.findIndex((o) => {
      const r = o.getBoundingClientRect();
      return y < r.top + r.height / 2;
    });
    const at = k < 0 ? items.length : k;
    return movePivot(pivot, defs, drag.from, zone, at, more) ? { zone, at } : null;
  };
  const endDrag = (): void => {
    if (!drag) return;
    drag.ghost?.remove();
    clearDrop();
    doc.removeEventListener('keydown', onDragKey, true);
    drag = null;
  };
  const onDragKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    endDrag();
  };
  root.addEventListener('pointerdown', (e) => {
    endDrag();
    const option = (e.target as Element).closest<HTMLElement>('[role=option]');
    if (!option || e.button !== 0) return;
    const zone = option.parentElement!.dataset['zone'] as PivotPanelZone;
    const index = Number(option.dataset['index']);
    const grip = (e.target as Element).closest('.fs-pivot-grip') !== null;
    // A touch on the item text may start a scroll, so it selects on click instead.
    if (e.pointerType === 'touch' && !grip) return;
    select(zone, index);
    areas[zone].list.focus({ preventScroll: true });
    drag = { from: { zone, index }, x: e.clientX, y: e.clientY, pointer: e.pointerId, ghost: null, target: null };
    doc.addEventListener('keydown', onDragKey, true);
  });
  root.addEventListener('click', (e) => {
    const option = (e.target as Element).closest<HTMLElement>('[role=option]');
    if (!option || (e as PointerEvent).pointerType !== 'touch') return;
    const zone = option.parentElement!.dataset['zone'] as PivotPanelZone;
    select(zone, Number(option.dataset['index']));
    areas[zone].list.focus({ preventScroll: true });
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    // The button came up outside the panel, where its pointerup did not reach here.
    if (!(e.buttons & 1)) return endDrag();
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START_PX) return;
      root.setPointerCapture(e.pointerId);
      const ghost = (drag.ghost = doc.createElement('div'));
      ghost.className = 'fs-pivot-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.textContent = itemsOf(drag.from.zone)[drag.from.index]?.text ?? '';
      root.append(ghost);
    }
    drag.ghost.style.left = `${e.clientX + 8}px`;
    drag.ghost.style.top = `${e.clientY + 8}px`;
    const target = (drag.target = targetAt(e.clientX, e.clientY));
    clearDrop();
    if (!target) return;
    const { list } = areas[target.zone];
    const items = list.children;
    if (target.zone === 'fields' || !items.length) list.dataset['drop'] = 'zone';
    else if (target.at < items.length) (items[target.at] as HTMLElement).dataset['drop'] = 'before';
    else (items[items.length - 1] as HTMLElement).dataset['drop'] = 'after';
  });
  root.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { from, target, ghost } = drag;
    endDrag();
    if (!ghost || !target) return;
    const focus = move(from, target.zone, target.at);
    if (focus) areas[focus].list.focus();
  });
  root.addEventListener('pointercancel', endDrag);
  // A touch is captured by the element it lands on; taking the capture to the panel fires this on that element first.
  root.addEventListener('lostpointercapture', (e) => e.target === root && endDrag());

  /** A dialog or drag opened on the old value would act on items that moved: both end when the value changes from outside. */
  const reset = (): void => {
    pop.close();
    endDrag();
  };
  render();
  return {
    setPivot(next) {
      if (next === pivot) return;
      reset();
      pivot = next;
      render();
    },
    setColumns(columns) {
      if (columns === defs) return;
      reset();
      defs = columns;
      calculation = calculationOf();
      render();
    },
    setColumnState(next) {
      if (next === state) return;
      pop.close();
      state = next;
    },
    destroy() {
      destroyed = true;
      reset();
      root.remove();
    },
  };
}
