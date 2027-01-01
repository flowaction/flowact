/** Gantt demo, React: the Gantt page's scenario with Days cells as React components that read a context from above the Gantt. */
import type { Id, Scalar } from '@flowact/data';
import type { BarContentContext, Gantt as GanttEngine, GanttTooltipContext } from '@flowact/gantt';
import { Gantt, type GridColumn } from '@flowact/react';
import { createContext, useContext, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { ScheduleCalendars } from '@flowact/scheduling';
import { barText, columnStates, daysText, inlinePage, inlineZoomLevels, levelButtons, liveColor, liveLock, liveLog, livePage, log, opens, options, previews, scheduler, selections, store, tooltipText, zooms, type GanttDemo, type Row } from './gantt-setup.ts';

const Parent = createContext('missing');

function DaysCell({ value }: { value: Scalar }) {
  useEffect(() => {
    log.mounted++;
    return () => void log.unmounted++;
  }, []);
  return <span data-parent={useContext(Parent)}>{daysText(value)}</span>;
}

// `?barContent` and `?tooltip` draw through the wrapper's own props, not the core options, so the portals are what run.
const { barContent: coreBar, tooltip: coreTip, ...rest } = options;
function BarText({ ctx }: { ctx: BarContentContext<Row> }) {
  return <span data-parent={useContext(Parent)}>{barText(ctx)}</span>;
}
const renderBar = (ctx: BarContentContext<Row>) => <BarText ctx={ctx} />;
function TipText({ ctx }: { ctx: GanttTooltipContext<Row> }) {
  return <span data-parent={useContext(Parent)}>{tooltipText(ctx)}</span>;
}
const renderTooltip = (ctx: GanttTooltipContext<Row>) => <TipText ctx={ctx} />;

const columns: readonly GridColumn<Row>[] = options.columns.map((c) => (c.id === 'duration' ? { ...c, cell: (v) => <DaysCell value={v} /> } : c));
let setters: Omit<Required<GanttDemo>, 'unmount'> | undefined;

function App() {
  const [zoom, setZoom] = useState(options.zoom);
  const [columnState, setColumnState] = useState(options.columnState);
  const [selection, setSelection] = useState(options.selection);
  const [markers, setMarkers] = useState(options.markers);
  const [statusDate, setStatusDate] = useState(options.statusDate);
  const [layers, setLayers] = useState(options.layers);
  const [alternative, setAlternative] = useState(options.alternative ?? null);
  const [baselines, setBaselines] = useState(options.baselines);
  const [collapsed, setCollapsed] = useState(options.collapsed);
  const [cals, setCals] = useState<ScheduleCalendars>({ calendar: options.calendar, ...(options.calendars && { calendars: options.calendars }) });
  const [cols, setColumns] = useState(columns);
  const [timeEditorMessages, setTimeEditorMessages] = useState(options.timeEditorMessages);
  const [messages, setMessages] = useState(options.messages);
  // `?live`: `critical` and `hideNonWorking` from state, `barColor` a new inline function on every render.
  const [critical, setCritical] = useState(Boolean(options.critical));
  const [hideNonWorking, setHide] = useState(Boolean(options.hideNonWorking));
  const [color, setColor] = useState('teal');
  const [locked, setLocked] = useState<readonly string[]>([]);
  const [, setTick] = useState(0);
  setters = {
    zoom: (name) => flushSync(() => setZoom(name)),
    columnState: (s) => flushSync(() => setColumnState(s)),
    selection: (ids) => flushSync(() => setSelection(ids)),
    markers: (m) => flushSync(() => setMarkers(m)),
    statusDate: (at) => flushSync(() => setStatusDate(at)),
    layers: (l) => flushSync(() => setLayers(l)),
    alternative: (a) => flushSync(() => setAlternative(a)),
    baselines: (b) => flushSync(() => setBaselines(b)),
    collapsed: (rows) => flushSync(() => setCollapsed(rows)),
    calendars: (c) => flushSync(() => setCals(c)),
    columns: (n) => flushSync(() => setColumns(columns.slice(0, n))),
    timeEditorMessages: (m) => flushSync(() => setTimeEditorMessages(m)),
    messages: (m) => flushSync(() => setMessages(m)),
    critical: (on) => flushSync(() => setCritical(on)),
    hideNonWorking: (on) => flushSync(() => setHide(on)),
    barColor: (c) => flushSync(() => setColor(c)),
    readOnly: (ids) => flushSync(() => setLocked(ids)),
    bump: () => flushSync(() => setTick((t) => t + 1)),
  };
  return (
    <Parent.Provider value="parent">
      <Gantt<Row>
        {...rest}
        {...(coreBar && { renderBar })}
        {...(coreTip && { renderTooltip })}
        {...(columnState && { columnState })}
        {...(selection && { selection })}
        {...(markers && { markers })}
        {...(statusDate !== undefined && { statusDate })}
        {...(layers && { layers })}
        {...(timeEditorMessages && { timeEditorMessages })}
        {...(messages && { messages })}
        alternative={alternative}
        {...(baselines && { baselines })}
        {...(collapsed && { collapsed })}
        columns={cols}
        calendar={cals.calendar}
        {...(cals.calendars && { calendars: cals.calendars })}
        zoom={zoom}
        {...(livePage && { critical, hideNonWorking, barColor: liveColor(color), readOnly: liveLock(locked) })}
        {...(inlinePage && { zoomLevels: inlineZoomLevels() })}
        {...(livePage && rest.unloaded && { unloaded: (id: Id) => rest.unloaded!(id) })}
        ref={(g: GanttEngine | null) => void (g && Object.assign(window, { gantt: g }))}
      />
    </Parent.Provider>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
// Cells commit in the portal flush the Gantt's first render queued, before this microtask.
queueMicrotask(() => performance.mark('fs:first-render'));

const gantt = (): GanttEngine => (window as unknown as { gantt: GanttEngine }).gantt;
document.getElementById('zoom-in')!.addEventListener('click', () => gantt().zoomIn());
document.getElementById('zoom-out')!.addEventListener('click', () => gantt().zoomOut());

const demo: GanttDemo = { ...setters!, unmount: () => root.unmount() };
levelButtons(demo.alternative);
Object.assign(window, { store, scheduler, previews, log, liveLog, columnStates, zooms, selections, opens, demo });
