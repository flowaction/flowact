/** The column panel, vanilla: the panel and the grid give each other their column state. */
import { createColumnPanel, createGrid } from '@flowact/grid';
import { columns, options, panelOptions, saved, store, type GridColumnPanelDemo } from './grid-column-panel-setup.ts';

performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, { ...options, ...(saved && { columnState: saved }), onColumnStateChange: (s) => show(s) });
let current = saved;
const panel = createColumnPanel(document.getElementById('panel') as HTMLElement, {
  ...panelOptions,
  columnState: grid.getColumnState(),
  onColumnStateChange(next) {
    current = next;
    grid.setColumnState(next);
  },
});
function show(next: typeof saved & {}): void {
  current = next;
  panel.setColumnState(next);
}
performance.mark('fs:first-render');

const demo: GridColumnPanelDemo = {
  current: () => current,
  set(next) {
    grid.setColumnState(next);
    show(next);
  },
};
Object.assign(window, { grid, panel, store, demo, setColumns: () => panel.setColumns([...columns]) });
