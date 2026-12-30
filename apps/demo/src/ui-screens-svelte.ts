/** Whole screens made of the basic UI kit and the schedule components, Svelte: mounts ui-screens-svelte.svelte. */
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { mount } from 'svelte';
import { queried } from './theme-query.ts';
import App from './ui-screens-svelte.svelte';

// The project colors are the preset's chart colors.
if (!queried) applyPreset(document.documentElement, PRESETS[0]!, { mode: 'system' });

mount(App, { target: document.getElementById('root')! });
