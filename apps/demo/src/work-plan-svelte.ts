/** Work plan, Svelte: the vanilla page's three options through the Svelte wrappers. */
import { flushSync, mount } from 'svelte';
import App from './work-plan-svelte.svelte';

performance.mark('fs:render-start');
const app = mount(App, { target: document.getElementById('root') as HTMLElement });
flushSync();
performance.mark('fs:first-render');
for (const [name, get] of Object.entries(app.engines)) Object.defineProperty(window, name, { get: get as () => unknown, configurable: true });
