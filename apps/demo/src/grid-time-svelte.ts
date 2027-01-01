/** Grid with time fields, Svelte: the time column pages' options through the Svelte wrapper, with `zone` and `timeEditorMessages` as props. */
import { flushSync, mount } from 'svelte';
import App from './grid-time-svelte.svelte';
import { store, type GridTimeDemo } from './grid-time-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the grid's attachment among them, run in the first flush.
flushSync();
performance.mark('fs:first-render');

const demo: GridTimeDemo = {
  zone: (next) => {
    app.setZone(next);
    flushSync();
  },
  timeEditorMessages: (next) => {
    app.setTimeMessages(next);
    flushSync();
  },
};
Object.defineProperty(window, 'grid', { get: app.engine, configurable: true });
Object.assign(window, { store, demo });
