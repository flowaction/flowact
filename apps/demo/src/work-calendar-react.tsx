/** Work calendar editor, React: the work calendar editor pages' value (work-calendar-setup.ts) bound to the React editor's `value` and `onChange`. Save writes the bound value. */
import { WorkCalendarEditor } from '@flowact/react';
import type { CalendarSpec } from '@flowact/scheduling';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { changed, mountPage, options, retune, value, type Options, type WorkCalendarDemo } from './work-calendar-setup.ts';

let bound = value();
let setBound: (next: CalendarSpec) => void = () => {};
let setOptions: (next: Options) => void = () => {};

function App() {
  const [v, set] = useState(bound);
  bound = v;
  const [o, setO] = useState(options);
  setBound = (next) => flushSync(() => set(next));
  setOptions = (next) => flushSync(() => setO(next));
  return (
    <WorkCalendarEditor
      {...o}
      value={v}
      onChange={(x) => {
        changed();
        set(x);
      }}
    />
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
mountPage(() => bound);
performance.mark('fs:first-render');

const demo: WorkCalendarDemo = { set: (next) => setBound(next), retune: (change) => setOptions(retune(change)), unmount: () => root.unmount() };
Object.assign(window, { demo });
