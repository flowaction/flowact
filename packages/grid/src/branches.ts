/**
 * The rows of a query the server groups or nests, over a window for each open branch. A closed branch keeps its window,
 * so opening it again asks for nothing. DOM-free: the grid reads it as it reads one window.
 */
import type { GroupSpan, Tops } from './rows.ts';
import type { DerivedRows, Id, Row, RowBranch, RowWindow, Scalar, ServerQuery } from '@flowact/data';

/** The rows directly below one path. */
interface Node {
  readonly path: readonly Scalar[];
  readonly win: RowWindow;
  readonly off: () => void;
  /** Where its rows are among the shown ones, in order; empty while it is closed. */
  runs: Run[];
  /** By key, the open branches below it and which of its rows opens each, as last laid out. */
  kids: ReadonlyMap<Id, { readonly at: number; readonly node: Node }>;
}

/** Rows [from, from + n) of a node's window, shown from `at`. */
interface Run {
  readonly at: number;
  readonly node: Node;
  readonly from: number;
  readonly n: number;
  /** The one row is the row after the group in row `from`. */
  readonly foot?: true;
}

export interface Branches {
  readonly win: Pick<RowWindow, 'length' | 'counted' | 'totals' | 'totalsStale' | 'error' | 'show' | 'retry' | 'dispose'>;
  readonly rowAt: (i: number) => Row | undefined;
  readonly indexOf: DerivedRows['indexOf'];
  readonly indexOfGroup: (key: string, footer?: boolean) => number;
  /** The groups shown row `i` is in, itself when it is a group row, outermost first. */
  readonly groupsOver: (i: number) => readonly GroupSpan[];
  /** The rows of the outermost level. */
  readonly tops: Tops;
  /** Lays the shown rows out again, with only these groups and records open. */
  layout(groups: ReadonlySet<string> | undefined, ids: ReadonlySet<Id> | undefined): void;
  /** Records under every group, once all of the top level has arrived; -1 until then, and for a tree. */
  records(): number;
}

export function openBranches(rows: (query: ServerQuery, branch?: RowBranch) => RowWindow, query: ServerQuery, has: (id: Id) => boolean, changed: () => void, footers = false): Branches {
  const depth = query.group?.length ?? 0;
  const nodes = new Map<string, Node>();
  let runs: Run[] = [];
  /** By key, where the row after each open group shows. */
  const feet = new Map<string, number>();
  let length = 0;
  let counted = false;
  let open: { readonly groups: ReadonlySet<string>; readonly ids: ReadonlySet<Id> } = { groups: new Set(), ids: new Set() };

  const keyOf = (path: readonly Scalar[]): string => JSON.stringify(path);
  const nodeAt = (path: readonly Scalar[], count?: number): Node => {
    const key = keyOf(path);
    let node = nodes.get(key);
    if (!node) {
      const win = rows(query, { parent: path, ...(count !== undefined && { count }) });
      nodes.set(key, (node = { path, win, off: win.subscribe(changed), runs: [], kids: new Map() }));
    }
    return node;
  };
  const top = nodeAt([]);
  const layout = (): void => {
    for (const node of nodes.values()) node.runs = [];
    runs = [];
    feet.clear();
    length = 0;
    counted = true;
    // Limit: every open row not placed yet is looked for in every open window, a map lookup each. Index them by parent if thousands of branches are open at once.
    const groups = new Set(open.groups);
    const ids = new Set(open.ids);
    const add = (node: Node, from: number, to: number): void => {
      if (to <= from) return;
      const run = { at: length, node, from, n: to - from };
      runs.push(run);
      node.runs.push(run);
      length += run.n;
    };
    const walk = (node: Node): void => {
      const { win, path, kids: was } = node;
      const kids = new Map<Id, { at: number; node: Node }>();
      const here = (i: number): boolean => win.id(i) !== undefined || win.group(i) !== undefined;
      const below = depth - path.length;
      const found: [number, Id][] = [];
      for (const key of below > 0 ? groups : query.tree ? ids : []) {
        let i = win.indexOf(key);
        // While the row that opens a branch is asked for again, the branch stays where it stood, and so does the view.
        const old = i < 0 ? was.get(key)?.at : undefined;
        if (old !== undefined && old < win.length && !here(old)) i = old;
        if (i >= 0) found.push([i, key]);
      }
      let from = 0;
      for (const [i, key] of found.sort((a, b) => a[0] - b[0])) {
        if (below > 0) groups.delete(key as string);
        else ids.delete(key);
        const g = win.group(i);
        const count = below > 1 ? g?.rows : below === 1 ? g?.count : win.children(i);
        const again = here(i) ? undefined : was.get(key)?.node;
        if (below <= 0 && !count && !again) continue;
        add(node, from, i + 1);
        from = i + 1;
        // Below the last group a tree starts, and the group counts its records at every depth, not its roots.
        const kid = again ?? nodeAt([...path, g ? g.value : (key as Scalar)], below === 1 && query.tree ? undefined : count);
        kids.set(key, { at: i, node: kid });
        walk(kid);
        if (!footers || below <= 0) continue;
        feet.set(key as string, length);
        runs.push({ at: length++, node, from: i, n: 1, foot: true });
      }
      node.kids = kids;
      add(node, from, win.length);
      if (!win.counted) counted = false;
    };
    walk(top);
  };

  const at = (i: number): readonly [Node, number, true | undefined] | undefined => {
    if (!(i >= 0 && i < length)) return undefined;
    let lo = 0;
    let hi = runs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((runs[mid] as Run).at <= i) lo = mid;
      else hi = mid - 1;
    }
    const run = runs[lo] as Run;
    return [run.node, run.from + i - run.at, run.foot];
  };
  /** Where a record or a group shows, looked for in the open windows that hold such rows. */
  const find = (key: Id, grouped: boolean): number => {
    for (const node of nodes.values()) {
      if (!node.runs.length || node.path.length < depth !== grouped) continue;
      const i = node.win.indexOf(key);
      const run = i < 0 ? undefined : node.runs.find((r) => i >= r.from && i < r.from + r.n);
      if (run) return run.at + i - run.from;
    }
    return -1;
  };

  return {
    win: {
      get length() {
        return length;
      },
      get counted() {
        return counted;
      },
      get totals() {
        return top.win.totals;
      },
      get totalsStale() {
        for (const node of nodes.values()) if (node.runs.length && node.win.totalsStale) return true;
        return false;
      },
      error(i) {
        const a = at(i);
        return a?.[0].win.error(a[1]);
      },
      show(start, end) {
        for (const { win, runs: own } of [...nodes.values()]) {
          let lo = Infinity;
          let hi = 0;
          for (const r of own) {
            if (r.at >= end || r.at + r.n <= start) continue;
            lo = Math.min(lo, r.from + Math.max(0, start - r.at));
            hi = r.from + Math.min(r.n, end - r.at);
          }
          win.show(hi ? lo : 0, hi);
        }
      },
      retry() {
        for (const { win, runs: own } of [...nodes.values()]) if (own.length) win.retry();
      },
      dispose() {
        for (const { win, off } of nodes.values()) {
          off();
          win.dispose();
        }
      },
    },
    rowAt(i) {
      const a = at(i);
      if (!a) return undefined;
      const [{ path, win }, k, footer] = a;
      if (path.length < depth) {
        const g = win.group(k);
        if (!g) return undefined;
        const key = keyOf([...path, g.value]);
        return { kind: 'group', key, depth: path.length, value: g.value, count: g.count, collapsed: !open.groups.has(key), aggregates: g.aggregates ?? {}, ...(footer && { footer }) };
      }
      const id = win.id(k);
      if (id === undefined || !has(id)) return undefined;
      return { kind: 'record', id, group: depth ? keyOf(path.slice(0, depth)) : null, level: path.length - depth, hasChildren: win.children(k) > 0, expanded: open.ids.has(id), context: false };
    },
    indexOf: (id) => find(id, false),
    indexOfGroup: (key, footer) => (footer ? (feet.get(key) ?? -1) : find(key, true)),
    groupsOver(i) {
      const a = at(i);
      if (!a) return [];
      const [own, k0, footer] = a;
      const { path } = own;
      const out: GroupSpan[] = [];
      let end = length;
      /** The index after the row after a group, when it has one. */
      const past = (key: string): number | undefined => (feet.has(key) ? feet.get(key)! + 1 : undefined);
      for (let d = 0; d < Math.min(path.length, depth); d++) {
        // An open group row is the last of its run, and the next run of the same window comes after everything in it.
        const node = nodes.get(keyOf(path.slice(0, d))) as Node;
        const k = node.win.indexOf(keyOf(path.slice(0, d + 1)));
        const r = node.runs.findIndex((x) => x.from + x.n - 1 === k);
        if (r < 0) return out;
        const run = node.runs[r] as Run;
        end = past(keyOf(path.slice(0, d + 1))) ?? node.runs[r + 1]?.at ?? end;
        out.push({ row: run.at + run.n - 1, end });
      }
      if (path.length >= depth) return out;
      const g = own.win.group(k0);
      const key = g && keyOf([...path, g.value]);
      const isOpen = key !== undefined && open.groups.has(key);
      const foot = isOpen ? past(key) : undefined;
      if (foot !== undefined) return [...out, { row: footer ? find(key as string, true) : i, end: foot }];
      return [...out, { row: i, end: isOpen ? (own.runs.find((r) => r.at > i)?.at ?? end) : i + 1 }];
    },
    tops: {
      get total() {
        return top.win.length;
      },
      get counted() {
        return top.win.counted;
      },
      at(k) {
        const run = top.runs.find((r) => k < r.from + r.n);
        return run ? run.at + k - run.from : length;
      },
      of(i) {
        const run = top.runs.findLast((r) => r.at <= i);
        return run ? run.from + Math.min(i - run.at, run.n - 1) : 0;
      },
    },
    layout(groups, ids) {
      open = { groups: groups ?? new Set(), ids: ids ?? new Set() };
      layout();
    },
    records() {
      if (!depth || !top.win.counted) return -1;
      let n = 0;
      for (let i = 0; i < top.win.length; i++) {
        const g = top.win.group(i);
        if (!g) return -1;
        n += g.count;
      }
      return n;
    },
  };
}
