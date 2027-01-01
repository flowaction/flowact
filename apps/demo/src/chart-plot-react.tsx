/**
 * Plot, React: the plot pages' options through the React wrapper, with each prop that has a setter, and `label`, in
 * state, and a tooltip component that reads a context from above the plot.
 */
import type { Plot as PlotEngine } from '@flowact/chart';
import { Plot, type PlotProps } from '@flowact/react';
import { createContext, useContext, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { brushes, highlights, next, options, overlays, plotEvents, tipLog, tooltipItems, twin, zooms, type PlotDemo, type Week } from './chart-plot-setup.ts';

type Props = PlotProps<Week>;
/** An undefined value takes the prop out, as leaving it out would. */
let set = (_: { readonly [K in keyof Props]?: Props[K] | undefined }): void => {};
const Parent = createContext('missing');

function Tip({ label }: { label: string }) {
  useEffect(() => {
    tipLog.mounted++;
    return () => void tipLog.unmounted++;
  }, []);
  return <span data-parent={useContext(Parent)}>{label}</span>;
}

function App() {
  const [props, setProps] = useState<Props>(options);
  set = (change) => flushSync(() => setProps((p) => ({ ...p, ...change }) as Props));
  return (
    <Parent.Provider value="parent">
      <Plot<Week> {...props} renderTooltip={(ctx) => <Tip label={ctx.label} />} ref={(p: PlotEngine<Week> | null) => void (p && Object.assign(window, { plot: p }))} />
    </Parent.Provider>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: PlotDemo = {
  dataset: () => set({ dataset: next.dataset }),
  series: () => set({ series: next.series }),
  x: () => set({ x: next.x }),
  y: () => set({ y: next.y }),
  rotation: () => set({ rotation: next.rotation }),
  radius: () => set({ radius: next.radius }),
  tooltipItem: () => set({ tooltipItem: next.tooltipItem }),
  cursor: () => set({ cursor: next.cursor }),
  drilled: () => set({ drilled: next.drilled }),
  loading: () => set({ loading: true }),
  hidden: () => set({ hidden: next.hidden }),
  zoomed: () => set({ zoomed: next.zoomed }),
  highlighted: () => set({ highlighted: next.highlighted }),
  references: () => set({ references: next.references }),
  animation: () => set({ animation: undefined }),
  twin: (on) => set(twin[on ? 'on' : 'off']),
  label: (label) => set({ label }),
  unmount: () => root.unmount(),
};
Object.assign(window, { demo, overlays, tooltipItems, tipLog, highlights, zooms, brushes, plotEvents });
