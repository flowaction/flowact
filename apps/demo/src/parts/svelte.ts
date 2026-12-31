import { type Component, mount } from 'svelte';
import { example, root } from './page.ts';

const { default: Example } = await example<{ default: Component }>(import.meta.glob('../../.parts/svelte/*.svelte'));
mount(Example, { target: root });
