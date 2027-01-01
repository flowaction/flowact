/** Work plan, vanilla: a Gantt, a Grid of planned hours and a Scheduler on one store (see work-plan-setup.ts). */
import { createGantt } from '@flowact/gantt';
import { createGrid } from '@flowact/grid';
import { createScheduler } from '@flowact/scheduler';
import { gantt, hours, team } from './work-plan-setup.ts';

performance.mark('fs:render-start');
const root = document.getElementById('root') as HTMLElement;
const host = (): HTMLElement => root.appendChild(document.createElement('div'));
Object.assign(window, { gantt: createGantt(host(), gantt), grid: createGrid(host(), hours), scheduler: createScheduler(host(), team) });
performance.mark('fs:first-render');
