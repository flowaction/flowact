// Server side of the Angular consumer for tools/check-pack.mjs, in plain Node without a DOM: imports every installed
// @flowact package, then renders a Grid on the server platform (PLATFORM_ID 'server'). @angular/platform-server is
// not among this repo's packages, so a renderer that builds a plain object tree and an empty document stand in for its
// DOM; a wrapper that reached for a DOM API would throw on them. The JIT compiler reads the packages' partial
// declarations. Prints the imported package names as JSON.
import '@angular/compiler';
import { readFileSync } from 'node:fs';
import { Component, DOCUMENT, ErrorHandler, PLATFORM_ID, RendererFactory2, createPlatformFactory, platformCore, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

// The Angular CLI defines this in server bundles.
globalThis.ngServerMode = true;

const imported = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).filter((n) => n.startsWith('@flowact/'));
for (const name of imported) await import(name);

const { createStore } = await import('@flowact/data');
const { Grid, GridCell } = await import('@flowact/angular');

const node = (props) => ({ parent: null, children: [], attrs: {}, ...props });
const at = (n) => n.parent.children.indexOf(n);
const renderer = {
  data: {},
  destroy() {},
  createElement: (name) => node({ name }),
  createComment: () => node({ text: '' }),
  createText: (text) => node({ text }),
  appendChild(parent, child) {
    child.parent = parent;
    parent.children.push(child);
  },
  insertBefore(parent, child, ref) {
    child.parent = parent;
    parent.children.splice(ref ? at(ref) : parent.children.length, 0, child);
  },
  removeChild(_parent, child) {
    child.parent?.children.splice(at(child), 1);
    child.parent = null;
  },
  selectRootElement: () => root,
  parentNode: (n) => n.parent,
  nextSibling: (n) => n.parent?.children[at(n) + 1] ?? null,
  setAttribute: (n, k, v) => void (n.attrs[k] = v),
  removeAttribute: (n, k) => void delete n.attrs[k],
  addClass() {},
  removeClass() {},
  setStyle() {},
  removeStyle() {},
  setProperty() {},
  setValue: (n, v) => void (n.text = v),
  listen: () => () => {},
};
const html = (n) => n.text ?? `<${n.name}>${n.children.map(html).join('')}</${n.name}>`;

class App {
  store = createStore({ getId: (r) => r.id, records: [{ id: 1, name: 'item 1' }] });
  columns = [{ id: 'name', header: 'Name', value: (r) => r.name }];
}
Component({
  selector: 'app-root',
  imports: [Grid, GridCell],
  template: '<fs-grid [source]="store" [columns]="columns" label="Items"><ng-template fsGridCell="name" let-value>{{ value }}</ng-template></fs-grid>',
})(App);
const root = node({ name: 'app-root' });
const platformRef = createPlatformFactory(platformCore, 'server', [
  { provide: PLATFORM_ID, useValue: 'server' },
  { provide: DOCUMENT, useValue: {} },
])();
const errors = [];
const app = await bootstrapApplication(
  App,
  {
    providers: [
      provideZonelessChangeDetection(),
      { provide: RendererFactory2, useValue: { createRenderer: () => renderer } },
      { provide: ErrorHandler, useValue: { handleError: (e) => errors.push(e) } },
    ],
  },
  { platformRef },
);
await app.whenStable();
if (errors.length) throw errors[0];
if (html(root) !== '<app-root><fs-grid></fs-grid></app-root>') throw new Error(`the server render is not an empty Grid host: ${html(root)}`);
app.destroy();
console.log(JSON.stringify(imported));
