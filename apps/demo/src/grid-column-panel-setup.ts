/**
 * The column panel pages: 200 orders under two header bands, checkboxes the grid adds, and one column state the grid and
 * the panel share. `?saved` starts both from a saved state that is also what Reset goes back to, `?rtl` lays the page out
 * right to left, `?messages=custom` replaces a text of the panel, and `?plain` leaves the checkboxes out.
 */
import { createStore } from '@flowact/data';
import { gridBands, type ColumnDef, type ColumnPanelMessages, type ColumnState, type GridOptions } from '@flowact/grid';
import { customMessages, LOCALE } from './messages.ts';

export interface Order {
  readonly id: string;
  readonly customer: string;
  readonly city: string;
  readonly day: string;
  readonly due: string;
  readonly amount: number;
  readonly note: string;
}

const params = new URLSearchParams(location.search);
if (params.has('rtl')) document.documentElement.dir = 'rtl';

const CITIES = ['Lisbon', 'Oslo', 'Porto', 'Bergen'];
export const store = createStore<Order>({
  getId: (r) => r.id,
  records: Array.from({ length: 200 }, (_, i) => ({ id: `O-${i + 1}`, customer: `Customer ${i % 40}`, city: CITIES[i % 4]!, day: `2026-0${(i % 9) + 1}-10`, due: `2026-0${(i % 9) + 1}-24`, amount: (i * 37) % 900, note: i % 5 ? '' : 'Call first' })),
});

export const columns: readonly ColumnDef<Order>[] = [
  { id: 'id', header: 'Order', value: (r) => r.id, width: 90 },
  { id: 'customer', header: 'Customer', value: (r) => r.customer },
  { id: 'city', header: 'City of the customer, as billed', value: (r) => r.city },
  { id: 'day', header: 'Start', value: (r) => r.day, type: 'date', headerBands: ['Dates'], bandShow: 'always' },
  { id: 'due', header: 'End', value: (r) => r.due, type: 'date', headerBands: ['Dates'] },
  { id: 'amount', header: 'Amount', value: (r) => r.amount, type: 'number', align: 'end' },
  { id: 'note', header: 'Note', value: (r) => r.note },
];

const at = (id: string, pin: 'start' | 'end' | null = null, hidden = false, width = 120) => ({ id, width, pin, hidden });
export const saved: ColumnState | undefined = params.has('saved')
  ? { columns: [at('id', 'start', false, 90), at('amount'), at('customer'), at('city', null, true), at('day'), at('due'), at('note', null, true)], sort: [{ col: 'amount', dir: 'desc' }], filters: {} }
  : undefined;

export const options = { source: store, columns, label: 'Orders', checkboxSelection: !params.has('plain'), bands: gridBands(), ...LOCALE } satisfies GridOptions<Order>;
export const panelOptions = {
  columns,
  ...(saved && { firstState: saved }),
  ...(customMessages && { messages: { showAllColumns: 'Alle zeigen' } satisfies Partial<ColumnPanelMessages> }),
};

export interface GridColumnPanelDemo {
  /** The state the page holds: what the grid or the panel gave last. */
  current(): ColumnState | undefined;
  set(next: ColumnState): void;
}
