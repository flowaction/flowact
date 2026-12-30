import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
const { createStore } = await import('flowact/data');
const { Grid } = await import('flowact/vue/grid');
const { Button, Dialog, Select } = await import('flowact/vue');
const store = createStore({ getId: (r) => r.id, records: [{ id: 1, name: 'item 1' }] });
const html = await renderToString(createSSRApp({
  render: () => [h(Button, { variant: 'primary' }, { default: () => 'Rename' }),
    h(Select, { items: [{ value: 'a', label: 'A' }], modelValue: 'a', aria: { 'aria-label': 'Team' } }),
    h(Dialog, { open: false, title: 'Edit' }), h(Grid, { source: store, columns: [{ id: 'name', header: 'Name', value: (r) => r.name }], label: 'Items', class: 'ssr' })],
}));
if (!html.includes('class="fs-btn"')) throw new Error(`no Button: ${html}`);
if (!html.includes('fs-select')) throw new Error(`no Select: ${html}`);
console.log(`ssr ok ${html.length} chars`);
