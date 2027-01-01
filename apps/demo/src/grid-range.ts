/** Grid range mode, vanilla. The server and options are in grid-range-setup.ts. */
import { createGrid, gridSheet } from '@flowact/grid';
import { searchBox } from './grid-search-box.ts';
import { connection, options, server, store } from './grid-range-setup.ts';

performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, options);
performance.mark('fs:first-render');

searchBox((text) => void grid.setSearch(text === null ? null : { text }), () => grid);
Object.assign(window, { grid, gridSheet, store, connection, server });
