import type { Grid } from '@flowact/grid';
import type { Scheduler, SchedulerState } from './view.ts';

/**
 * Each scheduler's closure state for its output functions. Apart from view.ts so an output function's
 * bundle does not take view.ts's top-level styles. `src/index.ts` does not export it.
 */
export const schedulerState = new WeakMap<Scheduler, () => SchedulerState>();

/** The grid `schedulerGridView` drew in each grid view box, for `schedulerScene`'s grid view. */
export const gridViews = new WeakMap<HTMLElement, Grid<unknown>>();

/** Item colour names: a group or record colour of one of these reads `--fs-item-<name>`, else the name. */
export const ITEM_COLORS: ReadonlySet<string> = new Set(['gray', 'brown', 'orange', 'yellow', 'lime', 'green', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'pink', 'red', 'rose']);
