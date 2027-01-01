/** What the four pages that change a table by words share: the orders, and a stand-in for the model that runs in the page. */
import { createStore } from '@flowact/data';
import { gridFormatRules, type ColumnDef, type ViewOptions } from '@flowact/grid';
import { rng } from './rng.ts';
import type { AskModel } from './outside/view-talk.ts';

export interface Order {
  readonly id: string;
  readonly customer: string;
  readonly region: string;
  readonly state: 'open' | 'late' | 'done';
  readonly due: string;
  readonly total: number;
  readonly note: string;
}

const random = rng(7);
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const DAY = 86_400_000;
const today = Math.floor(Date.now() / DAY) * DAY;
export const store = createStore<Order>({
  getId: (order) => order.id,
  // Two a day, so that the month before always has some, whatever day it is.
  records: Array.from({ length: 160 }, (_, i): Order => {
    const at = Math.floor(i / 2) - 65;
    return {
      id: `O-${1001 + i}`,
      customer: pick(['Ada Lane', 'Birch & Co', 'Cole Mills', 'Delta Yard', 'Elm Works']),
      region: pick(['North', 'South', 'East', 'West']),
      state: at > 0 ? 'open' : pick(['late', 'done', 'done']),
      due: new Date(today + at * DAY).toISOString().slice(0, 10),
      total: 20 * Math.ceil(random() * 200),
      note: pick(['', '', 'Call first', 'Leave at the gate']),
    };
  }),
});

const STATES = { open: 'Open', late: 'Late', done: 'Done' };
export const columns: readonly ColumnDef<Order>[] = [
  { id: 'id', header: 'Order', value: (order) => order.id, width: 120 },
  { id: 'customer', header: 'Customer', value: (order) => order.customer, width: 120, flex: 1 },
  { id: 'region', header: 'Region', value: (order) => order.region, type: 'set', options: ['North', 'South', 'East', 'West'], groupable: true, width: 100 },
  { id: 'state', header: 'Status', value: (order) => order.state, type: 'set', options: Object.keys(STATES), format: (v) => STATES[v as 'open'], groupable: true, width: 100 },
  { id: 'due', header: 'Due', value: (order) => order.due, type: 'date', groupable: ['month'], width: 120 },
  { id: 'total', header: 'Total', value: (order) => order.total, type: 'number', align: 'end', width: 100 },
  { id: 'note', header: 'Note', value: (order) => order.note, width: 140 },
];
/** For the Grid and for the three functions alike. */
export const options = { columns, formatRules: gridFormatRules(), locale: 'en-US', zone: 'UTC' } satisfies ViewOptions<Order>;

/**
 * Stands in for a language model: it knows a few words, and answers as a model held to the schema does. It asks for a
 * column that is not there when it hears `price`, as a model without that hold may.
 */
export const askModel: AskModel = async (text, schema, _view, signal) => {
  Object.assign(window, { schema });
  await new Promise<void>((done, stop) => {
    setTimeout(done, 400);
    signal.addEventListener('abort', () => stop(new Error('stopped')));
  });
  const says = (words: RegExp) => words.test(text);
  if (says(/break/i)) throw new Error('The model is not there');
  const filters: unknown[] = [];
  for (const state of Object.keys(STATES)) if (says(new RegExp(`\\b${state}\\b`, 'i'))) filters.push({ col: 'state', filter: { kind: 'set', values: [state] } });
  for (const [words, unit, at] of [[/last month/i, 'month', -1], [/this month/i, 'month', 0], [/last week/i, 'week', -1], [/this week/i, 'week', 0]] as const) if (says(words)) filters.push({ col: 'due', filter: { kind: 'relative', unit, from: at, to: at } });
  const sort = says(/largest|most/i) ? [{ col: 'total', dir: 'desc' }] : says(/price/i) ? [{ col: 'price', dir: 'asc' }] : null;
  const group = says(/by region/i) ? [{ col: 'region', unit: null }] : says(/by month/i) ? [{ col: 'due', unit: 'month' }] : null;
  const hide = /hide (?:the )?(\w+)/i.exec(text)?.[1]?.toLowerCase();
  const answer = {
    sort,
    filters: says(/all orders/i) ? columns.map(({ id }) => ({ col: id, filter: null })) : filters.length ? filters : null,
    where: null,
    group: says(/all orders/i) ? [] : group,
    columns: hide ? [{ col: hide, hidden: true }] : null,
    formatRules: says(/mark/i) ? [{ col: 'total', name: null, kind: 'rank', count: 5, pick: 'largest', color: 'warning' }] : null,
  };
  // A model sends text.
  return JSON.stringify(answer);
};
/** The grid of the page, for the tests. */
export const handOver = <G>(grid: () => G): (() => G) => (Object.assign(window, { store, grid }), grid);
