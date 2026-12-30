// Plain Node, no build, no DOM: a server render through the package's subpaths, the basic UI included.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
const { createStore } = await import('flowact/data');
const { Grid } = await import('flowact/react/grid');
const { Button, Dialog, Select } = await import('flowact/react');
const store = createStore({ getId: (r) => r.id, records: [{ id: 1, name: 'item 1' }] });
const html = renderToString(createElement('div', null,
  createElement(Button, { variant: 'primary', children: 'Rename' }),
  createElement(Select, { items: [{ value: 'a', label: 'A' }], value: 'a', aria: { 'aria-label': 'Team' }, onChange: () => {} }),
  createElement(Dialog, { open: false, title: 'Edit', onOpenChange: () => {}, children: null }),
  createElement(Grid, { source: store, columns: [{ id: 'name', header: 'Name', value: (r) => r.name }], label: 'Items', className: 'ssr' }),
));
if (!html.includes('class="ssr"')) throw new Error(`no Grid host: ${html}`);
if (!html.includes('class="fs-btn"')) throw new Error(`no Button: ${html}`);
if (!html.includes('fs-select')) throw new Error(`no Select: ${html}`);
console.log(`ssr ok ${html.length} chars`);
