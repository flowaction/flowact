/**
 * The pivot pages' store and grid options. The vanilla and wrapper pages show the same pivot from this module: 10,000
 * generated tasks (`?rows=` for another count) due over 2025 and 2026, their cost summed and counted by owner and due
 * month (`?unit=year` for years). `?money` gives Cost a `format` of its own, which its pivot values then write. Every 97th task has no due date and every 389th an unreadable one, so the empty and unreadable cells show.
 */
import { createStore } from '@flowact/data';
import { gridPivot, type ColumnDef, type ColumnState, type GridOptions, type GridPivot } from '@flowact/grid';
import { isoDate, keyField } from '@flowact/time';
import { LOCALE } from './messages.ts';

export interface Task {
  readonly id: number;
  readonly owner: string;
  readonly status: string;
  readonly due: string | null;
  readonly cost: number;
}

const params = new URLSearchParams(location.search);
const OWNERS = ['Ada', 'Ben', 'Cleo', 'Dev', 'Eun', 'Femi', 'Gil', 'Hana', 'Ivo', 'Jun', 'Kai', 'Lea', 'Min', 'Noor', 'Oli', 'Pia', 'Quin', 'Rae', 'Sol', 'Tae'];
const STATUSES = ['Open', 'Doing', 'Done'];
const DAY = 86_400_000;
const FROM = Date.UTC(2025, 0, 1);

/** The same tasks on every page and run: a Park-Miller sequence from seed 1. */
function tasks(count: number): Task[] {
  let seed = 1;
  const next = (n: number): number => Math.floor(((seed = (seed * 48271) % 2147483647) / 2147483647) * n);
  return Array.from({ length: count }, (_, id) => ({
    id,
    owner: OWNERS[next(OWNERS.length)] as string,
    status: STATUSES[next(STATUSES.length)] as string,
    due: id % 97 === 0 ? null : id % 389 === 0 ? 'soon' : new Date(FROM + next(730) * DAY).toISOString().slice(0, 10),
    cost: next(1000),
  }));
}

const columns: readonly ColumnDef<Task>[] = [
  { id: 'owner', header: 'Owner', value: (r) => r.owner, width: 160 },
  { id: 'status', header: 'Status', value: (r) => r.status },
  { id: 'due', header: 'Due', time: keyField('due', isoDate) },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost, ...(params.has('money') && { format: (v) => (typeof v === 'number' ? `$${v}` : '') }) },
];

export const store = createStore<Task>({ getId: (r) => r.id, records: tasks(Number(params.get('rows') ?? 10_000)) });

export const PIVOT: GridPivot = {
  rows: ['owner'],
  columns: [{ column: 'due', unit: params.get('unit') === 'year' ? 'year' : 'month' }],
  values: [
    { column: 'cost', fn: 'sum' },
    { column: 'cost', fn: 'count' },
  ],
};

export const options = { source: store, columns, pivot: PIVOT, pivotEngine: gridPivot, label: 'Cost by owner and due month', ...LOCALE } satisfies GridOptions<Task>;

/** `?more` has the settings panel offer running totals and a column's own function. */
export const moreValues = params.has('more');

export interface GridPivotDemo {
  /** Shows another pivot, through the `pivot` prop on the wrapper pages. */
  pivot(next: GridPivot): void;
  /** Sets the `columnState` prop (React page). */
  columnState?(next: ColumnState): void;
}

export interface GridPivotPanelDemo {
  /** The pivot the panel last gave the grid. */
  current(): GridPivot;
}
