# flowact/react: data views

A thin wrapper that exposes the framework-free engines (`flowact/dom` virtual list, `flowact/grid`, `flowact/gantt`, `flowact/scheduler`, `flowact/kanban`, `flowact/time-editor`, `flowact/timeline-view`, `flowact/chart`, `flowact/graph`) as React components. The engine draws the DOM, and React content inside cells, cards, rows, and editors is drawn into engine elements through portals. A portal stays in the caller's React tree, so context provided above stays visible.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/react`.

`npx flowact mcp` gives a coding agent these pages, the props, and the examples of the installed version ([setup](https://github.com/flowaction/flowact/blob/main/README.md#with-a-coding-agent)).

| [TreeGrid](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#grid) | [Gantt](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#gantt) | [Scheduler](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#scheduler) |
| --- | --- | --- |
| ![TreeGrid, frost light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/grid-frost-light.png) | ![Gantt, midnight dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/gantt-with-resource-load-midnight-dark.png) | ![Scheduler, sunset light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/scheduler-week-sunset-light.png) |

| [Kanban](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#kanban) | [Timeline](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#timeline) | [Workload](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#timeline) |
| --- | --- | --- |
| ![Kanban, graphite dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/kanban-with-a-full-board-graphite-dark.png) | ![Timeline, pastel light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/timeline-pastel-light.png) | ![Workload, midnight dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/workload-midnight-dark.png) |

| [Chart](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#chart) | [Graph](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#graph) | [Controls](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#controls) |
| --- | --- | --- |
| ![Chart, ocean light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/stacked-area-ocean-light.png) | ![Graph, retro dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/org-chart-retro-dark.png) | ![Controls, soft light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/controls-in-context-soft-light.png) |

More samples and presets are in the [component gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md).

## API

The block below lists the props of every view in one place. It is not a program: `store`, `fields`, `columns` and the other names stand for your own. For a page that runs as written, start from [Quick start](https://github.com/flowaction/flowact/blob/main/README.md#quick-start).

Columns kept in a constant need their type, or a strict project refuses them with `Type 'string' is not assignable to type 'ColumnType | undefined'`:

```ts
import type { ColumnDef } from 'flowact/grid';

const columns: ColumnDef<Task>[] = [{ id: 'name', header: 'Name', type: 'text', value: (t) => t.name }];
```

```tsx
<Grid<Item>
  source={store}
  columns={[
    { id: 'name', header: 'Name', value: (r) => r.name, set, editor: 'name' },
    { id: 'region', header: 'Region', value: (r) => r.region, cell: (v, r) => <Badge value={v} /> },  // React cell
  ]}
  query={query}                    // setQuery on change
  columnState={state}              // setColumnState on change
  selection={selection}            // setSelection on change
  editors={{ notes: { component: NotesEditor, ownsKey: (e) => e.key === 'Enter' && e.shiftKey } }}  // ownsKey is optional
  onColumnStateChange={setState}   // engine events are callback props. includes onOpen, onRowsChange, onQueryChange
  ref={gridRef}                    // engine instance (Grid)
/>

function NotesEditor({ value, onChange, aria }: GridEditorProps<Item>) {
  const [draft, setDraft] = useState(String(value ?? ''));
  return <textarea {...aria} value={draft} onChange={(e) => { setDraft(e.target.value); onChange(e.target.value); }} />;
}

<Kanban<Task> store={store} column="status" columns={columns} rank="order" cardHeight={56}
  filter={filter}                  // columns, lanes, filter, cardHeight use setters on change
  onMove={(e) => save(e)}          // board events are callback props. includes onSelectionChange, onFocusChange, onDragStart, onDragCancel, onMoveRefused, onCollapsedChange
  renderCard={(task) => <Card task={task} />} ref={boardRef}   // boardRef.current is the engine instance (Kanban)
  fields={fields}                  // default card editor fields. recreated on change
  editor={TitleEditor} />          // replaces the card editor with a React component. optional

function TitleEditor({ record, fields, onChange }: KanbanEditorProps<Task>) {
  const [title, setTitle] = useState(record.title);
  return <textarea name="title" aria-label="Title" value={title} onChange={(e) => { setTitle(e.target.value); onChange({ title: e.target.value }); }} />;
}

<Gantt<Task> store={store} fields={fields} calendar={calendar} label="Tasks"
  columns={[{ id: 'days', header: 'Days', value: (r) => r.days, cell: (v) => <Days value={v} /> }]}  // same `cell` as Grid
  zoom={zoom}                      // zoom, columnState, markers, layers use setters on change
  onColumnStateChange={setState}   // engine events are callback props
  ref={ganttRef} />                // engine instance (Gantt)

<Scheduler<Ev> store={store} fields={fields} writer={writer} title={title}   // keep function props outside render
  view={view} date={date}          // view, date use setView, setDate on change
  onViewChange={setView} onDateChange={setDate}             // props follow when the user navigates with the header
  renderEvent={({ record }) => <EventChip ev={record} />}  // event content in every view
  renderResource={({ resource }) => <PersonChip person={resource} />}  // a resource's row or column header
  editor={EventEditor}             // replaces the event editor with a React component. the core factory is editorFactory. optional
  ref={schedulerRef} />            // engine instance (Scheduler)

<TimelineView<Task> store={store} fields={fields} title={title} lanes={lanes} periods={periods}
  preset={preset} date={date}      // preset, date use setPreset, setDate on change
  onPresetChange={setPreset} onDateChange={setDate}   // props follow when moved with preset buttons, previous/next, or Today
  ref={timelineRef} />            // engine instance (TimelineView)

<Chart<Change> data={{ kind: 'records', records: changes, time: atField }}  // data uses setData on change
  zone={zone} locale="ko-KR" ref={chartRef} />  // other props recreate on change. engine instance (Chart)
<Plot<Week> dataset={weeks} x={[{ field: 'week' }]} series={[bar({ value: 'build' })]} ref={plotRef} />  // series uses setSeries on change. engine instance (Plot)

<VirtualList<Item> count={items.length} rowHeight={32}
  item={(i) => items[i]}           // setCount when count changes, refresh when item or renderRow changes
  renderRow={(item, index) => <Row item={item} />}  // drawn into each row element through a portal
  className="list" style={{ height: 400 }} />       // default style is height: 100%

<TimeEditor label="Due" value={due} onChange={setDue} dateOnly={field.dateOnly} zone={zone} />  // value and onChange are the controlled pair
<TimeRangeEditor label="Plan" value={plan} onChange={setPlan} zone={zone} />                      // a range is one value (TimeRange)
<DurationEditor label="Estimate" value={minutes} onChange={setMinutes} basis="work" hoursPerDay={8} daysPerWeek={5} />
<RecurrenceEditor label="Recurrence" value={rule} onChange={setRule} start={seriesStart} zone={seriesZone} ref={repeatRef} />  // ref is the engine instance (RecurrenceEditor)
<WorkCalendarEditor label="Working time" value={calendar} onChange={setCalendar} />
```

- Props types are `GridProps`, `KanbanProps`, `GanttProps`, `SchedulerProps`, `TimelineViewProps`, `ChartProps`, `PlotProps`, and `VirtualListProps`. The first five are the engine option types (`GridOptions` and others) with only the options that a framework takes differently replaced (`TimelineViewProps` replaces none), so the other prop names and meanings match the engine options.
- Every component takes `className` and `style` and applies them to the host element that holds the engine. The hosts of Grid, Gantt, Scheduler, Kanban and Graph are `height: 100%`, and `style` overrides it.
- `GridColumn` is a column definition that adds a React cell `cell: (value, record) => ReactNode` to `ColumnDef`. An `editors` entry is a `GridEditor` (`component`, optional `ownsKey`, `ownsFocus`), and the editor component's props are `GridEditorProps` (`value`, `typed`, `column`, `record`, `onChange`, `aria`).
- Scheduler `editor` is a React component, and `editorFactory` is the core `EventEditorFactory`. The editor component's props are `SchedulerEditorProps` (`record`, `occurrence`, `onChange`). All four wrappers take a framework component in the core name slot (`editor`) and take the core factory as `editorFactory`. This is the same rule as Kanban `editor` and Grid `editors` taking components. If both are given, `editor` is used.

| Item | Behavior |
|---|---|
| Engine lifetime | Created once in a layout effect and `destroy`ed on unmount. All open portals are also unmounted |
| Text | The `messages` of the four components (and `gridMessages` for Gantt) and the time editor text (`timeEditorMessages`) have no setter, so a change recreates the component. Do not pass a new object on every render |
| Grid prop changes | `columns`, `query`, `rowClass`, `search`, `columnState`, and `selection` apply through setters without recreating the engine. A change to `source`, `connection`, `support`, `rowHeight`, `label`, `treeColumn`, `headerFilters`, `rowSelection`, `checkboxSelection`, `cellSelection`, `messages`, `zone`, `calendar`, or `timeEditorMessages`, which have no setter, recreates it |
| Kanban prop changes | `columns`, `lanes`, `filter`, `sort`, `selection`, `collapsed`, and `cardHeight` apply through setters without recreating the board. So scroll, selection, and focus stay. Only changed values go to setters, so an array or function created anew on every render calls the setter every time. A change to `store`, `column`, `lane`, `rank`, `laneHeight`, `columnWidth`, `label`, `fields`, `messages`, `zone`, `calendar`, `timeEditorMessages`, `cardDate`, `cardEnd`, `locale`, `hourCycle`, `calendarSystem`, or `relations`, which have no setter, recreates it. `renderCard` does not recreate and only redraws the portals. Collapsing has no prop and changes through `setCollapsed` on the ref |
| Kanban events | Passes the 7 `KanbanEvents` as `on<Event>` callback props. It calls the callback from the latest render, so a changed callback does not recreate the board. A setter called by a prop change does not report the requested change. It reports only a selection or focused card that became hidden |
| Kanban card editor | With `fields`, the board's default editor opens. With an `editor` component, it is drawn into the editor element of the board dialog through a portal, like cards. Props are `record`, `fields`, `onChange`. Save writes the last patch passed to `onChange`. Right after the dialog opens the portal does not exist yet, so focus goes to Cancel, and after the portal flushes it moves to the `autofocus` element or the first focusable element inside the editor. The portal is removed when the dialog closes. Whether `editor` is present is read when the board is created, and the component itself uses the latest props on each open |
| Options that do not recreate | An option changed while the view is on screen does not recreate the engine. Gantt `critical`, `slack`, `constraints`, `conflictChoices`, `hideNonWorking`, `progressLine`, `statusDates`, `rowShading`, `timeRange`, `linkSelection`, `readOnly`, `today`, and `project`, Timeline view `hideNonWorking`, and Kanban `overdue` go to the engine `update` in one call and apply in place. Gantt `barColor`, `canDrop`, `create` and `now`, Chart `now`, Scheduler `title`, `create`, `now`, `blocked`, `readOnly` and `canDrop`, Timeline view `title`, `itemColor`, `now`, `readOnly`, `canDrop`, and a `defaultDuration` given as a function, and Kanban `now`, `readOnly` and `canDrop` are passed once as a stable function that calls the latest prop. So a function created anew on every render recreates nothing and costs one redraw. Setting or unsetting one (between `undefined` and a function) recreates it. An option that takes a value or a function, such as `defaultDuration`, is passed as the value itself when it is one, so a changed value recreates it. Turning `readOnly` to `true` ends the edit under way (a drag, a keyboard move, an open conflict question), so nothing is written after it. Giving `readOnly` as a function costs one redraw and no recreate for a new function every render, and ends the edit only when that function locks the record being dragged. So scroll, selection, collapsed rows, focus and an open editor stay. Everything else is a value read at creation, so a change recreates it. Equal content, though, is no change: a plain array and a plain object are compared by content, so an option written inline in the markup, `views={['week', 'day']}` or `hours={{ from: 8, to: 18 }}`, built again on every render keeps the view, its scroll, its focus and its open editor. A class instance (a store, a work calendar, a connection), a `Map`, a `Set`, a `Date`, a DOM node and a function are compared by identity. So a value that holds a function (a column's `render`, `fields.start`) is equal only while that function keeps its identity: hoist the function out of the render or memoise it. One comparison reads at most 1000 values and answers unequal past that, so a store or a large `data` array is never walked and a cyclic value cannot hang it. A value changed in place keeps its identity, so it is no change here either. |
| Gantt prop changes | `zoom`, `columnState`, `selection`, `markers`, `layers`, `calendar`, and `calendars` apply through setters without recreating Gantt. So scroll, collapse, and focus stay. Calendars are compared by contents, so an equal new `WorkCalendar` on every render redraws nothing. A change to any other option, which has neither a setter nor `update`, recreates it. `columns` also has no setter and recreates on change, so do not pass a new array on every render. A `cell` column becomes `mount` as in Grid and is drawn through a portal. `onColumnStateChange` calls the callback from the latest render |
| Scheduler prop changes | `view` and `date` apply through `setView` and `setDate` without recreating the scheduler. A change to any other option without a setter (including `connection`) recreates it. A change is detected per key, like a `useLayoutEffect` dependency array, but arrays and objects (`views`, `hiddenWeekdays`, `hours`, `fields`, `resources`, `member`, `messages`) compare by content. `writer`, which holds functions, is equal only while those functions keep their identity. A new array with the same content does not recreate, and mutating the same array in place (`push`) does not recreate, so the change is not applied or is applied only partly and inconsistently depending on the view and event. Pass a new array instead of mutating in place. `groups` is not compared as an object. `field`, `list`, `hidden`, and `color` are each compared by content, so passing a new `groups` object on every render does not recreate if those four are the same, and `onHiddenChange` calls the function from the latest render. Header navigation is reported through `onViewChange` and `onDateChange`. When the callback updates the prop, the value is already shown, so the setter is not called again. `renderEvent` becomes the engine `eventContent` and draws event content through portals. Its presence is read at creation, and a changed function does not recreate and only redraws the portals. An `editor` component is drawn into the dialog's editor element through a portal like the Kanban editor, and Save writes the last patch from `onChange`. `editor` and `editorFactory` are read at creation. `selection` applies through `setSelection`. `collapsed` applies through `setCollapsed`. The user's folds are reported through `onCollapsedChange`. Selecting and opening are reported through `onSelectionChange` and `onOpen`. |
| TimelineView prop changes | `preset` and `date` apply through `setPreset` and `setDate` without recreating the view. So scroll and focus stay. A change to `store`, `fields`, `lanes`, `periods`, `weekStart`, `zone`, `calendar`, `maxStack`, `undated`, `connection`, `locale`, `hourCycle`, `calendarSystem`, `label`, or `messages`, which have no setter, recreates it. Objects (`lanes`, `periods`, and others) compare by content, so a new one with the same content is no change. Toolbar navigation is reported through `onPresetChange` and `onDateChange`. `setPreset` also reports the date it moved to around the center time through `onDateChange`. When the callback updates the prop, the value is already shown, so the setter is not called again. Callbacks come from the latest render. `renderTooltip` becomes the engine `tooltip` and draws the description box content through a portal. Its presence is read at creation, and a changed function does not recreate and only redraws the portals. `selection` applies through `setSelection`. Selecting and opening are reported through `onSelectionChange` and `onOpen`. |
| Chart prop changes | `data`, `areas`, and `rangeButtons` apply through `setData`, `setAreas`, and `setRangeButtons` without recreating the chart, so the pressed range button stays. A change to `zone`, `locale`, `hourCycle`, `calendarSystem`, `weekStart`, `label`, `messages`, or `today`, which have no setter, recreates it. `onBrush` calls the latest prop each time, and `onPress` only when it was set at creation. The host `div` gets no height, and the chart height is the CSS variable `--fs-chart-height` (default 240px) |
| Plot prop changes | The `dataset`, `x`, `y`, `rotation`, `radius`, `series`, `loading`, `hidden`, `animation`, `references`, `highlighted`, `zoomed`, and `tooltipItem` props one render changes go to the plot's `update` together, without recreating the plot, so an axis and the series on it can be added or removed in the same render. Series are values from the kind factories of `flowact/chart` (`bar` and others), so the wrapper holds no kind code. A new series array of the same kinds with shallowly equal options draws nothing new. A left-out axis prop is the default axis. A change to `label`, `locale`, `messages`, `legend`, `renderer`, `toolbar`, `zoom`, `highlight`, or `tooltip`, which have no setter, recreates it (a new value on every render, as in `renderer={plotCanvas()}`, `toolbar={plotToolbar(...)}`, `zoom={plotZoom()}`, `legend={plotLegend(...)}`, or `tooltip={plotTooltip()}`, recreates it every render, so pass a value made once). `zoom`, `highlight`, `animation`, and `tooltip` take `plotZoom()`, `plotHighlight(...)`, `plotAnimation()`, and `plotTooltip(...)`, and are off when left out. `overlay`, `onZoomChange`, `onBrush`, and `onTooltipItemChange` call the latest prop each time. `legend` takes `true` (default), `false`, or `plotLegend(...)`. `onHiddenChange` calls the latest prop too; `onLegendClick` turns the items of a `plotLegend` legend into buttons, so it calls the latest prop only when set at creation (legend and hiding: the `flowact/chart` README), and so does `onPress` (pressing a point: the `flowact/chart` README). `renderTooltip={(ctx) => <Tip ctx={ctx} />}` (in place of the core `tooltipContent`, given a `TooltipContext`) renders the tooltip content through a portal inside the caller's React tree, so context reaches it. Whether it is set is read when the plot is created. The plot height is the CSS variable `--fs-chart-height` (default 240px). `ref` is the engine instance (Plot) |
| Graph prop changes | `renderNode(record, index)` draws each node through a portal. A node that leaves the drawn area has its portal removed. `selection`, `filter` and `view` apply through `setSelection`, `setFilter` and `setView` without recreating the view. `view` compares by content, and each new `filter` function lays the graph out again, so keep it the same between renders. `onSelectionChange`, `onViewChange` and `onOpen` call the latest prop each time. The rest have no setter, so a change to any of `store`, `fields`, `nodeSize`, `label`, `locale`, `messages`, `kinds`, `marks`, `nodeText`, `undrawn`, `boxSelection`, `edgeEditor`, `nodeEditor`, or `palette` recreates it. With `marks`, drawn nodes are redrawn on every store change (PERT slack and critical). Compute node text inside `renderNode` in this case (for PERT, `text(record.id)` and `values`). A `memo` component that takes only `record` does not redraw while the record is unchanged, so old text stays. The host `div` height is 100% |
| Record menus | `onMenu` of Gantt, Scheduler, TimelineView, Kanban, and Graph calls the latest prop. Whether it is set is read when the view is created |
| Grid event order | `onQueryChange` is called only when the grid changes the query by tree or group collapse. Sort and filter are column state and come through `onColumnStateChange`. For one collapse, `onRowsChange` comes first and `onQueryChange` next |
| PivotPanel | The Grid pivot settings panel (`createPivotPanel`, `PivotPanelProps`). `columns`, `pivot`, and `columnState` apply through setters, so the panel and its focus stay. A change to `locale`, `calendarSystem`, or `messages` recreates it. `onPivotChange` and `onColumnStateChange` call the callback from the latest render. If the same `pivot` and `columnState` state as the grid is passed to both components, only the grid is recreated for each pivot the panel gives |
| FilterPanel | The Grid condition tree panel (`createFilterPanel`, `FilterPanelProps`). `columns` and `where` apply through setters, so the panel and its focus stay. A change to `support`, `messages`, or `icons` recreates it. `onWhereChange` calls the callback from the latest render. Hold that value in state, pass it back as `where`, and put it in the grid's `columnState.where`: the panel is not redrawn and only the grid filters |
| Cell lifetime | A `cell` column becomes the grid's `mount`. A portal is created when a cell element starts showing a record, a new value of the same record redraws through `update`, and when the cell leaves through reuse, row or column removal, or `destroy`, `unmount` removes the portal |
| editor | Drawn through a portal into a host element without a role. The `aria-label`, `aria-invalid`, `aria-busy`, and `aria-describedby` that the grid passes through the `aria` hook are passed as the `aria` prop, and the editor spreads them on its own control. So the name is on only one control. Focus goes to the first focusable element inside after the control is drawn. A key for which `ownsKey` is true does not commit or cancel. When editing ends, the grid's `destroy` hook removes the portal. The draft starts with the typed character, or the cell value if none. The editor calls `onChange` on every change, and Enter and Tab commit the last value |
| VirtualList | Creates the `flowact/dom` virtual list once in a layout effect. A `count` change applies through `setCount`, and an `item` or `renderRow` change through `refresh`. `rowHeight` is read only at creation. Row content is a portal, so context provided above is visible |
| Time value editors | `TimeEditor`, `TimeRangeEditor`, `DurationEditor`, `RecurrenceEditor`. Props match the core options (`TimeEditorOptions` and others). A range uses one `value: TimeRange` instead of core `start` and `end`. When an edit is fully entered and the value differs, it is reported through `onChange` (the same name as the core option). If the received value is passed back as is (the same value through `changedValue`), the editor is not recreated, so focus and partly typed text stay. If a different value arrives, the editor is recreated to show it. A change to any other prop recreates it. `calendar` is a `WorkCalendar` instance and compares by object identity, so do not pass a new one with the same content. `messages` and the recurrence `start` compare by content. The host is a `span` (a `div` for recurrence). `readOnly`, `recordZone`, `step`, `picker`, `dateGrid`, `months` (range), `shortcuts`, `locale`, and `calendarSystem` also pass through as props, same as the core options. `shortcuts` is a list of functions, so it is equal only while those functions keep their identity. `dateGrid` is a function and compares by object identity |
| Work calendar editor | `WorkCalendarEditor`. Props are the core options (`WorkCalendarEditorOptions`) and `value` is a `CalendarSpec`. Every finished entry calls `onChange` with a new `CalendarSpec`. Passing back what it gave, or an equal calendar in new objects (the same calendar by `changedCalendar`), does not make the editor again, so focus and a half-typed form stay. Another calendar makes it again to show it. A change of any other prop (`label`, `readOnly`, `locale`, `hourCycle`, `calendarSystem`, `weekStart`, `weekNumbering`, `dateGrid`, `icons`, `messages`) makes it again. `messages` and `icons` are compared by content. The host is a `div`. `ref` is the engine instance (`WorkCalendarEditor`) |
| Update timing | Portal changes are drawn at once with `flushSync` in a microtask and finish before browser paint |
| Kanban scene | The card view's `flush()` draws pending portal changes immediately so `kanbanScene` reads the card text. React cannot flush inside render or an effect, so call `kanbanScene` outside them, for example in an event handler |

## Server rendering

The modules that export components start with `'use client'`. A Next.js App Router Server Component can import `flowact/react` directly and these components become client components. The server render emits an empty host element; the core is created in the browser by a layout effect. With [`firstView`](https://github.com/flowaction/flowact/blob/main/packages/first-view/README.md) the host of a Grid, Gantt, Scheduler, Timeline view, or Kanban holds the rows as a table until then. Function props such as a store or the `value` of `columns` cannot pass from a Server Component to a client component, so render those components from a `'use client'` file of your own.
