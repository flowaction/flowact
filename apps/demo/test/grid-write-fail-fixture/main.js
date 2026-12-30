// A small Grid whose `qty` column's `set` throws while `window.locked` is true, for grid-write-fail.test.mjs.
// `window.pasteLog` holds each onPaste result. `?overlap=1` gives each item an hour on 2026-03-02 and an owner in a
// Who column, and refuses from the store a write that books an owner twice at once (`refuseOverlap`).
import { createStore } from '@flowact/data';
import { createGrid } from '@flowact/grid';
import { refuseOverlap } from '@flowact/scheduling';

const overlap = new URLSearchParams(location.search).get('overlap') === '1';
const hour = (h) => Date.UTC(2026, 2, 2, h) / 60_000;
const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'a', name: 'Alpha', qty: 1, ...(overlap && { start: hour(9), end: hour(11), who: 'p' }) },
    { id: 'b', name: 'Beta', qty: 2, ...(overlap && { start: hour(13), end: hour(14), who: 'p' }) },
    { id: 'c', name: 'Gamma', qty: 3, ...(overlap && { start: hour(10), end: hour(11), who: 'q' }) },
  ],
});
if (overlap) {
  refuseOverlap(store, {
    resources: { records: createStore({ getId: (p) => p.id, records: [{ id: 'p' }, { id: 'q' }] }) },
    assignments: { read: (r) => (r.who ? [{ resource: r.who }] : []), write: (r, a) => ({ ...r, who: a[0]?.resource }) },
    span: (r) => ({ start: r.start, end: r.end }),
  });
}
const pasteLog = [];
const grid = createGrid(document.getElementById('root'), {
  source: store,
  label: 'Items',
  cellSelection: true,
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name, set: (r, v) => ({ ...r, name: v ?? '' }) },
    {
      id: 'qty',
      header: 'Qty',
      type: 'number',
      value: (r) => r.qty,
      set(r, v) {
        if (window.locked) throw new Error('Qty is locked');
        return { ...r, qty: v };
      },
    },
    ...(overlap ? [{ id: 'who', header: 'Who', value: (r) => r.who, set: (r, v) => ({ ...r, who: v ?? '' }) }] : []),
  ],
  onPaste: (r) => void pasteLog.push(r),
});
Object.assign(window, { grid, store, pasteLog, locked: true });
