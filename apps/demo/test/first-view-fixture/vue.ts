import { Gantt, Grid, Kanban, Scheduler, TimelineView } from '@flowact/vue';
import { createSSRApp, h } from 'vue';
import { card, gantt, grid, kanban, scheduler, timeline, type Task } from './data.ts';

export const app = () =>
  createSSRApp({
    render: () =>
      h('main', [
        // A class on the component has to reach the host in both renders.
        h('section', { id: 'grid' }, h(Grid, { ...grid, class: 'mine', firstView: true })),
        h('section', { id: 'gantt' }, h(Gantt, { ...gantt, firstView: true })),
        h('section', { id: 'scheduler' }, h(Scheduler, { ...scheduler, firstView: true })),
        h('section', { id: 'timeline' }, h(TimelineView, { ...timeline, firstView: true })),
        h('section', { id: 'kanban' }, h(Kanban, { ...kanban, firstView: { card } }, { card: ({ record }: { record: Task }) => h('b', record.name) })),
        h('p', { id: 'after' }, 'After'),
      ]),
  });
