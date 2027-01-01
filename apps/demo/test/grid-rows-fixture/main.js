// The row features of the Grid, for the grid-row-*.test.mjs files: `?case=<name>` picks the records and options of
// cases.js, and `?wrapper=<framework>` (react, vue, angular, svelte) mounts it through that wrapper. `window.set(options)`
// passes changed options, through the engine's setters without a wrapper. `?lean` makes a plain grid, `?numbers` adds the row numbers, `?flash` marks what changes, and `?rtl` turns the page right to left. `?rows=<n>` is how many records a case makes, and `?mode=dark` (or `light`) puts the page under the default preset.
import { connect, createStore } from '@flowact/data';
import { createGrid, createPivotPanel, createPlainGrid, gridSheet } from '@flowact/grid';
import { cases } from './cases.js';

const params = new URLSearchParams(location.search);
const { store, options, detail, ...extra } = cases[params.get('case')](params);
if (params.has('numbers')) options.rowNumbers = true;
if (params.has('flash')) options.flashChanges = true;
const root = document.getElementById('root');
if (params.has('rtl')) document.documentElement.dir = 'rtl';
if (params.has('mode')) {
  const [{ applyPreset }, { defaultPreset }] = await Promise.all([import('@flowact/theme'), import('@flowact/theme/presets/default')]);
  applyPreset(document.documentElement, defaultPreset, { mode: params.get('mode') });
}
let set;
let engine;

if (params.get('wrapper') === 'react') {
  const [{ createElement, useState }, { flushSync }, { createRoot }, { Grid }] = await Promise.all([import('react'), import('react-dom'), import('react-dom/client'), import('@flowact/react')]);
  let ref = null;
  function Page() {
    const [given, give] = useState(options);
    set = (next) => flushSync(() => give((g) => ({ ...g, ...next })));
    const rowDetail = (r) => createElement('div', { className: 'detail' }, createElement('h3', null, r.name), createElement('input', { 'aria-label': 'Note' }), createElement('div', { className: 'tall' }, createElement('div')));
    return createElement(Grid, { ...given, ...(detail && { rowDetail }), ref: (g) => void (ref = g) });
  }
  flushSync(() => createRoot(root).render(createElement(Page)));
  engine = () => ref;
} else if (params.get('wrapper') === 'vue') {
  const [{ createApp, h, nextTick, shallowRef }, { Grid }] = await Promise.all([import('vue'), import('@flowact/vue')]);
  const given = shallowRef(options);
  const grid = shallowRef(null);
  createApp({ setup: () => () => h(Grid, { ...given.value, ref: grid }, detail && { rowDetail: ({ record }) => h('div', { class: 'detail' }, [h('h3', record.name), h('input', { 'aria-label': 'Note' }), h('div', { class: 'tall' }, h('div'))]) }) }).mount(root);
  set = (next) => {
    given.value = { ...given.value, ...next };
    return nextTick();
  };
  engine = () => grid.value?.engine;
} else if (params.get('wrapper') === 'angular') {
  const [{ mountAngular }, { Grid, GridDetail }, { Component, ViewChild }] = await Promise.all([import('../angular-mount.js'), import('@flowact/angular'), import('@angular/core')]);
  /** The template a detail needs, compiled here: a page in JavaScript has no decorators. */
  class DetailPage {
    static propDecorators = { grid: [{ type: ViewChild, args: [Grid] }] };
  }
  Component({
    selector: 'detail-page',
    inputs: ['given', 'openDetails'],
    imports: [Grid, GridDetail],
    template: `<fs-grid [source]="given.source" [columns]="given.columns" [label]="given.label" [openDetails]="openDetails" (openDetailsChange)="given.onOpenDetailsChange($event)">
      <ng-template fsGridDetail let-record><div class="detail"><h3>{{ record.name }}</h3><input aria-label="Note" /><div class="tall"><div></div></div></div></ng-template>
    </fs-grid>`,
  })(DetailPage);
  const inputs = Object.fromEntries(Object.entries(options).filter(([k]) => !/^on[A-Z]/.test(k)));
  // An input `set` changes later has to be bound from the start.
  const app = await mountAngular(detail ? DetailPage : Grid, root, detail ? { given: options, openDetails: undefined } : { pinnedRows: undefined, page: undefined, ...inputs });
  if (!detail) for (const [k, on] of Object.entries(options)) if (/^on[A-Z]/.test(k)) app.instance[k[2].toLowerCase() + k.slice(3)].subscribe(on);
  set = (next) => app.set(next);
  engine = () => (detail ? app.instance.grid : app.instance)?.engine;
} else if (params.get('wrapper') === 'svelte') {
  const [{ flushSync, mount }, { default: Page }] = await Promise.all([import('svelte'), import('./grid.svelte')]);
  const app = mount(Page, { target: root, props: { options, detail } });
  flushSync();
  set = (next) => {
    app.set(next);
    flushSync();
  };
  engine = () => app.engine();
} else {
  const rowDetail = (el, { record }) => {
    const box = Object.assign(document.createElement('div'), { className: 'detail', innerHTML: '<h3></h3><input aria-label="Note"><div class="tall"><div></div></div>' });
    const show = (r) => void (box.firstChild.textContent = r.name);
    show(record);
    el.append(box);
    return { update: (next) => show(next.record), unmount: () => void (window.unmounted = (window.unmounted ?? 0) + 1) };
  };
  const make = () => (params.has('lean') ? createPlainGrid : createGrid)(root, { ...options, ...(detail && { rowDetail }) });
  let grid = make();
  set = (next) => {
    // A pivot has no setter: as a wrapper does, a new one makes a new grid.
    if (next.pivot) {
      Object.assign(options, next, { columnState: grid.getColumnState() });
      grid.destroy();
      grid = make();
      return;
    }
    for (const [k, v] of Object.entries(next)) grid[`set${k[0].toUpperCase()}${k.slice(1)}`](v);
  };
  engine = () => grid;
}

if (extra.panel) {
  const at = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'panel' }));
  const given = { ...extra.panel, onPivotChange: (p) => ((window.pivot = p), set({ pivot: p })) };
  const wrapper = params.get('wrapper') ?? 'vanilla';
  if (wrapper === 'react') {
    const [{ createElement }, { createRoot }, { PivotPanel }] = await Promise.all([import('react'), import('react-dom/client'), import('@flowact/react')]);
    createRoot(at).render(createElement(PivotPanel, given));
  } else if (wrapper === 'vue') {
    const [{ createApp, h }, { PivotPanel }] = await Promise.all([import('vue'), import('@flowact/vue')]);
    createApp({ render: () => h(PivotPanel, given) }).mount(at);
  } else if (wrapper === 'angular') {
    const [{ mountAngular }, { PivotPanel }] = await Promise.all([import('../angular-mount.js'), import('@flowact/angular')]);
    const { onPivotChange, ...inputs } = given;
    (await mountAngular(PivotPanel, at, inputs)).instance.pivotChange.subscribe(onPivotChange);
  } else if (wrapper === 'svelte') {
    const [{ mount }, { PivotPanel }] = await Promise.all([import('svelte'), import('@flowact/svelte')]);
    mount(PivotPanel, { target: at, props: given });
  } else createPivotPanel(at, given);
}

Object.defineProperty(window, 'grid', { get: engine });
Object.assign(window, { gridSheet, store, set, options, ...extra, first: engine() });
// For a test that builds its own grid on the page.
window.lib = { connect, createGrid, createStore };
