import { type Component, createApp } from 'vue';
import { example, root } from './page.ts';

const { default: Example } = await example<{ default: Component }>(import.meta.glob('../../.parts/vue/*.vue'));
createApp(Example).mount(root);
