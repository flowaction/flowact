/** Scheduler period mode, Svelte: the vanilla period page's server and options through the Svelte wrapper. */
import { flushSync, mount } from 'svelte';
import App from './scheduler-period-svelte.svelte';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the scheduler's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

Object.defineProperty(window, 'scheduler', { get: app.engine, configurable: true });
Object.assign(window, {
  demo: {
    reconnect: () => {
      app.swap();
      flushSync();
    },
  },
});
