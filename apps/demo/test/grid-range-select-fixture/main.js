// grid-range.html's server and options with a checkbox column, for grid-range-select.test.mjs. `window.events` holds
// the rows of each onSelectionChange call.
import { createGrid } from '@flowact/grid';
import { connection, options, server, store } from '../../src/grid-range-setup.ts';

const events = [];
const grid = createGrid(document.getElementById('root'), { ...options, checkboxSelection: true, onSelectionChange: (s) => events.push([...s.rows]) });
Object.assign(window, { grid, store, connection, server, events });
