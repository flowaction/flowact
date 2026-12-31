// The row features of the Grid, for the grid-row-*.test.mjs files: `?case=<name>` picks the records and options of
// cases.js, and `?wrapper=<framework>` (react, vue, angular, svelte) mounts it through that wrapper. `window.set(options)`
// passes changed options, through the engine's setters without a wrapper. `?rows=<n>` is how many records a case makes.
import { createGrid } from '@flowact/grid';
import { cases } from './cases.js';

const params = new URLSearchParams(location.search);
const { store, options, ...extra } = cases[params.get('case')](params);
const root = document.getElementById('root');
let set;
let engine;

if (params.get('wrapper') === 'react') {
  const [{ createElement, useState }, { flushSync }, { createRoot }, { Grid }] = await Promise.all([import('react'), import('react-dom'), import('react-dom/client'), import('@flowact/react')]);
  let ref = null;
  function Page() {
    const [given, give] = useState(options);
    set = (next) => flushSync(() => give((g) => ({ ...g, ...next })));
    return createElement(Grid, { ...given, ref: (g) => void (ref = g) });
  }
  flushSync(() => createRoot(root).render(createElement(Page)));
  engine = () => ref;
} else if (params.get('wrapper') === 'vue') {
  const [{ createApp, h, nextTick, shallowRef }, { Grid }] = await Promise.all([import('vue'), import('@flowact/vue')]);
  const given = shallowRef(options);
  const grid = shallowRef(null);
  createApp({ setup: () => () => h(Grid, { ...given.value, ref: grid }) }).mount(root);
  set = (next) => {
    given.value = { ...given.value, ...next };
    return nextTick();
  };
  engine = () => grid.value?.engine;
} else if (params.get('wrapper') === 'angular') {
  const [{ mountAngular }, { Grid }] = await Promise.all([import('../angular-mount.js'), import('@flowact/angular')]);
  // An input `set` changes later has to be bound from the start.
  const app = await mountAngular(Grid, root, { pinnedRows: undefined, ...options });
  set = (next) => app.set(next);
  engine = () => app.instance.engine;
} else if (params.get('wrapper') === 'svelte') {
  const [{ flushSync, mount }, { default: Page }] = await Promise.all([import('svelte'), import('./grid.svelte')]);
  const app = mount(Page, { target: root, props: { options } });
  flushSync();
  set = (next) => {
    app.set(next);
    flushSync();
  };
  engine = () => app.engine();
} else {
  const grid = createGrid(root, options);
  set = (next) => {
    for (const [k, v] of Object.entries(next)) grid[`set${k[0].toUpperCase()}${k.slice(1)}`](v);
  };
  engine = () => grid;
}

Object.defineProperty(window, 'grid', { get: engine });
Object.assign(window, { store, set, ...extra });
