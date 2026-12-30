/** Work calendar editor, Svelte: the work calendar editor pages' value (work-calendar-setup.ts) bound to the Svelte editor with `bind:value`. Save writes the bound value. */
import { flushSync, mount, unmount } from 'svelte';
import App from './work-calendar-svelte.svelte';
import { mountPage, retune, type WorkCalendarDemo } from './work-calendar-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the editor's attachment among them, run in the first flush.
flushSync();
mountPage(app.bound);
performance.mark('fs:first-render');

const demo: WorkCalendarDemo = {
  set: (next) => {
    app.set(next);
    flushSync();
  },
  retune: (change) => {
    app.tune(retune(change));
    flushSync();
  },
  unmount: () => void unmount(app),
};
Object.assign(window, { demo });
