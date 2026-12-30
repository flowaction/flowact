/** Whole screens made of the basic UI kit and the schedule components, Vue. `?screen=` opens one. Copy a file of `screens-vue/`. */
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { createApp } from 'vue';
// @ts-expect-error tsc does not read .vue files, and vue-tsc is not installed.
import Shell from './screens-vue/shell.vue';
import { queried } from './theme-query.ts';

// The project colors are the preset's chart colors.
if (!queried) applyPreset(document.documentElement, PRESETS[0]!, { mode: 'system' });

createApp(Shell).mount('#root');
