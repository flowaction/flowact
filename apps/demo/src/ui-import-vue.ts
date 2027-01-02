/** A file brought in with its errors shown first, Vue. */
import { Button } from '@flowact/ui-vue';
import { Grid } from '@flowact/vue';
import { createApp, h } from 'vue';
// @ts-expect-error tsc does not read .vue files.
import FileImport from './outside/FileImport.vue';
import { mountPage } from './ui-basics-setup.ts';
import { columns, flow, store, trySample } from './ui-import-setup.ts';

const app = createApp(() =>
  h('main', { class: 'ui-import' }, [
    h(FileImport, { flow }),
    h('div', h(Button, { size: 'sm', onPress: trySample }, () => 'Try it with a file of five orders')),
    h('div', { class: 'orders' }, h(Grid as never, { source: store, columns, label: 'Orders' })),
  ]));
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
