/** Overlays of the basic UI kit, Svelte: mounts ui-overlays-svelte.svelte and hands the page to the tests. */
import { flushSync, mount, unmount } from 'svelte';
import Page from './ui-overlays-svelte.svelte';
import { mountPage } from './ui-overlays-setup.ts';

const app = mount(Page, { target: document.getElementById('root') as HTMLElement });
// Effects, the kit's attachments among them, run in the first flush.
flushSync();
mountPage({ unmount: () => void unmount(app) });
