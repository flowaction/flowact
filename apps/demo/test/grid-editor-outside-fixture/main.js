// Cell editors whose popups live under the body, in plain DOM, for grid-editor-outside.test.mjs. The grid must keep
// the edit open while focus is in one of them. Three editors name their popup with `aria-controls` (a list, a box
// with an input, a box holding another list), and the fourth names nothing, so only its `ownsFocus` can tell: `?owns`
// gives it that answer. A press outside the open popups closes them, as a UI kit does.
// `window.store.version` counts the transactions written.
import { createStore } from '@flowact/data';
import { createGrid } from '@flowact/grid';

const query = new URLSearchParams(location.search);
const owns = query.has('owns');
// No browser reports the focus an element loses by being removed, so a popup gives its focus up before it goes.
// `?rough` is the kit that does not.
const rough = query.has('rough');
// `?shadow` puts the grid and one more input in an open shadow root. The popups stay under the document body, where
// no `aria-controls` of the editor can name them, so only `ownsFocus` tells the grid they are its own.
const shadow = query.has('shadow');
const store = createStore({
  getId: (r) => r.id,
  records: [
    { id: 1, name: 'A', region: 'EU', nest: 'EU', plain: 'EU', note: 'n' },
    { id: 2, name: 'B', region: 'EU', nest: 'EU', plain: 'EU', note: 'n' },
  ],
});

/** Open popups, innermost last. A press outside them closes them from the top, as a UI kit does. */
const shown = [];
document.addEventListener('pointerdown', (e) => {
  while (shown.length) {
    const top = shown.at(-1);
    if (top.box.contains(e.target) || top.btn.contains(e.target)) break;
    top.close(false);
  }
});

let ids = 0;

/**
 * A button that opens a popup under the body, named with `aria-controls` unless `link` is false. `fill` draws the
 * popup and takes `close`, which removes it and may put focus back on the button.
 */
function popup(doc, label, fill, link = true) {
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  let box = null;
  const close = (back) => {
    if (!box) return;
    const at = shown.findIndex((p) => p.box === box);
    if (at >= 0) shown.splice(at, 1);
    if (!rough && box.contains(doc.activeElement)) doc.activeElement.blur();
    box.remove();
    box = null;
    btn.removeAttribute('aria-expanded');
    btn.removeAttribute('aria-controls');
    if (back) btn.focus();
  };
  const open = () => {
    if (box) return;
    box = doc.createElement('div');
    box.id = `fs-popup-${++ids}`;
    box.className = 'popup';
    box.dataset.popup = label;
    if (link) btn.setAttribute('aria-controls', box.id);
    btn.setAttribute('aria-expanded', 'true');
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close(true);
    });
    fill(box, close);
    doc.body.append(box);
    shown.push({ box, btn, close });
    box.querySelector('button, input')?.focus();
  };
  btn.addEventListener('click', open);
  btn.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    open();
  });
  return { el: btn, destroy: () => close(false) };
}

/** Option buttons in `box`; arrows move between them and a click reports the value and closes the popup. */
function options(box, close, pick) {
  box.setAttribute('role', 'listbox');
  for (const value of ['EU', 'US', 'KR']) {
    const item = box.appendChild(box.ownerDocument.createElement('button'));
    item.type = 'button';
    item.dataset.item = value;
    item.textContent = value;
    item.addEventListener('click', () => {
      pick(value);
      close(true);
    });
  }
  box.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const items = [...box.children];
    items[Math.min(items.length - 1, Math.max(0, items.indexOf(box.ownerDocument.activeElement) + step))].focus();
  });
}

/** A list the button names with `aria-controls`. */
const list = (ctx) => {
  let draft = ctx.value;
  const pick = (v) => {
    draft = v;
    ctx.changed();
  };
  return { ...popup(ctx.doc, 'region', (box, close) => options(box, close, pick)), read: () => draft };
};

/** A box with an input, named with `aria-controls`. */
const box = (ctx) => {
  let draft = ctx.value;
  const fill = (el) => {
    const input = el.appendChild(ctx.doc.createElement('input'));
    input.dataset.in = '';
    input.setAttribute('aria-label', 'Draft');
    input.value = String(ctx.value ?? '');
    input.addEventListener('input', () => {
      draft = input.value;
      ctx.changed();
    });
  };
  return { ...popup(ctx.doc, 'name', fill), read: () => draft };
};

/** A list inside a box: two popups under the body, the second named by a control in the first. */
const nested = (ctx) => {
  let draft = ctx.value;
  let inner = null;
  const pick = (v) => {
    draft = v;
    ctx.changed();
  };
  const outer = popup(ctx.doc, 'nest', (el) => {
    inner = popup(ctx.doc, 'region', (b, close) => options(b, close, pick));
    el.append(inner.el);
  });
  return {
    ...outer,
    read: () => draft,
    destroy: () => {
      inner?.destroy();
      outer.destroy();
    },
  };
};

/** A list with no ARIA name for its button: without `ownsFocus` the grid cannot tell it belongs to the editor. */
const bare = (ctx) => {
  let draft = ctx.value;
  const pick = (v) => {
    draft = v;
    ctx.changed();
  };
  return {
    ...popup(ctx.doc, 'plain', (el, close) => options(el, close, pick), false),
    read: () => draft,
    ...(owns && { ownsFocus: (el) => el.closest('[data-popup=plain]') !== null }),
  };
};

let mount = document.getElementById('root');
let gridRoot = document;
if (shadow) {
  const host = document.createElement('div');
  mount.replaceWith(host);
  gridRoot = host.attachShadow({ mode: 'open' });
  mount = document.createElement('div');
  // The page stylesheet does not reach into the shadow root, so the grid gets its height here.
  mount.style.height = '400px';
  const inner = document.createElement('input');
  inner.id = 'inner';
  inner.setAttribute('aria-label', 'Inside the shadow root');
  gridRoot.append(mount, inner);
}

// `?bands` puts a Plan header band over the first two columns, to draw a band row inside the shadow root too.
const bands = query.has('bands');
const col = (id, editor) => ({ id, header: id, value: (r) => r[id], set: (r, v) => ({ ...r, [id]: v ?? '' }), ...(editor && { editor }), ...(bands && (id === 'name' || id === 'region') && { headerBands: ['Plan'] }) });
const grid = createGrid(mount, {
  source: store,
  label: 'Items',
  columns: [col('name', 'box'), col('region', 'list'), col('nest', 'nested'), col('plain', 'bare'), col('note')],
  editors: { box, list, nested, bare },
});
Object.assign(window, { grid, store, gridRoot });
