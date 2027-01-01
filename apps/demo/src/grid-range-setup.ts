/**
 * The grid range pages' server, store, connection, and grid options. The vanilla and wrapper pages show the same
 * grid from this module. Grid range mode over an in-memory server of 100,000 grid page items. The server sorts and filters some columns
 * (`support`), pages 50 rows at a time with a cursor, reports the exact total, and answers after `?delay=` ms
 * (default 300). `?total=off` sends no `total`, as a cursor server that cannot count does, so the row count is
 * unknown until the last page arrives, and `?rows=` sets how many rows it holds (default 100,000). `?state=` starts from a saved column state as JSON. `window.server.failNext = n` rejects the next n
 * row requests. `?rows-tall=` makes the record rows as tall as their content. The page passes the grid page's
 * tree, group, and aggregate setup, which range mode turns off.
 */
import { connect, createStore, type ColumnFilter, type FilterNode, type Id, type QuerySupport, type RangeProvider, type RowRequest, type Scalar, type ServerQuery } from '@flowact/data';
import { gridSheet, loadAllRows, type ColumnDef, type ColumnState, type GridOptions } from '@flowact/grid';
import { columns as gridColumns, makeItems, query, rowHeightsOf, summaryColumn, type Item } from './grid-scenario.ts';

const params = new URLSearchParams(location.search);
const DELAY_MS = Number(params.get('delay') ?? 300);
/** `?state=` is a saved column state as JSON, so a page can start from one the server cannot serve whole. */
const saved = params.get('state');
/** `?rows=` is how many rows the server holds, so a test can reach the last page. */
const ROWS = Number(params.get('rows') ?? 100_000);
const PAGE = 50;
/** `?total=off`: the server knows no exact count, so every answer but the last leaves the number of rows open. */
const COUNTS = params.get('total') !== 'off';

const support: QuerySupport = {
  sort: ['name', 'id', 'm1', 'due'],
  maxSort: 2,
  filter: { name: ['contains', 'startsWith'], region: ['set'], m1: ['number'], due: ['date', 'blank'] },
  // One group, not nested: enough for `A or B`, and a tree the server cannot take is refused before any request.
  where: { groups: ['and', 'or'], depth: 1, not: true },
  // `?search=off` drops the declaration, so the grid refuses a search instead of sending one.
  ...(params.get('search') !== 'off' && { search: true }),
};

/** Every thousandth item, from 500 on, has no due date: below the first screen, for the blank filter. */
const items = makeItems(ROWS).map((r) => (r.id % 1000 === 500 ? { ...r, due: '' } : r));
const byId = new Map<Id, Item>(items.map((r) => [r.id, r]));
const field = (id: string): ((r: Item) => Scalar) => gridColumns.find((c) => c.id === id)?.value as (r: Item) => Scalar;

/**
 * `ServerQuery.search` here: every word must be somewhere in the record. A real server searches its stored values,
 * not the text a locale would draw, so a date is matched as the ISO string it holds.
 */
const searchTest = (text: string): ((r: Item) => boolean) => {
  const words = text.toLowerCase().split(/\s+/).filter((w) => w !== '');
  return (r) => words.every((w) => gridColumns.some((c) => String(c.value?.(r) ?? '').toLowerCase().includes(w)));
};

const test = (id: string, f: ColumnFilter): ((r: Item) => boolean) => {
  const value = field(id);
  switch (f.kind) {
    case 'text': {
      const q = f.value.toLowerCase();
      return (r) => (f.op === 'startsWith' ? String(value(r)).toLowerCase().startsWith(q) : String(value(r)).toLowerCase().includes(q));
    }
    case 'number':
      return (r) => {
        const v = value(r);
        return typeof v === 'number' && (f.min === undefined || v >= f.min) && (f.max === undefined || v <= f.max);
      };
    case 'date':
      return (r) => {
        const v = String(value(r));
        return v !== '' && (f.from === undefined || v >= f.from) && (f.to === undefined || v <= f.to);
      };
    case 'set':
      return (r) => f.values.includes(value(r));
    case 'blank':
      return (r) => (value(r) === null || value(r) === '') === f.blank;
    // `ColumnFilter` may gain a kind in a minor release (docs/compatibility.md, growing unions). This server refuses
    // the whole request rather than quietly return every record for a filter it cannot apply.
    default:
      throw new RangeError(`filter kind ${(f as { kind: string }).kind} is not supported by this server`);
  }
};

/** A filter tree as one predicate. `not` is the plain complement, so a record with no value falls on its side. */
const treeTest = (n: FilterNode): ((r: Item) => boolean) => {
  if (n.kind === 'condition') {
    const t = test(n.key, n.filter);
    return n.not ? (r) => !t(r) : t;
  }
  const nodes = n.nodes.map(treeTest);
  return n.kind === 'and' ? (r) => nodes.every((t) => t(r)) : (r) => nodes.some((t) => t(r));
};

let ordered: { readonly key: string; readonly ids: readonly Id[] } | null = null;
/** The server order of a query, kept for the last query asked. */
const order = (q: ServerQuery): readonly Id[] => {
  const key = JSON.stringify(q);
  if (ordered?.key === key) return ordered.ids;
  const tests = [...Object.entries(q.filters).map(([id, f]) => test(id, f)), ...(q.where ? [treeTest(q.where)] : []), ...(q.search ? [searchTest(q.search)] : [])];
  const keys = q.sort.map((s) => ({ value: field(s.col), sign: s.dir === 'asc' ? 1 : -1 }));
  const rows = items.map((r) => byId.get(r.id) as Item).filter((r) => tests.every((t) => t(r)));
  rows.sort((a, b) => {
    for (const k of keys) {
      const x = k.value(a);
      const y = k.value(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      if (c) return c * k.sign;
    }
    return a.id - b.id;
  });
  ordered = { key, ids: rows.map((r) => r.id) };
  return ordered.ids;
};

const wait = (signal: AbortSignal): Promise<void> =>
  new Promise((done, fail) => {
    const timer = setTimeout(done, DELAY_MS);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      fail(signal.reason);
    });
  });

interface Logged {
  readonly request: RowRequest;
  answer?: { readonly rows: number; readonly cursor: unknown; readonly end: boolean; readonly total: number };
}

const server = {
  failNext: 0,
  calls: [] as Logged[],
  /** Each row request as plain data: its arguments, whether it was aborted, and what it answered. */
  log: () => server.calls.map(({ request: { query, start, count, cursor, signal }, answer }) => ({ query, start, count, cursor, aborted: signal.aborted, answer })),
};

const provider: RangeProvider<Item> = {
  support,
  async loadRows(request) {
    const call: Logged = { request };
    server.calls.push(call);
    await wait(request.signal);
    if (server.failNext > 0) {
      server.failNext--;
      throw new Error('Server unavailable');
    }
    const ids = order(request.query);
    const from = (request.cursor as { readonly at: number } | undefined)?.at ?? request.start;
    const records = ids.slice(from, from + Math.min(request.count, PAGE)).map((id) => byId.get(id) as Item);
    const at = from + records.length;
    const end = at >= ids.length;
    const cursor = end ? undefined : { at };
    call.answer = { rows: records.length, cursor, end, total: ids.length };
    return { records, end, ...(COUNTS && { total: ids.length }), ...(cursor && { cursor }) };
  },
  async save(changes) {
    for (const c of changes) if (c.after) byId.set(c.id, c.after);
    return { records: changes.flatMap((c) => (c.after ? [c.after] : [])) };
  },
};

const store = createStore<Item>({ getId: (r) => r.id });
const connection = connect(store, provider, { getId: (r) => r.id });
/** `?rows-tall=`: record rows as tall as their content, with a wrapping Summary column to measure (see `rowHeightsOf`). */
const rowHeights = rowHeightsOf(params);
const sized: readonly ColumnDef<Item>[] = gridColumns.map((c) => (c.id === 'm1' ? { ...c, aggregate: 'sum' } : c));
const columns: readonly ColumnDef<Item>[] = rowHeights ? [sized[0] as ColumnDef<Item>, summaryColumn, ...sized.slice(1)] : sized;

export const options = { source: store, columns, query, connection, support, label: 'Items', headerFilters: true, ...(rowHeights && { rowHeights }), ...(saved ? { columnState: JSON.parse(saved) as ColumnState } : {}) } satisfies GridOptions<Item>;
export { connection, server, store, support, type Item };

/** The grid's column state carrying one filter tree: the filter panel pages change nothing else about the state. */
export const whereState = (where?: FilterNode): ColumnState => ({ columns: [], sort: [], filters: {}, ...(where && { where }) });

export interface GridFilterPanelDemo {
  /** The tree the panel last gave the grid. */
  current(): FilterNode | undefined;
  /** Puts a tree into the page's state, so the panel gets it as its `where`. */
  set(where: FilterNode | undefined): void;
  /** Passes the panel a new `columns` array of the same columns. The vanilla page only. */
  columns?(): void;
}

export interface GridRangeDemo {
  /** Passes `support` as the grid's prop. The wrapper pages only. */
  support(next: QuerySupport): void;
}

// For the test that reads every row through the grid a wrapper hands out.
Object.assign(window, { loadAllRows, gridSheet });
