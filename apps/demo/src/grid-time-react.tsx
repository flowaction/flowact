/** Grid with time fields, React: the time column pages' options through the React wrapper, with `zone` and `timeMessages` as props. */
import type { Grid as GridEngine, GridOptions } from '@flowact/grid';
import { Grid } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { options, store, type GridTimeDemo, type Issue } from './grid-time-setup.ts';

let setZone: (next: string) => void = () => {};
let setTimeMessages: (next: GridOptions<Issue>['timeMessages']) => void = () => {};

function App() {
  const [zone, set] = useState(options.zone);
  const [timeMessages, setMessages] = useState<GridOptions<Issue>['timeMessages']>(options.timeMessages);
  setZone = (next) => flushSync(() => set(next));
  setTimeMessages = (next) => flushSync(() => setMessages(next));
  return <Grid<Issue> {...options} zone={zone} {...(timeMessages && { timeMessages })} ref={(g: GridEngine<Issue> | null) => void (g && Object.assign(window, { grid: g }))} />;
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: GridTimeDemo = { zone: (next) => setZone(next), timeMessages: (next) => setTimeMessages(next) };
Object.assign(window, { store, demo });
