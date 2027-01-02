/**
 * The column panel: every column of a grid in a list, to find, show, hide, order, and pin. A component of its own beside
 * the grid: `createGrid` does not reference it, so a bundle without `createColumnPanel` holds none of it. What it
 * changes goes to the grid as `ColumnState.columns`, and the rest of the state passes through as it came.
 */
import { activeIn, announce as sayIn, edgeScroll, rootOf } from '@flowact/dom/internal';
import { icon, ICON_STYLE, type DrawnIcon, type IconMap } from '@flowact/time-editor/icons';
import { BASE_CSS, FIELD_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { adoptStyle, THEME_FONT } from './adopt-style.ts';
import { normalizeState, setHidden, setPin, TOOL_IDS, type ColumnDef, type ColumnSetting, type ColumnState, type Pin } from './columns.ts';
import { DEFAULT_COLUMN_PANEL_MESSAGES, DEFAULT_MESSAGES, type ColumnPanelMessages, type GridMessages } from './messages.ts';
import { moveColumn } from './parts/bands.ts';

export interface ColumnPanelOptions<R> {
  /** The grid's columns: each one is a row of the list. */
  readonly columns: readonly ColumnDef<R>[];
  /** The grid's column state, which the panel shows and changes. Without it every column shows, as in a new grid. */
  readonly columnState?: ColumnState;
  /** Gets the column state with each change, to pass to the grid's `setColumnState`. */
  readonly onColumnStateChange?: (state: ColumnState) => void;
  /**
   * What Reset goes back to: the order, sides, widths, and hidden columns of this state. Default: those of `columns`,
   * all shown. Sorting, filters, and the rest of the state stay as the user has them either way.
   */
  readonly firstState?: ColumnState;
  /** Replaces some or all of `DEFAULT_COLUMN_PANEL_MESSAGES`. */
  readonly messages?: Partial<ColumnPanelMessages>;
  /** Replaces the icons (`grip-vertical`, `arrow-up`, `arrow-down`) with SVG path data or markup. */
  readonly icons?: IconMap;
}

export interface ColumnPanel<R> {
  /** Takes the grid's column state. Does not fire `onColumnStateChange`. */
  setColumnState(state: ColumnState): void;
  setColumns(columns: readonly ColumnDef<R>[]): void;
  destroy(): void;
}

const DRAG_START_PX = 5;

const STYLE = `
.fs-column-panel{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;min-height:0;max-height:100%;padding:calc(8px * var(--fs-density,1));background:var(--fs-grid-bg,var(--fs-bg,#fff));color:var(--fs-grid-fg,var(--fs-fg,#1f2328));${THEME_FONT}}
.fs-column-panel .fs-field{--_h:var(--fs-control-sm);flex:none;box-sizing:border-box;height:var(--_h);font-size:var(--fs-control-font-size,14px)}
.fs-column-panel .fs-field>input{flex:1;min-width:0}
.fs-column-list{display:flex;flex:0 1 auto;flex-direction:column;gap:2px;box-sizing:border-box;min-height:calc(72px * var(--fs-density,1));max-height:calc(360px * var(--fs-density,1));margin:0;padding:4px;overflow:auto;border:1px solid var(--fs-border,#e4e4e7);border-radius:var(--fs-radius-field,8px);list-style:none;scrollbar-width:thin}
.fs-column-row{display:flex;flex:none;align-items:center;gap:6px;box-sizing:border-box;min-height:calc(32px * var(--fs-density,1));padding:0 8px 0 4px;border-radius:var(--fs-radius-control,6px);font-size:var(--fs-control-font-size,14px)}
.fs-column-row[data-active]{background:var(--fs-selected-bg,var(--fs-surface-3,#e4e4e7));color:var(--fs-selected-fg,inherit)}
.fs-column-row[data-dragged]{opacity:.5}
.fs-column-row[data-drop=before]{box-shadow:0 -3px 0 -1px var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-column-row[data-drop=after]{box-shadow:0 3px 0 -1px var(--fs-grid-focus,var(--fs-ring,#2563eb))}
@media (forced-colors:active){.fs-column-row[data-active]{outline:1px solid Highlight}.fs-column-row[data-drop=before]{border-top:2px solid Highlight}.fs-column-row[data-drop=after]{border-bottom:2px solid Highlight}}
.fs-column-row>label{display:flex;flex:1;align-items:center;gap:8px;min-width:0;min-height:24px;cursor:pointer}
.fs-column-row>label>span{min-width:0;overflow-wrap:anywhere}
.fs-column-row input{flex:none;width:16px;height:16px;margin:0;accent-color:var(--fs-primary,#2563eb);cursor:inherit}
.fs-column-row input:focus-visible{outline:2px solid var(--fs-ring,#2563eb);outline-offset:2px}
.fs-column-grip{display:inline-flex;flex:none;align-items:center;justify-content:center;width:24px;height:24px;color:var(--fs-muted-fg,#6b6b73);touch-action:none;cursor:grab}
.fs-column-row[data-active]>*{color:inherit}
.fs-column-grip>.fs-icon{width:14px;height:14px}
.fs-column-note{flex:0 1 auto;min-width:0;overflow:hidden;color:var(--fs-muted-fg,#6b6b73);font-size:.86em;text-overflow:ellipsis;white-space:nowrap}
.fs-column-actions{display:flex;flex:none;flex-wrap:wrap;align-items:center;gap:4px}
.fs-column-panel .fs-btn[aria-disabled=true]{opacity:.4;cursor:default}
.fs-column-panel .fs-btn[aria-disabled=true]::before{display:none}
.fs-column-empty{padding:6px 8px;color:var(--fs-muted-fg,#6b6b73);font-size:var(--fs-control-font-size,14px)}
.fs-column-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;
let panels = 0;

/** The settings `state` has, with those of `defs` it lacks: a column whose width nobody set has none here, so the grid still gives it the one its header needs. */
function settingsIn<R>(defs: readonly ColumnDef<R>[], state: ColumnState | undefined): readonly ColumnSetting[] {
  const given = (Array.isArray(state?.columns) ? (state.columns as readonly ColumnSetting[]) : []).filter((c) => typeof c?.id === 'string');
  const known = new Set(defs.map((d) => d.id));
  const sized = new Set(given.flatMap((c) => (Number.isFinite(c.width) ? [c.id] : [])));
  // Columns the grid adds, such as the checkboxes, and any the app left out of `columns` keep their place.
  const others = given.filter((c) => !known.has(c.id)).map((c): ColumnDef<R> => ({ id: c.id, header: '', minWidth: 0 }));
  return normalizeState([...others, ...defs], state).columns.map((c) => {
    const { width: _, ...rest } = c;
    return sized.has(c.id) ? c : (rest as ColumnSetting);
  });
}

export function createColumnPanel<R>(container: HTMLElement, options: ColumnPanelOptions<R>): ColumnPanel<R> {
  const doc = container.ownerDocument;
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [ICON_STYLE, BASE_CSS, FIELD_CSS, STYLE]) adoptStyle(container, css);
  const msgs: Required<ColumnPanelMessages & GridMessages> = { ...DEFAULT_MESSAGES, ...DEFAULT_COLUMN_PANEL_MESSAGES, ...options.messages };
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  const uid = `fs-columns-${++panels}`;

  let defs = options.columns;
  /** What the app last gave or got, to know it when it comes back. */
  let held = options.columnState;
  const stateOf = (given: ColumnState | undefined): ColumnState => ({ sort: [], filters: {}, ...given, columns: settingsIn(defs, given) });
  let state = stateOf(held);
  /** The column the buttons act on and the one row that is a tab stop. */
  let active = '';
  let find = '';

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    e.className = className;
    return e;
  };
  const button = (label: string, run: () => void, name?: DrawnIcon): HTMLButtonElement => {
    const b = el('button', 'fs-btn');
    b.type = 'button';
    b.dataset['variant'] = 'ghost';
    b.dataset['size'] = name ? 'xs' : 'sm';
    if (name) {
      b.title = label;
      b.setAttribute('aria-label', label);
      b.append(icon(container, name, options.icons));
    } else b.textContent = label;
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') !== 'true') run();
    });
    return b;
  };

  const panel = el('div', 'fs-column-panel');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', msgs.columns);
  const field = el('span', 'fs-field');
  const search = doc.createElement('input');
  search.type = 'search';
  search.placeholder = msgs.findColumn;
  search.setAttribute('aria-label', msgs.findColumn);
  field.append(search);
  const list = el('ul', 'fs-column-list');
  list.id = `${uid}-list`;
  // A list without markers is no list to some screen readers unless it says so.
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', msgs.columns);
  const none = el('li', 'fs-column-empty');
  none.textContent = msgs.columnsFound(0);
  const place = el('div', 'fs-column-actions');
  place.setAttribute('role', 'group');
  place.setAttribute('aria-controls', list.id);
  const whole = el('div', 'fs-column-actions');
  const live = el('div', 'fs-column-live');
  live.setAttribute('role', 'status');
  const announce = (text: string): void => sayIn(live, text);

  const defOf = (id: string): ColumnDef<R> | undefined => defs.find((d) => d.id === id);
  const headerOf = (id: string): string => defOf(id)?.header ?? id;
  /** Side on screen: in a right-to-left page the start side is on the right. */
  const sideOf = (pin: Pin): 'left' | 'right' => ((pin === 'start') === rtl ? 'right' : 'left');
  /** The columns of `columns` in their order, without those the grid adds. */
  const own = (): readonly ColumnSetting[] => state.columns.filter((c) => defOf(c.id));
  const bandOf = (id: string): string => (defOf(id)?.headerBands ?? []).filter((s) => s !== '').join(', ');
  /** The rows on screen: every column, or those the search finds by header or band. */
  const listed = (): readonly ColumnSetting[] => {
    const q = find.trim().toLowerCase();
    return q ? own().filter((c) => `${headerOf(c.id)}\n${bandOf(c.id)}`.toLowerCase().includes(q)) : own();
  };

  interface Line {
    readonly row: HTMLLIElement;
    readonly box: HTMLInputElement;
    readonly name: HTMLElement;
    readonly note: HTMLElement;
  }
  const lines = new Map<string, Line>();
  let made = 0;
  const lineOf = (id: string): Line => {
    let line = lines.get(id);
    if (line) return line;
    const row = el('li', 'fs-column-row');
    row.dataset['col'] = id;
    const grip = el('span', 'fs-column-grip');
    grip.setAttribute('aria-hidden', 'true');
    grip.append(icon(container, 'grip-vertical', options.icons));
    const label = doc.createElement('label');
    const box = doc.createElement('input');
    box.type = 'checkbox';
    const name = doc.createElement('span');
    name.dir = 'auto';
    label.append(box, name);
    const note = el('span', 'fs-column-note');
    note.id = `${uid}-note-${++made}`;
    row.append(grip, label, note);
    lines.set(id, (line = { row, box, name, note }));
    return line;
  };

  const up = button(msgs.moveUp, () => step(active, -1), 'arrow-up');
  const down = button(msgs.moveDown, () => step(active, 1), 'arrow-down');
  const pins = (['start', 'end'] as const).map((side) => [side, button(sideOf(side) === 'left' ? msgs.pinLeft : msgs.pinRight, () => pin(active, side))] as const);
  place.append(up, down, ...pins.map(([, b]) => b));
  const disable = (b: HTMLElement, off: boolean): void => (off ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled'));

  /** The state with the column beside the next row of the list, past the columns the search leaves out. The same state at the end of its side. */
  const stepped = (id: string, by: -1 | 1): ColumnState => {
    const rows = listed();
    const to = rows[rows.findIndex((c) => c.id === id) + by];
    return to ? moved(id, to.id, by > 0) : state;
  };
  /** The move the grid makes: on its own side, past the whole of a collapsed band, and out of one only with the band. */
  const moved = (id: string, target: string, after: boolean): ColumnState => moveColumn(defs, state, id, target, after);

  const draw = (): void => {
    const rows = listed();
    const had = list.contains(activeIn(panel));
    if (!rows.some((c) => c.id === active)) active = rows[0]?.id ?? '';
    const shown = rows.map((c) => {
      const { row, box, name, note } = lineOf(c.id);
      const text = [bandOf(c.id), c.pin ? msgs.pinnedSide(sideOf(c.pin)) : ''].filter((s) => s !== '').join(', ');
      if (name.textContent !== headerOf(c.id)) name.textContent = headerOf(c.id);
      if (note.textContent !== text) note.textContent = text;
      if (text) box.setAttribute('aria-describedby', note.id);
      else box.removeAttribute('aria-describedby');
      box.checked = !c.hidden;
      box.tabIndex = c.id === active ? 0 : -1;
      row.toggleAttribute('data-active', c.id === active);
      return row;
    });
    const wanted: readonly HTMLElement[] = shown.length ? shown : [none];
    for (const child of [...list.children]) if (!wanted.includes(child as HTMLElement)) child.remove();
    wanted.forEach((row, i) => {
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
    });
    for (const id of lines.keys()) if (!defOf(id)) lines.delete(id);
    // Taking a row out to put it elsewhere drops its focus.
    if (had && active) lineOf(active).box.focus({ preventScroll: true });
    const now = state.columns.find((c) => c.id === active);
    place.setAttribute('aria-label', active ? msgs.placeOf(headerOf(active)) : msgs.columns);
    disable(up, !now || stepped(active, -1) === state);
    disable(down, !now || stepped(active, 1) === state);
    for (const [side, b] of pins) {
      b.setAttribute('aria-pressed', String(now?.pin === side));
      disable(b, !now);
    }
    disable(showAll, own().every((c) => !c.hidden));
  };
  const choose = (id: string): void => {
    active = id;
    draw();
  };
  const reveal = (id: string): void => lines.get(id)?.row.scrollIntoView({ block: 'nearest' });

  const commit = (next: ColumnState, said: string): void => {
    held = state = next;
    draw();
    announce(said);
    options.onColumnStateChange?.(next);
  };
  const toggle = (id: string, on: boolean): void => {
    const next = !on && own().every((c) => c.id === id || c.hidden) ? state : setHidden(state, id, !on);
    if (next !== state) return commit(next, on ? msgs.columnShown(headerOf(id)) : msgs.columnHidden(headerOf(id)));
    draw();
    announce(msgs.lastColumn(headerOf(id)));
  };
  const placed = (next: ColumnState, id: string): void => {
    if (next === state) return;
    const at = (s: ColumnState): number => s.columns.filter((c) => defOf(c.id)).findIndex((c) => c.id === id);
    const [from, to] = [at(state), at(next)];
    active = id;
    commit(next, msgs.columnMoved(headerOf(id), to < from, to + 1, own().length));
    reveal(id);
  };
  const step = (id: string, by: -1 | 1): void => placed(stepped(id, by), id);
  const pin = (id: string, side: Pin): void => {
    const to = state.columns.find((c) => c.id === id)?.pin === side ? null : side;
    commit(setPin(state, id, to), msgs.columnPinned(headerOf(id), to && sideOf(to)));
    reveal(id);
  };
  const showAll = button(msgs.showAllColumns, () => {
    commit({ ...state, columns: state.columns.map((c) => (c.hidden && defOf(c.id) ? { ...c, hidden: false } : c)) }, msgs.allColumnsShown);
  });
  const reset = button(msgs.resetColumns, () => {
    const first = settingsIn(defs, options.firstState);
    const given = new Set(first.map((c) => c.id));
    const added = state.columns.filter((c) => !given.has(c.id));
    // The grid's own, such as its checkboxes, stay in front, and those the user made come last.
    const columns = [...added.filter((c) => TOOL_IDS.has(c.id)), ...first, ...added.filter((c) => !TOOL_IDS.has(c.id))];
    commit({ ...state, columns: settingsIn(defs, { ...state, columns }) }, msgs.columnsReset);
  });
  whole.append(showAll, reset);

  search.addEventListener('input', () => {
    endDrag();
    find = search.value;
    draw();
    announce(msgs.columnsFound(list.contains(none) ? 0 : list.children.length));
  });
  const idOf = (t: EventTarget | null): string | undefined => (t as Element | null)?.closest<HTMLElement>('.fs-column-row')?.dataset['col'];
  list.addEventListener('change', (e) => {
    const id = idOf(e.target);
    if (id === undefined) return;
    active = id;
    toggle(id, (e.target as HTMLInputElement).checked);
  });
  list.addEventListener('focusin', (e) => {
    const id = idOf(e.target);
    if (id !== undefined && id !== active) choose(id);
  });
  list.addEventListener('keydown', (e) => {
    const id = idOf(e.target);
    if (id === undefined || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (e.altKey) {
      if (!by) return;
      e.preventDefault();
      return step(id, by);
    }
    const rows = listed();
    const to = by ? rows[rows.findIndex((c) => c.id === id) + by] : e.key === 'Home' ? rows[0] : e.key === 'End' ? rows.at(-1) : undefined;
    if (!by && !to) return;
    e.preventDefault();
    if (!to) return;
    lineOf(to.id).box.focus({ preventScroll: true });
    reveal(to.id);
  });

  // Drag from the grip alone, so a press on a name still checks its box and a list full of rows still scrolls by touch.
  let drag: { readonly id: string; readonly pointer: number; readonly startY: number; x: number; y: number; on: boolean; next: ColumnState } | null = null;
  const clearDrop = (): void => {
    for (const row of list.querySelectorAll('[data-drop]')) row.removeAttribute('data-drop');
  };
  const aim = (): void => {
    if (!drag) return;
    clearDrop();
    drag.next = state;
    const row = rootOf(panel).elementFromPoint(drag.x, drag.y)?.closest<HTMLElement>('.fs-column-row');
    const target = row && list.contains(row) ? row.dataset['col'] : undefined;
    if (!row || target === undefined || target === drag.id) return;
    const r = row.getBoundingClientRect();
    const after = drag.y > r.top + r.height / 2;
    drag.next = moved(drag.id, target, after);
    if (drag.next !== state) row.dataset['drop'] = after ? 'after' : 'before';
  };
  const scroll = edgeScroll(list, aim);
  const endDrag = (): void => {
    if (!drag) return;
    clearDrop();
    scroll.stop();
    lines.get(drag.id)?.row.removeAttribute('data-dragged');
    doc.removeEventListener('keydown', onDragKey, true);
    drag = null;
  };
  const onDragKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    endDrag();
  };
  list.addEventListener('pointerdown', (e) => {
    endDrag();
    const id = idOf(e.target);
    if (id === undefined || e.button !== 0) return;
    if (!(e.target as Element).closest('.fs-column-grip')) return choose(id);
    e.preventDefault();
    lineOf(id).box.focus({ preventScroll: true });
    choose(id);
    drag = { id, pointer: e.pointerId, startY: e.clientY, x: e.clientX, y: e.clientY, on: false, next: state };
    list.setPointerCapture(e.pointerId);
    doc.addEventListener('keydown', onDragKey, true);
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    if (!drag.on && Math.abs(e.clientY - drag.startY) < DRAG_START_PX) return;
    drag.on = true;
    lineOf(drag.id).row.dataset['dragged'] = '';
    [drag.x, drag.y] = [e.clientX, e.clientY];
    aim();
    scroll.move(e.clientX, e.clientY);
  });
  list.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { id, next } = drag;
    endDrag();
    placed(next, id);
  });
  list.addEventListener('pointercancel', endDrag);
  // A touch is captured by the element it lands on; taking the capture to the list fires this on that element first.
  list.addEventListener('lostpointercapture', (e) => e.target === list && endDrag());

  panel.append(field, list, place, whole, live);
  container.append(panel);
  draw();

  return {
    setColumnState(next) {
      if (next === held) return;
      // A drag aims at rows that may have moved.
      endDrag();
      held = next;
      state = stateOf(next);
      draw();
    },
    setColumns(columns) {
      if (columns === defs) return;
      endDrag();
      defs = columns;
      state = stateOf(state);
      draw();
    },
    destroy() {
      endDrag();
      panel.remove();
    },
  };
}
