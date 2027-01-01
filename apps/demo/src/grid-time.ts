/** Grid with time fields, vanilla: the time column pages' options in the engine, with the export buttons. */
import { createGrid } from '@flowact/grid';
import { exportControl } from './grid-export.ts';
import { options, store } from './grid-time-setup.ts';

performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, options);
performance.mark('fs:first-render');

exportControl(() => grid, 'issues');
Object.assign(window, { grid, store, columns: options.columns });
