// A small tree in a Grid for grid-open.test.mjs and the shared open rules of selection-open.mjs: a branch row P over
// A and B, so Ctrl/Cmd+Enter on the tree column has a branch to fold, and an Owner column whose cells the app draws
// as a button beside a Page column of links, so a gesture inside an app control has somewhere to land. The Id column's cells carry `data-row-id`,
// so a test reaches one record's row. `?open` adds an open handler and `?open=prevent` one that also stops the
// grid's own action; `?readonly` takes `set` off every column, which is what read-only is for a grid.
// `window.opens` holds every `onOpen` payload without its event.
import { createStore } from '@flowact/data';
import { createGrid } from '@flowact/grid';

const params = new URLSearchParams(location.search);
const records = [
  { id: 'P', parent: null, name: 'Parent', owner: 'Ada' },
  { id: 'A', parent: 'P', name: 'Alpha', owner: 'Bo' },
  { id: 'B', parent: 'P', name: 'Beta', owner: 'Cy' },
];
const store = createStore({ getId: (r) => r.id, records });

/** The Owner cell as the app draws it: a button of its own, which no open gesture inside may open the record from. */
const ownerButton = (el, cell) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'owner-button';
  b.textContent = String(cell.value ?? '');
  el.append(b);
  return { update: (next) => void (b.textContent = String(next.value ?? '')), unmount: () => b.remove() };
};

/** A link the app draws in a cell. It goes nowhere here, so a test may press it. */
const pageLink = (el, value) => {
  const a = document.createElement('a');
  a.href = '#page';
  a.className = 'page-link';
  a.textContent = String(value ?? '');
  a.addEventListener('click', (e) => e.preventDefault());
  el.replaceChildren(a);
};

const writable = !params.has('readonly');
const columns = [
  { id: 'rid', header: 'Id', value: (r) => r.id, width: 70, render: (el, v) => { el.textContent = String(v ?? ''); if (v != null) el.dataset.rowId = String(v); } },
  { id: 'name', header: 'Name', value: (r) => r.name, width: 180, ...(writable && { set: (r, v) => ({ ...r, name: String(v ?? '') }) }) },
  { id: 'owner', header: 'Owner', value: (r) => r.owner, width: 140, mount: ownerButton },
  { id: 'page', header: 'Page', value: (r) => r.name, width: 140, render: pageLink },
];

/** Every `onOpen` payload, with the record's name, so a test sees the record came with it. */
const opens = [];
const onOpen = (o) => {
  opens.push({ id: o.id, part: o.part, type: o.event.type, name: o.record.name });
  if (params.get('open') === 'prevent') o.event.preventDefault();
};

const grid = createGrid(document.getElementById('root'), {
  source: store,
  columns,
  query: { parent: (r) => r.parent },
  treeColumn: 'name',
  label: 'Records',
  rowSelection: true,
  ...(params.has('open') && { onOpen }),
});
Object.assign(window, { grid, store, opens });
