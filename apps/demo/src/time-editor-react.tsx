/** Time value editor, React: the time value editor pages' values (time-editor-setup.ts) bound to the React editors' `value` and `onChange`. Save writes the bound values. */
import { DurationEditor, RecurrenceEditor, TimeEditor, TimeRangeEditor } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { changed, DURATION_KEYS, mountPage, options, RANGE_KEYS, retune, TIME_KEYS, values, type Options, type TimeEditorDemo, type Values } from './time-editor-setup.ts';

let bound = values();
let setBound: (next: Values) => void = () => {};
let setOptions: (next: Options) => void = () => {};

function App() {
  const [v, set] = useState(bound);
  bound = v;
  const [o, setO] = useState(options);
  setBound = (next) => flushSync(() => set(next));
  setOptions = (next) => flushSync(() => setO(next));
  const update = (patch: (v: Values) => Values) => {
    changed();
    set(patch);
  };
  return (
    <>
      {TIME_KEYS.map((k) => (
        <p key={k}>
          <span>{o.times[k].label}</span>{' '}
          <TimeEditor {...o.times[k]} value={v.times[k]} onChange={(x) => update((w) => ({ ...w, times: { ...w.times, [k]: x } }))} />
        </p>
      ))}
      {RANGE_KEYS.map((k) => (
        <p key={k}>
          <span>{o.ranges[k].label}</span>{' '}
          <TimeRangeEditor {...o.ranges[k]} value={v.ranges[k]} onChange={(x) => update((w) => ({ ...w, ranges: { ...w.ranges, [k]: x } }))} />
        </p>
      ))}
      {DURATION_KEYS.map((k) => (
        <p key={k}>
          <span>{o.durations[k].label}</span>{' '}
          <DurationEditor {...o.durations[k]} value={v.durations[k]} onChange={(x) => update((w) => ({ ...w, durations: { ...w.durations, [k]: x } }))} />
        </p>
      ))}
      <RecurrenceEditor {...o.repeat} value={v.repeat} onChange={(x) => update((w) => ({ ...w, repeat: x }))} />
    </>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
mountPage(() => bound);
performance.mark('fs:first-render');

const demo: TimeEditorDemo = { set: (next) => setBound(next), retune: (change) => setOptions(retune(change)), unmount: () => root.unmount() };
Object.assign(window, { demo });
