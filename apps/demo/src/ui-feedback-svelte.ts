/** UI kit feedback and dates, Svelte: mounts ui-feedback-svelte.svelte and hands the page to the tests. */
import { flushSync, mount, unmount } from 'svelte';
import Page from './ui-feedback-svelte.svelte';
import { mountPage } from './ui-basics-setup.ts';

const app = mount(Page, { target: document.getElementById('root') as HTMLElement });
// Effects, the kit's attachments among them, run in the first flush.
flushSync();
mountPage({ unmount: () => void unmount(app) });
