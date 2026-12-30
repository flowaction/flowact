/** Scheduler period mode, vanilla. The server and options are in scheduler-period-setup.ts. */
import { createScheduler } from '@flowact/scheduler';
import { options, reconnect } from './scheduler-period-setup.ts';

const root = document.getElementById('root') as HTMLElement;
performance.mark('fs:render-start');
let scheduler = createScheduler(root, options);
performance.mark('fs:first-render');

const demo = {
  reconnect() {
    scheduler.destroy();
    scheduler = createScheduler(root, { ...options, connection: reconnect() });
    Object.assign(window, { scheduler });
  },
};
Object.assign(window, { scheduler, demo });
