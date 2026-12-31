import { Toaster } from '@flowact/ui-vue';
import { type Component, createApp, h } from 'vue';
import { block, root } from './page.ts';

const { default: Block } = await block<{ default: Component }>(import.meta.glob('../vue/*.vue'));
createApp({ render: () => [h(Block), h(Toaster)] }).mount(root);
