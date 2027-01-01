/**
 * Grid page data: N records (default 10,000) in blocks of ten, a root with three children and six
 * grandchildren (tree depth 3), grouped by region, shown in 30 columns with two pinned left: text,
 * number, set (region), and date (due) columns, so each header filter editor has a column. Every
 * column but ID is writable by paste and fill. DOM-free, so the browser test imports it to compute
 * the expected rows.
 */
import { bucketStart, type RowQuery, type Scalar } from '@flowact/data';
import type { MenuInfo, OpenInfo } from '@flowact/dom';
import type { ColumnDef, ColumnState, GridMessages, GridOptions, GridSearch, GridSelection, RowHeights } from '@flowact/grid';
import { dateText, isoDate, type DateTextOptions } from '@flowact/time';
import { measure, phase, project, task } from './sample-names.ts';

export interface Item {
  readonly id: number;
  readonly parent: number | null;
  readonly name: string;
  readonly region: string;
  readonly metrics: readonly (number | null)[];
  /** ISO date, or empty. */
  readonly due: string;
  readonly done: boolean;
  readonly notes: string;
}

export const REGIONS = ['North', 'East', 'South', 'West'] as const;
const METRICS = 26;
const DAY_MS = 86_400_000;

/** Record `i` of every `makeItems` list, so a server can answer any index without holding the list. */
export function makeItem(i: number): Item {
  const k = i % 10;
  const root = i - k;
  const parent = k === 0 ? null : k <= 3 ? root : root + 1 + ((k - 4) % 3);
  const metrics = Array.from({ length: METRICS }, (_, j) => (i * 31 + j * 17) % 1000);
  const due = new Date(Date.UTC(2026, 0, 1) + ((i * 7) % 365) * DAY_MS).toISOString().slice(0, 10);
  // A project, its first three phases, and six tasks under them.
  const name = k === 0 ? project(root / 10) : k <= 3 ? phase(k - 1) : task(i);
  return { id: i, parent, name, region: REGIONS[(root / 10) % REGIONS.length] as string, metrics, due, done: i % 3 === 0, notes: '' };
}

export const makeItems = (n: number): Item[] => Array.from({ length: n }, (_, i) => makeItem(i));

const str = (v: Scalar): string => (v === null ? '' : String(v));

/**
 * The same columns with titles long enough to need more than one line in their width. The header wrap tests use
 * them; a title that fits is no test of wrapping.
 */
export const longHeaders = (cols: readonly ColumnDef<Item>[]): ColumnDef<Item>[] =>
  cols.map((c) => ({ ...c, header: LONG_HEADER[c.id] ?? c.header }));

const LONG_HEADER: Record<string, string> = {
  name: 'Name of the project, phase or task',
  id: 'Record number',
  region: 'Region the work is carried out in',
  m1: 'Estimated hours of effort',
  m2: 'Hours already spent on the work',
  due: 'Date the work is due to be finished',
};

export const columns: readonly ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name, width: 180, pin: 'start', set: (r, v) => ({ ...r, name: str(v) }) },
  { id: 'id', header: 'ID', value: (r) => r.id, width: 80, pin: 'start', align: 'end', type: 'number' },
  { id: 'region', header: 'Region', value: (r) => r.region, width: 110, type: 'set', options: REGIONS, set: (r, v) => ({ ...r, region: str(v) }) },
  ...Array.from({ length: METRICS }, (_, j): ColumnDef<Item> => ({
    id: `m${j + 1}`,
    header: measure(j),
    value: (r) => r.metrics[j] ?? null,
    width: 100 + ((j * 37) % 60),
    align: 'end',
    type: 'number',
    set: (r, v) => ({ ...r, metrics: r.metrics.with(j, typeof v === 'number' ? v : null) }),
  })),
  { id: 'due', header: 'Due', value: (r) => r.due, width: 260, type: 'date', set: (r, v) => ({ ...r, due: str(v) }) },
];

export const query: RowQuery<Item> = {
  parent: (r) => r.parent,
  groupBy: [{ value: (r) => r.region }],
};

/** The `bucketStart` month of an ISO date as an ISO date key, or null for no date. */
const monthOf = (due: string): string | null => {
  const v = isoDate.parse(due, 'UTC');
  return v ? isoDate.format({ wall: bucketStart('month', v.wall), dateOnly: true }, 'UTC', undefined) : null;
};

/** `?group=month`: the tree grouped by due month, January to April 2026 shown even when empty, named by `dateText`. */
export function monthQuery(o: DateTextOptions): RowQuery<Item> {
  const month = dateText(o, { year: 'numeric', month: 'long' });
  return {
    parent: (r) => r.parent,
    groupBy: [
      {
        value: (r) => monthOf(r.due),
        order: ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'],
        label: (v) => (typeof v === 'string' ? month.format(isoDate.parse(v, 'UTC')!.wall) : 'No date'),
      },
    ],
  };
}

/** How long the async check of Spent h takes, ms. */
export const CHECK_MS = 300;

const byId = new Map(columns.map((c) => [c.id, c]));
const base = (id: string): ColumnDef<Item> => byId.get(id) as ColumnDef<Item>;

/**
 * The editing page's columns: the grid columns with validators (Name required, Estimate h from 0 to
 * 1000, Spent h checked asynchronously to be at most 500), plus a checkbox column and a multiline
 * notes column after Region.
 */
export const editColumns: readonly ColumnDef<Item>[] = columns.flatMap((c): ColumnDef<Item>[] => {
  if (c.id === 'name') return [{ ...c, validate: (v) => (str(v).trim() ? null : 'Name is required') }];
  if (c.id === 'm1') return [{ ...c, validate: (v) => (typeof v === 'number' && v >= 0 && v <= 1000 ? null : `${measure(0)} must be from 0 to 1000`) }];
  if (c.id === 'm2') {
    return [{ ...c, validate: (v) => new Promise((done) => setTimeout(() => done(typeof v === 'number' && v > 500 ? `${measure(1)} must be 500 or less` : null), CHECK_MS)) }];
  }
  if (c.id !== 'region') return [c];
  return [
    base('region'),
    { id: 'done', header: 'Done', value: (r) => r.done, width: 70, align: 'center', editor: 'checkbox', filterable: false, format: (v) => (v ? '☑' : '☐'), set: (r, v) => ({ ...r, done: v === true }) },
    { id: 'notes', header: 'Notes', value: (r) => r.notes, width: 160, editor: 'multiline', set: (r, v) => ({ ...r, notes: str(v) }) },
  ];
});

/**
 * Header bands over the first four metric columns, by level. One level puts Plan over the first two, Actual over the
 * third, and Plan again over the fourth: that one does not touch the first two, so it is a band of its own. The
 * second level splits the first Plan from the last and leaves the Actual column blank.
 */
const BANDS: Readonly<Record<string, readonly string[]>> = { m1: ['Plan', 'Dates'], m2: ['Plan', 'Dates'], m3: ['Actual'], m4: ['Plan', 'Totals'] };
/** How many band levels a grid page's `?bands=1|2` asks for; 0 for a page without it, which shows the grid as it was. */
export const bandLevels = (params: URLSearchParams): number => (params.has('bands') ? Number(params.get('bands') || 1) : 0);
/** The columns with `levels` of `BANDS` over them. */
export const withBands = (cols: readonly ColumnDef<Item>[], levels: number): readonly ColumnDef<Item>[] =>
  levels <= 0
    ? cols
    : cols.map((c) => {
        const bands = BANDS[c.id]?.slice(0, levels);
        return bands?.length ? { ...c, headerBands: bands } : c;
      });

/** About one line of the Summary column, so record `i` reads over `1 + (i % 8)` lines. */
const SENTENCE = 'The quick brown fox jumps over. ';
export const summaryOf = (i: number): string => SENTENCE.repeat(1 + (i % 8)).trim();
/** A wrapping Summary column for the row-height pages, 1 to 8 lines per record; a name over 60 characters is shown instead, so an edit can grow a row. */
export const summaryColumn: ColumnDef<Item> = { id: 'summary', header: 'Summary', value: (r) => (r.name.length > 60 ? r.name : summaryOf(r.id)), width: 260, wrap: true, sortable: false, set: (r) => r };
/**
 * What a grid page's `?rows-tall` asks for: nothing, `auto` to measure the Summary column, `fn` to size every row by
 * a function of the record, `mixed` for a function that measures some records and sizes the rest, or `bad` for a
 * function whose answers are all mistakes (NaN, zero, negative, infinite), which must leave the rows at `rowHeight`.
 */
export const rowHeightsOf = (params: URLSearchParams): RowHeights<Item> | undefined => {
  const mode = params.get('rows-tall');
  if (mode === null) return undefined;
  if (mode === 'fn') return (r) => 32 + (r.id % 8) * 24;
  if (mode === 'mixed') return (r) => (r.id % 2 ? 'auto' : 32 + (r.id % 8) * 24);
  if (mode === 'bad') return (r) => [Number.NaN, 0, -40, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY][r.id % 5] as number;
  return 'auto';
};

/** The grid pages' `search` prop: null for no search, else the text. */
export const searchOf = (text: string | null): GridSearch | null => (text === null ? null : { text });

/** The grid page's query, filtered to records whose name contains `text`; null for the plain query. */
export const nameQuery = (text: string | null): RowQuery<Item> => (text === null ? query : { ...query, filter: (r) => r.name.includes(text) });

/** Prop changes the browser test makes on the vanilla and wrapper grid pages alike. */
/** A class on the group rows and on every row of 900 h or more, for the `?classes` page and the `rowClass` setter. */
export const highRowClass: NonNullable<GridOptions<Item>['rowClass']> = (row, record) => (row.kind === 'group' ? 'demo-row-group' : (record?.metrics[0] ?? 0) >= 900 ? 'demo-row-high' : undefined);

export interface GridDemo {
  /** Shows the first `n` columns. */
  columns(n: number): void;
  /** Starts giving rows `highRowClass`, through the `rowClass` setter. */
  rowClass(): void;
  /** Sets the `rowHeights` prop; undefined puts every row back at the plain height. */
  rowHeights(heights: RowHeights<Item> | undefined): void;
  filter(text: string | null): void;
  /** Sets the `search` prop, as the page's own search box does. */
  search(text: string | null): void;
  columnState(state: ColumnState): void;
  selection(selection: GridSelection): void;
  unmount(): void;
}

/** The wrapper pages also take a new message table, which recreates the grid. */
export interface WrapperGridDemo extends GridDemo {
  messages(messages: Partial<GridMessages>): void;
}

export type GridEventName = 'focus' | 'columnState' | 'selection' | 'paste' | 'rows' | 'query' | 'open' | 'menu';
/** Every grid event in the order it came, from the grid page's callbacks and the wrapper pages' outputs alike. */
export const gridEvents: [GridEventName, unknown][] = [];
export const logEvent =
  (name: GridEventName) =>
  (value: unknown): void =>
    void gridEvents.push([name, value]);

/** Every page's `onOpen`, recorded like the other grid events as plain data: a browser test cannot read its event across. */
export const logOpen = (open: OpenInfo<Item>): void => logEvent('open')({ id: open.id as number, part: open.part, type: open.event.type, name: open.record.name });

/** Every page's `onMenu`, recorded as `logOpen` records an open. */
export const logMenu = (menu: MenuInfo<Item>): void => logEvent('menu')({ id: menu.id as number, part: menu.part, type: menu.event.type, name: menu.record.name, x: menu.x, y: menu.y });

/**
 * The grid, React, and Vue pages count Region cell content mounted and unmounted, unmounts of content
 * already unmounted, and Name editors alive.
 */
export const componentLog = { mounted: 0, unmounted: 0, twice: 0, editors: 0 };

/** The wrapper test's Name validator, on the grid, React, and Vue pages. */
export const requireName = (v: Scalar): string | null => (str(v).trim() ? null : 'Name is required');

/** The React and Vue Name editors are multiline: they keep Shift+Enter for a newline. */
export const ownsNewline = (e: KeyboardEvent): boolean => e.key === 'Enter' && e.shiftKey;
