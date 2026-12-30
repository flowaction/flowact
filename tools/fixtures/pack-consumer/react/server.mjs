// Server side of the React consumer for tools/check-pack.mjs, in plain Node without a DOM: imports every installed
// @flowact package, then renders a Grid to a string. Prints the imported package names as JSON.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

const imported = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).filter((n) => n.startsWith('@flowact/'));
for (const name of imported) await import(name);

const { createStore } = await import('@flowact/data');
const { Grid } = await import('@flowact/react');
const store = createStore({ getId: (r) => r.id, records: [{ id: 1, name: 'item 1' }] });
const html = renderToString(createElement(Grid, { source: store, columns: [{ id: 'name', header: 'Name', value: (r) => r.name }], label: 'Items', className: 'ssr' }));
if (!html.includes('class="ssr"')) throw new Error(`no Grid host in the server render: ${html}`);
console.log(JSON.stringify(imported));
