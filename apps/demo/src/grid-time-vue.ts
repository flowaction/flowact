/** Grid with time fields, Vue: the time column pages' options through the Vue wrapper, with `zone` and `timeEditorMessages` as props. */
import type { Grid as GridEngine, GridOptions } from '@flowact/grid';
import { Grid } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { options, store, type GridTimeDemo, type Issue } from './grid-time-setup.ts';

const zone = ref<string>(options.zone);
const timeEditorMessages = shallowRef<GridOptions<Issue>['timeEditorMessages']>(options.timeEditorMessages);
const grid = ref<InstanceType<typeof Grid> | null>(null);

performance.mark('fs:render-start');
createApp({ setup: () => () => h(Grid, { ...options, zone: zone.value, timeEditorMessages: timeEditorMessages.value, ref: grid }) }).mount('#root');
performance.mark('fs:first-render');

const demo: GridTimeDemo = { zone: (next) => void (zone.value = next), timeEditorMessages: (next) => void (timeEditorMessages.value = next) };
const engine = (): GridEngine<Issue> | null | undefined => grid.value?.engine as GridEngine<Issue> | null | undefined;
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, demo });
