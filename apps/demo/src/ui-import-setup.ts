/** What the four pages that import a file share: the orders there are, the fields of an order, and a file to try. */
import { createStore } from '@flowact/data';
import { toCsv, type ImportField } from '@flowact/export';
import type { ColumnDef } from '@flowact/grid';
import { createFileImport } from './outside/import-file.ts';
import address from './outside/import-worker.ts?worker&url';

interface Order {
  readonly id: number;
  readonly order: string;
  readonly customer: string;
  readonly due: string | null;
  readonly total: number | null;
  readonly state: string;
  readonly paid: boolean;
}

export const store = createStore<Order>({
  getId: (order) => order.id,
  records: [
    { id: 1, order: 'A-100', customer: 'Ada Lane', due: '2026-03-02', total: 420, state: 'open', paid: false },
    { id: 2, order: 'A-101', customer: 'Birch & Co', due: '2026-03-09', total: 1180.5, state: 'done', paid: true },
  ],
});

const STATES = [{ value: 'open', label: 'Open' }, { value: 'late', label: 'Late' }, { value: 'done', label: 'Done' }];
const fields: readonly ImportField[] = [
  { key: 'order', label: 'Order', names: ['Order number', 'No.'], required: true, validate: (order) => (/^[A-Z]-\d+$/.test(String(order)) ? null : 'Use a letter, a dash, and a number') },
  { key: 'customer', label: 'Customer', names: ['Client'], required: true },
  { key: 'due', label: 'Due', names: ['Due date'], type: 'date' },
  { key: 'total', label: 'Total', names: ['Amount'], type: 'number', validate: (total) => (Number(total) < 0 ? 'Use 0 or more' : null) },
  { key: 'state', label: 'Status', names: ['State'], type: 'set', options: STATES },
  { key: 'paid', label: 'Paid', type: 'boolean' },
];

// A page that enforces Trusted Types starts a worker only from an address a policy vouches for.
const policy = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: { createScriptURL(url: string): string }): { createScriptURL(url: string): string } } }).trustedTypes?.createPolicy('import-worker', { createScriptURL: (url) => url });
const worker = () => new Worker(policy?.createScriptURL(address) ?? address, { type: 'module' });

let id = 1000;
export const flow = createFileImport<Order>({
  fields,
  store,
  worker,
  toRecord: (values) => ({ state: 'open', ...values, paid: values.paid ?? false, id: id++ }) as Order,
});

export const columns: readonly ColumnDef<Order>[] = [
  { id: 'order', header: 'Order', value: (order) => order.order, width: 110 },
  { id: 'customer', header: 'Customer', value: (order) => order.customer, width: 180, flex: 1 },
  { id: 'due', header: 'Due', value: (order) => order.due, type: 'date', width: 130 },
  { id: 'total', header: 'Total', value: (order) => order.total, type: 'number', align: 'end', width: 110 },
  { id: 'state', header: 'Status', value: (order) => order.state, format: (state) => STATES.find(({ value }) => value === state)?.label ?? '', width: 100 },
  { id: 'paid', header: 'Paid', value: (order) => order.paid, format: (paid) => (paid ? 'Yes' : 'No'), width: 80 },
];

const SAMPLE = [
  ['order number', 'CLIENT', 'Due date', 'Amount', 'State', 'Paid', 'Remark'],
  ['A-102', 'Cole Mills', '03/04/2026', '1.234', 'open', 'yes', 'Call first'],
  ['A-103', 'Delta Yard', '05/04/2026', '2.950', 'Late', 'no', ''],
  ['A-104', 'Elm Works', 'next week', '310', 'open', 'no', ''],
  ['105', 'Ada Lane', '11/04/2026', '80', 'paused', 'no', '<b>two</b> problems'],
  ['A-106', '', '12/04/2026', '640', 'done', 'yes', ''],
];
/** The button that tries the import with a file made here. */
export const trySample = () => void flow.choose(new File([toCsv(SAMPLE)], 'orders.csv', { type: 'text/csv' }));

Object.assign(window, { store, flow });
