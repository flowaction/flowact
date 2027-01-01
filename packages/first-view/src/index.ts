/**
 * The first view of every schedule and data view, for a server. A bundler for the browser takes `browser.ts` instead
 * (the `browser` condition), so an app carries none of this to the page.
 */
export { gridFirstView } from '@flowact/grid';
export { ganttFirstView } from '@flowact/gantt';
export { schedulerFirstView } from '@flowact/scheduler';
export { timelineViewFirstView } from '@flowact/timeline-view';
export { kanbanFirstView } from '@flowact/kanban';
