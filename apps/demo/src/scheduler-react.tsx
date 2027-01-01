/**
 * Scheduler demo, React: the scheduler page's scenario through the React wrapper, with `view` and `date` as props that
 * follow the user's navigation. `?content=app` renders event content as components that read a context from above, and
 * `?editor=custom` replaces the event editor with a React one-textarea editor of the title that reads the same context.
 */
import { Scheduler, type SchedulerEditorProps } from '@flowact/react';
import type { Scheduler as SchedulerEngine, SchedulerTooltipContext } from '@flowact/scheduler';
import { createContext, useContext, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { LUNCH } from './scheduler-scenario.ts';
import { APP_VALUE, appContent, contentLog, customEditor, domEditor, editorLog, factoryEditor, filterText, inlineHours, inlinePage, inlineViews, lunchAgain, navLog, opens, options, otherOptions, regrouped, resourceText, richHeader, selections, shoutedResources, titleHas, unhidden, store, tooltipText, txLog, type Row, type SchedulerDemo } from './scheduler-setup.ts';

const App = createContext('missing');

/** The `?editor=custom` event editor: one textarea of the title that reads the context from above. */
function TitleEditor({ record, onChange }: SchedulerEditorProps<Row>) {
  useEffect(() => () => void editorLog.destroyed++, []);
  return <textarea name="title" aria-label="Title" data-editor="react" data-parent={useContext(App)} defaultValue={options.title(record)} onChange={(e) => onChange({ title: e.target.value })} />;
}

function EventContent({ record }: { record: Row }) {
  useEffect(() => {
    contentLog.mounted++;
    return () => void contentLog.unmounted++;
  }, []);
  return <span data-parent={useContext(App)}>{options.title(record)}</span>;
}

// `?tooltip` draws the description box through the wrapper's own prop, not the core option, so the portal is what runs.
function TipText({ ctx }: { ctx: SchedulerTooltipContext<Row> }) {
  return <span data-parent={useContext(App)}>{tooltipText(ctx)}</span>;
}

/** `?header=1`: a resource, which reads the context from above as an event's content does. */
function ResourceHeader({ resource }: { resource: unknown }) {
  return <span data-parent={useContext(App)}>{resourceText(resource)}</span>;
}

const { editor: _editor, tooltip: coreTip, filter: _first, ...rest } = options;
let show: SchedulerDemo['show'] = () => {};
let shout = (): void => {};
let setTimeEditorMessages: NonNullable<SchedulerDemo['timeEditorMessages']> = () => {};
let setMessages: NonNullable<SchedulerDemo['messages']> = () => {};
let regroup: NonNullable<SchedulerDemo['regroup']> = () => {};
let setToolbar: NonNullable<SchedulerDemo['toolbar']> = () => {};
let showCalendar: SchedulerDemo['calendar'] = () => {};
let pick: SchedulerDemo['selection'] = () => {};
let foldRows: SchedulerDemo['collapsed'] = () => {};
let setFilter: SchedulerDemo['filter'] = () => {};
let bump = (): void => {};

function Page() {
  const [view, setView] = useState(options.view);
  const [date, setDate] = useState(options.date);
  const [resources, setResources] = useState(options.resources);
  const [timeEditorMessages, setTimeEditor] = useState(options.timeEditorMessages);
  const [messages, setTexts] = useState(options.messages);
  const [groups, setGroups] = useState(options.groups);
  const [calendar, setCalendar] = useState(options.calendar);
  const [toolbar, showToolbar] = useState(options.toolbar);
  const [selection, setSelection] = useState(options.selection);
  const [collapsed, setCollapsed] = useState(options.collapsed);
  // The text, not the function: `filter` below is written inline, so every render passes a new one, as an app's markup does.
  const [text, showOnly] = useState(filterText);
  const [, setTick] = useState(0);
  bump = () => flushSync(() => setTick((t) => t + 1));
  pick = (ids) => flushSync(() => setSelection(ids));
  foldRows = (rows) => flushSync(() => setCollapsed(rows));
  setFilter = (next) => flushSync(() => showOnly(next));
  setToolbar = (on) => flushSync(() => showToolbar(on));
  showCalendar = (same) => flushSync(() => setCalendar(same ? lunchAgain() : LUNCH));
  regroup = (unhide) => flushSync(() => setGroups(unhide ? unhidden : regrouped));
  setTimeEditorMessages = (m) => flushSync(() => setTimeEditor(m));
  setMessages = (m) => flushSync(() => setTexts(m));
  shout = () => flushSync(() => setResources(shoutedResources));
  show = (v, d) =>
    flushSync(() => {
      setView(v);
      setDate(d);
    });
  return (
    <App.Provider value={APP_VALUE}>
      <Scheduler<Row>
        {...rest}
        {...(customEditor && (factoryEditor ? { editorFactory: domEditor } : { editor: TitleEditor }))}
        view={view}
        date={date}
        {...(resources && { resources })}
        {...(timeEditorMessages && { timeEditorMessages })}
        {...(messages && { messages })}
        {...(groups && { groups })}
        {...(calendar && { calendar })}
        {...(toolbar !== undefined && { toolbar })}
        {...(selection && { selection })}
        {...(collapsed && { collapsed })}
        {...(text && { filter: titleHas(text)! })}
        {...(inlinePage && { views: inlineViews(), hours: inlineHours() })}
        onViewChange={(v) => {
          options.onViewChange?.(v);
          setView(v);
        }}
        onDateChange={(d) => {
          options.onDateChange?.(d);
          setDate(d);
        }}
        {...(appContent && { renderEvent: ({ record }) => <EventContent record={record} /> })}
        {...(richHeader && { renderResource: ({ resource }) => <ResourceHeader resource={resource} /> })}
        {...(coreTip && { renderTooltip: (ctx: SchedulerTooltipContext<Row>) => <TipText ctx={ctx} /> })}
        ref={(s: SchedulerEngine | null) => void (s && Object.assign(window, { scheduler: s }))}
      />
      {otherOptions && <Scheduler<Row> {...otherOptions} />}
    </App.Provider>
  );
}

performance.mark('fs:render-start');
const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<Page />));
// Event content commits in the portal flush the scheduler's first render queued, before this microtask.
queueMicrotask(() => performance.mark('fs:first-render'));

const demo: SchedulerDemo = { show: (v, d) => show(v, d), calendar: (same) => showCalendar(same), filter: (text) => setFilter(text), selection: (ids) => pick(ids), collapsed: (rows) => foldRows(rows), shout: () => shout(), timeEditorMessages: (m) => setTimeEditorMessages(m), messages: (m) => setMessages(m), regroup: (unhide) => regroup(unhide), toolbar: (on) => setToolbar(on), bump: () => bump(), unmount: () => root.unmount() };
Object.assign(window, { store, txLog, navLog, contentLog, editorLog, selections, opens, demo });
