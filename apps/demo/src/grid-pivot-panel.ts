/**
 * Pivot with its settings panel, vanilla: the pivot pages' options, and a panel beside the grid. Each pivot the panel
 * gives makes the grid again, keeping its column state; each filter it sets goes to the grid's column state. `?rtl`
 * lays the page out right to left.
 */
import { createGrid, createPivotPanel, type ColumnState, type GridPivot } from '@flowact/grid';
import { LOCALE } from './messages.ts';
import { moreValues, options, store, type GridPivotPanelDemo } from './grid-pivot-setup.ts';

if (new URLSearchParams(location.search).has('rtl')) document.documentElement.dir = 'rtl';
const root = document.getElementById('root') as HTMLElement;
let pivot: GridPivot = options.pivot;

performance.mark('fs:render-start');
const make = (columnState?: ColumnState) => createGrid(root, { ...options, pivot, ...(columnState && { columnState }), onColumnStateChange: (s) => panel.setColumnState(s) });
let grid = make();
const panel = createPivotPanel(document.getElementById('panel') as HTMLElement, {
  columns: options.columns,
  pivot,
  columnState: grid.getColumnState(),
  moreValues,
  ...LOCALE,
  onPivotChange(next) {
    pivot = next;
    const state = grid.getColumnState();
    grid.destroy();
    grid = make(state);
  },
  onColumnStateChange: (s) => grid.setColumnState(s),
});
performance.mark('fs:first-render');

const demo: GridPivotPanelDemo = { current: () => pivot };
Object.defineProperty(window, 'grid', { get: () => grid, configurable: true });
Object.assign(window, { store, demo, panel });
