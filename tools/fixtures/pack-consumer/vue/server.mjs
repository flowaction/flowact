// Server side of the Vue consumer for tools/check-pack.mjs, in plain Node without a DOM: imports every installed
// @flowact package, then renders a Grid with Vue's server renderer. Prints the imported package names as JSON.
import { readFileSync } from 'node:fs';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';

const imported = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).filter((n) => n.startsWith('@flowact/'));
for (const name of imported) await import(name);

const { createStore } = await import('@flowact/data');
const { Grid } = await import('@flowact/vue');
const store = createStore({ getId: (r) => r.id, records: [{ id: 1, name: 'item 1' }] });
const app = createSSRApp({ render: () => h(Grid, { source: store, columns: [{ id: 'name', header: 'Name', value: (r) => r.name }], label: 'Items', class: 'ssr' }) });
const html = await renderToString(app);
if (!html.includes('class="ssr"')) throw new Error(`no Grid host in the server render: ${html}`);
console.log(JSON.stringify(imported));
