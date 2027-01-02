// A Grid whose columns refuse a wrong value, for grid-paste-validate.test.mjs, with a filter panel beside it.
// Qty takes 0 or more and shows its number grouped, so a copied cell reads `1,000`; Status is a closed list of ids
// shown by name; Limit is checked asynchronously against 100, after `?check=` ms (default 60); Due is a date, Price
// is shown as euros, with more decimals in the record than on screen. The grid
// is in `?locale=` (default `en-US`). `window.pasteLog` holds each onPaste result.
import { createStore } from '@flowact/data';
import { createFilterPanel, createGrid } from '@flowact/grid';

const params = new URLSearchParams(location.search);
const wait = Number(params.get('check') ?? 60);
// `?locale=` moves the grid and the Qty label to another locale; `?undef=` makes a passing asynchronous check resolve
// to undefined, which a column may do as a synchronous one may return nothing.
const locale = params.get('locale') ?? 'en-US';
const passes = params.has('undef') ? undefined : null;
const STATUS = { todo: 'To do', doing: 'In progress', done: 'Done' };
const QTY = [-5, 10, 5, 1000, 2000, 3000];
const store = createStore({
  getId: (r) => r.id,
  records: ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, name: `Row ${id}`, qty: QTY[i], status: 'todo', limit: 10, due: `2026-03-0${i + 1}`, price: 2000.004 + i })),
});
const pasteLog = [];
const columns = [
  { id: 'name', header: 'Name', value: (r) => r.name, set: (r, v) => ({ ...r, name: v ?? '' }) },
  {
    id: 'qty',
    header: 'Qty',
    type: 'number',
    width: 100,
    value: (r) => r.qty,
    format: (v) => (typeof v === 'number' ? v.toLocaleString(locale) : ''),
    validate: (v) => (typeof v === 'number' && v >= 0 ? null : 'Qty must be 0 or more'),
    set: (r, v) => ({ ...r, qty: v }),
  },
  { id: 'status', header: 'Status', type: 'set', width: 120, value: (r) => r.status, options: Object.keys(STATUS), format: (v) => STATUS[v] ?? '', set: (r, v) => ({ ...r, status: v }) },
  {
    id: 'limit',
    header: 'Limit',
    type: 'number',
    width: 100,
    value: (r) => r.limit,
    validate: (v) => new Promise((done) => setTimeout(() => done(typeof v === 'number' && v <= 100 ? passes : 'Limit must be 100 or less'), wait)),
    set: (r, v) => ({ ...r, limit: v }),
  },
  { id: 'due', header: 'Due', type: 'date', width: 140, value: (r) => r.due, set: (r, v) => ({ ...r, due: v ?? '' }) },
  { id: 'price', header: 'Price', type: 'number', width: 120, value: (r) => r.price, format: (v) => (typeof v === 'number' ? v.toLocaleString(locale, { style: 'currency', currency: 'EUR' }) : ''), set: (r, v) => ({ ...r, price: v }) },
];
const grid = createGrid(document.getElementById('root'), {
  source: store,
  columns,
  label: 'Items',
  cellSelection: true,
  headerFilters: true,
  locale,
  onPaste: (r) => void pasteLog.push(r),
});
const panel = createFilterPanel(document.getElementById('panel'), { columns });
Object.assign(window, { grid, store, panel, pasteLog, STATUS });
