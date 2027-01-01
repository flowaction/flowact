# Migrating to 0.5

0.5.0 replaces names. The old ones are gone: there is no alias. TypeScript reports an old name in React, Svelte, and the plain functions. Without TypeScript, the options and arguments marked "throws" stop with an error that gives the new name. `timeMessages` and `onCollapseChange` do so only in React and the plain functions.

Two frameworks let some old names pass in silence:

- **Vue** reports an old prop or event in a template only with `strictTemplates: true` in `vueCompilerOptions`, and never in an `h()` call.
- **Angular** reports an old input, but takes an old output for an event of the page.

So search your templates for these events, which would never run:

| Old | New |
|---|---|
| `@end-reached`, `(endReached)` of VirtualScroller | `@reach-end`, `(reachEnd)` |
| `@sizes-commit`, `(sizesCommit)` of Resizable | `@sizes-change-end`, `(sizesChangeEnd)` |
| `@refuse`, `(refuse)` of FileUpload | `@reject`, `(reject)` |
| `@collapse-change`, `(collapseChange)` of Kanban | `@collapsed-change`, `(collapsedChange)` |

## Views

### Changes no type reports

Check these by hand.

| What | Before | Now |
|---|---|---|
| Grid, `onSelectionChange` and `getSelection()` | The selected ids are in `rows` | They are in `ids`, as in every other view. A cell range and a query selection keep their shape. A selection saved with `rows` still reads |
| Grid, `onSelectionChange` or `selection` given and `rowSelection` left out | Row selection was off, so the handler never ran and nothing was selected | Row selection is on. `rowSelection: false` turns it off. It stays off with `cellSelection` |
| Grid, `data-pin` on a cell, for a style sheet | `left`, `right` | `start`, `end` |
| Gantt and Chart, today line | Stands at the time the view was made | Follows the clock, or the time `now` gives |
| Kanban, `onCollapsedChange` | `{ kind, id, collapsed }`, the one that changed | `{ columns, lanes }`, every collapsed one |
| FileUpload, what `fileStatus` returns | `{ error }`, `{ done: true }` | `{ state: 'error', detail }`, `{ state: 'done' }`. The old fields throw |
| A checkbox row of a menu, held in a variable | `onCheckedChange` | `onChange`. The old one never runs |
| Refusals | The cause is in `reason` or `refused` | It is in `kind`. A branch on the old key never matches |

The first day of the week is the same as before: Monday unless `weekStart` says otherwise. Some guides of the Grid, Gantt and Kanban said Sunday.

### React, Vue, Svelte, Angular

Every option below has the same name as a prop or input. A core callback `onName` is the event `name` in Vue and the output `name` in Angular. The handles of `Gantt`, `Scheduler` and `TimelineView` carry the record type: `useRef<Gantt<Task>>(null)`.

### `flowact/grid`

| Old | New | Example |
|---|---|---|
| `pin: 'left'`, `pin: 'right'` (throws) | `'start'`, `'end'` | `{ id: 'name', header: 'Name', value, pin: 'start' }` |
| `pinColumn(id, 'left')` (throws) | `pinColumn(id, 'start')` | `grid.pinColumn('qty', 'end')` |
| `selection.rows` | `selection.ids` | `onSelectionChange: ({ ids }) => show(ids)` |
| `setSelection({ rows, anchor, ranges })` | a list of ids, or what `getSelection` gave | `grid.setSelection(['a', 'b'])` |
| `timeMessages` (throws) | `timeEditorMessages` | `timeEditorMessages: { incomplete: 'Enter the whole value' }` |
| `grid.getSheet(format, options)` | `gridSheet(grid, { format, ...options })` | `gridSheet(grid, { format: 'csv' })` |
| `rowCap` | none, it was for the Gantt alone | |

A column state saved with `left` and `right` pins still reads, and is saved with `start` and `end` from then on.

### `flowact/gantt`

| Old | New | Example |
|---|---|---|
| `today: time` (throws) | `now` | `now: () => time` |
| `today: null` (throws) | `today: false` | `today: false` |
| `ganttSheet(gantt, 'csv', options)` (throws) | `ganttSheet(gantt, { format, ...options })` | `ganttSheet(gantt, { format: 'csv' })` |
| `assignmentColumn(fields, resources, 'Who')` (throws) | `{ header }` | `assignmentColumn(fields, resources, { header: 'Who' })` |
| `wbsColumn(store, fields, 'No.')` (throws) | `{ header }` | `wbsColumn(store, fields, { header: 'No.' })` |
| `formatDuration` | `formatWorkDuration` | `formatWorkDuration(720)` |
| type `EditRefusal` | `GanttRefusal` | `refused: (refusal: GanttRefusal) => text[refusal.kind]` |
| type `Gantt` | `Gantt<R>` | `let gantt: Gantt<Task>` |

### `flowact/scheduler`

| Old | New | Example |
|---|---|---|
| `weekStart: 'MO'` (throws) | 0 for Sunday to 6 for Saturday, as in the other views | `weekStart: 0` |
| `hiddenWeekdays: ['SA', 'SU']` (throws) | the same numbers | `hiddenWeekdays: [6, 0]` |
| `period: (date, weekStart)` with a weekday name | `weekStart` is a number | `period: (date, weekStart) => range(date, weekStart)` |
| `startOfWeek(time, 'SU')` | `startOfWeek(time, 0)` | `startOfWeek(time)` |
| `scheduler.view`, `.date`, `.range`, `.rangeTitle` | `getView()`, `getDate()`, `getRange()`, `getRangeTitle()` | `const { from, to } = scheduler.getRange()` |
| `occurrences(source, window)` | `eventOccurrences` | `eventOccurrences(source, { from, to })` |
| `{ refused: 'rdate' }` | `{ kind: 'rdate' }` | `if ('kind' in result) say(result.kind)` |
| type `EditRefusal` | `SchedulerRefusal` | |
| `timeMessages` in `SchedulerGridViewContext` | `timeEditorMessages` | |
| type `Scheduler`, `setFilter<T>` | `Scheduler<R>` | `let scheduler: Scheduler<Visit>` |

### `flowact/timeline-view`

| Old | New | Example |
|---|---|---|
| `timeline.preset`, `.date`, `.range`, `.rangeTitle` | `getPreset()`, `getDate()`, `getRange()`, `getRangeTitle()` | `timeline.getPreset()` |
| `timeMessages` (throws) | `timeEditorMessages` | `timeEditorMessages: { incomplete: 'Enter the whole value' }` |
| type `TimelineView`, `setFilter<T>` | `TimelineView<R>` | `let timeline: TimelineView<Task>` |

### `flowact/kanban`

| Old | New | Example |
|---|---|---|
| `onCollapseChange` (throws) | `onCollapsedChange`, with every collapsed column and lane | `onCollapsedChange: (collapsed) => save(collapsed)` |
| `kanban.on(event, listener)` | the option of that event | `onMove: ({ ids, to }) => save(ids, to)` |
| `kanban.board` | `kanban.getBoard()` | `kanban.getBoard().cell('todo')` |
| `refusal.reason` | `refusal.kind` | `onMoveRefused: ({ refusal }) => say(refusal.kind)` |
| types `ColumnDef`, `LaneDef` | `KanbanColumn`, `KanbanLane` | `const columns: KanbanColumn[] = []` |

### `flowact/chart`

| Old | New | Example |
|---|---|---|
| `today: time` (throws) | `now` | `now: () => time` |
| `today: null` (throws) | `today: false` | `today: false` |

### `flowact/data`

| Old | New | Example |
|---|---|---|
| `refuseWhere(...)` with `reason` | `kind` | `refuseWhere(where, support)?.kind` |
| type `Refusal` | `SaveRefusal` | `const refused: SaveRefusal[] = []` |

### `flowact/scheduling`

| Old | New | Example |
|---|---|---|
| `ScheduleRefusal.reason` | `.refusal` | `if (error instanceof ScheduleRefusal) say(error.refusal.kind)` |
| `LevelRefusal` of kind `schedule`, its `reason` | `.refusal` | `if (refusal.kind === 'schedule') say(refusal.refusal.kind)` |

## UI kit

The props have the same new names in React, Vue, Svelte, and Angular. The examples are in React. An event follows its framework: `onReachEnd` is `@reach-end` in Vue and `(reachEnd)` in Angular.

### Props

| Where | Old | New | Example |
|---|---|---|---|
| Badge, Tag, InputGroupAddon | `look` | `variant` | `<Badge variant="soft">New</Badge>` |
| FileUpload | `onRefuse` | `onReject` | `<FileUpload onReject={(files) => show(files)} />` |
| FileUpload | `statusOf` | `fileStatus` | `<FileUpload fileStatus={(file) => status[file.name]} />` |
| PromptInput | `fileState` | `fileStatus` | `<PromptInput fileStatus={(file) => status[file.name]} />` |
| PromptInput | `accept` takes a text | `accept` takes a list too | `<PromptInput accept={['image/*', '.pdf']} />` |
| FileUpload | `hint` | `description` | `<FileUpload description="Up to 5 MB each" />` |
| Resizable | `onSizesCommit` | `onSizesChangeEnd` | `<Resizable onSizesChangeEnd={save} />` |
| VirtualScroller | `onEndReached` | `onReachEnd` | `<VirtualScroller onReachEnd={loadMore} />` |
| ToggleGroup | `spacing` | `gap` | `<ToggleGroup gap={2} />` |
| Indicator | `placement` | `position` | `<Indicator position="bottom-end" />` |
| Toaster | `shortcut={null}` | `shortcut={false}` | `<Toaster shortcut={false} />` |

### Data and types

| Where | Old | New | Example |
|---|---|---|---|
| The file status, done | `{ done: true }` | `{ state: 'done' }` | `fileStatus={() => ({ state: 'done' })}` |
| The file status, failed | `{ error: 'No connection' }` | `{ state: 'error', detail: 'No connection' }` | `fileStatus={() => ({ state: 'error', detail: 'No connection' })}` |
| A checkbox row of a menu | `onCheckedChange` | `onChange` | `{ type: 'checkbox', label: 'Ruler', onChange: setRuler }` |
| A radio group of a menu | `options` | `items` | `{ type: 'radio', value, onChange, items: [{ value: 'fit', label: 'Fit' }] }` |
| Type | `RefusedFile` | `RejectedFile` | `import type { RejectedFile } from 'flowact/react'` |
| Type | `FileRefusal` | `FileRejectionReason` | `import type { FileRejectionReason } from 'flowact/react'` |

`FileStatus` is one type for FileUpload and PromptInput. A `progress` without a `state` still means that the file is on its way.

### Imports

`flowact/ui` and `flowact/dom` export only what their READMEs list. The rest was never documented. It is in [internal entries](compatibility.md#internal-entries) that no version promises anything about.

| Where | Old | New | Example |
|---|---|---|---|
| `flowact/ui`: the `*Part` definitions, `*_CSS`, `*_STYLE`, `*_CLASS`, `*_PROPS` and `*_MESSAGES` constants, except `SELECT_MESSAGES`, and the state helpers | `flowact/ui` | None. Use the components and `messages` | `import { Badge } from 'flowact/react'` |
| `flowact/dom`: `adoptStyle` | `flowact/dom` | `flowact/ui-css` | `import { adoptStyle } from 'flowact/ui-css'` |
| `flowact/dom`: what the views are built with, such as `announce`, `activeIn`, `rootOf`, `placeInOrder`, `edgeScroll`, `holdPan`, `createTooltip`, `dropZone`, `watchMenu`, `reportFault`, `paintedColor`, `sceneColor`, `LONG_PRESS_MS` | `flowact/dom` | `flowact/dom/internal`, for a view of your own. Pin the version | `import { announce } from 'flowact/dom/internal'` |
