/**
 * Kanban demo, React: the board of `kanban-scenario.ts` with React card components that read a context from above
 * the board, and the default card editor. `?editor=custom` replaces the editor with a React one-textarea editor of
 * the title that reads the same context.
 */
import type { Id } from '@flowact/data';
import { Kanban, type KanbanEditorProps } from '@flowact/react';
import type { Kanban as KanbanEngine, KanbanCollapsed, KanbanColumn, KanbanLane, KanbanMessages } from '@flowact/kanban';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { boardOptions, callbacks, cardFields, customEditor, editorLog, events, log, meta, opens, readOnly, selections, signals, titleFilter, type KanbanDemo, type KanbanTime, type Task, type TaskSort } from './kanban-scenario.ts';

const Parent = createContext('missing');

function Card({ task }: { task: Task }) {
  useEffect(() => {
    log.created++;
    return () => void log.destroyed++;
  }, []);
  return (
    <>
      <div data-parent={useContext(Parent)}>{task.title}</div>
      <div className="meta" dir="auto">{meta(task)}</div>
    </>
  );
}

function TitleEditor({ record, onChange }: KanbanEditorProps<Task>) {
  const [title, setTitle] = useState(record.title);
  useEffect(() => () => void editorLog.destroyed++, []);
  return (
    <textarea
      name="title"
      aria-label="Title"
      data-editor="react"
      data-parent={useContext(Parent)}
      value={title}
      onChange={(e) => {
        setTitle(e.target.value);
        onChange({ title: e.target.value.trim() });
      }}
    />
  );
}

const options = boardOptions();
performance.mark('fs:render-start');
const fields = cardFields(options);
let setText: (text: string | null) => void = () => {};
let setColumns: (columns: readonly KanbanColumn[]) => void = () => {};
let setTime: (time: KanbanTime) => void = () => {};
let setLanes: (lanes: readonly KanbanLane[]) => void = () => {};
let setCardHeight: (height: number | 'auto') => void = () => {};
let setMessages: (messages: Partial<KanbanMessages>) => void = () => {};
let setSort: (keys: TaskSort) => void = () => {};
let setSelection: (ids: readonly Id[]) => void = () => {};
let setCollapsed: (next: KanbanCollapsed) => void = () => {};
const { sort: firstSort, ...base } = options;

function App() {
  const [text, set] = useState<string | null>(null);
  const [columns, setCols] = useState(options.columns);
  const [time, setTimeState] = useState<KanbanTime>({});
  const [lanes, setLanesState] = useState(options.lanes ?? []);
  const [cardHeight, setCardHeightState] = useState(options.cardHeight);
  const [messages, setMessagesState] = useState(options.messages);
  const [sort, setSortState] = useState(firstSort);
  const [selection, setSelectionState] = useState(signals.selection);
  const [collapsed, setCollapsedState] = useState<KanbanCollapsed>();
  setText = (t) => flushSync(() => set(t));
  setColumns = (c) => flushSync(() => setCols(c));
  setTime = (t) => flushSync(() => setTimeState((was) => ({ ...was, ...t })));
  setLanes = (l) => flushSync(() => setLanesState(l));
  setCardHeight = (height) => flushSync(() => setCardHeightState(height));
  setMessages = (m) => flushSync(() => setMessagesState(m));
  setSort = (k) => flushSync(() => setSortState(k));
  setSelection = (ids) => flushSync(() => setSelectionState(ids));
  setCollapsed = (next) => flushSync(() => setCollapsedState(next));
  const filter = useMemo(() => (text === null ? undefined : titleFilter(text)), [text]);
  return (
    <Parent.Provider value="parent">
      <Kanban<Task>
        {...base}
        {...time}
        {...callbacks}
        {...signals}
        {...(selection && { selection })}
        {...(collapsed && { collapsed })}
        columns={columns}
        lanes={lanes}
        cardHeight={cardHeight}
        {...(messages && { messages })}
        {...(readOnly ? {} : { fields })}
        {...(customEditor && { editor: TitleEditor })}
        {...(filter && { filter })}
        {...(sort && { sort })}
        renderCard={(task) => <Card task={task} />}
        ref={(k: KanbanEngine<Task> | null) => void (k && Object.assign(window, { kanban: k }))}
      />
    </Parent.Provider>
  );
}

const root = createRoot(document.getElementById('app') as HTMLElement);
flushSync(() => root.render(<App />));
// Cards commit in the portal flush the board's first paint queued, before this microtask.
queueMicrotask(() => performance.mark('fs:first-render'));

const demo: KanbanDemo = {
  filter: (text) => setText(text),
  columns: (c) => setColumns(c),
  lanes: (l) => setLanes(l),
  cardHeight: (height) => setCardHeight(height),
  messages: (m) => setMessages(m),
  sort: (k) => setSort(k ?? undefined),
  selection: (ids) => setSelection(ids),
  collapsed: (next) => setCollapsed(next),
  time: (t) => setTime(t),
  unmount: () => root.unmount(),
};
Object.assign(window, { store: options.store, log, editorLog, demo, events, selections, opens, columns: options.columns, lanes: options.lanes });
