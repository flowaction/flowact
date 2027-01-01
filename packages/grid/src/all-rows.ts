/**
 * Every row of a grid in range mode, read from its server for an export. The pages come through the same `loadRows` the
 * grid scrolls with, and past the store, so what the grid shows and holds does not change.
 */
import type { Aggregates, GroupLevel, Id, Row, RowGroup, RowPage, Scalar } from '@flowact/data';
import type { Grid } from './grid.ts';
import { withFooters } from './rows.ts';
import type { SheetView } from './sheet.ts';
import { STATE } from './state.ts';

export interface LoadAllRowsOptions {
  /** Stops the reading: the promise rejects with the signal's reason at once, and the request on its way is aborted. */
  readonly signal?: AbortSignal;
  /** After each page: the records read, and how many there will be once the server has said, which for a tree it never does. */
  readonly onProgress?: (progress: { readonly loaded: number; readonly total: number | undefined }) => void;
  /**
   * The most records to read, 1,048,575 when absent: the rows of an XLSX sheet under one header row. More than that
   * rejects with a `RowLimitError`, before the rest is read when the server sends a total. Never a part of the rows.
   */
  readonly max?: number;
  /** Records to ask for at a time. Default 100, what the grid asks for. A server may answer with fewer. */
  readonly pageSize?: number;
}

/** The rows of `loadAllRows`, for `gridSheet(grid, { rows })`. */
export interface AllRows<R> {
  /** Groups and records in the server's order, with every group and every branch of a tree open. */
  readonly rows: readonly Row[];
  /** The records by id, in the order they were read. The store's own copies are not among them. */
  readonly records: ReadonlyMap<Id, R>;
  /** The server's summary over every row, when it sends one. */
  readonly totals?: Aggregates;
  /** The levels the rows are grouped by. */
  readonly groupBy?: readonly GroupLevel<R>[];
  /**
   * The rows changed on the server while they were read: its total moved, a record came twice, or it ended short of its
   * total. Each record is in the rows once, and one may be missing. A server that pages by a cursor over a snapshot
   * never causes it. Tell the user, or read again.
   */
  readonly changed: boolean;
}

/** The query has more records than `max`. */
export class RowLimitError extends RangeError {
  override readonly name = 'RowLimitError';
  readonly max: number;
  /** How many the query has, when the server said. */
  readonly total: number | undefined;
  constructor(message: string, max: number, total: number | undefined) {
    super(message);
    this.max = max;
    this.total = total;
  }
}

/**
 * Reads every row of the query a grid in range mode shows now: its sort, filters, search, and grouping. The pages are
 * asked for one after another, in order. A sort or a filter the user sets meanwhile does not change what is read. Edits
 * on their way to the server are waited for first; those a connection with `hold` keeps are not in the rows.
 *
 * All or nothing: it rejects with the server's error when a request fails, with the signal's reason when it is stopped,
 * and with a `RowLimitError` above `max`. A separate export, so a grid alone does not carry it.
 */
export async function loadAllRows<R>(grid: Grid<R>, options: LoadAllRowsOptions = {}): Promise<AllRows<R>> {
  const state = STATE.get(grid)?.();
  if (!state) throw new TypeError('loadAllRows takes a grid that createGrid made');
  const server = state[19];
  const connection = server?.connection;
  if (!server || !connection?.loadRows || !connection.getId) throw new TypeError('loadAllRows needs a grid in range mode, with the connection that connect made; any other grid has its rows, and gridSheet writes them');
  const { query } = server;
  const loadRows = connection.loadRows.bind(connection);
  const getId = connection.getId as (record: unknown) => Id;
  const { groupBy, groupTotals } = state[17]('xlsx', true) as SheetView<unknown>;
  const { max = 1_048_575, pageSize = 100, onProgress } = options;
  if (!(Number.isSafeInteger(pageSize) && pageSize > 0)) throw new RangeError(`pageSize must be a whole number above 0, got ${pageSize}`);
  const own = new AbortController();
  const signal = options.signal ?? own.signal;
  const depth = query.group?.length ?? 0;
  const nested = depth > 0 || query.tree === true;

  let stop!: () => void;
  const stopped = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
  });
  stopped.catch(() => {});
  signal.addEventListener('abort', stop, { once: true });
  /** A server that does not watch the signal keeps no one waiting. */
  const orStopped = <T>(work: Promise<T>): Promise<T> => Promise.race([work, stopped]);

  const records = new Map<Id, unknown>();
  const rows: Row[] = [];
  let totals: Aggregates | undefined;
  let changed = false;
  let loaded = 0;
  let total: number | undefined;
  const limit = (): void => {
    if (loaded > max || (total !== undefined && total > max)) throw new RowLimitError(`the query has ${total ?? `more than ${max}`} records, and max is ${max}`, max, total);
  };

  interface Line {
    readonly group?: RowGroup;
    readonly record?: unknown;
    readonly id?: Id;
    readonly children: number;
  }

  /** Every row directly below `path`, page after page. */
  const branch = async (path: readonly Scalar[]): Promise<Line[]> => {
    const grouped = path.length < depth;
    const lines: Line[] = [];
    const seen = new Set<Id>();
    let start = 0;
    let cursor: unknown;
    let count: number | undefined;
    for (;;) {
      signal.throwIfAborted();
      const page: RowPage<unknown> = await orStopped(
        loadRows({ query, ...(nested && { parent: path }), start, count: pageSize - (start % pageSize), ...(cursor !== undefined && { cursor }), signal }),
      );
      signal.throwIfAborted();
      if (grouped && !page.groups) throw new Error('loadRows answered no groups for a grouped query');
      const items: readonly unknown[] = grouped ? page.groups! : page.records;
      items.forEach((item, i) => {
        const id = grouped ? JSON.stringify((item as RowGroup).value) : getId(item);
        if (seen.has(id)) return void (changed = true);
        seen.add(id);
        if (grouped) lines.push({ group: item as RowGroup, children: 0 });
        else {
          // Below its own children again, a record would be read for ever.
          if (path.slice(depth).includes(id)) throw new Error(`loadRows answered record ${JSON.stringify(id)} below itself`);
          lines.push({ record: item, id, children: page.children?.[i] ?? 0 });
          loaded++;
        }
      });
      start += items.length;
      if (!path.length && page.totals) totals = page.totals;
      if (page.total !== undefined) {
        if (count !== undefined && count !== page.total) changed = true;
        count = page.total;
        if (!nested) total = count;
      }
      limit();
      const done = page.end || (count !== undefined && start >= count);
      if (!done && !items.length && page.cursor === cursor) throw new Error('loadRows answered no rows before the end');
      cursor = page.cursor;
      if (done) {
        if (count !== undefined && start !== count) changed = true;
        // The groups of the first level say how many records there are.
        if (grouped && !path.length) total = lines.reduce((n, l) => n + l.group!.count, 0);
        limit();
      }
      if (!grouped || done) onProgress?.({ loaded, total });
      if (done) return lines;
    }
  };

  const walk = async (path: readonly Scalar[]): Promise<void> => {
    for (const { group, record, id, children } of await branch(path)) {
      if (group) {
        const below = [...path, group.value];
        rows.push({ kind: 'group', key: JSON.stringify(below), depth: path.length, value: group.value, count: group.count, collapsed: false, aggregates: group.aggregates ?? {} });
        if (group.count) await walk(below);
        continue;
      }
      records.set(id!, record);
      rows.push({ kind: 'record', id: id!, group: depth ? JSON.stringify(path.slice(0, depth)) : null, level: path.length - depth, hasChildren: children > 0, expanded: children > 0, context: false });
      if (children) await walk([...path, id!]);
    }
  };

  try {
    signal.throwIfAborted();
    await orStopped(connection.idle());
    await walk([]);
  } finally {
    signal.removeEventListener('abort', stop);
  }
  if (depth && loaded !== total && !query.tree) changed = true;
  // The row after each group that holds its totals, where the grid has one.
  const placed = groupTotals && groupTotals !== 'header' ? withFooters({ rows, count: loaded, totals: {}, indexOf: () => -1 }).rows : rows;
  return { rows: placed, records: records as ReadonlyMap<Id, R>, ...(totals && { totals }), ...(groupBy && { groupBy: groupBy as readonly GroupLevel<R>[] }), changed };
}
