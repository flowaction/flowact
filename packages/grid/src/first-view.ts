/** The grid's rows as a table for the page a server sends. Reads the same options as `createGrid` and needs no DOM. */
import { deriveRows, type DerivedRows, type Id, type Row, type RowQuery, type RowSource } from '@flowact/data';
import type { FirstViewOptions, FirstViewRow } from '@flowact/dom';
import { firstViewHtml, firstViewRows } from '@flowact/dom/internal';
import type { Calculate } from './calculated.ts';
import { bandDepth, bandsOf, cellText, createFinder, datedState, localText, normalizeState, queryOf, resolveColumn, screenText, searchWords, type Column, type ColumnDef } from './columns.ts';
import type { GridOptions } from './grid.ts';
import { datesOf, groupLevels } from './group.ts';
import { DEFAULT_MESSAGES, type GridMessages } from './messages.ts';
import { rankedIds, rankingOf } from './order.ts';
import type { BandEngine } from './parts/bands.ts';
import type { PivotLine, PivotView, pivotPlan } from './pivot.ts';
import { placeRows, topRows, withFooters } from './rows.ts';
import { endOf, headsOf } from './span.ts';
import { aggText, footLabel, groupLabel, nameSpan, showsTotals } from './sheet.ts';
import { foldsOf, pivotOf } from './state.ts';

const INDENT_PX = 16;
const NUMBER = 'fs-number';

/**
 * The rows `createGrid` shows first with these options, as HTML: the same columns, order, filters, groups, tree, texts,
 * pinned rows, page, and totals, up to `first.rows` rows. Write it into the element that `createGrid` is called with,
 * which takes it out. `connection` is not called: the table holds the records `source` has.
 */
export function gridFirstView<R>(options: Omit<GridOptions<R>, 'editors' | 'rowDetail'> & { readonly rowDetail?: unknown }, first?: boolean | FirstViewOptions): string {
  const { connection, view, rowHeight, source } = options;
  const msgs: Required<GridMessages> = { ...DEFAULT_MESSAGES, ...options.messages };
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const loc = options.locale !== undefined || options.hourCycle !== undefined || options.calendarSystem !== undefined ? localText(options) : undefined;
  const units = options.timeEditorMessages?.units;
  const engine = options.pivotEngine as unknown as typeof pivotPlan | undefined;
  const calculation = (options.calculatedColumns as unknown as Calculate | undefined)?.(options.columns, (view ? view.state : options.columnState)?.calculated, { zone, msgs, loc, units });
  const columns = calculation?.defs ?? options.columns;
  const pivot = view ? pivotOf(view, options as GridOptions<R>) : options.pivot;
  // Rows the server sorts, filters, and counts, so what the source holds of them is drawn as it came.
  const range = !pivot && connection?.rows !== undefined;

  const resolve = (c: ColumnDef<R>): Column<R> => {
    const col = resolveColumn(c, zone, msgs, loc, units);
    return col.width === undefined && c.time && c.time.dateOnly !== true ? { ...col, width: 160 } : col;
  };
  const tool = (id: string, width: number): Column<R> => ({ id, header: '', value: () => null, width, minWidth: width, pin: 'start', sortable: false, filterable: false, searchable: false });
  const resolved = columns.map(resolve);
  const defs: readonly Column<R>[] = pivot
    ? resolved
    : [...(options.rowNumbers ? [{ ...tool(NUMBER, 56), align: 'end' as const }] : []), ...(options.rowOrder && !range ? [tool('fs-move', 32)] : []), ...(options.checkboxSelection ? [tool('fs-select', 40)] : []), ...(options.rowDetail ? [tool('fs-detail', 32)] : []), ...resolved];
  let state = normalizeState(defs, view ? view.state : options.columnState);
  const query: RowQuery<R> = { ...options.query, ...(view && foldsOf(view)) };
  const groupBy = range ? undefined : state.group?.length ? groupLevels(defs, state.group, { msgs, text: options, weekStart: options.weekStart }) : query.groupBy;

  const today = { zone, ...datesOf({ text: options, weekStart: options.weekStart }) };
  let derived: DerivedRows;
  let read: (id: Id) => unknown = (id) => source.get(id);
  let pview: PivotView | undefined;
  let shownDefs = defs;
  if (pivot) {
    const now = datedState(state, today);
    const keep = queryOf(defs, now, query, zone).filter;
    const records = source.ids().flatMap((id) => {
      const r = source.get(id);
      return r !== undefined && (!keep || keep(r)) ? [r] : [];
    });
    // A pivot the server computes is not there yet, and one over a part of the records would show wrong numbers.
    const made = options.loadComputed || connection?.complete === false ? undefined : engine?.(pivot, columns, { zone, msgs, text: options, loc, units, calculation }).view(records, now.filters);
    if (!made || typeof made === 'string') return '';
    pview = made;
    state = made.settle(view ? view.state : options.columnState);
    const lines = new Map<Id, PivotLine>(made.lines.map((l) => [l.id, l]));
    derived = deriveRows({ ids: () => [...lines.keys()], get: (id) => lines.get(id) }, { ...queryOf(made.columns, state, {}, zone), parent: (l: PivotLine) => l.parent, ...(query.collapsed && { collapsed: query.collapsed }) });
    read = (id) => lines.get(id);
    shownDefs = made.columns as unknown as readonly Column<R>[];
  }
  const byId = new Map(shownDefs.map((d) => [d.id, d]));
  const folds = pivot ? undefined : (options.bands as unknown as BandEngine | undefined);
  const shown = folds ? folds.shown(defs, { ...state, ...folds.settle(defs, (view ? view.state : options.columnState)?.collapsedBands) }) : (pview?.shown(state) ?? state.columns);
  const settings = shown.filter((c) => !c.hidden && byId.has(c.id));
  const cols = settings.map((c) => byId.get(c.id)!);
  const left = settings.filter((c) => c.pin === 'start').length;
  const right = cols.length - settings.filter((c) => c.pin === 'end').length;
  const tree = cols.findIndex((c) => c.id === (pivot ? shownDefs[0]?.id : (options.treeColumn ?? columns[0]?.id)));

  let totals: DerivedRows['totals'] | undefined;
  let rows: readonly Row[];
  /** The records' numbers over every page. */
  const numbers = new Map<Row, string>();
  const number = (all: readonly Row[]): void => {
    if (options.rowNumbers) all.filter((r) => r.kind === 'record').forEach((r, n) => numbers.set(r, String(n + 1)));
  };
  if (pivot) rows = derived!.rows;
  else if (range) number((rows = source.ids().map((id) => ({ kind: 'record', id, group: null, level: 0, hasChildren: false, expanded: false, context: false }))));
  else {
    const words = options.search && options.search.filter !== false ? searchWords(options.search.text) : [];
    const wanted = queryOf(defs, datedState(state, today), query, zone);
    const finder = words.length ? createFinder(cellText(cols), words, (r) => headsOf(cols, r, left, right, tree)) : null;
    const own = wanted.filter;
    const ids = options.rowOrder && !wanted.sort?.length ? rankedIds(source, rankingOf(options.rowOrder)) : null;
    const ordered: RowSource<R> = ids ? { ids: () => ids, get: (id) => source.get(id) } : source;
    const agg = connection?.aggregates;
    derived = deriveRows(ordered, { ...wanted, ...(groupBy && { groupBy }), ...(finder && { filter: (r: R) => (own ? own(r) : true) && finder.match(r) }), ...(agg && { aggregates: [] }) });
    // Sums over a part of the records are wrong numbers, so without the server's there are none.
    const partial = connection?.complete === false;
    totals = agg ? (agg.totals ?? {}) : partial ? undefined : derived.totals;
    if (agg || partial) derived = { ...derived, rows: derived.rows.map((r) => (r.kind === 'group' ? { ...r, aggregates: (!state.group?.length && agg?.groups?.[r.key]) || {} } : r)) };
    if (options.groupTotals && options.groupTotals !== 'header') derived = withFooters(derived);
    const placed = placeRows(derived, options.pinnedRows ?? {}, (id) => source.get(id) !== undefined);
    rows = placed.rows.rows;
    number(rows);
    const page = view?.page ?? options.page;
    if (page) {
      const end = rows.length - placed.bottom;
      const tops = topRows(rows, placed.top, end);
      const at = Math.max(1, Math.min(page.page, Math.ceil(tops.total / page.size)));
      rows = [...rows.slice(0, placed.top), ...rows.slice(tops.at((at - 1) * page.size), tops.at(at * page.size)), ...rows.slice(end)];
    }
  }

  const limit = firstViewRows(first);
  const text = (c: Column<R>, r: R): string => screenText(c, c.value(r), r);
  const total: FirstViewRow[] = pview?.total
    ? [{ cells: cols.map((c) => text(c, pview.total as unknown as R)) }]
    : totals && cols.some((c) => c.agg)
      ? [{ cells: cols.map((c, d) => (c.agg ? aggText(c, totals[c.id], msgs.aggregate) : d === tree ? msgs.total : '')) }]
      : [];
  const onTop = options.pinnedRows?.totals === 'top';
  const mode = options.groupTotals;
  const [from, to] = mode ? nameSpan(cols, left, right) : [0, 0];
  const drawn = rows.slice(0, limit).map((row): FirstViewRow => {
    if (row.kind === 'group' && mode) {
      const shown = showsTotals(row, mode);
      const own = shown ? cols.slice(from, to) : [];
      const label = row.footer ? footLabel(row, groupBy, own, msgs) : msgs.groupRow(groupLabel(row, groupBy, own, msgs.aggregate), row);
      const cells = cols.map((c, d) => (d === from ? label : shown && (d < from || d >= to) ? aggText(c, row.aggregates[c.id], msgs.aggregate) : ''));
      return { cells: [...cells.slice(0, from + 1), ...cells.slice(to)], at: from, span: to - from, indent: 8 + (row.depth + (row.footer ? 1 : 0)) * INDENT_PX };
    }
    if (row.kind === 'group') return { cells: [msgs.groupRow(groupLabel(row, groupBy, cols, msgs.aggregate), row)], group: true, indent: 8 + row.depth * INDENT_PX };
    const r = read(row.id) as R;
    const level = (row.group === null ? 0 : (groupBy?.length ?? 0)) + row.level;
    const heads = r === undefined || pivot ? null : headsOf(cols, r, left, right, tree);
    return { ...(heads && { covers: cols.map((_, d) => (heads[d] === d ? endOf(heads, d) - d + 1 : 0)) }), cells: cols.map((c) => (c.id === NUMBER ? numbers.get(row)! : r === undefined ? '' : text(c, r))), ...(level > 0 && { indent: 8 + level * INDENT_PX, at: Math.max(0, tree) }) };
  });
  const at = new Map(cols.map((c, d) => [c.id, d]));
  return firstViewHtml(
    {
      label: options.label,
      columns: cols.map((c, d) => ({ header: c.header, width: settings[d]!.width, align: c.align, sort: state.sort.find((s) => s.col === c.id)?.dir })),
      bands: pview ? pview.place((id) => at.get(id) ?? -1, left, right) : bandsOf(cols, left, right, bandDepth(defs)),
      filters: options.headerFilters === true,
      rows: [...(onTop ? total : []), ...drawn],
      more: rows.length - drawn.length,
      foot: onTop ? [] : total,
      rowHeight,
    },
    first,
  );
}
