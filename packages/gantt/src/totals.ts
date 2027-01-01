/** Rows of totals per period under the chart (`GanttOptions.totals`). */
import type { Id, Store } from '@flowact/data';
import { activeIn, adoptStyle } from '@flowact/dom/internal';
import type { Minute } from '@flowact/scheduling';
import { scaleWidth, ticks, xOf, type TickCell, type TimeScale, type TimeSpan } from '@flowact/timeline';
import { indexIntervals, type IntervalIndex } from '@flowact/virtual';
import { DEFAULT_TOTAL_MESSAGES, type GanttTotalMessages } from './plan-messages.ts';
import { formatMinute, type TaskSpan } from './tasks.ts';

/** One row of totals. */
export interface GanttTotal<R> {
  /** Shown beside the cells and in the name of each. */
  readonly label: string;
  /**
   * The value of one period, from the tasks and milestones with a bar in it, in the order of the store. Summaries and
   * inactive tasks are left out, and a split task counts only where it has a segment. Null shows an empty cell.
   */
  value(records: readonly R[], range: TimeSpan): number | string | null;
  /** What the period needs: the cell shows `3/5`, and a number below it is marked as a shortage. */
  readonly need?: number | ((range: TimeSpan) => number | null);
  /** A number as the row shows it. Default: in the Gantt's `locale`, at most two decimals. */
  format?(value: number): string;
}

/** One cell as it is shown and read out. */
export interface TotalCell {
  readonly value: number | string | null;
  readonly need: number | null;
  readonly text: string;
  readonly name: string;
  readonly short: boolean;
}

/** What the Gantt hands its totals. */
export interface GanttTotalsContext<R> {
  readonly root: HTMLElement;
  readonly gridEl: HTMLElement;
  readonly right: HTMLElement;
  readonly uid: string;
  readonly rh: number;
  readonly rtl: boolean;
  readonly store: Store<R>;
  readonly messages: Partial<GanttTotalMessages> | undefined;
  readonly locale: string | undefined;
  spans(): ReadonlyMap<Id, TaskSpan>;
  inactive(): ReadonlySet<Id>;
  /** The filters of the task table, undefined with none. */
  filter(): ((record: R) => boolean) | undefined;
  scale(): TimeScale;
  /** The part of the scale to draw, in content px, and where a span of it sits in the body. */
  window(): { readonly left: number; readonly right: number };
  bodySpan(x: number, width: number): { readonly left: number; readonly width: number };
  /** The content x at the left edge of the timeline. */
  viewX(): number;
  /** Scrolls a span of the scale into view and draws. */
  showX(x: number, width: number): void;
  /** Puts the focus on the last row of the table, or on the last bar. */
  focusTable(): void;
  focusLastBar(): boolean;
}

/** What the Gantt calls of its totals. */
export interface GanttTotalsPart {
  /** Draws the cells of the window. */
  paint(): void;
  /** Follows a scroll that draws nothing. */
  scroll(): void;
  /** Forgets every value, for values that come from outside the store. */
  reset(): void;
  /** Puts the focus on the first row, at `time` or, without one, on its label. */
  focus(time?: Minute): void;
  /** One list per row, one cell per period. */
  read(cells: readonly TimeSpan[]): readonly { readonly label: string; readonly cells: readonly TotalCell[] }[];
}

/** The `totals` option's type; `ganttTotals` makes one. */
export interface GanttTotals<R> {
  readonly rows: readonly GanttTotal<R>[];
  mount(context: GanttTotalsContext<R>): GanttTotalsPart;
}

const LINE = 'var(--fs-grid-line,var(--fs-border,#e4e4e7))';
const SHORT = 'var(--fs-gantt-critical,var(--fs-time-overallocated,#dc2626))';
const FOCUS = 'outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:calc(-1 * var(--fs-focus-width,2px))';
// The chart is the one row that grows, with or without the load panel between it and the totals. The label's end border
// goes on with the splitter.
const STYLE = `
.fs-gantt-has-totals:not(.fs-gantt-has-load){grid-template-rows:minmax(0,1fr)}
.fs-gantt-totals{grid-area:3/1/4/-1;border-top:1px solid ${LINE};background:var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5));font-size:calc(12px * var(--fs-text-scale,1));font-variant-numeric:tabular-nums}
.fs-gantt-total{display:flex;box-sizing:border-box}
.fs-gantt-total+.fs-gantt-total{border-top:1px solid ${LINE}}
.fs-gantt-total>*,.fs-gantt-total-cell{box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fs-gantt-total>[role=rowheader]{flex:none;width:calc(var(--fs-gantt-left) + 6px);padding:0 8px;border-inline-end:6px solid ${LINE};font-weight:600}
.fs-gantt-total>[role=none]{flex:1;overflow:clip}
.fs-gantt-total>[role=none]>div{position:relative;width:var(--fs-gantt-w);height:100%}
.fs-gantt-total-cell{position:absolute;top:0;height:100%;padding:0 2px;text-align:center;border-inline-start:1px solid ${LINE}}
.fs-gantt-total-cell[data-short]{font-weight:700;box-shadow:inset 0 -3px ${SHORT};background:repeating-linear-gradient(135deg,color-mix(in srgb,${SHORT} 16%,transparent) 0 3px,transparent 3px 6px)}
@media (forced-colors:active){.fs-gantt-total-cell[data-short]{border-bottom:3px solid CanvasText}}
.fs-gantt-total>:focus,.fs-gantt-total-cell:focus{${FOCUS}}
`;

/**
 * The `totals` option: rows under the chart with one value per day, week or month of the scale, which a screen reader
 * reads as the last rows of the table. They count the tasks the filters of the table leave, those in a collapsed
 * branch too; `all` counts every task. A separate export, so a Gantt without it does not bundle it.
 */
export function ganttTotals<R>(rows: readonly GanttTotal<R>[], { all = false }: { readonly all?: boolean } = {}): GanttTotals<R> {
  return { rows, mount: (core) => mount(rows, all, core) };
}

const setAttr = (el: Element, name: string, value: string): void => void (el.getAttribute(name) !== value && el.setAttribute(name, value));
const DAY = 1440;

function mount<R>(rows: readonly GanttTotal<R>[], all: boolean, core: GanttTotalsContext<R>): GanttTotalsPart {
  const { root, gridEl, right, rh, rtl, store } = core;
  const msg = { ...DEFAULT_TOTAL_MESSAGES, ...core.messages };
  const doc = root.ownerDocument;
  const number = new Intl.NumberFormat(core.locale, { maximumFractionDigits: 2 });
  adoptStyle(root, STYLE);
  root.classList.add('fs-gantt-has-totals');
  const box = doc.createElement('div');
  box.className = 'fs-gantt-totals';
  box.id = `${core.uid}-totals`;
  box.setAttribute('role', 'rowgroup');
  box.setAttribute('aria-label', msg.totals);
  // The rows belong to the table, after its own.
  gridEl.setAttribute('aria-owns', box.id);
  const lines = rows.map((row, i) => {
    const el = doc.createElement('div');
    el.className = 'fs-gantt-total';
    el.style.height = `${rh}px`;
    el.style.lineHeight = `${rh - 1}px`;
    el.setAttribute('role', 'row');
    const label = doc.createElement('div');
    label.setAttribute('role', 'rowheader');
    label.tabIndex = -1;
    label.textContent = row.label;
    label.dataset.row = String(i);
    const track = doc.createElement('div');
    track.setAttribute('role', 'none');
    const strip = doc.createElement('div');
    strip.setAttribute('role', 'none');
    track.append(strip);
    el.append(label, track);
    box.append(el);
    return { el, label, strip, cells: new Map<Minute, HTMLElement>(), values: new Map<Minute, TotalCell>() };
  });
  root.append(box);

  /** What the values were counted from. A store or scale of another version forgets them. */
  let of: readonly unknown[] = [];
  let index: { readonly of: readonly unknown[]; readonly ids: readonly Id[]; readonly at: IntervalIndex<number> } | undefined;
  const same = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
  const source = (): readonly unknown[] => [store.version, core.spans(), all ? undefined : core.filter()];
  const records = (range: TimeSpan): R[] => {
    const now = source();
    if (!index || !same(index.of, now)) {
      const filter = now[2] as ((r: R) => boolean) | undefined;
      const inactive = core.inactive();
      const ids: Id[] = [];
      const spans: { id: number; lo: number; hi: number }[] = [];
      for (const [id, span] of core.spans()) {
        const r = store.get(id);
        if (r === undefined || span.kind === 'summary' || inactive.has(id) || (filter && !filter(r))) continue;
        // A moment, such as a milestone, is in the period it starts.
        for (const s of span.segments ?? [span]) spans.push({ id: ids.length, lo: s.start, hi: Math.max(s.end, s.start + 1) });
        ids.push(id);
      }
      index = { of: now, ids, at: indexIntervals(spans) };
    }
    const found = [...new Set(index.at.query(range))].sort((a, b) => a - b);
    return found.flatMap((k) => store.get(index!.ids[k]!) ?? []);
  };
  const cellOf = (row: GanttTotal<R>, range: TimeSpan, list: readonly R[]): TotalCell => {
    const { start, end } = range;
    const value = row.value(list, { start, end });
    const need = (typeof row.need === 'function' ? row.need({ start, end }) : row.need) ?? null;
    const write = (n: number): string => row.format?.(n) ?? number.format(n);
    const shown = value === null ? '' : typeof value === 'number' ? write(value) : value;
    const short = need !== null && typeof value === 'number' && value < need;
    const whole = start % DAY === 0 && end % DAY === 0;
    const day = (t: number): string => formatMinute(t as Minute).slice(0, whole ? 10 : undefined);
    const wanted = need === null || value === null ? undefined : write(need);
    return {
      value,
      need,
      short,
      text: wanted === undefined ? shown : `${shown}/${wanted}`,
      name: msg.total({ label: row.label, from: day(start), ...(whole && end - start > DAY && { to: day(end - DAY) }), value: shown, ...(wanted !== undefined && { need: wanted }), ...(short && { short: write(need - (value as number)) }) }),
    };
  };
  const read = (cells: readonly TimeSpan[]) => {
    const lists = cells.map((c) => records(c));
    return rows.map((row) => ({ label: row.label, cells: cells.map((c, k) => cellOf(row, c, lists[k]!)) }));
  };

  /** The cell with the focus, by its row and a time in it, and whether the focus is on the row's label. */
  let at: { readonly row: number; readonly time: Minute | undefined } | undefined;
  const bottom = (from: number, to: number): readonly TickCell[] => ticks(core.scale(), Math.max(0, from), Math.min(scaleWidth(core.scale()), to)).at(-1)?.cells ?? [];
  const cellAt = (time: Minute): TickCell | undefined => {
    const x = xOf(core.scale(), time);
    const near = bottom(x - 2, x + 2);
    return near.find((c) => c.end > time) ?? near.at(-1);
  };
  const timeOf = new WeakMap<Element, Minute>();
  const scroll = (): void => {
    for (const l of lines) l.strip.style.transform = `translateX(${-right.scrollLeft}px)`;
  };
  const paint = (): void => {
    const now = [...source(), core.scale()];
    if (!same(of, now)) for (const l of lines) l.values.clear();
    of = now;
    const had = box.contains(activeIn(box));
    const held = had && at?.time !== undefined ? cellAt(at.time) : undefined;
    const { left, right: end } = core.window();
    const shown = bottom(left, end);
    const cells = held && !shown.some((c) => c.start === held.start) ? [...shown, held] : shown;
    const first = Number(gridEl.getAttribute('aria-rowcount')) - rows.length;
    const lists = new Map<Minute, R[]>();
    lines.forEach((l, i) => {
      setAttr(l.el, 'aria-rowindex', String(first + i + 1));
      const gone = new Map(l.cells);
      for (const c of cells) {
        let v = l.values.get(c.start);
        if (!v) {
          let list = lists.get(c.start);
          if (!list) lists.set(c.start, (list = records(c)));
          l.values.set(c.start, (v = cellOf(rows[i]!, c, list)));
        }
        let el = l.cells.get(c.start);
        gone.delete(c.start);
        if (!el) {
          el = doc.createElement('div');
          el.className = 'fs-gantt-total-cell';
          el.setAttribute('role', 'gridcell');
          el.tabIndex = -1;
          el.dataset.row = String(i);
          timeOf.set(el, c.start);
          l.cells.set(c.start, el);
          l.strip.append(el);
        }
        const place = core.bodySpan(c.x, c.width);
        el.style.left = `${place.left}px`;
        el.style.width = `${place.width}px`;
        if (el.textContent !== v.text) el.textContent = v.text;
        setAttr(el, 'aria-label', v.name);
        el.toggleAttribute('data-short', v.short);
      }
      for (const [start, el] of gone) {
        l.cells.delete(start);
        el.remove();
      }
    });
    scroll();
    // Another unit has other cells: the focus goes to the one that holds its time.
    if (held && !box.contains(activeIn(box))) lines[at!.row]!.cells.get(held.start)?.focus({ preventScroll: true });
  };

  const go = (row: number, cell: TickCell | undefined): void => {
    const l = lines[row]!;
    at = { row, time: cell?.start };
    if (!cell) return l.label.focus({ preventScroll: true });
    core.showX(cell.x, cell.width);
    // Out of the drawn window until the scroll above, so it is there only now.
    l.cells.get(cell.start)?.focus({ preventScroll: true });
  };
  box.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement;
    at = { row: Number(el.dataset.row), time: timeOf.get(el) };
  });
  box.addEventListener('keydown', (e) => {
    if (!at || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const { row, time } = at;
    const cell = time === undefined ? undefined : cellAt(time);
    const width = scaleWidth(core.scale());
    /** The cell beside `cell`, on the side later in time or earlier. */
    const beside = (later: boolean): TickCell | undefined => {
      if (!cell) return undefined;
      const x = later !== rtl ? cell.x + cell.width + 1 : cell.x - 1;
      return x < 0 || x > width ? undefined : bottom(x - 0.5, x + 0.5)[0];
    };
    const key = !rtl ? e.key : e.key === 'ArrowLeft' ? 'ArrowRight' : e.key === 'ArrowRight' ? 'ArrowLeft' : e.key;
    if (key === 'ArrowUp' && !row) {
      if (!cell || !core.focusLastBar()) core.focusTable();
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      if (rows[row + (key === 'ArrowUp' ? -1 : 1)]) go(row + (key === 'ArrowUp' ? -1 : 1), cell);
    } else if (key === 'ArrowRight') {
      // From the label to the first period in view.
      const edge = core.viewX() + (rtl ? right.clientWidth - 2 : 2);
      const next = cell ? beside(true) : bottom(edge - 1, edge + 1).at(-1);
      if (next) go(row, next);
    } else if (key === 'ArrowLeft') {
      if (cell) go(row, beside(false));
    } else if (key === 'Home') go(row, undefined);
    else if (key === 'End') go(row, bottom(rtl ? 0 : width - 1, rtl ? 1 : width).at(-1));
    else return;
    e.preventDefault();
  });
  // Under the last row of the table, its summary row too. An open editor keeps its keys.
  gridEl.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'ArrowDown' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !/gridcell|columnheader|rowheader/.test((e.target as Element).getAttribute('role') ?? '')) return;
      const row = (e.target as Element).closest('[role=row]');
      if (Number(row?.getAttribute('aria-rowindex')) !== Number(gridEl.getAttribute('aria-rowcount')) - rows.length) return;
      e.preventDefault();
      e.stopPropagation();
      go(0, undefined);
    },
    true,
  );
  // No scrollbar of their own: a wheel over them scrolls the chart, which they follow.
  box.addEventListener('wheel', (e) => void (e.ctrlKey || right.scrollBy(e.deltaX, e.deltaY)), { passive: true });

  return {
    paint,
    scroll,
    reset: () => void (of = []),
    focus: (time) => go(0, time === undefined ? undefined : cellAt(time)),
    read,
  };
}
