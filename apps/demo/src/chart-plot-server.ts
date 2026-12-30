/**
 * A bar plot of values a server computed, drawn as sent. The page holds no records: it asks a data provider adapter's
 * `loadComputed` for a pivot of the 1,000-record server-computed fixture (fixtures/server-computed, `?variant=`, default
 * `off-calendar`), summed `duration` (`minutes`) by board `column` and `kind`, and draws a stacked bar series per kind
 * member, a band per column member, each value the cell's `minutes` as sent. The provider is server-shaped: it has no
 * record loading method, and it answers from its own copy of the records with `derivePivot`, as a server would.
 * `window.provider` is the adapter and `window.server` keeps each request and answer. `server.edit()` adds 600 minutes
 * to r0001 there, as another client's edit would, and `window.ask()` asks again. `server.answer` may be replaced, so a
 * test can send values no record holds. A null answer or a rejection shows its reason under the plot instead of bars.
 */
import { bar, createPlot } from '@flowact/chart';
import { derivePivot, type BucketAggregate, type ComputeRequest, type ComputeResult, type DataProvider, type FieldAggregate, type PivotMember, type PivotRequest, type PivotResult, type Scalar } from '@flowact/data';

interface Item {
  readonly id: string;
  readonly kind: string;
  readonly column: string;
  readonly duration: number;
}

/** A plot row: a column member's name and its `minutes` cell per kind member, null where the server sent none. */
interface Row {
  readonly name: string;
  readonly values: readonly (number | null)[];
}

const fixtures = import.meta.glob<string>('../../../fixtures/server-computed/*.json', { query: '?raw', import: 'default' });
const variant = new URLSearchParams(location.search).get('variant') ?? 'off-calendar';
const AGGREGATE: FieldAggregate = { key: 'minutes', field: 'duration', fn: 'sum' };
const REQUEST: Omit<PivotRequest, 'signal'> = { kind: 'pivot', rows: [{ kind: 'value', field: 'column' }], columns: [{ kind: 'value', field: 'kind' }], zone: 'UTC', aggregates: [AGGREGATE] };

let held = JSON.parse(await fixtures[`../../../fixtures/server-computed/${variant}.json`]!()) as Item[];
const field = (r: Item, key: string): Scalar => (r as unknown as Record<string, Scalar>)[key] ?? null;
const server = {
  /** Each request as sent, without its signal. */
  requests: [] as Omit<ComputeRequest, 'signal'>[],
  /** Each answer, in order. */
  sent: [] as (ComputeResult | null)[],
  /** The server's computation over its own records. */
  answer(request: ComputeRequest): ComputeResult | null {
    if (request.kind !== 'pivot') return null;
    return derivePivot(held, {
      rows: request.rows.map((l) => ({ kind: 'value', value: (r: Item) => field(r, l.field) })),
      columns: request.columns.map((l) => ({ kind: 'value', value: (r: Item) => field(r, l.field) })),
      values: request.aggregates.map((a) => ({ key: a.key, fn: a.fn, value: (r: Item) => field(r, a.field) }) as BucketAggregate<Item>),
    });
  },
  edit(): void {
    held = held.map((r) => (r.id === 'r0001' ? { ...r, duration: r.duration + 600 } : r));
  },
};
/** No `load`, `loadRows`, or `loadPeriod`: the page has no way to read a record. */
const provider: DataProvider<Item> = {
  save: async () => ({}),
  async loadComputed(request) {
    const { signal, ...sent } = request;
    server.requests.push(sent);
    const answer = server.answer(request);
    server.sent.push(answer);
    return answer;
  },
};

const name = (m: PivotMember): string => (m.kind === 'value' ? String(m.value) : `(${m.kind})`);
/** The answer as plot rows: the outermost members only, leaving out the total line the result puts first. */
function rowsOf(result: PivotResult): { readonly kinds: readonly string[]; readonly rows: readonly Row[] } {
  const members = (lines: PivotResult['rows']) => lines.flatMap((path, i) => (path.length === 1 ? [{ i, name: name(path[0]!) }] : []));
  const kinds = members(result.columns);
  const read = (r: number, c: number): number | null => {
    const v = result.cells[r]?.[c]?.aggregates[AGGREGATE.key];
    return typeof v === 'number' ? v : null;
  };
  return { kinds: kinds.map((k) => k.name), rows: members(result.rows).map((m) => ({ name: m.name, values: kinds.map((k) => read(m.i, k.i)) })) };
}

performance.mark('fs:render-start');
const status = document.getElementById('status') as HTMLElement;
const plot = createPlot<Row>(document.getElementById('plot') as HTMLElement, {
  label: 'Minutes by board column and kind',
  x: [{ field: 'name', label: 'Column' }],
  y: [{ label: 'Minutes' }],
  series: [],
  loading: true,
});

async function ask(): Promise<void> {
  plot.setLoading(true);
  status.textContent = '';
  let answer: ComputeResult | null;
  try {
    answer = await provider.loadComputed!({ ...REQUEST, signal: new AbortController().signal });
  } catch (e) {
    answer = null;
    status.textContent = `The server did not answer: ${String(e)}`;
  }
  if (answer?.kind !== 'pivot') {
    status.textContent ||= 'The server computed no pivot for this plot.';
    plot.update({ series: [], dataset: [], loading: false });
  } else {
    const { kinds, rows } = rowsOf(answer);
    plot.update({ series: kinds.map((label, k) => bar<Row>({ value: (r) => r.values[k], label, stack: 'kinds' })), dataset: rows, loading: false });
  }
}
await ask();
performance.mark('fs:first-render');
Object.assign(window, { plot, server, provider, ask });
