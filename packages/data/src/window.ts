import { abortable } from './abort.ts';
import type { RowGroup, RowPage, RowWindow } from './provider.ts';
import type { Aggregates, Scalar } from './rows.ts';
import type { Id, Store } from './store.ts';

export const BLOCK = 100;

interface Block {
  ids: Id[];
  serverRows: number;
  reask: boolean;
}

export interface WindowHost<R> {
  readonly store: Store<R>;
  readonly getId: (record: R) => Id;
  /** What `Connection` counts edits with: the edits a request sent now would reflect (-1 while one is queued), and all so far. */
  readonly seen: () => number;
  readonly edits: () => number;
  /** Set when the rows are groups: the path above them. */
  readonly groupsBelow?: readonly Scalar[];
  /** How many rows there are, when it is known before the first page. */
  readonly count?: number;
  readonly loadIntoStore: (start: number, count: number, cursor: unknown, signal: AbortSignal) => Promise<RowPage<R> | null>;
}

export interface OpenWindow {
  readonly window: RowWindow;
  reask(ids: Iterable<Id>): void;
  reset(): void;
}

export function openWindow<R>(host: WindowHost<R>, onDispose: () => void): OpenWindow {
  const blocks = new Map<number, Block>();
  const blockOf = new Map<Id, number>();
  const removedFrom = new Map<Id, number>();
  const errors = new Map<number, unknown>();
  const listeners = new Set<() => void>();
  /** Groups by key, and records' child counts. A group's key stands in `Block.ids` where a record's id does. */
  const groups = new Map<Id, RowGroup>();
  const children = new Map<Id, number>();
  let serverCount = host.count;
  let end = false;
  let totals: Aggregates | undefined;
  let totalsSeen = 0;
  /** The least `host.seen()` of the pages the group rows came from. */
  let groupsSeen = Infinity;
  let cursor: { at: number; value: unknown } | undefined;
  let shown = { start: 0, end: 0 };
  let flight: AbortController | undefined;
  let laidOut: { readonly starts: readonly number[]; readonly length: number } | undefined;
  let disposed = false;

  const block = (k: number): Block => {
    let b = blocks.get(k);
    if (!b) blocks.set(k, (b = { ids: [], serverRows: 0, reask: false }));
    return b;
  };
  const blockSize = (k: number): number => (serverCount === undefined ? BLOCK : Math.min(BLOCK, serverCount - k * BLOCK));
  const changed = (): void => {
    laidOut = undefined;
    for (const l of [...listeners]) l();
  };

  function layout(): { readonly starts: readonly number[]; readonly length: number } {
    if (laidOut) return laidOut;
    const starts: number[] = [];
    let length = 0;
    for (let k = 0; serverCount === undefined || k * BLOCK < serverCount || blocks.has(k); k++) {
      const b = blocks.get(k);
      const serverRows = b?.serverRows ?? 0;
      starts.push(length);
      length += b?.ids.length ?? 0;
      if (serverCount === undefined && serverRows < BLOCK) {
        length += BLOCK;
        break;
      }
      length += Math.max(0, blockSize(k) - serverRows);
    }
    return (laidOut = { starts, length });
  }

  function locate(index: number): { k: number; offset: number } | undefined {
    const { starts, length } = layout();
    if (!(index >= 0 && index < length)) return undefined;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((starts[mid] as number) <= index) lo = mid;
      else hi = mid - 1;
    }
    return { k: lo, offset: index - (starts[lo] as number) };
  }

  function askNext(): void {
    if (flight || disposed) return;
    const { starts, length } = layout();
    for (let k = 0; k < starts.length; k++) {
      const from = starts[k] as number;
      const to = starts[k + 1] ?? length;
      if (from >= shown.end) return;
      if (to <= shown.start && from < shown.start) continue;
      if (errors.has(k)) continue;
      const b = blocks.get(k);
      const reask = b?.reask ?? false;
      const start = k * BLOCK + (reask ? 0 : (b?.serverRows ?? 0));
      const count = k * BLOCK + blockSize(k) - start;
      if (b) b.reask = false;
      if (count > 0) return send(k, start, count, reask);
    }
  }

  function send(k: number, start: number, count: number, reask: boolean): void {
    const controller = (flight = abortable());
    const sent = cursor?.at === start ? cursor.value : undefined;
    const seen = host.seen();
    const done = (): boolean => {
      if (flight === controller) flight = undefined;
      return controller.signal.aborted || disposed;
    };
    const fail = (error: unknown): void => {
      if (reask) block(k).reask = true;
      errors.set(k, error);
      changed();
      askNext();
    };
    host.loadIntoStore(start, count, sent, controller.signal).then(
      (page) => {
        if (done() || !page) return;
        if (host.groupsBelow && !page.groups) return fail(new Error('loadRows answered no groups for a grouped query'));
        const stuck = !(page.groups ?? page.records).length && !page.end && page.cursor === sent;
        if (stuck) return fail(new Error('loadRows answered no rows before the end'));
        place(k, start, reask, page, seen);
        askNext();
      },
      (error) => {
        if (!done()) fail(error);
      },
    );
  }

  function place(k: number, start: number, reask: boolean, page: RowPage<R>, seen: number): void {
    const b = block(k);
    const above = host.groupsBelow;
    const items = above ? page.groups! : page.records;
    const n = items.length;
    b.serverRows = start - k * BLOCK + n;
    if (above) groupsSeen = Math.min(groupsSeen, seen);
    items.forEach((item, i) => {
      const id = above ? JSON.stringify([...above, (item as RowGroup).value]) : host.getId(item as R);
      if (above) groups.set(id, item as RowGroup);
      else {
        if (!host.store.has(id)) removedFrom.set(id, k);
        if (page.children) children.set(id, page.children[i] ?? 0);
        if (!host.store.has(id)) return;
      }
      if (blockOf.has(id)) return;
      if (reask) b.ids.splice(Math.min(i, b.ids.length), 0, id);
      else b.ids.push(id);
      blockOf.set(id, k);
      removedFrom.delete(id);
    });
    if (page.totals) {
      totals = page.totals;
      totalsSeen = seen;
    }
    cursor = page.cursor === undefined ? undefined : { at: start + n, value: page.cursor };
    if (page.end) {
      serverCount = start + n;
      end = true;
    } else if (page.total !== undefined) serverCount = page.total;
    else if (serverCount !== undefined && start + n >= serverCount) {
      serverCount = undefined;
      end = false;
    }
    changed();
  }

  const unsubscribe = host.store.subscribe((tx) => {
    let removed = false;
    for (const c of tx.changes) {
      const k = c.after === undefined && !host.groupsBelow ? blockOf.get(c.id) : undefined;
      if (k === undefined) continue;
      const b = blocks.get(k) as Block;
      b.ids.splice(b.ids.indexOf(c.id), 1);
      blockOf.delete(c.id);
      removedFrom.set(c.id, k);
      removed = true;
    }
    if (removed) changed();
  });

  /** The record's id or the group's key at `index`. */
  const keyAt = (index: number): Id | undefined => {
    const at = locate(index);
    return at && blocks.get(at.k)?.ids[at.offset];
  };

  const rows: RowWindow = {
    get length() {
      return layout().length;
    },
    get counted() {
      return serverCount !== undefined;
    },
    get end() {
      return end;
    },
    get totals() {
      return totals;
    },
    get totalsStale() {
      return (totals !== undefined && totalsSeen !== host.edits()) || (groups.size > 0 && groupsSeen !== host.edits());
    },
    id: (index) => (host.groupsBelow ? undefined : keyAt(index)),
    group(index) {
      const key = keyAt(index);
      return key === undefined ? undefined : groups.get(key);
    },
    children(index) {
      const id = keyAt(index);
      return (id !== undefined && children.get(id)) || 0;
    },
    indexOf(key) {
      const k = blockOf.get(key);
      return k === undefined ? -1 : (layout().starts[k] as number) + (blocks.get(k) as Block).ids.indexOf(key);
    },
    error(index) {
      const at = locate(index);
      if (!at) return undefined;
      const b = blocks.get(at.k);
      const empty = at.offset >= (b?.ids.length ?? 0);
      return empty || b?.reask ? errors.get(at.k) : undefined;
    },
    show(start, end) {
      shown = { start, end };
      askNext();
    },
    retry() {
      errors.clear();
      changed();
      askNext();
    },
    insert(index, id) {
      if (blockOf.has(id)) return;
      const at = locate(index) ?? { k: Math.max(0, layout().starts.length - 1), offset: Infinity };
      const b = block(at.k);
      b.ids.splice(Math.min(at.offset, b.ids.length), 0, id);
      blockOf.set(id, at.k);
      removedFrom.delete(id);
      changed();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      flight?.abort();
      unsubscribe();
      listeners.clear();
      onDispose();
    },
  };

  return {
    window: rows,
    reask(ids) {
      for (const id of ids) {
        const k = blockOf.get(id) ?? removedFrom.get(id);
        if (k !== undefined) block(k).reask = true;
      }
      askNext();
    },
    reset() {
      flight?.abort();
      flight = undefined;
      blocks.clear();
      blockOf.clear();
      removedFrom.clear();
      errors.clear();
      groups.clear();
      children.clear();
      groupsSeen = Infinity;
      // A count kept from before holds the scroll place. Of none it would leave no row to ask for.
      serverCount ||= undefined;
      cursor = undefined;
      end = false;
      changed();
      askNext();
    },
  };
}
