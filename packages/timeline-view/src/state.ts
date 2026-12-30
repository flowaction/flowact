import type { TimelineView, TimelineViewState } from './view.ts';

/**
 * Each view's closure state for `timelineViewScene`. Apart from view.ts so the scene function's bundle
 * does not take view.ts's top-level styles. `src/index.ts` does not export it.
 */
export const timelineViewState = new WeakMap<TimelineView, () => TimelineViewState<unknown>>();
