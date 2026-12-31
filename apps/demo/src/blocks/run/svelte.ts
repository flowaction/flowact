import { Toaster } from '@flowact/ui-svelte';
import { type Component, mount } from 'svelte';
import { block, root } from './page.ts';

const { default: Block } = await block<{ default: Component }>(import.meta.glob('../svelte/*.svelte'));
mount(Block, { target: root });
mount(Toaster, { target: root });
