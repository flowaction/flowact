/** UI kit chat, Svelte: mounts ui-chat-svelte.svelte and hands the page to the tests. */
import { flushSync, mount, unmount } from 'svelte';
import { mountPage } from './ui-basics-setup.ts';
import Page from './ui-chat-svelte.svelte';

const app = mount(Page, { target: document.getElementById('root') as HTMLElement });
flushSync();
mountPage({ unmount: () => void unmount(app) });
