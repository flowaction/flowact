/**
 * Server-computed Scheduler page: a fixture of fixtures/server-computed, 1,000 records whose dates a server sent, in
 * America/New_York. `?variant=` picks the fixture (default `off-calendar`), `?view=` the first view (default `week-agenda`).
 * Each child is assigned to its summary, and the summaries are the resources, so the units view has a column per summary.
 * The grid view is on. `?period=1` is period mode: the store starts empty and an in-memory server answers each period with
 * the records that overlap it. `window.txs` lists every store transaction as its origin and record ids, `window.saves`
 * every save.
 */
import { connect, createStore, type Id, type RangeProvider, type RowSource } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { createScheduler, schedulerGridView, type EventFields, type SchedulerView } from '@flowact/scheduler';
import type { AssignmentField } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField, type TimeValue } from '@flowact/time';

interface Item {
  readonly id: string;
  readonly name: string;
  readonly parent?: string;
  readonly start: string;
  readonly end: string;
}

const ZONE = 'America/New_York';
const DAY = 86_400_000;
/** Dates stay dates and date-times stay date-times, as gantt-server.ts reads them. */
const DATE = /^\d{4}-\d\d-\d\d$/;
const time = {
  parse: (s: string, zone: string) => (DATE.test(s) ? isoDate : isoDateTime).parse(s, zone),
  format: (v: TimeValue, zone: string, prev: string | undefined) => (v.dateOnly ? isoDate : isoDateTime).format(v, zone, prev),
};
const fields: EventFields<Item> = { start: keyField('start', time), end: keyField('end', time) };

const q = new URLSearchParams(location.search);
const files = import.meta.glob<string>('../../../fixtures/server-computed/*.json', { query: '?raw', import: 'default' });
const records = JSON.parse(await files[`../../../fixtures/server-computed/${q.get('variant') ?? 'off-calendar'}.json`]!()) as Item[];
const lazy = q.has('period');

/** A record's wall span, a date-only end through its day, as the server reads it. */
const span = (r: Item) => {
  const s = time.parse(r.start, ZONE)!;
  const e = time.parse(r.end, ZONE)!;
  return { from: s.wall, to: e.wall + (e.dateOnly ? DAY : 0) };
};
const saves: Id[][] = [];
const provider: RangeProvider<Item> = {
  loadPeriod: async ({ period }) =>
    records.filter((r) => {
      const s = span(r);
      return s.from < period.to && (s.to > period.from || (s.from === s.to && s.from >= period.from));
    }),
  save: async (changes) => (saves.push(changes.map((c) => c.id)), {}),
};

const store = createStore<Item>({ getId: (r) => r.id, records: lazy ? [] : records });
const txs: { origin: string; ids: Id[] }[] = [];
store.subscribe((tx) => txs.push({ origin: tx.origin, ids: tx.changes.map((c) => c.id) }));
const connection = lazy ? connect(store, provider, { getId: (r) => r.id }) : undefined;

/** The summaries the server sent, as resources: in period mode they need not be in the store yet. */
const summaries = records.filter((r) => r.parent === undefined);
const byId = new Map(summaries.map((r) => [r.id, r]));
const resourceRows: RowSource<Item> = { ids: () => summaries.map((r) => r.id), get: (id) => byId.get(String(id)) };
const assigned: AssignmentField<Item> = { read: (r) => (r.parent === undefined ? [] : [{ resource: r.parent }]), write: (r, [a]) => (a ? { ...r, parent: String(a.resource) } : r), max: 1 };

const root = document.getElementById('root') as HTMLElement;
performance.mark('fs:render-start');
const scheduler = createScheduler<Item, Item>(root, {
  store,
  fields,
  writer: { write: (r, f) => (f.title === undefined ? r : { ...r, name: f.title }), newId: () => `n${store.size}` },
  title: (r) => r.name,
  view: (q.get('view') ?? 'week-agenda') as SchedulerView,
  date: Math.min(...records.map((r) => span(r).from)) as WallTime,
  zone: ZONE,
  locale: 'en-US',
  label: 'Server items',
  gridView: schedulerGridView<Item>([]),
  resources: { records: resourceRows, assignments: assigned, name: (r) => r.name },
  ...(connection && { connection }),
});
void root.offsetHeight;
performance.mark('fs:first-render');
Object.assign(window, { scheduler, store, txs, saves });
