/** What a grid does for its pivot: its rows, the server's answer, and the note in place of a refused one. Reaches a bundle with `gridPivot`. */
import { deriveRows, refuseWhere, type ComputeResult, type DerivedRows, type FilterNode, type PivotRequest, type RowQuery } from '@flowact/data';
import type { Sheet } from '@flowact/export';
import { adoptStyle } from '../adopt-style.ts';
import { queryOf, type ColumnState } from '../columns.ts';
import type { Core, PivotRefused } from '../grid.ts';
import { MAX_CELLS, NO_SERIES, type PivotBand, type PivotLine, type PivotPlan, type PivotSeries, type PivotView } from '../pivot.ts';
import type { SheetFormat } from '../sheet.ts';

/** The operators added after 1.0. A `loadComputed` is asked without a declaration, so one written before them may not refuse them. */
const LATER: ReadonlySet<string> = new Set(['endsWith', 'notContains', 'notEquals', 'compare']);

const STYLE = '.fs-grid-refused{padding:8px}';

export function pivotRows<R>(core: Core<R>) {
  const { container, doc, loadComputed, msgs, options, connection, refresh, zone, grid, focused } = core;
  adoptStyle(container, STYLE);

  /** The latest view laid out from a server's answer, whose records the store may not hold. */
  let sentView: PivotView | undefined;
  /** The server pivot of the current request. `result` null: the server declined. `stale`: the store changed after `requested`. */
  let asked: { readonly key: string; readonly closed: readonly string[]; readonly stop: AbortController; requested: boolean; stale: boolean; answer?: { readonly result: ComputeResult | null } | { readonly error: unknown } } | null = null;
  const refusal = doc.createElement('div');
  /** Next to a server pivot's error or stale note: asks the server again with the same request. */
  const again = loadComputed ? doc.createElement('button') : null;

  /** The pivot's status text, in place of the table or, while loading again or stale, above it. */
  const NOTES: Readonly<Record<PivotRefused | 'stale', (error: unknown) => string>> = {
    'too-large': () => msgs.pivotTooLarge(new Intl.NumberFormat(options.locale).format(MAX_CELLS)),
    'partial-data': () => msgs.pivotPartialData,
    failed: (error) => msgs.pivotFailed(error),
    loading: () => msgs.loading,
    stale: () => msgs.pivotStale,
  };

  const ask = (plain: Omit<PivotRequest, 'signal'>, key: string, closed: readonly string[]): void => {
    asked?.stop.abort();
    const request = closed.length ? { ...plain, collapsedColumns: closed.map((id) => JSON.parse(id)) } : plain;
    const a: NonNullable<typeof asked> = { key, closed, stop: new AbortController(), requested: false, stale: false };
    asked = a;
    const { signal } = a.stop;
    (connection?.ready ?? Promise.resolve())
      .then(() => {
        if (signal.aborted) return null;
        a.requested = true;
        return loadComputed!({ ...request, signal });
      })
      .then(
        (result) => ({ result }),
        (error: unknown) => ({ error }),
      )
      .then((answer) => {
        if (signal.aborted || core.destroyed) return;
        a.answer = answer;
        refresh();
      });
  };

  /** A column filter with a later operator that `support` does not declare for its column. */
  const undeclared = ({ filters }: ColumnState): boolean =>
    Object.entries(filters).some(([id, f]) => {
      const kind = f.kind === 'text' ? f.op : f.kind;
      const { support, calc } = core;
      return (LATER.has(kind) || calc?.columns.some((c) => c.id === id)) && !(support && Object.hasOwn(support.filter, id) && (support.filter[id] as readonly string[]).includes(kind));
    });

  /** What a pivot shows: the server's answer laid out, the local view, or why it shows neither. */
  const pivotShown = (p: NonNullable<typeof core.plan>, records: () => R[]): PivotView | PivotRefused => {
    const state = core.dated();
    const local = (): PivotView | 'partial-data' | 'too-large' => (connection && !connection.complete ? 'partial-data' : p.view(records(), state.filters));
    // The app's own aggregate is a function, which no request can name.
    if (!loadComputed || p.local) return local();
    // A filter tree the server never declared cannot be sent: an adapter written before it would ignore the key and
    // compute over records the tree excludes. The grid treats that as the answer null, and computes what it can. So it
    // does with a later operator nobody declared, and with a calculated column or value.
    const { calc, support } = core;
    const calculated = calc?.sent({ sort: [], filters: state.filters, where: state.where }, support, p.columns);
    // The same for a level that shows a part of its members.
    if ((p.kept && !support?.pivot?.keep) || (state.where && refuseWhere(state.where, support)) || undeclared(state) || calculated === null || !p.expressions.every((e) => calc?.takes(e, support))) {
      asked?.stop.abort();
      asked = null;
      return local();
    }
    const plain = p.request(state.filters, state.where);
    const request = plain !== 'too-large' && calculated?.length ? { ...plain, query: { ...plain.query!, calculated } } : plain;
    if (request === 'too-large') {
      asked?.stop.abort();
      asked = null;
      return request;
    }
    const key = JSON.stringify(request);
    // A server that was told of a folded column line may have left out what is under it, and is asked again once it opens.
    const closed = (support?.pivot?.collapsedColumns && p.folds?.settle((core.wanted ?? core.state).collapsedColumns).collapsedColumns) || [];
    if (asked?.key !== key || asked.closed.some((id) => !closed.includes(id))) ask(request, key, closed);
    const answer = asked!.answer;
    if (!answer) return core.pview ?? 'loading';
    if ('error' in answer) return 'failed';
    if (!answer.result) return local();
    try {
      const shown = p.show(answer.result);
      if (shown !== 'too-large') sentView = shown;
      return shown;
    } catch (error) {
      asked!.answer = { error };
      return 'failed';
    }
  };

  /** A pivot's rows: its view of the records past the filters, or none while it shows why not. */
  const rows = (p: NonNullable<typeof core.plan>): DerivedRows => {
    let count = 0;
    const records = (): R[] => {
      const keep = queryOf(core.defs, core.dated(), core.query, zone).filter;
      const out: R[] = [];
      for (const id of options.source.ids()) {
        const r = options.source.get(id);
        if (r !== undefined && (!keep || keep(r))) out.push(r);
      }
      count = out.length;
      return out;
    };
    const view = pivotShown(p, records);
    const answer = asked?.answer;
    const pending = asked !== null && !answer;
    core.refused = typeof view === 'string' ? view : null;
    const status = core.refused ?? (pending ? 'loading' : asked?.stale && answer && 'result' in answer && answer.result ? 'stale' : null);
    const note = status ? NOTES[status](answer && 'error' in answer ? answer.error : undefined) : '';
    grid.hidden = core.refused !== null;
    grid.toggleAttribute('aria-busy', pending);
    refusal.hidden = !note;
    refusal.textContent = note;
    if (again) {
      // Stays while a request is awaited, so that it keeps the focus of the key that pressed it, and while it has focus
      // over a grid that a null answer hid: a 'partial-data' refusal, or a local pivot refused as 'too-large'. The focus
      // has nowhere else to go, and a press asks the same request again. A refusal before any request never shows it.
      again.hidden = !(status === 'failed' || status === 'stale' || (!again.hidden && (pending || (core.refused !== null && asked !== null && focused() === again))));
      again.setAttribute('aria-disabled', String(pending));
    }
    if (typeof view === 'string') {
      core.lines = new Map();
      return { rows: [], count, totals: {}, indexOf: () => -1 };
    }
    if (core.wanted || view.key !== core.laid) core.state = view.settle(core.wanted ?? core.state);
    core.wanted = undefined;
    core.pview = view;
    core.lines = new Map(view.lines.map((l) => [l.id, l]));
    // Limit: a sort or a fold derives the pivot again (10,000 records about 3 ms); keep the view per records and
    // filters if a large store makes header clicks lag.
    // The lines as a tree of records: the grid's sort orders siblings, and `query.collapsed` folds subtotal lines.
    const tree: RowQuery<PivotLine> = { ...queryOf(view.columns, core.state, {}, zone), parent: (l) => l.parent, ...(core.query.collapsed && { collapsed: core.query.collapsed }) };
    return { ...deriveRows({ ids: () => [...core.lines.keys()], get: (id) => core.lines.get(id) }, tree), count, totals: {} };
  };

  refusal.className = 'fs-grid-refused';
  refusal.setAttribute('role', 'status');
  refusal.hidden = true;
  if (again) {
    again.type = 'button';
    again.className = 'fs-btn fs-grid-retry';
    again.dataset.variant = 'outline';
    again.dataset.size = 'xs';
    again.textContent = msgs.retry;
    again.hidden = true;
    again.addEventListener('click', () => {
      if (!asked?.answer) return;
      asked = null;
      refresh();
    });
  }
  grid.before(refusal, ...(again ? [again] : []));

  return {
    refusal, again, rows,
    /** The store changed: the answer of a request that was already on its way no longer shows it. */
    changed(): void {
      if (asked?.requested) asked.stale = true;
    },
    sheet(name: string, bands: readonly (readonly PivotBand[])[], format: SheetFormat): Sheet {
      const { pview, lay } = core;
      if (core.refused || !pview) return { name, rows: [[refusal.textContent ?? '']] };
      return pview.sheet({ name, ids: lay.cols.map((c) => c.id), widths: lay.widths, left: lay.left, bands, rows: core.derived.rows }, format);
    },
    series: (): PivotSeries => (core.pview && !core.refused ? core.pview.series() : NO_SERIES),
    filter(row: number, col: number): FilterNode | null {
      const { pview } = core;
      const state = core.dated();
      const r = core.derived.rows[row];
      const line = r?.kind === 'record' ? String(r.id) : pview?.total && row === core.derived.rows.length ? pview.total.id : undefined;
      const c = core.lay.cols[col];
      const cell = pview && !core.refused && line !== undefined && c ? pview.behind(line, c.id) : null;
      if (!cell) return null;
      const own = Object.entries(state.filters).map(([key, filter]): FilterNode => ({ kind: 'condition', key, filter }));
      const where: FilterNode = { kind: 'and', nodes: [...own, ...(state.where?.kind === 'and' ? state.where.nodes : state.where ? [state.where] : []), ...cell.nodes] };
      if (pview === sentView) return where;
      // A field may be read one way by the pivot and another by a filter, so the records are counted.
      const keep = queryOf(core.defs, { ...state, filters: {}, where }, core.query, zone).filter!;
      let n = 0;
      for (const id of options.source.ids()) {
        const record = options.source.get(id);
        if (record !== undefined && keep(record)) n++;
      }
      return n === cell.count ? where : null;
    },
    destroy(): void {
      asked?.stop.abort();
      refusal.remove();
      again?.remove();
    },
  };
}
