/** Timeline view demo, React: the vanilla page's tasks and options through the React wrapper, with `preset`, `date`, and `calendar` as props. */
import { TimelineView } from '@flowact/react';
import type { ItemContentContext, TimelineView as TimelineEngine, TimelineViewTooltipContext } from '@flowact/timeline-view';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Period, Task } from './timeline-view-scenario.ts';
import { ALL_DAY, allDayAgain, changes, freshLength, itemText, opens, options, periods, persons, selections, server, store, titleHas, tooltipText, type TimelineViewDemo } from './timeline-view-setup.ts';

// `?itemContent` and `?tooltip` draw through the wrapper's own props, not the core options, so the portals are what run.
const { itemContent: coreItem, tooltip: coreTip, filter: _first, ...rest } = options;
function ItemText({ ctx }: { ctx: ItemContentContext<Task> }) {
  return <span>{itemText(ctx)}</span>;
}
const renderItem = (ctx: ItemContentContext<Task>) => <ItemText ctx={ctx} />;
function TipText({ ctx }: { ctx: TimelineViewTooltipContext<Task> }) {
  return <span>{tooltipText(ctx)}</span>;
}
const renderTooltip = (ctx: TimelineViewTooltipContext<Task>) => <TipText ctx={ctx} />;

let show: TimelineViewDemo['show'] = () => {};
let allDay: TimelineViewDemo['allDay'] = () => {};
let setFilter: TimelineViewDemo['filter'] = () => {};
let pick: TimelineViewDemo['selection'] = () => {};
let relabel = (): void => {};
let setToolbar: NonNullable<TimelineViewDemo['toolbar']> = () => {};
let renew = (): void => {};

function App() {
  const [preset, setPreset] = useState(options.preset);
  const [date, setDate] = useState(options.date);
  const [calendar, setCalendar] = useState(options.calendar);
  const [label, setLabel] = useState<string | undefined>(undefined);
  const [toolbar, showToolbar] = useState(options.toolbar);
  const [filter, showOnly] = useState(() => options.filter);
  const [selection, setSelection] = useState(options.selection);
  const [tick, setTick] = useState(0);
  renew = () => flushSync(() => setTick((t) => t + 1));
  const length = freshLength(tick);
  setFilter = (text) => flushSync(() => showOnly(() => titleHas(text)));
  pick = (ids) => flushSync(() => setSelection(ids));
  setToolbar = (on) => flushSync(() => showToolbar(on));
  show = (p, d) =>
    flushSync(() => {
      setPreset(p);
      setDate(d);
    });
  allDay = (same) => flushSync(() => setCalendar(same ? allDayAgain() : ALL_DAY));
  relabel = () => flushSync(() => setLabel('Renamed'));
  return (
    <TimelineView<Task, unknown, Period>
      {...rest}
      {...(coreItem && { renderItem })}
      {...(coreTip && { renderTooltip })}
      preset={preset}
      date={date}
      {...(calendar && { calendar })}
      {...(label !== undefined && { label })}
      {...(toolbar !== undefined && { toolbar })}
      {...(filter && { filter })}
      {...(selection && { selection })}
      {...(length && { defaultDuration: length })}
      onPresetChange={(p) => {
        options.onPresetChange?.(p);
        setPreset(p);
      }}
      onDateChange={(d) => {
        options.onDateChange?.(d);
        setDate(d);
      }}
      ref={(t: TimelineEngine | null) => void (t && Object.assign(window, { timeline: t }))}
    />
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
performance.mark('fs:first-render');

const demo: TimelineViewDemo = { show: (p, d) => show(p, d), allDay: (same) => allDay(same), filter: (text) => setFilter(text), selection: (ids) => pick(ids), label: () => relabel(), toolbar: (on) => setToolbar(on), bump: () => renew(), unmount: () => root.unmount() };
Object.assign(window, { store, persons, periods, changes, selections, opens, server, demo });
