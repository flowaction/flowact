/** Work plan, Vue: the vanilla page's three options through the Vue wrappers. */
import { Gantt, Grid, Scheduler } from '@flowact/vue';
import { createApp, h } from 'vue';
import { gantt, hours, team } from './work-plan-setup.ts';

const put = (name: string) => (c: unknown) => void Object.defineProperty(window, name, { get: () => (c as { engine: unknown } | null)?.engine, configurable: true });
performance.mark('fs:render-start');
createApp({
  render: () => [h('div', h(Gantt, { ...gantt, ref: put('gantt') } as never)), h('div', h(Grid, { ...hours, ref: put('grid') } as never)), h('div', h(Scheduler, { ...team, ref: put('scheduler') } as never))],
}).mount('#root');
performance.mark('fs:first-render');
