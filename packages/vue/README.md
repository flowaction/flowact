# flowact/vue: data views

A thin wrapper that exposes the framework-free engines (`flowact/dom` virtual list, `flowact/grid`, `flowact/gantt`, `flowact/scheduler`, `flowact/kanban`, `flowact/time-editor`, `flowact/timeline-view`, `flowact/chart`, `flowact/graph`) as Vue components. The engine draws the DOM, and Vue content inside cells, cards, rows, and editors is drawn into engine elements as Teleport children of the wrapper component. So provide/inject, global components, and directives work as usual.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/vue`.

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

Keep a store and a `WorkCalendar` in a plain constant or a `shallowRef`. A `WorkCalendar` inside `ref` or `reactive` throws, because Vue wraps it in a proxy and the class reads its own private fields.

## API

The block below lists the props of every view in one place. It is not a program: `store`, `fields`, `columns` and the other names stand for your own. For a page that runs as written, start from [Quick start](https://github.com/flowaction/flowact/blob/main/README.md#quick-start).

Columns kept in a constant need their type, or a strict project refuses them with `Type 'string' is not assignable to type 'ColumnType | undefined'`:

```ts
import type { ColumnDef } from 'flowact/grid';

const columns: ColumnDef<Task>[] = [{ id: 'name', header: 'Name', type: 'text', value: (t) => t.name }];
```

In a template the same props and slots read:

```html
<Gantt :store="tasks" :fields="fields" :columns="columns" label="Tasks" @open="onOpen">
  <template #cell-days="{ value }"><Days :value="value" /></template>
</Gantt>
<Kanban :store="tasks" column="status" :columns="statuses" rank="order">
  <template #card="{ record }"><Card :task="record" /></template>
</Kanban>
```

```ts
h(Grid, {
  source: store, columns, query, columnState, selection,   // columns, query, columnState, selection use setters on change
  label: 'Items', treeColumn: 'name', headerFilters: true,
  editors: { name: { component: NameEditor, ownsKey } },    // props value, typed, column, record. emit change(draft). ownsKey is optional
  onColumnStateChange: (s) => save(s),                      // emit: focusChange, columnStateChange, selectionChange, open, paste, rowsChange, queryChange
  ref: gridRef,                                             // gridRef.value.engine is the engine instance (Grid). typed in InstanceType<typeof Grid>
}, {
  'cell-region': ({ value, record, column }) => h(Badge, { value }),   // scoped slot per column id
});

h(Kanban, {
  store, column: 'status', columns, lane: 'team', lanes, rank: 'order', cardHeight: 56, filter,  // columns, lanes, filter, cardHeight use setters on change
  onMove: (e) => save(e),     // emit: selectionChange, focusChange, dragStart, dragCancel, move, moveRefused, collapsedChange, columnChange
  ref: boardRef,              // boardRef.value.engine is the engine instance (Kanban). typed in InstanceType<typeof Kanban>
  fields,                     // default card editor fields. recreated on change
  editor: TitleEditor,        // replaces the card editor with a Vue component. props record, fields. emit change(patch). optional
}, {
  card: ({ record, index }) => h(Card, { task: record }),
});

h(Gantt, {
  store, fields, calendar, columns, label: 'Tasks', zoom,   // zoom, columnState, markers, layers use setters on change
  onColumnStateChange: (s) => save(s),                       // emit: columnStateChange, zoomChange, selectionChange, linkSelectionChange, collapsedChange, open, menu
  ref: ganttRef,                                             // ganttRef.value.engine is the engine instance (Gantt)
}, {
  'cell-days': ({ value }) => h(Days, { value }),           // scoped slot per column id, same as Grid
});

h(Scheduler, {
  store, fields, writer, title, view, date,                 // view, date use setView, setDate on change. keep function props outside render
  onViewChange: (v) => (view.value = v),                     // emit: viewChange, dateChange
  editor: EventEditor,                                       // replaces the event editor with a Vue component. props record, occurrence. emit change(patch). the core factory is editorFactory. optional
  ref: schedulerRef,                                         // schedulerRef.value.engine is the engine instance (Scheduler)
}, {
  event: ({ record, occurrence, surface }) => h(EventChip, { ev: record }),  // event content in every view
});

h(Chart, { data: { kind: 'records', records: changes, time: atField }, zone, ref: chartRef });  // data uses setData on change. chartRef.value.engine is the engine instance (Chart)
h(Plot, { dataset: weeks, x: [{ field: 'week' }], series: [bar({ value: 'build' })], ref: plotRef });  // series uses setSeries on change. plotRef.value.engine is the engine instance (Plot)

h(TimelineView, {
  store, fields, title: (r) => r.title, lanes, periods, preset, date,  // preset, date use setPreset, setDate on change
  onPresetChange: (p) => (preset.value = p),                         // emit: presetChange, dateChange
  ref: timelineRef,                                                   // timelineRef.value.engine is the engine instance (TimelineView)
});

h(VirtualList, {
  count: items.length, rowHeight: 32,        // setCount when count changes
  item: (i) => items[i],                     // refresh when item or renderRow changes
  renderRow: (item, index) => h(Row, { item }),  // drawn into each row element through a Teleport
});
```

```html
<TimeEditor v-model="due" label="Due" :date-only="field.dateOnly" :zone="zone" />
<TimeRangeEditor v-model="plan" label="Plan" :zone="zone" />  <!-- a range is one v-model (TimeRange) -->
<DurationEditor v-model="minutes" label="Estimate" basis="work" :hours-per-day="8" :days-per-week="5" />
<RecurrenceEditor v-model="rule" label="Recurrence" :start="seriesStart" :zone="seriesZone" ref="repeat" />  <!-- repeat.engine is the engine instance -->
<WorkCalendarEditor v-model="calendar" label="Working time" />
```

- Other props have the same names and meanings as the core options (`GridOptions`, `KanbanOptions`, `GanttOptions`, `SchedulerOptions`, `TimelineViewOptions`, `ChartOptions`). Core `on<Event>` callbacks become emits, and Kanban `card` and Scheduler `eventContent` and `resourceContent` become the scoped slots `card`, `event` and `resource`. Vue content for Grid and Gantt columns is the `cell-<id>` slot.
- Scheduler `editor` is a Vue component, and `editorFactory` is the core `EventEditorFactory`. All four wrappers take a framework component in the core name slot (`editor`) and take the core factory as `editorFactory`. This is the same rule as Kanban `editor` and Grid `editors` taking components. If both are given, `editor` is used. If `editor` gets a function that declares neither `props` nor `emits`, development mode emits a Vue warning (`warn`) to move it to `editorFactory`. A core factory and a functional component without declarations cannot be told apart at runtime, so it only warns and does not change the path. A functional component editor that declares `props` gets no warning. In a production build Vue `warn` is an empty function, so there is no warning.
- `GridEditor` is the type of a Grid `editors` entry (`component`, optional `ownsKey`, `ownsFocus`).

In templates: `<Grid ...><template #cell-region="{ value }">...</template></Grid>`, `<Kanban ...><template #card="{ record }">...</template></Kanban>`, `<Scheduler ...><template #event="{ record }">...</template></Scheduler>`.

| Item | Behavior |
|---|---|
| Engine lifetime | Created in `onMounted` and `destroy`ed in `onBeforeUnmount`. Teleport children are unmounted too |
| Text | The `messages` prop of the four components (and `gridMessages` for Gantt) and the time editor text (`timeEditorMessages`) have no setter, so a change recreates the component |
| Grid prop changes | `columns`, `query`, `rowClass`, `search`, `columnState`, and `selection` apply through setters. A change to `source`, `connection`, `support`, `rowHeight`, `label`, `treeColumn`, `headerFilters`, `rowSelection`, `checkboxSelection`, `cellSelection`, `messages`, `zone`, `calendar`, or `timeEditorMessages`, which have no setter, recreates it. Whether a `cell-<id>` slot exists is read when `columns` changes |
| Kanban prop changes | `columns`, `lanes`, `filter`, `sort`, `selection`, `collapsed`, and `cardHeight` apply through setters without recreating the board. `card-height="auto"` makes each card as tall as the `card` slot draws it, measured once it has rendered. So scroll, selection, and focus stay. A change to `store`, `column`, `lane`, `rank`, `laneHeight`, `columnWidth`, `label`, `fields`, `messages`, `zone`, `calendar`, `timeEditorMessages`, `cardDate`, `cardEnd`, `locale`, `hourCycle`, `calendarSystem`, or `relations`, which have no setter, recreates it. Collapsing has no prop and changes through `engine.setCollapsed` |
| Kanban events | Emits the 7 `KanbanEvents` under the same names. A setter called by a prop change does not report the requested change. It reports only a selection or focused card that became hidden |
| Kanban card editor | With `fields`, the board's default editor opens. With an `editor` component, it is drawn into the editor element of the board dialog through a Teleport, like cards. Props are `record` and `fields`, and Save writes the last patch from the `change` emit. Right after the dialog opens the Teleport does not exist yet, so focus goes to Cancel, and after the next flush it moves to the `autofocus` element or the first focusable element inside the editor. The Teleport is removed when the dialog closes. Whether `editor` is present is read when the board is created |
| Kanban scene | The card view's `flush()` redraws the wrapper component immediately (`update` of `getCurrentInstance()`) so `kanbanScene` reads the card text. Call `kanbanScene` outside Vue render, for example in an event handler |
| Options that do not recreate | An option changed while the view is on screen does not recreate the engine. Gantt `critical`, `slack`, `constraints`, `conflictChoices`, `hideNonWorking`, `progressLine`, `statusDates`, `rowShading`, `timeRange`, `linkSelection`, `readOnly`, `today`, and `project`, Timeline view `hideNonWorking`, and Kanban `overdue` go to the engine `update` in one call and apply in place. Gantt `barColor`, `canDrop`, `create`, `createCopy` and `now`, Chart `now`, Scheduler `title`, `create`, `now`, `blocked`, `readOnly` and `canDrop`, Timeline view `title`, `itemColor`, `now`, `readOnly`, `canDrop`, and a `defaultDuration` given as a function, and Kanban `now`, `readOnly` and `canDrop` are passed once as a stable function that calls the latest prop. So a function created anew on every render recreates nothing and costs one redraw. Setting or unsetting one (between `undefined` and a function) recreates it. An option that takes a value or a function, such as `defaultDuration`, is passed as the value itself when it is one, so a changed value recreates it. Turning `readOnly` to `true` ends the edit under way (a drag, a keyboard move, an open conflict question), so nothing is written after it. Giving `readOnly` as a function costs one redraw and no recreate for a new function every render, and ends the edit only when that function locks the record being dragged. So scroll, selection, collapsed rows, focus and an open editor stay. Everything else is a value read at creation, so a change recreates it. Equal content, though, is no change: a plain array and a plain object are compared by content, so an option written inline in the markup, `views={['week', 'day']}` or `hours={{ from: 8, to: 18 }}`, built again on every render keeps the view, its scroll, its focus and its open editor. A class instance (a store, a work calendar, a connection), a `Map`, a `Set`, a `Date`, a DOM node and a function are compared by identity. So a value that holds a function (a column's `render`, `fields.start`) is equal only while that function keeps its identity: hoist the function out of the render or memoise it. One comparison reads at most 1000 values and answers unequal past that, so a store or a large `data` array is never walked and a cyclic value cannot hang it. A value changed in place keeps its identity, so it is no change here either. |
| Gantt prop changes | `zoom`, `columnState`, `selection`, `markers`, `layers`, `calendar`, and `calendars` apply through setters without recreating Gantt. So scroll, collapse, and focus stay. Calendars are compared by contents, so an equal new `WorkCalendar` on every render redraws nothing. A change to any other prop, which has neither a setter nor `update`, recreates it. `columns` also has no setter and recreates on change. A `cell-<id>` slot becomes `mount` as in Grid and is drawn through a Teleport |
| Scheduler prop changes | `view` and `date` apply through `setView` and `setDate` without recreating the scheduler. A change to any other prop without a setter (including `connection`) recreates it. A change is detected per prop, and arrays and objects (`views`, `hiddenWeekdays`, `fields`, `resources`, `member`, `messages`) compare by content. `writer`, which holds functions, is equal only while those functions keep their identity. A value created inside a render function (`h(Scheduler, { views: ['day', 'week'] })`) does not recreate while its content stays the same, and mutating the same array in place (`push`) does not recreate, so the change is not applied or is applied only partly and inconsistently depending on the view and event. Pass a new array instead of mutating in place. `groups` is not compared as an object. `field`, `list`, `hidden`, and `color` are each compared, so a new `groups` object does not recreate if those four are the same, and `onHiddenChange` reads the prop at call time. Header navigation emits `viewChange` and `dateChange`. When the received value updates the prop, the value is already shown, so the setter is not called again. The scoped slot `event` becomes the engine `eventContent` and draws event content through Teleports. Whether the slot exists is read at creation. An `editor` component is drawn into the dialog's editor element through a Teleport like the Kanban editor. Props are `record` and `occurrence`, and Save writes the last patch from the `change` emit. `editor` and `editorFactory` are read at creation. `selection` applies through `setSelection`. `collapsed` applies through `setCollapsed`. The user's folds are emitted as `collapsedChange`. Selecting and opening are reported through `selectionChange` and `open`. |
| Chart prop changes | `data`, `areas`, and `rangeButtons` apply through `setData`, `setAreas`, and `setRangeButtons` without recreating the chart, so the pressed range button stays. A change to `zone`, `locale`, `hourCycle`, `calendarSystem`, `weekStart`, `label`, `messages`, or `today`, which have no setter, recreates it. Core `onBrush` is the `brush` emit and `onPress` the `press` emit, the latter passed only when it has a listener at creation. No slots. The chart height is the CSS variable `--fs-chart-height` (default 240px) |
| Plot prop changes | The `dataset`, `x`, `y`, `rotation`, `radius`, `series`, `loading`, `hidden`, `animation`, `references`, `highlighted`, `zoomed`, `tooltipItem`, and `cursor` props one tick changes go to the plot's `update` together, without recreating the plot, so an axis and the series on it can be added or removed in the same tick. Series are values from the kind factories of `flowact/chart` (`bar` and others), so the wrapper holds no kind code. A new series array of the same kinds with shallowly equal options draws nothing new. A left-out axis prop is the default axis. A change to `label`, `locale`, `messages`, `legend`, `renderer`, `toolbar`, `zoom`, `highlight`, or `tooltip`, which have no setter, recreates it (a new value on every render, as in `renderer={plotCanvas()}`, `toolbar={plotToolbar(...)}`, `zoom={plotZoom()}`, `legend={plotLegend(...)}`, or `tooltip={plotTooltip()}`, recreates it every render, so pass a value made once). `zoom`, `highlight`, `animation`, and `tooltip` take `plotZoom()`, `plotHighlight(...)`, `plotAnimation()`, and `plotTooltip(...)`, and are off when left out. `overlay` calls the latest prop on each draw. `legend` takes `true`, `false`, or `plotLegend(...)`. The core's `onHiddenChange` is the `hidden-change` emit and `onLegendClick` the `legend-click` emit, the latter passed only with a listener at creation, since it turns the items of a `plotLegend` legend into buttons. The `tooltip` scoped slot (`#tooltip="ctx"`, in place of the core `tooltipContent`, given a `TooltipContext`) renders the tooltip content through a Teleport inside this component's tree, so `provide` reaches it. Whether it is set is read when the plot is created. The plot height is the CSS variable `--fs-chart-height` (default 240px). Left out, `legend` is the core default true (not the Vue boolean prop default false). `onHighlightChange`, `onZoomChange`, `onBrush`, and `onTooltipItemChange` are the `highlightChange`, `zoomChange`, `brush`, and `tooltipItemChange` emits. `onPress` is the `press` emit, passed only when it has a listener at creation. `engine` is the engine instance (Plot) |
| Graph prop changes | The scoped slot `node` (`{ record, index }`) draws each node through a Teleport. A node that leaves the drawn area has its Teleport removed. `selection`, `filter` and `view` apply through `setSelection`, `setFilter` and `setView` without recreating the view. `view` compares by content, and each new `filter` function lays the graph out again, so keep it the same between renders. Core `onSelectionChange`, `onViewChange` and `onOpen` are the `selectionChange`, `viewChange` and `open` emits. The rest have no setter, so a change to any of `store`, `fields`, `nodeSize`, `label`, `locale`, `messages`, `kinds`, `marks`, `nodeText`, `undrawn`, `boxSelection`, `edgeEditor`, `nodeEditor`, or `palette` recreates it. With `marks`, drawn nodes are redrawn on every store change (PERT slack and critical). Compute node text inside the slot in this case (for PERT, `text(record.id)` and `values`). A child component that takes only `record` does not redraw while the record is unchanged, so old text stays. `engine` is the engine instance (Graph) |
| Record menus | Grid, Gantt, Scheduler, TimelineView, Kanban, Graph, Chart, and Plot emit `menu`. Whether the listener is set is read when the view is created |
| TimelineView prop changes | `preset` and `date` apply through `setPreset` and `setDate` without recreating the view. A change to `store`, `fields`, `lanes`, `periods`, `fiscalYearStart`, `weekStart`, `zone`, `calendar`, `maxStack`, `undated`, `connection`, `locale`, `hourCycle`, `calendarSystem`, `label`, or `messages`, which have no setter, recreates it. When `undated` is missing it is the core default true (the Vue boolean prop default of false is not used). Toolbar navigation emits `presetChange` and `dateChange`. `setPreset` also emits the date it moved to around the center time through `dateChange`. When the received value updates the prop, the value is already shown, so the setter is not called again. The scoped slot `tooltip` draws the description box content of the item the pointer rests on or the keyboard focuses through a Teleport. Whether the slot exists is read at creation. `selection` applies through `setSelection`. Selecting and opening are reported through `selectionChange` and `open`. |
| Grid event order | `queryChange` is emitted only when the grid changes the query by tree or group collapse. Sort and filter are column state and come through `columnStateChange`. For one collapse, `rowsChange` comes first and `queryChange` next |
| PivotPanel | The Grid pivot settings panel (`createPivotPanel`). `columns`, `pivot`, and `columnState` apply through setters, so the panel and its focus stay. A change to `locale`, `calendarSystem`, `moreValues`, or `messages` recreates it. Emits `pivotChange` and `columnStateChange`. If the same `pivot` and `columnState` refs as the grid are passed to both components, only the grid is recreated for each pivot the panel gives |
| FilterPanel | The Grid condition tree panel (`createFilterPanel`). `columns` and `where` apply through setters, so the panel and its focus stay. A change to `support`, `messages`, or `icons` recreates it. It emits `whereChange`. Hold that value in a ref, pass it back as `where`, and put it in the grid's `columnState.where`: the panel is not redrawn and only the grid filters |
| ColumnPanel | The Grid column panel (`createColumnPanel`). `columns` and `columnState` apply through setters, so the panel and its focus stay. A change to `firstState`, `messages`, or `icons` recreates it. It emits `columnStateChange`. Hold one `columnState` in a ref and give it, with the handler, to the panel and to the Grid |
| Cell lifetime | A column with a `cell-<id>` slot becomes the grid's `mount`. A Teleport is created when a cell starts showing a record, a new value goes through `update`, and when the cell leaves, `unmount` removes the Teleport |
| editor | Drawn through a Teleport into a host element without a role. The ARIA attributes the grid passes through the `aria` hook fall through to the editor component's root. Focus goes to the first focusable element inside after the next flush. A key for which `ownsKey` is true does not commit or cancel. When editing ends, the `destroy` hook removes the Teleport. The draft starts with the typed character, or the cell value if none |
| VirtualList | Creates the `flowact/dom` virtual list once in `onMounted`. A `count` change applies through `setCount`, and an `item` or `renderRow` change through `refresh`. `rowHeight` is read only at creation. The host `div` is `height: 100%` |
| Time value editors | `TimeEditor`, `TimeRangeEditor`, `DurationEditor`, `RecurrenceEditor`. Props match the core options (`TimeEditorOptions` and others). A range uses one `value: TimeRange` instead of core `start` and `end`. The value is `modelValue`, so bind it with `v-model`. When fully entered and the value differs, it emits `update:modelValue`. If the received value is passed back as is (the same value through `changedValue`), the editor is not recreated, so focus and partly typed text stay. If a different value arrives, the editor is recreated to show it. A change to any other prop recreates it. `calendar` is a `WorkCalendar` instance and compares by object identity, so do not pass a new one with the same content. `messages` and the recurrence `start` compare by content. The host is a `span` (a `div` for recurrence), and the editor instance is `engine`. `readOnly` (`read-only`), `recordZone` (`record-zone`), `step`, `picker`, `dateGrid`, `months` (range), `shortcuts`, `locale`, and `calendarSystem` also pass through as props, same as the core options. `shortcuts` is a list of functions, so it is equal only while those functions keep their identity. `dateGrid` is a function and compares by object identity |
| Language | `Language`. `pack` is a [language pack](https://github.com/flowaction/flowact/blob/main/packages/locales/README.md) and `locale` a tag. The views and the basic UI in it, popups included, take their texts and their locale from it where they get no `messages` or `locale` of their own. A change recreates a view as a change to its `messages` does |
| Work calendar editor | `WorkCalendarEditor`. Props are the core options (`WorkCalendarEditorOptions`) and the value is `modelValue` (`CalendarSpec`), bound with `v-model`. Every finished entry emits `update:modelValue`. Passing back what it emitted, or an equal calendar in new objects (the same calendar by `changedCalendar`), does not make the editor again, so focus and a half-typed form stay. Another calendar makes it again to show it. A change of any other prop (`label`, `readOnly`, `locale`, `hourCycle`, `calendarSystem`, `weekStart`, `weekNumbering`, `dateGrid`, `icons`, `messages`) makes it again. `messages` and `icons` are compared by content. The host is a `div` and the editor instance is `engine` |
| Record type | A runtime props component cannot take a type parameter through `h()` or templates, so the record slot is `any` (internal type `AnyRecord`, not exported) |

## Server rendering

The core is created in `onMounted`. The server render (`vue/server-renderer`) runs only `setup` and calls neither `onMounted` nor watcher callbacks, so it emits the host element alone. Module load and `setup` use no DOM API. With [`firstView`](https://github.com/flowaction/flowact/blob/main/packages/first-view/README.md) the host of a Grid, Gantt, Scheduler, Timeline view, or Kanban holds the rows as a table until the core is there.
