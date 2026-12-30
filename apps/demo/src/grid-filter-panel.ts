/**
 * The filter tree panel, vanilla: the range pages' server and grid, and a panel beside it. The panel offers only
 * what the server declares in `support`, so every tree it makes reaches the server, and each tree the grid keeps
 * goes back to the panel as the grid read it. It starts from that tree (`getColumnState().where`), not from the saved one, so a `?state=`
 * the server cannot take shows as no conditions. `?joins=or` is a server that joins only with or, `?where=` starts
 * the panel from a tree of its own (even one the grid will not take), `?rtl` lays the page out right to left.
 */
import type { QuerySupport } from '@flowact/data';
import { createFilterPanel, createGrid, type FilterNode } from '@flowact/grid';
import { options, server, store, whereState, type GridFilterPanelDemo } from './grid-range-setup.ts';
import { LOCALE } from './messages.ts';

const params = new URLSearchParams(location.search);
if (params.has('rtl')) document.documentElement.dir = 'rtl';
const declared = options.support.where as NonNullable<QuerySupport['where']>;
const support: QuerySupport = params.get('joins') === 'or' ? { ...options.support, where: { ...declared, groups: ['or'] } } : options.support;

performance.mark('fs:render-start');
const grid = createGrid(document.getElementById('root') as HTMLElement, {
  ...options,
  support,
  ...LOCALE,
});
let where = params.has('where') ? (JSON.parse(params.get('where') as string) as FilterNode) : grid.getColumnState().where;
const panel = createFilterPanel(document.getElementById('panel') as HTMLElement, {
  columns: options.columns,
  support,
  ...(where && { where }),
  onWhereChange(next) {
    where = next;
    grid.setColumnState(whereState(next));
    // The documented shape: the panel shows the tree the grid took, read back as new objects. A tree the grid
    // refused is not read back, so what the panel holds stays on screen.
    panel.setWhere(grid.getColumnState().where ?? next);
  },
});
performance.mark('fs:first-render');

const demo: GridFilterPanelDemo = {
  current: (): FilterNode | undefined => where,
  set(next) {
    where = next;
    panel.setWhere(next);
    grid.setColumnState(whereState(next));
  },
  // A page that passes a new `columns` array on each render: the panel keeps the tree, unfinished conditions too.
  columns: () => panel.setColumns([...options.columns]),
};
Object.assign(window, { grid, store, server, panel, demo });
