/**
 * Header bands a user collapses and moves (`GridOptions.bands`). A band is known by its names, the outermost first, so
 * the columns of one name path on one pinned side collapse together wherever they stand. Collapsing leaves `hidden` of
 * the column state alone: `shown` gives the settings with the columns a band hides marked as hidden, and the layout,
 * the first view and a sheet read those. Nothing here is in a grid that does not pass `gridBands`.
 */
import { rootOf } from '@flowact/dom/internal';
import { icon, type DrawnIcon } from '@flowact/time-editor/icons';
import type { CellFocus } from '@flowact/virtual';
import { adoptStyle } from '../adopt-style.ts';
import { moveBeside, type ColumnDef, type ColumnSetting, type ColumnState } from '../columns.ts';
import { DRAG_START_PX, type Core } from '../grid.ts';
import { DEFAULT_BAND_MESSAGES, type BandMessages, type GridMessages } from '../messages.ts';

declare const bandsBrand: unique symbol;
/** The `bands` option's type, whose shape is internal: `gridBands` makes one. */
export type GridBands = { readonly [bandsBrand]: true };

type Names = readonly string[];
type Def = Pick<ColumnDef<never>, 'id' | 'header' | 'headerBands' | 'bandShow'>;
type State = Pick<ColumnState, 'columns' | 'collapsedBands'>;

const STYLE = `
.fs-grid-band[tabindex]{cursor:grab}
.fs-grid-band[tabindex]>span{display:flex;align-items:center;gap:4px}
.fs-grid-band[tabindex]>span>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.fs-grid-band .fs-grid-menu{flex:none}
.fs-grid[data-no-drop],.fs-grid[data-no-drop] .fs-grid-cell{cursor:not-allowed}
`;

/** A column of the state, in display order. */
interface Line {
  readonly id: string;
  readonly pin: ColumnSetting['pin'];
  /** Its bands down to the innermost that has a name. */
  readonly names: Names;
  readonly shown: boolean;
}

const named = (def: Def | undefined): Names => {
  const names = def?.headerBands ?? [];
  return names.slice(0, names.findLastIndex((s) => s !== '') + 1);
};
/** Whether `names` start with those of the band `path`. */
const under = (names: Names, path: Names): boolean => path.every((s, k) => (names[k] ?? '') === s);
const keyOf = (path: Names): string => JSON.stringify(path);
/** The outermost collapsed band over `names`. */
const closedOver = (names: Names, closed: ReadonlySet<string>): Names | undefined => {
  for (let n = 1; n <= names.length; n++) if (closed.has(keyOf(names.slice(0, n)))) return names.slice(0, n);
  return undefined;
};

/** The state's columns, with those that a band hides now as hidden ones. */
export function shownColumns(defs: readonly Def[], state: State): readonly ColumnSetting[] {
  const byId = new Map(defs.map((d) => [d.id, d]));
  const closed = new Set(state.collapsedBands?.map(keyOf));
  interface Group {
    readonly path: Names;
    readonly pin: ColumnSetting['pin'];
    readonly closed: boolean;
    /** Every column, those that ask to show now, and of these the band's own, in no band inside it. */
    readonly all: string[];
    readonly asked: string[];
    readonly own: string[];
  }
  const groups = new Map<string, Group>();
  for (const { id, pin, hidden } of state.columns) {
    const def = byId.get(id);
    const names = named(def);
    if (hidden || !names.length) continue;
    const over = closedOver(names, closed);
    const path = over ?? names;
    const key = `${pin} ${over !== undefined} ${keyOf(path)}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { path, pin, closed: over !== undefined, all: [], asked: [], own: [] }));
    g.all.push(id);
    if ((def?.bandShow ?? 'expanded') === (over ? 'expanded' : 'collapsed')) continue;
    g.asked.push(id);
    if (names.length === path.length) g.own.push(id);
  }
  const kept = new Set<string>();
  const empty: Group[] = [];
  for (const g of groups.values()) {
    const ids = g.closed && g.own.length ? g.own : g.asked;
    if (!ids.length && !g.closed) empty.push(g);
    else for (const id of ids.length ? ids : g.all.slice(0, 1)) kept.add(id);
  }
  // An open band whose own columns all wait for it to collapse still stands over the bands inside it, if one shows.
  for (const g of empty.sort((a, b) => b.path.length - a.path.length))
    if (!state.columns.some((c) => c.pin === g.pin && kept.has(c.id) && under(named(byId.get(c.id)), g.path))) kept.add(g.all[0]!);
  return state.columns.map((c) => (c.hidden || kept.has(c.id) || !named(byId.get(c.id)).length ? c : { ...c, hidden: true }));
}

/** The collapsed bands out of untrusted data: those a column is in, each once. */
export function settledBands(defs: readonly Def[], raw: unknown): Pick<ColumnState, 'collapsedBands'> {
  const known = new Map(defs.flatMap((d) => named(d).flatMap((s, k, names) => (s === '' ? [] : [[keyOf(names.slice(0, k + 1)), names.slice(0, k + 1)] as const]))));
  const collapsedBands = new Set((Array.isArray(raw) ? raw : []).flatMap((path: unknown) => {
    const names = known.get(keyOf(path as Names));
    return names ? [names] : [];
  }));
  return collapsedBands.size ? { collapsedBands: [...collapsedBands] } : {};
}

const linesOf = (defs: readonly Def[], state: State): readonly Line[] => {
  const byId = new Map(defs.map((d) => [d.id, d]));
  return shownColumns(defs, state).map((c) => ({ id: c.id, pin: c.pin, names: named(byId.get(c.id)), shown: !c.hidden }));
};

/** The lines of the band `path` around line `i`: those no shown column of another band parts from it. */
function partAt(lines: readonly Line[], i: number, path: Names): readonly number[] {
  const out = [i];
  for (const step of [-1, 1])
    for (let j = i + step; lines[j] && lines[j]!.pin === lines[i]!.pin; j += step) {
      if (under(lines[j]!.names, path)) out.push(j);
      else if (lines[j]!.shown) break;
    }
  return out.sort((a, b) => a - b);
}

export type BandRefusal = { readonly why: 'parent' | 'pinned' | 'end'; readonly parent?: string };
/** What a band goes past: the lines of a band, or one column. */
export type BandUnit = { readonly part: readonly number[]; readonly name: string | null };

/** What the band `path` would stand beside at line `i`, or why it cannot: it stays inside the bands over it. */
function unitAt(lines: readonly Line[], i: number, path: Names): BandUnit | BandRefusal {
  const { names } = lines[i]!;
  const k = path.length - 1;
  const band = (n: number): BandUnit => ({ part: partAt(lines, i, names.slice(0, n + 1)), name: names[n]! });
  const apart = path.findIndex((s, j) => j < k && (names[j] ?? '') !== s);
  if (apart >= 0) {
    const parent = path.slice(apart, k).findLast((s) => s !== '');
    return parent === undefined ? band(apart) : { why: 'parent', parent };
  }
  const n = names.findIndex((s, j) => j >= k && s !== '');
  return n < 0 ? { part: [i], name: null } : band(n);
}

/** The state with the part of the band `path` at column `id` beside what stands at column `target`, or why it cannot go there. */
export function moveBand<S extends State>(defs: readonly Def[], state: S, id: string, path: Names, target: string, after: boolean): { readonly state: S; readonly unit: BandUnit } | BandRefusal {
  const lines = linesOf(defs, state);
  const [i, t] = [lines.findIndex((l) => l.id === id), lines.findIndex((l) => l.id === target)];
  if (lines[i]!.pin !== lines[t]!.pin) return { why: 'pinned' };
  const unit = unitAt(lines, t, path);
  if ('why' in unit) return unit;
  const part = new Set(partAt(lines, i, path));
  const at = after ? unit.part.at(-1)! + 1 : unit.part[0]!;
  const rest = (from: number, to: number): ColumnSetting[] => state.columns.slice(from, to).filter((_, j) => !part.has(from + j));
  const columns = [...rest(0, at), ...state.columns.filter((_, j) => part.has(j)), ...rest(at, state.columns.length)];
  return { state: columns.every((c, j) => c === state.columns[j]) ? state : { ...state, columns }, unit };
}

/** `moveBeside` past the columns a collapsed band hides: one from outside stays outside, and one of it takes the band along. */
export function moveColumn<S extends ColumnState>(defs: readonly Def[], state: S, id: string, target: string, after: boolean): ColumnState {
  const lines = linesOf(defs, state);
  const closed = new Set(state.collapsedBands?.map(keyOf));
  const namesOf = (x: string): Names => lines.find((l) => l.id === x)?.names ?? [];
  const mine = closedOver(namesOf(id), closed);
  if (mine && !under(namesOf(target), mine)) {
    const moved = moveBand(defs, state, id, mine, target, after);
    return 'state' in moved ? moved.state : state;
  }
  const over = closedOver(namesOf(target), closed);
  if (!over || over === mine || (mine && under(mine, over))) return moveBeside(state, id, target, after);
  const part = partAt(lines, lines.findIndex((l) => l.id === target), over);
  return moveBeside(state, id, lines[part.at(after ? -1 : 0)!]!.id, after);
}

/** The next shown column on the same side. */
const nextShown = (lines: readonly Line[], i: number, step: -1 | 1, skip = (_: number): boolean => false): Line | undefined => {
  let j = i + step;
  while (lines[j] && (!lines[j]!.shown || skip(j))) j += step;
  return lines[j];
};

/** What the grid calls of the option. */
export interface BandEngine {
  readonly shown: typeof shownColumns;
  readonly settle: typeof settledBands;
  readonly part: typeof bandPart;
}

const ENGINE: BandEngine = { shown: shownColumns, settle: settledBands, part: bandPart };

/**
 * The `bands` option: lets the user collapse the header bands (`ColumnDef.headerBands`) to the columns that stand for
 * them (`ColumnDef.bandShow`), and move a band with its columns. Only a bundle that imports it holds the code.
 */
export const gridBands = (): GridBands => ENGINE as unknown as GridBands;

function bandPart<R>(core: Core<R>) {
  const { announce, arrow, container, doc, grid, head, options, pop } = core;
  const msgs = { ...DEFAULT_BAND_MESSAGES, ...core.msgs } as Required<GridMessages> & BandMessages;
  adoptStyle(container, STYLE);

  interface Spot {
    readonly k: number;
    readonly from: number;
    readonly label: string;
    readonly id: string;
    readonly path: Names;
  }
  /** The index of the named band over the column of `f` in the band row of `f`, -1 for none. */
  const find = (f: CellFocus = core.focus): number => core.placed[f.row + core.top]?.findIndex((b) => b.label !== '' && b.from <= f.col && f.col < b.to) ?? -1;
  const spotOf = (k: number, index: number): Spot | undefined => {
    const b = core.placed[k]?.[index];
    const def = b && core.lay.cols[b.from];
    return b && def && b.label !== '' ? { k, from: b.from, label: b.label, id: def.id, path: named(def).slice(0, k + 1) } : undefined;
  };
  const spotIn = (el: Element): Spot | undefined => {
    const cell = el.closest<HTMLElement>('.fs-grid-band');
    const k = core.bandRows.indexOf(cell?.parentElement as HTMLElement);
    return cell && k >= 0 ? spotOf(k, core.placed[k]!.findIndex((b) => b.from + 1 === Number(cell.getAttribute('aria-colindex')))) : undefined;
  };
  const closedNow = (): ReadonlySet<string> => new Set(core.state.collapsedBands?.map(keyOf));
  const toggled = (path: Names): ColumnState => {
    const { collapsedBands = [], ...rest } = core.state;
    const key = keyOf(path);
    const others = collapsedBands.filter((p) => keyOf(p) !== key);
    const next = others.length < collapsedBands.length ? others : [...collapsedBands, path];
    return next.length ? { ...rest, collapsedBands: next } : rest;
  };
  /** True while collapsed, false while open, null for a band that looks the same either way or stands inside a collapsed one. */
  const collapsed = ({ path }: Spot): boolean | null => {
    const closed = closedNow();
    if (closed.has(keyOf(path))) return closedOver(path, closed)!.length === path.length || null;
    if (closedOver(path, closed)) return null;
    const [now, then] = [shownColumns(core.defs, core.state), shownColumns(core.defs, toggled(path))];
    return now.some((c, i) => c.hidden !== then[i]!.hidden) ? false : null;
  };

  /** The columns of the band that is being toggled, whose first one the focus lands on. */
  let landing: ReadonlySet<string> | null = null;
  const toggle = (spot: Spot): void => {
    const was = collapsed(spot);
    if (was === null) return;
    const lines = linesOf(core.defs, core.state);
    const { pin } = lines.find((l) => l.id === spot.id)!;
    landing = new Set(lines.flatMap((l) => (l.pin === pin && under(l.names, spot.path) ? [l.id] : [])));
    core.focus = { row: spot.k - core.top, col: spot.from };
    core.commit(toggled(spot.path));
    const col = core.lay.cols.findIndex((c) => landing!.has(c.id));
    landing = null;
    core.setFocus({ row: spot.k - core.top, col }, true);
    announce(msgs.bandToggled(spot.label, !was, core.lay.cols.filter((c) => under(named(c), spot.path)).length));
  };

  /** The state after one step, or why the band stays. */
  const stepped = (spot: Spot, step: -1 | 1): (ReturnType<typeof moveBand<ColumnState>> & { readonly to?: Line }) => {
    const lines = linesOf(core.defs, core.state);
    const i = lines.findIndex((l) => l.id === spot.id);
    const part = new Set(partAt(lines, i, spot.path));
    const to = nextShown(lines, i, step, (j) => part.has(j));
    return to ? { ...moveBand(core.defs, core.state, spot.id, spot.path, to.id, step > 0), to } : { why: 'end' };
  };
  const settle = (spot: Spot, moved: ReturnType<typeof moveBand<ColumnState>>, target: string, after: boolean): void => {
    if ('why' in moved) return announce(msgs.bandNotMoved(spot.label, moved.why, moved.parent ?? ''));
    if (moved.state === core.state) return;
    core.commit(moved.state);
    core.setFocus({ row: spot.k - core.top, col: core.lay.index.get(spot.id)! }, true);
    announce(msgs.bandMoved(spot.label, after ? 'after' : 'before', moved.unit.name ?? core.defOf(target)?.header ?? ''));
  };
  const step = (spot: Spot, by: -1 | 1): void => {
    const { to, ...moved } = stepped(spot, by);
    settle(spot, moved, to?.id ?? '', by > 0);
  };

  /** What the band's menu offers now: what its keys and a drag do, by a press. */
  const itemsOf = (spot: Spot): readonly [string, () => void, DrawnIcon?][] => {
    const open = collapsed(spot);
    const [backward, forward] = core.rtl ? [msgs.moveRight, msgs.moveLeft] : [msgs.moveLeft, msgs.moveRight];
    return [
      ...(open === null ? [] : [[msgs.toggleRow(open), () => toggle(spot)] as [string, () => void]]),
      ...('state' in stepped(spot, -1) ? [[backward, () => step(spot, -1), 'chevron-left'] as [string, () => void, DrawnIcon]] : []),
      ...('state' in stepped(spot, 1) ? [[forward, () => step(spot, 1), 'chevron-right'] as [string, () => void, DrawnIcon]] : []),
    ];
  };
  const openMenu = (spot: Spot, anchor: Element): void => {
    const items = itemsOf(spot);
    if (!items.length) return;
    core.setFocus({ row: spot.k - core.top, col: spot.from }, true);
    pop.open(anchor, 'menu', msgs.bandMenu(spot.label), items.map(([label, run, name]) => core.menuItem(label, run, name)), core.backToCell);
  };

  const button = (kind: string, label: string, name: DrawnIcon): HTMLButtonElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = `fs-btn fs-grid-menu ${kind}`;
    b.dataset.variant = 'ghost';
    b.dataset.size = 'xs';
    b.dataset.icon = '';
    b.tabIndex = -1;
    b.setAttribute('aria-label', label);
    b.append(icon(container, name, options.icons));
    return b;
  };

  const startDrag = (e: PointerEvent, spot: Spot): void => {
    let drop: { readonly id: string; readonly after: boolean; readonly moved: ReturnType<typeof moveBand<ColumnState>> } | null = null;
    let mark: HTMLElement | null = null;
    const clear = (): void => {
      mark?.removeAttribute('data-drop');
      grid.removeAttribute('data-no-drop');
      mark = null;
    };
    let dragging = false;
    core.track(e, {
      move(ev) {
        if (!dragging && Math.abs(ev.clientX - e.clientX) < DRAG_START_PX) return;
        dragging = true;
        clear();
        drop = null;
        const cell = rootOf(grid).elementFromPoint(ev.clientX, head.getBoundingClientRect().top + core.rh / 2)?.closest<HTMLElement>('[role=columnheader]');
        if (!cell || !head.contains(cell)) return;
        const d = Number(cell.getAttribute('aria-colindex')) - 1;
        const id = core.lay.cols[d]!.id;
        const lines = linesOf(core.defs, core.state);
        const own = partAt(lines, lines.findIndex((l) => l.id === spot.id), spot.path);
        if (own.some((i) => lines[i]!.id === id)) return;
        const moved = moveBand(core.defs, core.state, spot.id, spot.path, id, false);
        if ('why' in moved) {
          drop = { id, after: false, moved };
          grid.dataset.noDrop = '';
          return;
        }
        // Before or after by the half of the whole unit the pointer is in, whose columns may be several.
        const shown = moved.unit.part.flatMap((i) => core.lay.index.get(lines[i]!.id) ?? []);
        const box = cell.getBoundingClientRect();
        const across = (ev.clientX - box.left) / box.width;
        const after = shown.indexOf(d) + (core.rtl ? 1 - across : across) > shown.length / 2;
        mark = head.querySelector<HTMLElement>(`[aria-colindex="${shown.at(after ? -1 : 0)! + 1}"]`) ?? cell;
        mark.dataset.drop = after ? 'after' : 'before';
        drop = { id, after, moved: moveBand(core.defs, core.state, spot.id, spot.path, id, after) };
      },
      up() {
        clear();
        if (drop) settle(spot, drop.moved, drop.id, drop.after);
      },
      cancel: clear,
    });
  };

  grid.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    const spot = e.button === 0 && !t.closest('button') ? spotIn(t) : undefined;
    if (spot) startDrag(e, spot);
  });
  grid.addEventListener('click', (e) => {
    const t = (e.target as Element).closest('button');
    const spot = t && spotIn(t);
    if (!spot) return;
    if (t.classList.contains('fs-grid-fold')) toggle(spot);
    else openMenu(spot, t.closest('.fs-grid-band')!);
  });

  return {
    find,
    /** The column the focus goes to while a band is toggled. */
    landing: (): number | undefined => (landing ? core.lay.cols.findIndex((c) => landing!.has(c.id)) : undefined),
    step(id: string, by: -1 | 1): ColumnState {
      const lines = linesOf(core.defs, core.state);
      const i = lines.findIndex((l) => l.id === id);
      const to = nextShown(lines, i, by);
      return to && to.pin === lines[i]!.pin ? moveColumn(core.defs, core.state, id, to.id, by > 0) : core.state;
    },
    beside: (id: string, target: string, after: boolean): ColumnState => moveColumn(core.defs, core.state, id, target, after),
    /** Puts the buttons in a band's cell, around its label. */
    draw(c: HTMLElement, k: number, from: number): void {
      const spot = spotOf(k, core.placed[k]!.findIndex((b) => b.from === from));
      if (!spot) return;
      const open = collapsed(spot);
      c.tabIndex = -1;
      c.setAttribute('aria-label', spot.label);
      const label = c.firstElementChild!;
      const own = doc.createElement('span');
      own.dir = 'auto';
      own.textContent = spot.label;
      label.removeAttribute('dir');
      label.replaceChildren(own);
      if (open !== null) {
        const b = button('fs-grid-fold', msgs.toggleRow(open), 'chevron-right');
        b.firstElementChild!.toggleAttribute('data-open', !open);
        for (const el of [c, b]) el.setAttribute('aria-expanded', String(!open));
        own.before(b);
      }
      if (itemsOf(spot).length) {
        const b = button('', msgs.bandMenu(spot.label), 'more-vertical');
        b.setAttribute('aria-haspopup', 'menu');
        own.after(b);
      }
    },
    /** Gives the band under the focus the grid's tab stop. */
    mark(): void {
      const at = find();
      core.bandCells.forEach((cells, k) => {
        for (const [i, c] of cells) if (c.hasAttribute('tabindex')) c.tabIndex = k === core.focus.row + core.top && i === at ? 0 : -1;
      });
    },
    /** The keys of a band, and ArrowUp from the column header under it. */
    key(e: KeyboardEvent): boolean {
      const { row, col } = core.focus;
      const rows = core.placed.length;
      const k = row + core.top;
      if (k > rows || rows === 0) return false;
      const held = e.ctrlKey || e.metaKey || e.altKey || e.shiftKey;
      /** The band row nearest to `from` in the direction `by` that has a band over this column. */
      const near = (from: number, by: -1 | 1): number => {
        let at = from;
        while (at >= 0 && at < rows && find({ row: at - core.top, col }) < 0) at += by;
        return at;
      };
      const go = (at: number, to = col): void => core.setFocus({ row: at - core.top, col: to }, true);
      if (k === rows) {
        const up = !held && e.key === 'ArrowUp' ? near(rows - 1, -1) : -1;
        if (up < 0) return false;
        go(up);
      } else {
        const index = find();
        const spot = spotOf(k, index);
        if (!spot) return false;
        const key = arrow(e.key);
        const across = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
        if (e.altKey && e.key === 'ArrowDown') openMenu(spot, core.bandCells[k]!.get(index)!);
        else if (across && (e.ctrlKey || e.metaKey) && e.shiftKey) step(spot, across);
        else if (held) return false;
        else if (e.key === 'Enter' || e.key === ' ') toggle(spot);
        else if (e.key === 'ArrowUp') {
          const up = near(k - 1, -1);
          if (up >= 0) go(up);
        } else if (e.key === 'ArrowDown') go(near(k + 1, 1));
        else if (across || key === 'Home' || key === 'End') {
          const bands = core.placed[k]!.filter((b) => b.label !== '');
          const at = across ? bands.findIndex((b) => b.from === spot.from) + across : key === 'Home' ? 0 : bands.length - 1;
          if (bands[at]) go(k, bands[at].from);
        } else return false;
      }
      e.preventDefault();
      return true;
    },
  };
}
