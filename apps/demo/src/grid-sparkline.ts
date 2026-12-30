/**
 * Sparkline column, vanilla: 10,000 items and a column that draws each item's Estimate h history in its cell. The history
 * is a fixture change list, as a provider's `loadChanges` gives it, plus the changes a local recorder adds as Estimate h
 * cells are edited. `?dir=rtl` mirrors the grid and the lines. `?dir=ltr-in-rtl` puts an LTR grid box in an RTL page.
 * `?rows=n` sets the item count. `loadMore(changes)` adds history that arrives later, as a consumer would. `?buckets`
 * draws bucket values instead: each record's highest Estimate h in each UTC week from Monday, from `deriveBuckets`, a
 * point at each week start with a change.
 */
import { historyPoints, sparklineColumn, type SparkPoint } from '@flowact/chart';
import { createStore, deriveBuckets, recordChanges, type FieldChange } from '@flowact/data';
import { createGrid, type ColumnDef } from '@flowact/grid';
import type { Instant, WallTime } from '@flowact/recurrence';
import { columns as gridColumns, makeItems, type Item } from './grid-scenario.ts';

const params = new URLSearchParams(location.search);
const items = makeItems(Number(params.get('rows') ?? 10_000));
const DAY_MS = 86_400_000;
const START = Date.UTC(2026, 0, 5);
/** 2 to 8 changes an item, days apart, ending at the item's Estimate h so the last `after` is the record's value. */
const loaded: FieldChange[] = items.flatMap((r) => {
  const k = 2 + (r.id % 7);
  const values = Array.from({ length: k }, (_, j) => (j === k - 1 ? (r.metrics[0] ?? null) : (r.id * 37 + j * 211) % 1000));
  return values.map((after, j) => ({ id: r.id, field: 'm1', at: (START + (j * 3 + (r.id % 5)) * DAY_MS + r.id * 60_000) as Instant, ...(j > 0 && { before: values[j - 1] }), after }));
});
const store = createStore<Item>({ getId: (r) => r.id, records: items });
const recorder = recordChanges(store, { fields: { m1: (r) => r.metrics[0] ?? null } });
const root = document.getElementById('root') as HTMLElement;
if (params.get('dir') === 'rtl') root.dir = 'rtl';
if (params.get('dir') === 'ltr-in-rtl') {
  document.body.dir = 'rtl';
  root.style.direction = 'ltr';
}

performance.mark('fs:render-start');
const points = historyPoints(loaded, 'm1');
// The recorder notifies before the grid redraws the edited row, as it subscribed to the store first.
recorder.subscribe((added) => {
  for (const [id, more] of historyPoints(added, 'm1')) points.set(id, [...(points.get(id) ?? []), ...more]);
});
/** A record's weekly highs: UTC wall clock is its instants, so a point's `at` is its wall time. */
const weekly = (history: readonly SparkPoint[]): SparkPoint[] =>
  history.length === 0
    ? []
    : deriveBuckets(history, {
        time: (p) => p.at as WallTime,
        by: { unit: 'week', weekStart: 1, range: { from: history[0]!.at as WallTime, to: (history.at(-1)!.at + 1) as WallTime } },
        aggregates: [{ key: 'high', fn: 'max', value: (p) => p.value }],
      }).buckets.flatMap((b) => (b.count === 0 ? [] : [{ at: b.from, value: b.aggregates.high as number }]));
const pick = new Set(['name', 'id', 'region', 'm1']);
/** Estimate h without the scenario's 100 px, so the grid fits it to its header under every preset, as it does the trend. */
const fit = ({ width: _, ...c }: ColumnDef<Item>): ColumnDef<Item> => c;
const columns: ColumnDef<Item>[] = [
  ...gridColumns.filter((c) => pick.has(c.id)).map((c) => (c.id === 'm1' ? fit(c) : c)),
  params.has('buckets')
    ? sparklineColumn<Item>({ id: 'trend', header: 'Estimate h weekly high', points: (r) => weekly(points.get(r.id) ?? []) })
    : sparklineColumn<Item>({ id: 'trend', header: 'Estimate h trend', points: (r) => points.get(r.id) ?? [] }),
];
const grid = createGrid(root, { source: store, columns, label: 'Items' });
performance.mark('fs:first-render');

/** The whole Estimate h history: the loaded list, then what the recorder added. */
const changeLog = (): readonly FieldChange[] => [...loaded, ...recorder.changes];
/** History that arrives after the first render, newer than what each record has: the cells redraw on `setColumns`. */
const loadMore = (changes: readonly FieldChange[]): void => {
  loaded.push(...changes);
  for (const [id, more] of historyPoints(changes, 'm1')) points.set(id, [...(points.get(id) ?? []), ...more]);
  grid.setColumns(columns);
};
Object.assign(window, { grid, store, changeLog, loadMore });
