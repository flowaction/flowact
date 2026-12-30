// One copy of the kit, bundled on its own. vite.config.js builds this file twice, into two bundles that share no
// module, so the page runs two independent copies. `which` names the copy; both push to the one `window.log`.
import { Select } from '@flowact/ui-react';
import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';

const ITEMS = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'review', label: 'In review' },
  { value: 'done', label: 'Done' },
];

export function start(which) {
  const log = (window.log ??= []);
  function App() {
    const [value, setValue] = useState(null);
    return createElement(Select, {
      items: ITEMS,
      value,
      placeholder: 'Choose status',
      aria: { 'aria-label': `${which} status` },
      onChange: (next) => {
        log.push(`${which}=${next}`);
        setValue(next);
      },
    });
  }
  createRoot(document.getElementById(which)).render(createElement(App));
  window[which] = true;
  if (window.first && window.second) performance.mark('fs:first-render');
}
