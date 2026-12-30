// A select, a folded navigation menu and two tags of the kit inside a shadow root, for ui-basics.test.mjs: the rules must reach it through its own root, and
// its popup must stay inside that root. `window.shadow` is the root, `window.log` the values the app heard.
import { NavigationMenu, Select, Tag } from '@flowact/ui-react';
import { createElement, Fragment, useState } from 'react';
import { createRoot } from 'react-dom/client';

const ITEMS = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'done', label: 'Done' },
];

const log = [];
const shadow = document.getElementById('host').attachShadow({ mode: 'open' });
const mount = document.createElement('div');
const outside = document.createElement('button');
outside.textContent = 'Outside';
document.body.append(outside);
shadow.append(mount);

function App() {
  const [value, setValue] = useState(null);
  const [tags, setTags] = useState(['one', 'two']);
  const select = createElement(Select, {
    items: ITEMS,
    value,
    placeholder: 'Choose status',
    aria: { 'aria-label': 'Shadow status' },
    onChange: (next) => {
      log.push(`shadow=${next}`);
      setValue(next);
    },
  });
  const menu = createElement(NavigationMenu, {
    label: 'Site',
    collapseBelow: 10000,
    items: [{ label: 'Product', links: [{ label: 'Features', href: '#features' }, { label: 'Elsewhere', href: '#elsewhere' }] }],
    onNavigate: (to) => to === '#elsewhere' && outside.focus(),
  });
  const list = createElement('div', null, ...tags.map((tag) => createElement(Tag, { key: tag, label: tag, removable: true, onRemove: () => setTags((all) => all.filter((one) => one !== tag)) })));
  return createElement(Fragment, null, select, menu, list);
}

createRoot(mount).render(createElement(App));
Object.assign(window, { shadow, log });
performance.mark('fs:first-render');
