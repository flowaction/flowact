/** Scheduler period mode, React: the vanilla period page's server and options through the React wrapper. */
import { Scheduler } from '@flowact/react';
import type { Scheduler as SchedulerEngine } from '@flowact/scheduler';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { options, reconnect } from './scheduler-period-setup.ts';

let swap = (): void => {};

function App() {
  const [connection, set] = useState(options.connection);
  swap = () => flushSync(() => set(reconnect()));
  return <Scheduler {...options} connection={connection} ref={(s: SchedulerEngine | null) => void (s && Object.assign(window, { scheduler: s }))} />;
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

Object.assign(window, { demo: { reconnect: () => swap() } });
