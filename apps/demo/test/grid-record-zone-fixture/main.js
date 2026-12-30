// A Grid in London whose At column keeps each wall clock in the record's own zone, for grid-record-zone.test.mjs.
// Alpha's zone is New York; Beta's and Gamma's are names the runtime does not take.
import { createStore } from '@flowact/data';
import { createGrid } from '@flowact/grid';
import { isoLocalDateTime, keyField } from '@flowact/time';

const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'a', name: 'Alpha', at: '2026-03-10T09:00', zone: 'America/New_York' },
    { id: 'b', name: 'Beta', at: '2026-03-10T09:00', zone: 'Mars/Olympus_Mons' },
    { id: 'c', name: 'Gamma', at: '2026-03-10T09:00', zone: 'Mars/Olympus_Mons' },
  ],
});
const grid = createGrid(document.getElementById('root'), {
  source: store,
  label: 'Meetings',
  cellSelection: true,
  zone: 'Europe/London',
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name, set: (r, v) => ({ ...r, name: v ?? '' }) },
    { id: 'at', header: 'At', time: keyField('at', isoLocalDateTime, { zone: 'zone' }) },
  ],
});
Object.assign(window, { grid, store });
