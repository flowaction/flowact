/** Chart demo, React: the vanilla page's data and options through the React wrapper, with `data` and `zone` as props. */
import type { Chart as ChartEngine, ChartRange, ChartData } from '@flowact/chart';
import { Chart } from '@flowact/react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { addPeriod, data as initial, onData, onPeriods, options, ready, record, store, type ChartDemo, type Row } from './chart-setup.ts';

await ready;

let show = (_: ChartData<Row>): void => {};
let setZone = (_: string): void => {};
let showPeriods = (_: readonly ChartRange[]): void => {};

function App() {
  const [data, setData] = useState(initial);
  const [zone, setZoneState] = useState(options.zone);
  const [periods, setPeriods] = useState(options.areas);
  show = (d) => flushSync(() => setData(d));
  setZone = (z) => flushSync(() => setZoneState(z));
  showPeriods = (p) => flushSync(() => setPeriods(p));
  return <Chart<Row> {...options} data={data} zone={zone} areas={periods} rangeButtons={periods} ref={(c: ChartEngine<Row> | null) => void (c && Object.assign(window, { chart: c }))} />;
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

onData((d) => show(d));
onPeriods((p) => showPeriods(p));
const demo: ChartDemo = { record, setZone: (z) => setZone(z), addPeriod, unmount: () => root.unmount() };
Object.assign(window, { store, demo });
