/** Time value editor, Svelte: the time value editor pages' values (time-editor-setup.ts) bound to the Svelte editors with `bind:value`. Save writes the bound values. */
import { flushSync, mount, unmount } from 'svelte';
import App from './time-editor-svelte.svelte';
import { mountPage, retune, type TimeEditorDemo } from './time-editor-setup.ts';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
// Effects, the editors' attachments among them, run in the first flush.
flushSync();
mountPage(app.bound);
performance.mark('fs:first-render');

const demo: TimeEditorDemo = {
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
