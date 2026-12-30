/** Pivot, vanilla: the pivot pages' options in the engine, with Export CSV and Export XLSX buttons. `?rtl` lays the page out right to left. */
import { createGrid, type GridOptions, type GridPivot } from '@flowact/grid';
import { exportControl } from './grid-export.ts';
import { options, store, type GridPivotDemo, type Task } from './grid-pivot-setup.ts';

if (new URLSearchParams(location.search).has('rtl')) document.documentElement.dir = 'rtl';
const root = document.getElementById('root') as HTMLElement;

performance.mark('fs:render-start');
let grid = createGrid(root, options);
performance.mark('fs:first-render');

const demo: GridPivotDemo = {
  /** `more` takes other options for the new grid, such as `headerFilters`. */
  pivot(next: GridPivot, more: Partial<GridOptions<Task>> = {}) {
    grid.destroy();
    grid = createGrid(root, { ...options, ...more, pivot: next });
  },
};
exportControl({ getSheet: (format) => grid.getSheet(format) }, 'pivot');
Object.defineProperty(window, 'grid', { get: () => grid, configurable: true });
Object.assign(window, { store, demo, columns: options.columns, options, createGrid });
