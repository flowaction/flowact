# flowact/svelte: data views

A thin wrapper that exposes the framework-free engines (`flowact/grid`, `flowact/gantt`, `flowact/scheduler`, `flowact/kanban`, `flowact/time-editor`, `flowact/timeline-view`, `flowact/chart`, `flowact/graph`) as Svelte components. The engine draws the DOM, and Svelte content inside cells, cards, and editors is drawn into engine elements with `mount`. The wrapper component's context (`getAllContexts`) is passed along, so a value set with `setContext` above the wrapper reaches `getContext` in cells, cards, and editors. The supported version is Svelte 5 (`svelte` 5.59.1 when this wrapper started). It provides Grid (including TreeGrid), Gantt, Scheduler, Kanban, TimelineView, Chart, and the four time value editors and the work calendar editor.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/svelte`.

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

A template takes the record type from the props: with a `Store<Task>`, `svelte-check` refuses a misspelled field in `fields`, `column`, a column's `value`, a callback or a snippet. A snippet that destructures its argument needs the type written out in strict mode: `{#snippet card({ record, index }: KanbanCardArgs<Task>)}`, with `KanbanCardArgs` and `GridCellArgs` from `flowact/svelte`. All props have to agree on one record type, so a value written for a base type is named for yours first: `const fields: EventFields<Shift> = bookingFields;`. A `FilterPanel` or `PivotPanel` with columns written in place has no store to read the type from: annotate the callback, `value: (t: Task) => t.name`.

`mount` cannot infer the type. `mount(Grid, { props })` takes any record; name the type to have it checked: `mount(Grid<Task>, { target, props })`. The props types take it as a parameter too, `GridProps<Task>`, and mean any record without one.

```svelte
<script lang="ts">
  import { Chart, Gantt, Grid, Kanban, Scheduler, TimelineView, type GridExports } from 'flowact/svelte';
  import NameEditor from './NameEditor.svelte';  // props value, typed, column, record. reports the draft with onchange(draft)
  import Badge from './Badge.svelte';
  import CardEditor from './CardEditor.svelte';    // props record, fields. reports the draft with onchange(patch)
  import EventEditor from './EventEditor.svelte';  // props record, occurrence. reports the draft with onchange(patch)

  let grid: GridExports | undefined;          // grid.engine() is the engine instance (Grid). from the first effect until destroy
  const editors = { name: { component: NameEditor, ownsKey } };  // ownsKey is optional
</script>

{#snippet region({ value, record, column })}
  <Badge {value} />
{/snippet}

<Grid
  bind:this={grid}
  source={store} {columns} {query} {columnState} {selection}
  label="Items" treeColumn="name" headerFilters
  {editors}
  cells={{ region }}
  onColumnStateChange={(s) => save(s)}
/>

{#snippet card({ record, index })}
  <Card task={record} />
{/snippet}

<!-- columns, lanes, filter, cardHeight use setters on change. kanban.engine() is the engine instance (Kanban) -->
<Kanban bind:this={kanban} {store} column="status" {columns} lane="team" {lanes} rank="order" cardHeight={56} {filter}
        {fields} {card} editor={CardEditor} onMove={(e) => save(e)} />

{#snippet days({ value })}
  <Days {value} />
{/snippet}

<!-- zoom, columnState, markers, layers use setters on change. cells is a snippet per column id, same as Grid -->
<Gantt bind:this={gantt} {store} {fields} {calendar} {columns} label="Tasks" {zoom} cells={{ days }} />

{#snippet event({ record, occurrence, surface })}
  <EventChip {record} />
{/snippet}

<!-- view, date use setView, setDate on change. header navigation comes through onViewChange, onDateChange -->
<Scheduler bind:this={scheduler} {store} {fields} {writer} title={(r) => r.title} {view} {date}
           editor={EventEditor} {event}
           onViewChange={(v) => (view = v)} onDateChange={(d) => (date = d)} />

<!-- preset, date use setPreset, setDate on change. toolbar navigation comes through onPresetChange, onDateChange -->
<Chart bind:this={chart} data={chartData} {zone} />  <!-- data uses setData on change, other props recreate -->
<Plot bind:this={plot} dataset={weeks} x={[{ field: 'week' }]} series={[bar({ value: 'build' })]} />  <!-- series uses setSeries on change -->

<TimelineView bind:this={timeline} {store} {fields} {title} {lanes} {periods} {preset} {date}
              onPresetChange={(p) => (preset = p)} onDateChange={(d) => (date = d)} />

<!-- value is bind:value. a range is one value (TimeRange) -->
<TimeEditor bind:value={due} label="Due" dateOnly={field.dateOnly} {zone} />
<TimeRangeEditor bind:value={plan} label="Plan" {zone} />
<DurationEditor bind:value={minutes} label="Estimate" basis="work" hoursPerDay={8} daysPerWeek={5} />
<RecurrenceEditor bind:value={rule} label="Recurrence" start={seriesStart} zone={seriesZone} onChange={(r) => log(r)} />
<WorkCalendarEditor bind:value={calendar} label="Working time" onChange={(c) => log(c)} />
```

- Other props have the same names and meanings as the core options (`GridOptions`, `GanttOptions`, `SchedulerOptions`, `KanbanOptions`, `TimelineViewOptions`, `ChartOptions`). Core `on<Event>` callbacks (Grid `onFocusChange`, `onColumnStateChange`, `onSelectionChange`, `onOpen`, `onPaste`, `onRowsChange`, `onQueryChange`. Gantt `onColumnStateChange`, `onZoomChange`, `onSelectionChange`, `onOpen`. Scheduler `onViewChange`, `onDateChange`, `onSelectionChange`, `onCollapsedChange`, `onOpen`. TimelineView `onPresetChange`, `onDateChange`, `onSelectionChange`, `onOpen`. Kanban `on<Event>` for the 7 `KanbanEvents`) are also props with the same names. The latest prop is read at call time, so a changed callback does not recreate.
- `cells` is a snippet per column id for Grid and Gantt. The snippet argument is `GridCellArgs` (`value`, `record`, `column`). It fills the same slot as the Vue `cell-<id>` slot and the Angular `fsGridCell` template.
- Kanban `card` is a snippet taken instead of the core `card` factory. The argument is `KanbanCardArgs` (`record`, `index`). It fills the same slot as the Vue `card` slot and the Angular `fsKanbanCard` template.
- Kanban `editor` is a Svelte component taken instead of the core `editor` factory. Props are `record`, `fields` (the `fields` prop), and `onchange`. The last patch passed to `onchange` is used as the draft on save. It fills the same slot as the Vue and Angular `editor` components.
- Scheduler `editor` is a Svelte component taken instead of the core `editor` factory. Props are `record`, `occurrence`, and `onchange`, and the draft works as in Kanban. All four wrappers take a framework component in the core name slot (`editor`) and take the core factory as `editorFactory`. This is the same rule as Kanban `editor` and Grid `editors` taking components. If both are given, `editor` is used. Scheduler `event` is a snippet taken instead of the core `eventContent` factory. The argument is the core `EventContentContext` (`record`, `occurrence`, `surface`). It fills the same slot as the Vue `event` slot, the Angular `fsSchedulerEvent` template, and React `renderEvent`.
- None of the three props take a core factory. A Svelte 5 component and a snippet are both functions that take two arguments, like a core factory, so they cannot be told apart at runtime. So one prop never takes both, and where both are accepted (Scheduler editor), the names are split.
- `GridEditor` is the type of a Grid `editors` entry (`component`, optional `ownsKey`, `ownsFocus`).
- Optional props of `GridProps`, `GanttProps`, `SchedulerProps`, `KanbanProps`, `TimelineViewProps`, and `ChartProps` also accept `undefined`. Use them in templates like `messages={custom ? table : undefined}`.
- `GridExports`, `GanttExports`, `SchedulerExports`, `KanbanExports`, `TimelineViewExports`, `ChartExports`, and the editors' `EditorExports` are component exports received with `bind:this`. They have one member, `engine()`.

| Item | Behavior |
|---|---|
| Engine lifetime | In all five components, the attachment (`{@attach}`) on the `div` (`height: 100%`) the component draws creates the engine in the first effect and `destroy`s it when the component goes away or is recreated. Cell, card, and editor components are torn down with it |
| Text | The `messages` prop of the four components (and `gridMessages` for Gantt) and the time editor text (Grid `timeMessages`, `timeEditorMessages` for the other three) have no setter, so a change recreates the component |
| Grid prop changes | `columns`, `cells`, `query`, `rowClass`, `search`, `columnState`, and `selection` apply through setters from a `$effect` inside the attachment. `source`, `connection`, `support`, `view`, `rowHeight`, `label`, `treeColumn`, `headerFilters`, `rowSelection`, `checkboxSelection`, `cellSelection`, `messages`, `zone`, `calendar`, and `timeMessages` have no setter and are read by the attachment, so a change reruns the attachment and recreates the grid. `cells` snippets are read together with `columns` |
| `cells` object | Svelte wraps a prop expression such as `cells={{ region }}` in a derived, so the object is created anew only when state the expression reads changes. When it is created anew, Grid calls `setColumns` again even if the snippets are the same (the same shape as Vue slots). Gantt recreates. Do not read frequently changing state in the `cells` expression |
| Options that do not recreate | An option changed while the view is on screen does not recreate the engine. Gantt `critical`, `slack`, `constraints`, `conflictChoices`, `hideNonWorking`, `progressLine`, `statusDates`, `rowShading`, `timeRange`, `linkSelection`, `readOnly`, `today`, and `project`, Timeline view `hideNonWorking`, and Kanban `overdue` go to the engine `update` in one call and apply in place. Gantt `barColor`, `canDrop` and `create`, Scheduler `title`, `create`, `now`, `blocked`, `readOnly` and `canDrop`, Timeline view `title`, `itemColor`, `now`, `readOnly`, `canDrop`, and a `defaultDuration` given as a function, and Kanban `now`, `readOnly` and `canDrop` are passed once as a stable function that calls the latest prop. So a function created anew on every render recreates nothing and costs one redraw. Setting or unsetting one (between `undefined` and a function) recreates it. An option that takes a value or a function, such as `defaultDuration`, is passed as the value itself when it is one, so a changed value recreates it. Turning `readOnly` to `true` ends the edit under way (a drag, a keyboard move, an open conflict question), so nothing is written after it. Giving `readOnly` as a function costs one redraw and no recreate for a new function every render, and ends the edit only when that function locks the record being dragged. So scroll, selection, collapsed rows, focus and an open editor stay. Everything else is a value read at creation, so a change recreates it. Equal content, though, is no change: a plain array and a plain object are compared by content, so an option written inline in the markup, `views={['week', 'day']}` or `hours={{ from: 8, to: 18 }}`, built again on every render keeps the view, its scroll, its focus and its open editor. A class instance (a store, a work calendar, a connection), a `Map`, a `Set`, a `Date`, a DOM node and a function are compared by identity. So a value that holds a function (a column's `render`, `fields.start`) is equal only while that function keeps its identity: hoist the function out of the render or memoise it. One comparison reads at most 1000 values and answers unequal past that, so a store or a large `data` array is never walked and a cyclic value cannot hang it. A value changed in place keeps its identity, so it is no change here either. |
| Gantt prop changes | `zoom`, `columnState`, `selection`, `markers`, `layers`, `calendar`, and `calendars` apply through setters without recreating Gantt. So scroll, collapse, and focus stay. Calendars are compared by contents, so an equal new `WorkCalendar` on every render redraws nothing. A change to any other prop with neither a setter nor `update`, including `columns` and `cells`, recreates it |
| Scheduler prop changes | `view` and `date` apply through `setView` and `setDate` without recreating the scheduler. A change to any other prop without a setter (including `connection` and `resources`) recreates it. Svelte detects a change per prop by reference. The wrapper then compares the value, so arrays and objects (`views`, `hiddenWeekdays`, `fields`, `resources`, `member`, `messages`) compare by content, and `writer`, which holds functions, only while those functions keep their identity. A new array or object with the same content does not recreate, and mutating the same array in place (`push`) does not recreate, so the change is not applied or is applied only partly and inconsistently depending on the view and event. Pass a new array instead of mutating in place. `groups` is not compared as an object. `field`, `list`, `hidden`, and `color` are each compared by content, so a new `groups` object does not recreate if those four are the same, and `onHiddenChange` reads the latest prop at call time. Header navigation comes through `onViewChange` and `onDateChange`. When the received value updates the prop, the value is already shown, so the setter is not called again. `editor`, `editorFactory`, and `event` are read at creation. `selection` applies through `setSelection`. `collapsed` applies through `setCollapsed`. The user's folds are reported through `onCollapsedChange`. Selecting and opening are reported through `onSelectionChange` and `onOpen`. |
| Chart prop changes | `data`, `areas`, and `rangeButtons` apply through `setData`, `setAreas`, and `setRangeButtons` from a `$effect` inside the attachment without recreating the chart, so the pressed range button stays. `zone`, `locale`, `hourCycle`, `calendarSystem`, `weekStart`, `label`, `messages`, and `today` have no setter and are read by the attachment, so a change recreates it. `onBrush` calls the latest prop each time, and `onPress` only when it was set at creation. The chart height is the CSS variable `--fs-chart-height` (default 240px) |
| Plot prop changes | The `dataset`, `x`, `y`, `rotation`, `radius`, `series`, `loading`, `hidden`, `animation`, `references`, `highlighted`, `zoomed`, and `tooltipItem` props one flush changes go to the plot's `update` together, without recreating the plot, so an axis and the series on it can be added or removed in the same flush. Series are values from the kind factories of `flowact/chart` (`bar` and others), so the wrapper holds no kind code. A new series array of the same kinds with shallowly equal options draws nothing new. A left-out axis prop is the default axis. A change to `label`, `locale`, `messages`, `legend`, `renderer`, `toolbar`, `zoom`, `highlight`, or `tooltip`, which have no setter, recreates it (a new value on every render, as in `renderer={plotCanvas()}`, `toolbar={plotToolbar(...)}`, `zoom={plotZoom()}`, `legend={plotLegend(...)}`, or `tooltip={plotTooltip()}`, recreates it every render, so pass a value made once). `zoom`, `highlight`, `animation`, and `tooltip` take `plotZoom()`, `plotHighlight(...)`, `plotAnimation()`, and `plotTooltip(...)`, and are off when left out. `overlay`, `onZoomChange`, `onBrush`, and `onTooltipItemChange` call the latest prop each time. `legend` takes `true` (default), `false`, or `plotLegend(...)`. `onHiddenChange` calls the latest prop too; `onLegendClick` turns the items of a `plotLegend` legend into buttons, so it calls the latest prop only when set at creation (legend and hiding: the `flowact/chart` README), and so does `onPress` (pressing a point: the `flowact/chart` README). The `tooltipContent` snippet (`Snippet<[TooltipContext]>`, in place of the core function) mounts the tooltip content with this component's contexts, so `setContext` reaches it. Whether it is set is read when the plot is created. The plot height is the CSS variable `--fs-chart-height` (default 240px). A `$effect` inside the attachment calls `update`, and the attachment reads the props without a setter. `engine()` is the engine instance (Plot) |
| Graph prop changes | Mounts the `node` snippet (`GraphNodeArgs`: `record`, `index`) per node with the wrapper context. A node that leaves the drawn area is unmounted. `selection`, `filter` and `view` apply through `setSelection`, `setFilter` and `setView` without recreating the view. `view` compares by content, and each new `filter` function lays the graph out again, so keep it the same between renders. `onSelectionChange`, `onViewChange` and `onOpen` call the latest prop each time. The rest have no setter, so a change to any of `store`, `fields`, `nodeSize`, `label`, `locale`, `messages`, `kinds`, `marks`, `nodeText`, `undrawn`, `boxSelection`, `edgeEditor`, `nodeEditor`, or `palette` recreates it. With `marks`, drawn nodes are redrawn on every store change (PERT slack and critical). Compute node text inside the snippet in this case (for PERT, `text(record.id)` and `values`). |
| Record menus | `onMenu` of Gantt, Scheduler, TimelineView, Kanban, and Graph calls the latest prop. Whether it is set is read when the view is created |
| TimelineView prop changes | `preset` and `date` apply through `setPreset` and `setDate` from one `$effect` inside the attachment without recreating the view. Both are read in one effect and `setDate` is called after `setPreset`, so when both change together the view shows the new `date` instead of the date `setPreset` moved to at the viewport center. Setters do not call `onPresetChange` or `onDateChange`, so if only `preset` changes, the `date` prop does not follow the date the view moved to (read it with `engine().date`). `store`, `fields`, `lanes`, `periods`, `weekStart`, `zone`, `calendar`, `maxStack`, `undated`, `connection`, `locale`, `hourCycle`, `calendarSystem`, `label`, and `messages` have no setter and are read by the attachment, so a change recreates the view. An object built in a prop expression like `lanes={{ ... }}` is created anew whenever state the expression reads changes and recreates the view, so keep it in the script. Toolbar navigation comes through `onPresetChange` and `onDateChange`. When the received value updates the prop, the value is already shown, so the setter is not called again. The `tooltip` snippet (`Snippet<[TimelineViewTooltipContext]>`, in place of the core function) mounts the description box with this component's contexts. Whether it is set is read when the view is created. `selection` applies through `setSelection`. Selecting and opening are reported through `onSelectionChange` and `onOpen`. |
| Kanban prop changes | `columns`, `lanes`, `filter`, `sort`, `selection`, and `cardHeight` apply through setters without recreating the board. So scroll, selection, and focus stay. A change to `store`, `column`, `lane`, `rank`, `laneHeight`, `columnWidth`, `label`, `fields`, `messages`, `zone`, `calendar`, `timeEditorMessages`, `cardDate`, `cardEnd`, `locale`, `hourCycle`, `calendarSystem`, or `relations`, which have no setter, recreates it. Collapsing has no prop and changes through `engine().setCollapsed`. `editor` is read at creation |
| Card lifetime | When a card element first gets a record, an internal component that draws the `card` snippet current at that moment is `mount`ed. On reuse only the arguments change, and it redraws on the next flush. When the element goes away it is `unmount`ed |
| Kanban scene | The card view's `flush()` calls `flushSync()` so `kanbanScene` reads the changed card text. Call `kanbanScene` outside effects, for example in an event handler |
| Event content lifetime | With `event`, an internal component that draws the snippet is `mount`ed per event element. When an agenda row is reused only the arguments change, and it redraws on the next flush. When the scheduler discards the element it is `unmount`ed |
| Cell lifetime | A column with a snippet in `cells` becomes the grid's `mount`. When a cell starts showing a record, an internal component that draws the snippet is `mount`ed, and a new value changes that component's `$state.raw` and redraws on the next flush. When the cell leaves it is `unmount`ed. `mount` defers effects to the next flush, so for a cell that leaves before that flush (a cell the engine drew and discarded within one call, as with a `columnState` that changes column order and sort together), `flushSync()` runs the effects first, before `unmount`, so `onDestroy` runs. The same applies to cards, event content, editors, and dialog editors |
| editor | `mount`ed inside an internal component and drawn directly into the host element. Props are `value` (draft start value: the typed character, or the cell value if none), `typed`, `column`, `record`, and `onchange`, and the last value from `onchange` is used as the draft. The ARIA attributes the grid passes through the `aria` hook go on the control that was last focused inside the editor, and stay on that control even after focus leaves the editor. If no control inside the editor has been focused, they go on the first focusable element. Focus the grid gives goes to the control that has the ARIA attributes (or the first focusable element if none). So a control drawn later in front of the focused control does not take the name and invalid state. A key for which `ownsKey` is true does not commit or cancel. When editing ends it is `unmount`ed. For an editor that has no control when it opens and draws one later (a control under `{#if}` and similar), ARIA is attached when the control appears, and if the grid requested focus before that, focus is given too. If the first focusable element changes, ARIA is attached again by the same rule |
| Dialog editor | Kanban and Scheduler `editor` components are `mount`ed inside an internal component and drawn directly into an element inside the dialog. The dialog focuses the first focusable element present on open (the `autofocus` element if there is one). If there is no control on open, it focuses the first control that appears later. If focus has already moved inside the editor in the meantime, it does not move it. When the dialog closes (save, cancel, delete, card removal, engine destroy) it is `unmount`ed |
| Grid event order | `onQueryChange` is called only when the grid changes the query by tree or group collapse. Sort and filter are column state and come through `onColumnStateChange`. For one collapse, `onRowsChange` comes first and `onQueryChange` next |
| PivotPanel | The Grid pivot settings panel (`createPivotPanel`, `PivotPanelProps`). `columns`, `pivot`, and `columnState` apply through setters from a `$effect` inside the attachment, so the panel and its focus stay. A change to `locale`, `calendarSystem`, or `messages` recreates it. `onPivotChange` and `onColumnStateChange` are callback props. If the same `pivot` and `columnState` state as the grid is passed to both components, only the grid is recreated for each pivot the panel gives |
| FilterPanel | The Grid condition tree panel (`createFilterPanel`, `FilterPanelProps`). `columns` and `where` apply through the `$effect` inside the attachment, so the panel and its focus stay. A change to `support`, `messages`, or `icons` recreates it. An `onWhereChange` callback prop. Hold that value in state, pass it back as `where`, and put it in the grid's `columnState.where`: the panel is not redrawn and only the grid filters |
| First draw | `mount` does not run effects, so there is no engine right after `mount`. It exists after `flushSync()` or after the next microtask |
| Time value editors | `TimeEditor`, `TimeRangeEditor`, `DurationEditor`, `RecurrenceEditor`. Props match the core options (`TimeEditorOptions` and others). A range uses one `value: TimeRange` instead of core `start` and `end`. `value` is `$bindable`, so bind it with `bind:value`. When fully entered and the value differs, it updates `value` and calls `onChange` (the same name as the core option). If the received value is passed back as is (the same value through `changedValue`), the editor is not recreated, so focus and partly typed text stay. If a different value arrives, the editor is recreated to show it. A change to any other prop recreates it. `calendar` is a `WorkCalendar` instance and compares by object identity, so do not pass a new one with the same content. `messages` and the recurrence `start` compare by content. An object built in a prop expression like `messages={{ ... }}` is created anew whenever state the expression reads changes and recreates the editor. A new object spread with `{...options}` does not recreate if each prop value is the same. The host is a `span` with the attachment (a `div` for recurrence). `readOnly`, `recordZone`, `step`, `picker`, `dateGrid`, `months` (range), `shortcuts`, `locale`, and `calendarSystem` also pass through as props, same as the core options. `shortcuts` is a list of functions, so it is equal only while those functions keep their identity. `dateGrid` is a function and compares by object identity |
| Work calendar editor | `WorkCalendarEditor`. Props are the core options (`WorkCalendarEditorOptions`) and `value` (`CalendarSpec`) is `$bindable`, bound with `bind:value`. Every finished entry sets `value` and calls `onChange`. Passing back what it gave, or an equal calendar in new objects (the same calendar by `changedCalendar`), does not make the editor again, so focus and a half-typed form stay. Another calendar makes it again to show it. A change of any other prop (`label`, `readOnly`, `locale`, `hourCycle`, `calendarSystem`, `weekStart`, `weekNumbering`, `dateGrid`, `icons`, `messages`) makes it again. The host is a `div` with the attachment. |
| Record type | A template infers it from the props, and `mount(Grid<Task>, ...)` names it. A props type or `mount` without it takes any record. A component imported from its own file (`flowact/svelte/Grid.svelte`) infers it in `svelte-check` only, as `tsc` does not read `.svelte` files |

## Server rendering

The core is created in an attachment (`{@attach}`). The server render (`render` from `svelte/server`) runs no attachment or effect, so it emits the host element alone. Module load and component scripts use no DOM API.

## Build and consumption

The `.svelte` sources ship uncompiled, so your app needs a Svelte toolchain (`@sveltejs/vite-plugin-svelte` and similar) to compile them. Without one the build fails at the `.svelte` import. This keeps the package independent of the exact Svelte version you use. The peer is `svelte >=5.59`.

`tsc` alone checks the public types of `flowact/svelte`; `svelte-check` also checks the `.svelte` files.
