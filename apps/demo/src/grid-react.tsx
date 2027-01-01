/**
 * Grid demo, React: the grid page's scenario with Region cells as React components and a React
 * editor on Name, both reading a context provided above the grid.
 */
import { createStore, type Scalar } from '@flowact/data';
import type { ColumnState, Grid as GridEngine, GridMessages, GridOptions, GridSelection } from '@flowact/grid';
import { Grid, type GridColumn, type GridEditorProps } from '@flowact/react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { searchBox } from './grid-search-box.ts';
import { bandLevels, columns, componentLog as log, gridEvents, highRowClass, logEvent, logMenu, logOpen, makeItems, nameQuery, ownsNewline, requireName, searchOf, withBands, type Item, type WrapperGridDemo } from './grid-scenario.ts';
import { customMessages, GRID } from './messages.ts';

const Parent = createContext('missing');

function RegionCell({ value }: { value: Scalar }) {
  useEffect(() => {
    log.mounted++;
    return () => void log.unmounted++;
  }, []);
  return <span data-parent={useContext(Parent)}>{String(value)}</span>;
}

/** A multiline editor: Shift+Enter is a newline, Enter commits. */
function NameEditor({ value, onChange, aria }: GridEditorProps<Item>) {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  useEffect(() => {
    log.editors++;
    return () => void log.editors--;
  }, []);
  return (
    <textarea
      {...aria}
      rows={1}
      data-editor="react"
      data-parent={useContext(Parent)}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(e.target.value);
      }}
      onFocus={(e) => e.currentTarget.setSelectionRange(draft.length, draft.length)}
    />
  );
}

const wrapperColumns: readonly GridColumn<Item>[] = withBands(columns, bandLevels(new URLSearchParams(location.search))).map((c) =>
  c.id === 'region' ? { ...c, cell: (v) => <RegionCell value={v} /> } : c.id === 'name' ? { ...c, editor: 'name', validate: requireName } : c,
);
const editors = { name: { component: NameEditor, ownsKey: ownsNewline } };

performance.mark('fs:render-start');
const params = new URLSearchParams(location.search);
const store = createStore<Item>({ getId: (r) => r.id, records: makeItems(Number(params.get('rows') ?? 10_000)) });
const selectAll = params.get('select') === 'all';

function App() {
  const [count, setCount] = useState(wrapperColumns.length);
  const [text, setText] = useState<string | null>(null);
  const [found, setFound] = useState<string | null>(null);
  const [state, setState] = useState<ColumnState | null>(null);
  const [selection, setSelection] = useState<GridSelection | null>(null);
  const [messages, setMessages] = useState<Partial<GridMessages> | undefined>(customMessages ? GRID : undefined);
  const [rowClass, setRowClass] = useState<GridOptions<Item>['rowClass']>();
  const [rowHeights, setRowHeights] = useState<GridOptions<Item>['rowHeights']>();
  const cols = useMemo(() => wrapperColumns.slice(0, count), [count]);
  const query = useMemo(() => nameQuery(text), [text]);
  const search = useMemo(() => searchOf(found), [found]);
  const demo: WrapperGridDemo = {
    columns: (n) => flushSync(() => setCount(n)),
    rowClass: () => flushSync(() => setRowClass(() => highRowClass)),
    rowHeights: (h) => flushSync(() => setRowHeights(() => h)),
    filter: (t) => flushSync(() => setText(t)),
    search: (t) => flushSync(() => setFound(t)),
    columnState: (s) => flushSync(() => setState(s)),
    selection: (s) => flushSync(() => setSelection(s)),
    messages: (m) => flushSync(() => setMessages(m)),
    unmount: () => root.unmount(),
  };
  Object.assign(window, { demo });
  return (
    <Parent.Provider value="parent">
      <Grid<Item>
        source={store}
        columns={cols}
        query={query}
        label="Items"
        treeColumn="name"
        headerFilters
        editors={editors}
        {...(messages && { messages })}
        {...(rowClass && { rowClass })}
        {...(rowHeights && { rowHeights })}
        {...(search && { search })}
        {...(state && { columnState: state })}
        {...(selection && { selection })}
        rowSelection={selectAll}
        {...(selectAll && { checkboxSelection: true, cellSelection: true })}
        onFocusChange={logEvent('focus')}
        onColumnStateChange={logEvent('columnState')}
        onSelectionChange={logEvent('selection')}
        onOpen={logOpen}
        onMenu={logMenu}
        onPaste={logEvent('paste')}
        onRowsChange={logEvent('rows')}
        onQueryChange={logEvent('query')}
        ref={(g: GridEngine<Item> | null) => void (g && Object.assign(window, { grid: g }))}
      />
    </Parent.Provider>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
flushSync(() => root.render(<App />));
// Cells commit in the portal flush the grid's first render queued, before this microtask.
queueMicrotask(() => performance.mark('fs:first-render'));
Object.assign(window, { store, log, gridEvents });
// The demo object is made inside App, so the box reaches it through the window the page already sets.
const live = window as unknown as { demo: WrapperGridDemo; grid?: GridEngine<Item> };
searchBox((t) => live.demo.search(t), () => live.grid);
