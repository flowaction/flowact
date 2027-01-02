# flowact/gantt

A Gantt view that draws the DOM directly, without a framework. The left side is a tree-mode `flowact/grid`, the right side is a timeline drawn with `flowact/timeline`, and the two panes share one row axis and one scroll position. Data comes from a `flowact/data` store. Dates and the critical path come from `flowact/scheduling`. Edits that move, stretch, and link bars with pointer and keyboard are saved as one store transaction.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/gantt`.

| ocean light | midnight dark |
| --- | --- |
| ![Gantt with resource load, ocean light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/gantt-with-resource-load-ocean-light.png) | ![Gantt with resource load, midnight dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/gantt-with-resource-load-midnight-dark.png) |

| sunset light | plum dark |
| --- | --- |
| ![Gantt, sunset light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/gantt-sunset-light.png) | ![Gantt, plum dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/gantt-plum-dark.png) |

More samples and presets are in the [Gantt gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#gantt).

## First example

Two tasks on a calendar of five working days. The page holds `<div id="app" style="height: 360px"></div>`. The view fills it, so it needs a height.

```ts
import { createStore } from 'flowact/data';
import { createGantt } from 'flowact/gantt';
import { minuteFromCivil, WorkCalendar } from 'flowact/scheduling';

const at = (month: number, day: number) => minuteFromCivil({ year: 2027, month, day });
const store = createStore({
  getId: (task) => task.id,
  records: [
    { id: 1, name: 'Draw the plan', start: at(3, 1), end: at(3, 5) },
    { id: 2, name: 'Build it', start: at(3, 8), end: at(3, 19) },
  ],
});
const day = [[9 * 60, 17 * 60]] as const; // work from 9:00 to 17:00, in minutes

createGantt(document.querySelector<HTMLElement>('#app')!, {
  store,
  fields: { name: 'name', start: 'start', end: 'end' },
  calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }), // Sunday first
  columns: [{ id: 'name', header: 'Task', value: (task) => task.name, width: 200 }],
  gridWidth: 200,
});
```

## API

```ts
const gantt = createGantt(container, {
  store,                                  // data Store. User records as they are
  fields: {                               // TaskFieldMap (the same mapping as autoSchedule, time fields allowed) plus view-only fields. baseline can also be a time field
    start: 'start', end: 'end', duration: 'duration', kind: 'type', parent: 'parent',
    predecessors: 'preds', constraint: 'constraint', calendar: 'calendar',
    secondConstraint: 'limit',            // optional. A second dated constraint held together with constraint, such as finish no later than. The task detail editor edits it
    name: 'text', progress: 'progress',   // progress is 0..1. name, progress, kind, parent, constraint, calendar take a key or a RecordField accessor
    baselineStart: 'plannedStart', baselineEnd: 'plannedEnd',
    deadline: 'dueAt',                    // time field allowed. A date-only value means the end of that day
    assignments: 'team',                  // assignment list. Key or AssignmentField accessor
    projectKey: 'project',                // optional. Which project the record belongs to. Key or (r) => string|number. Read only (Several projects)
    rollup: 'rollup',                     // optional. Also draws dated tasks and milestones on ancestor summary rows. Key or (r) => boolean. Read only
    hasUnloadedChildren: 'hasChild',      // optional. Record with children not yet in the store. Key or (r) => boolean. Read only (Branch loading section)
  },
  calendar,                               // required. The work calendar of every task without its own. Non-working shading also uses this calendar
  calendars,                              // per-task calendars (optional)
  resources: { records, name, calendar, capacity }, // assignment targets (optional). capacity gives a number or intervals with units of their own. Read once at creation. Turns on the load panel below the timeline
  inheritCalendar: true,                  // a task without a calendar is drawn with its ancestor summary's calendar (default false)
  columns,                                // ColumnDef for the left grid. `headerBands` raises the chart head by that much
  treeColumn: 'name', label: 'Tasks', rowHeight: 32, gridWidth: 400,
  headerFilters: true,                    // filter row below the left grid header (same as flowact/grid)
  columnState: saved, onColumnStateChange: (state) => save(state), // restores left grid column state and reports changes (grid column state section)
  calculatedColumns: gridCalculated(),                     // the user makes columns out of others, kept in columnState (calculated columns section of the grid README)
  bands: gridBands(),                     // the user collapses and moves the header bands of the table (header bands section of the grid README)
  selection: ['t1', 't2'],                // optional. Given, it is controlled: gestures are only reported, and setSelection applies them (selecting and opening section)
  onSelectionChange: ({ ids }) => save(ids), // the tasks the user picked. Not called for a setSelection change
  stickyParents: true,                    // open parents stay at the top of both panes while their rows scroll (default false, see Parents that stay)
  linkSelection: true, onLinkSelectionChange: ({ ids }) => show(ids), // lets the user choose and delete links (default false, see Editing). ids are `<successor id>:<index in its predecessors>`. getLinkSelection and setLinkSelection read and set them
  loadSelection: true, onLoadSelectionChange: (cell) => show(cell), // from a load cell to its tasks (default false, see The tasks of a load cell). `cell` is { resource, start, end, load, available, over, ids } or null. getLoadSelection and setLoadSelection
  collapsed: saved, onCollapsedChange: (rows) => save(rows), // the rows collapsed at creation, and each collapse or expand by the user (Collapsed rows section)
  editor: taskEditor,                     // task detail dialog (Task detail editor section). Without it, none opens
  onMenu: ({ record, part, x, y, event }) => (event.preventDefault(), menu(record, x, y)), // a right click, a long press, and Shift+F10. The app draws the menu
  onOpen: ({ id, record, part, event }) => panel(record), // a double click and Ctrl/Cmd+Enter. part is 'row' for a grid row, 'item' for a bar
  zoom: 'day',                            // a name in zoomLevels. The default list ZOOM_LEVELS is hour, day, week, month, quarter, year
  zoomLevels: ZOOM_LEVELS,                // ZoomLevel list from flowact/timeline, finest first. Default ZOOM_LEVELS (quarter is removed for calendars without quarters)
  scaleText: (cell) => undefined,         // optional. The app's own text of a header cell (Header text and fiscal year section)
  fiscalYearStart: 1,                     // month quarters and years start from, 1 to 12. Default 1 (January)
  weekStart: 1,                           // weekday where week cells and task grid date grid rows start. 0 is Sunday, default 1 (Monday)
  dateGrid,                               // optional. dateGrid from flowact/time-editor. Adds a date grid button to task grid date and time editors (Task grid time editing section)
  segmentedInput,                         // optional. segmentedInput from flowact/time-editor. The suite's own date sections in the task grid and in taskEditor
  rowShading: true,                       // shades the row of a task by the task's own calendar (default false, every row by calendar)
  timeRange: { from, to },                // a fixed start and end of the time axis, each optional. Default: the range of the data
  hideNonWorking: true,                   // hides bottom-row cells with no working minutes in calendar at width 0. Dates and schedule are unchanged. A bar whose time is all hidden gets a milestone-width mark at the collapsed x
  workDay: { hoursPerDay: 8, daysPerWeek: 5 }, // the day the accessible names count work lengths with. This is the default
  decimalDuration: 'd',                   // writes durations as 1.5d instead of 1d 4h ('h' gives 12h). Display only (Decimal duration section)
  critical: true, slack: true,            // critical path highlight, free slack display. critical: { slack: 480 } or 'longest-path' chooses what counts (Reading the plan section)
  constraints: true,                      // constraint date marks, conflict bar marks (default false)
  conflictChoices: true,                  // a dialog asking to remove or move when a drop is refused for breaking a constraint (needs scheduler, default false. Editing section)
  project: { start },                     // reference point for the critical path. Default is the earliest start
  now: () => clock(),                     // the time of the today line, a wall-clock minute in zone, read again each minute. Default is the clock
  today: false,                           // hides the today line. Default is true
  markers: [{ at, end, label: 'Release', description: '...', className: 'release' }], // vertical lines or ranges at arbitrary times (Markers section)
  layers: [{ after: 'bars', render: ({ el, tasks, range, xOf }) => draw(el, tasks) }], // timeline layers the consumer draws (Timeline layers section)
  alternative: plan.tasks,                // optional. Alternative schedule. Not written to the store. Drawn over the baseline slot (What-if section)
  zone: 'Asia/Seoul',                     // zone used to show, compute, and store time fields. Default is the runtime zone. Pin a project edited by several people to the project zone
  locale: 'de-DE',                        // optional. BCP 47 locale for scale text and task grid date and time cell text (Date and time text section)
  hourCycle: 'h23',                       // optional. 12 or 24 hour
  calendarSystem: 'persian',              // optional. Intl calendar for that text, and the boundary for month, quarter, year scale cells
  messages: { bar: (b) => '...' },       // replaces some strings. Default is DEFAULT_MESSAGES. units are the duration unit letters
  gridMessages: { retry: '...' },        // replaces some left task grid strings (GridMessages from flowact/grid)
  timeEditorMessages: { nonWorking: '...' }, // replaces some task grid time cell editor strings (TimeEditorMessages from flowact/time-editor)
  scheduler,                              // successor task preview during drag. An autoSchedule result or an object with the same preview (worker allowed)
  summaryDates: 'stored',                 // summary bars with start and end. 'stored' uses the stored dates, 'rollup' the descendant span. Default is 'stored' with a scheduler, 'rollup' without
  groupBy: [{ value: (r) => r.team ?? null }], // optional. Groups rows in the same form as Grid `query.groupBy`. Read only
  create: (values) => ({ id: newId(), ...values }), // optional. Builds a record from values typed in the input row at the end of the task grid (New task input row section)
  totals: ganttTotals([{ label: 'Tasks', value: (list) => list.length }]), // optional. A value per day, week, or month under the chart (Totals under the chart section)
  overview: ganttOverview(),              // optional. The whole plan small over the chart (Overview strip section)
  barJumps: ganttBarJumps,                // optional. Buttons to the bars out of view (Bars out of view section)
  stickyContent: true,                    // optional. Keeps barContent in the part of a bar in view. Default false
  clipboard: taskClipboard,               // optional. Copies, cuts, pastes, and duplicates tasks (Copying and moving tasks section)
  createCopy: (task) => ({ ...task, id: newId() }), // the record a paste of `clipboard` adds for a copied one
  connection,                             // optional. Result of flowact/data connect. If the provider has loadRows, children load on expand (Branch loading section)
  readOnly: (r) => r.source === 'jira',   // true locks the whole Gantt, a function locks the records it answers true for (locking edits section)
  canDrop: ({ record, to }) => true,      // whether the dragged record may take that place (locking edits section)
  dropIn: ({ data, to, row }) => record,   // the record for an element dragged in from outside, or null
});
gantt.setZoom('week', clientX);           // keeps the time at clientX in place. If omitted, the timeline center. Until the pane is scrolled, the next zoom goes by the same time, so out and back shows the same dates
gantt.zoomIn(); gantt.zoomOut();           // given clientX, pins the time at that point like setZoom
gantt.getZoom();                          // current zoom level name
gantt.fit(); gantt.fit(ids);              // the whole plan, or these tasks, across the whole timeline (Zoom to fit section)
gantt.setCollapsed(id, true); gantt.isCollapsed(id);
gantt.getCollapsed(); gantt.setCollapsed(rows); // every collapsed row as plain data, and back
gantt.collapseAll(); gantt.expandAll();
gantt.focusBar(id);                       // scrolls the bar into view and focuses it
gantt.scrollToRecord(id);                 // scrolls the task's row and bar into view. Focus stays. false when no row shows it
gantt.xOf(t); gantt.timeAt(x);            // timeline content coordinate and time
gantt.scrollToTime(t);                    // scrolls that time to the timeline's start edge. Past the scale it clamps to the end
gantt.getColumnState(); gantt.setColumnState(state);
gantt.getSelection(); gantt.setSelection(ids); // the picked tasks. setSelection drops ids it does not hold and does not call onSelectionChange
gantt.setMarkers(list);                   // replaces the marker list. Drawn in the next frame
gantt.setLayers(list);                    // replaces the layer list. Drawn in the next frame
gantt.setAlternative(tasks);              // replaces the alternative schedule. null clears it. Emits a notice
gantt.setCalendars({ calendar, calendars }); // replaces the work calendars in force. Writes no date
gantt.setBaselines(list);                // replaces the baselines drawn. undefined draws the pair alone
gantt.getSchedule();                      // the plan of the store now: slack and early and late dates per task, conflicts for the plan. Writes nothing
gantt.recalculate();                      // full schedule computation. Writes only records whose dates change, in one transaction. Returns the changed count
gantt.destroy();

ganttSheet(gantt, options);              // task grid as a Sheet from flowact/export. options are SheetOptions (format, column choice, cell style). Separate export. Excel sheet section
```

- Store changes are batched to the next animation frame, which updates spans, scale, and drawing. `setMarkers` and `setAlternative` also update the scale in that frame. Keyboard and pointer input (`keydown`, `pointerdown`, `dblclick`) and `focusBar` first draw the pending frame, if any, so they act on the changed data. If that frame removed the input's target element (for example, a segment bar that disappeared because the task is no longer split), the input stops in the capture phase at the Gantt root (`stopPropagation`). So it reaches neither the handlers inside the Gantt nor the host app's `document` and `window` bubble listeners. `document` and `window` capture listeners, which run before the root, do receive it.
- `xOf`, `timeAt`, `setZoom`, `zoomIn`, `zoomOut`, and Ctrl+wheel zoom do not draw the pending frame. They use the scale the screen drew last. Called in the same frame that changed the store, they read a scale one frame old (the range and origin before it widened for new dates). If you need the changed scale, call them after the next frame. The timeline `+`, `=`, `-` zoom keys are `keydown`, so they draw the frame first.
- Zoom callback. Only a level the user moved to with the `+`, `=` and `-` keys or Ctrl and the wheel is reported through `onZoomChange`, for an app that draws its own zoom control to follow. `setZoom`, `zoomIn` and `zoomOut` do not call it, because the caller already knows the value, and at an end of `zoomLevels` the level does not move, so there is nothing to report. This is the same rule as Scheduler `navigate` and Timeline view `onPresetChange`.
- Scale head cells. A cell reaching past an end of the scale (such as the first month cell of a range that starts mid-month) is cut to the scale, and text that does not fit the cut cell is hidden rather than shown in part. Labels stick to the timeline pane's start edge (`position: sticky`), so a cell whose start scrolled out of view still shows its label at the view start.
- Text helpers. `formatMinute(t)` writes the locale-free `YYYY-MM-DD HH:mm` used in accessible names. `formatWorkDuration(work, minutesPerDay = 480)` writes working minutes like `2d 4h 30m` (zero parts are dropped, and 0 is `0m`). The default `DEFAULT_MESSAGES` writes dates and durations with these two. `formatDecimalDuration(work, unit, minutesPerDay = 480)` writes the same duration as one unit and a decimal (`1.5d`, `2.25h`, see Decimal duration below).
- The type of the `createGantt` options is `GanttOptions<R, U>` (`U` is the resource record), and the type of `fields` is `GanttFields` (`TaskFieldMap` plus `name`, `progress`, `baselineStart`, `baselineEnd`, `baselines`, `deadline`, `projectKey`, `rollup`, `hasUnloadedChildren`). `GanttLink` (`id`, `source`, `target`, `type`, `lag`, and `lagUnit` where it is not work) is one link read from `predecessors`, and message functions receive its `type`. `TaskSpan` (`kind`, `start`, `end`, `single`, `segments`) is the time of one bar, and `BarInfo` uses its `kind`, its `single`, and the segment count.
- To export tasks as `.ics` for calendar apps, pass the same `fields` and `zone` to `icsTasks` in [`flowact/icalendar`](https://github.com/flowaction/flowact/blob/main/packages/icalendar/README.md#gantt-tasks). It only builds a string, with no external requests. For a task with an empty `end` field, passing `calendar` (the `WorkCalendar` given to the Gantt) as well exports the end the Gantt draws from `duration`. Without `calendar`, only the start is exported.
- The type of `scheduler` is `GanttPreviewer` (`preview(write)` returns a `Preview` or a Promise of one). The result of `autoSchedule` fits as is.
- The reason for refusing an edit is `GanttRefusal`. It adds `{ kind: 'duplicate' }` (a link of the same type already exists), `{ kind: 'self' }` (a link to itself), and `{ kind: 'subtree' }` (moving a row under itself) to the scheduling `Refusal`. `messages.refused(refusal, name)` turns it into text. The `kind` of `GanttRefusal` may gain members in a minor release. Give a `switch` over one a `default` branch that refuses or skips what it does not know ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).
- The shapes message functions receive are `BarInfo` (one bar), `SegmentInfo` (one split task segment), `LinkInfo` (one link's name, type, and lag, `lagUnit` where it is not work, and `unscheduled` if the task at the other end has no dates), `LoadInfo` (one load cell), and `RowPlace` (`'before'`, `'after'`, `'into'`, a row move position).

## Zoom to fit

`fit()` shows every dated task across the whole timeline, and `fit(ids)` shows the tasks you name.

```ts
document.querySelector('#fit').onclick = () => gantt.fit();
document.querySelector('#fit-selected').onclick = () => gantt.fit(gantt.getSelection());
```

- It takes the finest level of `zoomLevels` the tasks fit at and widens its cells until they fill the pane, with 24px free at each side. A span too long for the last level narrows that level's cells. Nothing is wider than at the first level, so one short task stands in the middle.
- `getZoom()` then names that level. `zoomIn`, `zoomOut`, `+`, `-` and Ctrl+wheel go to the next level out of the fitted width, and `setZoom` with the same name gives the level its own width back. An output without a `zoom` of its own draws the width on screen.
- With `ids`, the first of those tasks in the rows comes into view. A fixed `timeRange` cuts what lies outside it.
- It returns false and moves nothing when none of the tasks has dates. It does not call `onZoomChange`, and it does not follow a later resize or edit: call it again.

## Date and time text

- If any of `locale`, `hourCycle`, `calendarSystem` is given, scale header text and task grid date and time cells without `format` (`time` columns, `type: 'date'` columns) become `Intl` text. With none of the three, text is numeric (`2026-11`, `08`) and cells are ISO 8601. A missing locale falls back to the runtime default. A missing hour cycle falls back to the locale default.
- Scale text is the `flowact/time` `dateText` text of the cell start time. year shows the year. month shows the year and the short month name (`Nov 2026`). week shows the month and day of the start day. day shows the day. hour shows the hour (`9 AM` for `h12`, `09` for `h23`). minute shows the hour and minute. quarter shows the year text followed by `Q` and that calendar's quarter number (locale digits). Task grid cells use the same text as the `flowact/grid` `locale` (Grid README date, time, and number text section). Numbers in `type: 'number'` columns are `Intl.NumberFormat` text per the Grid rules.
- Calendar. Scale text, scale cell boundaries, and grid cells use one calendar. With `calendarSystem`, that id. Without it, the `Intl` default calendar of `locale` (or of the runtime locale if `locale` is absent), for example `persian` for `fa-IR` and `gregory` for `en-US`. The Gantt also passes this calendar to the grid, so cell text and scale cells agree (the same rule as the standalone Grid default). With none of the three, Gregorian numeric text.
- If that calendar is not Gregorian (`gregory`, `iso8601`), month, quarter, and year scale cells start at that calendar's boundaries as set by `flowact/data` `bucketStart` (`calendarSystem` of `flowact/timeline` `timeScale`). Drag and keyboard moves that use that row as the snap unit also snap to those boundaries. Stored values stay Gregorian wall clock.
- Calendars outside the quarter list (`hebrew`, `chinese`, `dangi`, `ethiopic`, `ethioaa`, `coptic`, and others, from `calendarSystem` or from a locale default such as `he-IL-u-ca-hebrew`). The `quarter` level is removed from the default `ZOOM_LEVELS`. If the consumer `zoomLevels` has a quarter row or the initial `zoom` is `'quarter'`, creation throws a RangeError (a `zoom` name not in `zoomLevels` throws a RangeError at creation in any calendar). An id Intl does not know, and a step of 2 or more on a calendar row, also throw a RangeError at creation, not when the zoom changes.
- Only screen text changes. Stored values, copy and paste text, accessible names, and live messages (`messages`, default `formatMinute`) stay the same. The same day-zoom edit saves the same record with or without the options.
- Formatters are built at creation. All three are options that recreate the Gantt when changed (wrapper table `recreate`). The `calendar` and `calendars` options are work calendars (`WorkCalendar`), not this calendar system.

## Header text and fiscal year

`scaleText` writes a header cell in the app's words, and `fiscalYearStart` starts quarters and years at another month.

```ts
import { minuteFromCivil } from 'flowact/scheduling';

const kickoff = minuteFromCivil({ year: 2026, month: 3, day: 2 }); // a Monday, as the week cells start
createGantt(container, {
  store, fields, calendar,
  zoom: 'quarter',
  fiscalYearStart: 4,                                              // 2026/27 Q1 is April to June 2026
  scaleText: ({ unit, start, end }) =>
    unit === 'week' && start >= kickoff ? `Week ${(start - kickoff) / (end - start) + 1}` : undefined,
});
```

- `scaleText` is called for each header cell on screen with `{ unit, step, start, end, text }`. `start` and `end` are the whole cell, also where the axis cuts it, and `text` is what the Gantt would show. Undefined keeps that text, and an empty string leaves the cell blank. It writes the output too. Return the same text for the same cell. A new function takes effect with `update({ scaleText })`, and the wrappers do that for you.
- `fiscalYearStart` moves the quarter and year cells, and month cells of a `step` past 1, in the header, in what a drag snaps to when such a row is the bottom one, and in the output. Month, week and day cells stay. The text names both years a fiscal year touches: `2026/27`, `2026/27 Q1`. Use `scaleText` for another form, such as `FY27`.
- A row of `zoomLevels` can carry a `fiscalYearStart` of its own, for a level with calendar years beside one with fiscal years.
- A value that is not a whole number from 1 to 12, and any value past 1 with a calendar that is not Gregorian, throws a RangeError at creation.
- The [Timeline view](https://github.com/flowaction/flowact/blob/main/packages/timeline-view/README.md#header-text-and-fiscal-year) takes the same two options.

## Parents that stay

`stickyParents: true` keeps an open parent at the top of the task grid and the timeline while its tasks scroll under it. With several levels the outer parents stay above it, one row each, and the end of a branch pushes its parent away.

```ts
createGantt(container, { store, fields, calendar, stickyParents: true });
```

- Group rows of `groupBy` stay the same way, above the parents in them.
- The row that stays is a copy for the eye, hidden from a screen reader. The row itself keeps its place, its `aria-rowindex`, and its edits. A press on a copy goes to the row: its bar takes the focus from the timeline, its cell from the task grid. A press on the arrow in the task grid shuts the branch.
- A focused row, a focused bar, and a task brought into view never stand under the parents that stay. They take at most half the height of the rows, outer parents first.
- In the timeline a copy shows what the row draws: its bar, baselines, deadlines, and shading. Links and the app's own `layers` are left out, and `barContent` is copied as plain elements, so what a `canvas` holds is missing there.
- A row or a link dropped on a copy goes to the parent it stands for. The output does not change.

## Icons

Buttons and toggles draw `currentColor` inline SVG icons instead of text symbols (`aria-hidden`; the button carries the name). The names drawn are the same as the grid's (`icons` is passed to the grid). The `icons` option (`Partial<Record<IconName, string>>`, SVG path data or an SVG fragment) overrides some names. A missing name takes the preset icon set that `applyPreset` put on an ancestor root, and without one the default `line`. Size is `--fs-icon-size` and stroke width `--fs-icon-stroke`. Changing the preset redraws the attached icons. The option is read at creation, so changing it in a wrapper recreates the view.

## Rows in the first HTML

`ganttFirstView(options)` gives the rows as an HTML table for a page a server sends, and the framework components do it with `firstView`. See [`flowact/first-view`](https://github.com/flowaction/flowact/blob/main/packages/first-view/README.md).

## Strict CSP

Strict CSP support: works under `style-src 'self'`. No inline styles. The default CSS is not a `<style>` element but a `CSSStyleSheet` added once per root and text to `adoptedStyleSheets` of the container's root node (the document or a shadow root), and positions and sizes are written through CSSOM (`el.style`). So the rules also reach a container inside a shadow root. Destroying one instance keeps the rules another instance on the same root uses. The Svelte wrapper sets the host height through CSSOM, not a `style` attribute in its markup.

## Bar color and content

`barColor` returns the color of one record. The value is an item color name (`--fs-item-<color>`) or any CSS color, and without one the theme's color is used. It has the same shape as `groups.color`, which colors a scheduler event.

- The color returned is the bar's line color, and the body is that color mixed into the page background by `--fs-gantt-bar-mix` (38% by default). The same rule as a scheduler event and a timeline view item.
- One color reaches the bar's border, the progress fill, a split task's segments, a milestone's diamond, a summary's band and marks, a rollup mark over a summary, and the SVG, PDF, and PNG output of `ganttScene`. The progress of a colored bar has opacity 1, a summary 0.45.
- It writes the `data-color` attribute and the `--fs-gantt-color` variable on the element it draws. Use those two to style further in CSS. Under forced colors the system colors still win.
- With `time.critical` at `'outline'`, the default, the critical color does not cover a critical bar and only thickens the border, so the app's color still shows. With `'color'` it covers the bar, so the app's color is hidden and nothing but the color tells a critical bar apart.

`barContent` draws the content of one bar. Its shape is `(el, ctx) => BarContent`, the same as the scheduler's `eventContent`, and `ctx` is a `BarContentContext` (the record and its `BarInfo`).

- `el` is a box the Gantt makes inside the bar, over the progress fill. It takes no pointer events, so a press on it still starts the bar's drag.
- Reusing the same bar element calls `update` again. When that element moves to another task, scrolls out of view, or the Gantt is destroyed, `destroy` is called once. A view is made only for a drawn bar, so 100,000 records make only as many as are shown.
- The content is hidden from the accessibility tree (`aria-hidden`). A bar's name stays `messages.bar`, so text the app draws neither changes the name nor is read twice. Put what a screen reader must say in `messages.bar`.
- Text color. The default text color of `el` is `--fs-on-primary`, which passes WCAG 4.5:1 over the bar's color. On a split task and on a bar given a `barColor` it stays the page text color, because the body there is a color mixed into the page background and the space between segments is the page. An `el.style.color` the app sets wins.
- Output. A scene cannot read the screen's elements, so `ganttScene` draws the same content through its `bar` option (the output section). Without it only the bar goes out.
- The wrappers take it the way they take the content of other views: the React `renderBar` prop, the Vue `bar` slot, the Svelte `bar` snippet, and the Angular `<ng-template fsGanttBar let-record>`.

```ts
createGantt(el, {
  store, fields, columns, calendar,
  barColor: (t) => t.color,                       // 'violet', '#b45309', 'rgb(13, 148, 136)'
  barContent: (box) => {                          // the content of one bar
    const write = (c) => void (box.textContent = c.record.name);
    return { update: write, destroy: () => {} };
  },
});
```

## Description box

`tooltip` draws the description box of the bar the pointer rests on, or of the one the keyboard holds. Without it there is no box, and the bar's `title` attribute and accessible name are the ones they were. The shape is `barContent`'s, `(box, ctx) => { update, destroy }`, and `ctx` is a `GanttTooltipContext` (the record, its `BarInfo`, and the `anchor`).

- `box` is the Gantt's own `popover="manual"` element. The top layer draws it over a scrolling container and over a modal `<dialog>`, and it does not close the "+K" list the view uses.
- It goes after the bar in the reading direction, before it where it would not fit, and then inside the viewport. Right to left turns that around.
- A pointer that rests 0.3 s opens it, and it closes 0.15 s after the pointer has left both the bar and the box. In between the pointer can cross to the box (WCAG 1.4.13).
- The keyboard opens it as soon as the focus arrives `:focus-visible`. While it is open the bar's `aria-describedby` names the box, and the box is a `role="tooltip"`.
- Escape closes the box, moves no focus, and stops there. The next Escape is the view's.
- A press, a drag, a keyboard move, the bar scrolling out of view, a reuse for another task, a delete, and destroying the view all close it. A changed record calls `update` with the box still open.
- Touch opens none. A 0.5 s press is already the gesture that picks a task up.
- To open its own kit's box instead (Radix, Floating UI and others), an app leaves `box` empty. An empty box is hidden, `ctx.anchor` is what to attach to, the factory call is the open, and `destroy` is the close.
- The wrappers take it as they take other content. A React `renderTooltip` prop, a Vue `tooltip` slot, a Svelte `tooltip` snippet, an Angular `<ng-template fsGanttTooltip>`.

## theme token

The component CSS variables (`--fs-gantt-*`, and the `--fs-grid-*` the Gantt uses) keep their names. Without a value they read the shared token, and without the token they use the default. A component variable that is set wins over the token.

Shape. Bar corners are `--fs-radius-event`, and the border defaults to the bar's own color. A summary bar is a 3px band at the bottom with 2px marks at both ends (color `--fs-gantt-summary`, the critical color when critical). With a `progress` field, the summary draws the same progress fill as a task bar (no corners) over the whole height of the summary box, above the band. A milestone is a square rotated 45 degrees with `--fs-radius-check` corners. The progress of a critical bar is the ordinary progress color too, so it shows on a dark page. In forced colors the progress fill of tasks, split segments, and summaries is 45% `CanvasText` (told apart from the bar background `Canvas`), and the summary band and marks stay `CanvasText`. The top row of the timescale header is weight 600 in the body color, the bottom row is the muted color, and numbers are tabular. The default CSS is added with `flowact/ui-css` `adoptStyle`.

| Shared token | Component variables and parts that read it |
|---|---|
| `--fs-bg`, `--fs-fg`, `--fs-surface-1`, `--fs-border`, `--fs-border-strong`, `--fs-muted`, `--fs-muted-fg` | `--fs-grid-bg`, `--fs-grid-fg`, `--fs-grid-head-bg` (timescale header), `--fs-grid-line`, `--fs-gantt-group`, `--fs-gantt-capacity`, `--fs-gantt-summary`, `--fs-gantt-new`, `--fs-gantt-constraint`, `--fs-gantt-inactive`. Badges are `--fs-bg` text on a `--fs-fg` background |
| `--fs-primary`, `--fs-accent` | `--fs-gantt-bar` (also the default of `--fs-gantt-bar-line`), `--fs-gantt-rollup`, `--fs-gantt-load`, the rollup border |
| `--fs-danger`, `--fs-info`, `--fs-on-info` | `--fs-gantt-deadline`, the refusal mark, `--fs-gantt-alternative`, `--fs-gantt-marker-fg` |
| `--fs-ring`, `--fs-selection-line`, `--fs-focus-width`, `--fs-focus-offset` | Focus lines, the selected bar border |
| `--fs-time-today`, `--fs-time-nonworking`, `--fs-time-dependency`, `--fs-time-critical`, `--fs-time-baseline`, `--fs-time-slack`, `--fs-time-progress`, `--fs-time-milestone`, `--fs-time-marker`, `--fs-time-overallocated`, `--fs-time-drop` | `--fs-gantt-today`, `--fs-gantt-shade`, `--fs-gantt-link`, `--fs-gantt-critical` (also the dashed line of a conflict bar, whose gaps are `--fs-grid-bg`), `--fs-gantt-critical-bg`, `--fs-gantt-baseline`, `--fs-gantt-slack`, `--fs-gantt-progress`, `--fs-gantt-milestone`, `--fs-gantt-marker`, overallocated buckets, the row drop spot |
| `--fs-time-today-width`, `--fs-time-today-band`, `--fs-time-noncritical-opacity`, `--fs-time-critical-fill`, `--fs-time-critical-width`, `--fs-time-baseline-opacity`, `--fs-time-slack-style`, `--fs-time-nonworking-pattern`, `--fs-time-progress-pattern` | Today line width, the tint of the day of `today` (a theme whose `time.today` is `band` sets it), the opacity of non-critical bars, segments, and dependency lines with `critical: true`, the color laid over a critical bar (`transparent` with `time.critical: 'outline'`) and its border width, baseline opacity, the slack line style (default `solid`), the non-working cell pattern, the progress pattern |
| `--fs-radius-event`, `--fs-radius-check`, `--fs-radius-sm`, `--fs-radius-pill`, `--fs-font`, `--fs-text-scale` | Task, rollup, and ghost bar corners, milestone corners, baseline, group bar, and marker label corners, badge corners, the font (the page font is inherited when not set), the 12px text scale |

- Density. Without `rowHeight`, the row height is `32 x density` (rounded) with the container's `--fs-density` at creation. A given `rowHeight` wins. If `fs-themechange` changes the density after creation, the row height stays, and the new density applies when the Gantt is created again. Colors and shapes are all CSS, so they follow a theme change at once without a redraw.
- Output. `theme: 'screen'` of `ganttScene` reads the component variable, else the token above, else the default, so it uses the screen colors. `--fs-time-baseline-opacity` is also applied to baselines. When `--fs-time-nonworking-pattern` is the diagonal form a theme uses (`repeating-linear-gradient(<angle>deg, #rrggbb 0 <width>px, transparent <width>px <gap>px)`), diagonals of the same angle, width, gap, and color are drawn over the non-working shade (`print` output and the `print` preset, `flowact/export` `cssStripes`). Other forms use only the shade color. The other display style tokens (opacity, progress pattern, width, corners) do not enter the scene.

## Right to left (RTL)

- The direction is read from the container's computed CSS `direction` when the Gantt is created. There is no option. The read direction is pinned to the Gantt root's `dir` (`ltr`, `rtl`), so layout and arrows do not drift if the host direction changes later. To change direction, recreate the Gantt.
- In RTL, the task grid pane sits on the right and the timeline on the left (root CSS grid column order), and the grid uses `flowact/grid` RTL (Grid README) as is. The resource name column of the load panel also sits under the grid (on the right).
- A load panel resource name that overflows keeps the start of its own direction and ends in the ellipsis (`dir="auto"`, a box as wide as the name column). A name that fits keeps the Gantt's start-side alignment. For grid text see the Grid README's RTL section.
- Time flows right to left. The scale is `flowact/timeline` `timeScale({ direction: 'rtl' })`. Scale cells, grid lines, non-working shading, the today line, markers, task, summary, and milestone bars, split segments, rollup marks, group bars, baseline and alternative bars, deadlines, slack, load buckets, and dependency lines are the left-right mirror of the LTR screen. Marks for tasks with only a start or only an end extend toward the missing side (the start mark to the left, the end mark to the right), and spans narrower than 2px grow from the start-side edge. Progress fill and marker lines and text attach to the start side (right) through CSS logical properties (`inset-inline-start`, `border-inline-start`).
- `xOf(t)`, `timeAt(x)`, and the task boxes and `xOf` in a layer `render` are timeline content px (from the left) in RTL too, so consumer layers draw mirrored without changes. The layer `range` is passed in time order (`from` is the earlier time).
- Horizontal scroll. The timeline pane is an RTL scroll container, so the scale start (right edge) shows on first open. `focusBar` places the bar start two row heights inside the timeline start-side edge (right in RTL). The load panel follows the same horizontal scroll.
- Keyboard focus movement follows the visual direction. ArrowLeft in the last column of a grid row goes to that row's bar, and ArrowRight on a bar goes to the last column of the same row (LTR is the reverse). ArrowLeft on the splitter moves the splitter left and widens the right grid pane. Splitter drag goes the same way.
- Bar pointer editing is the left-right mirror of LTR editing. The left 6px of a bar or segment is the end resize, and the right 6px is the start resize. The progress handle and fill grow from the right edge to the left, and the progress at the handle's drop point is also counted from the right edge (for split tasks, on segment working time). For link ends, the right half of the bar is the start and the left half is the end. Double click picks the gap to join and the time to split by time. Staying at the left edge during a drag auto-scrolls left (later time). Staying at the right edge scrolls right. The same gesture done mirrored saves the same diff as LTR. Touch drag is the same (the Gantt drags at once, with no long press).
- Left and right arrows follow the visual direction everywhere in the Gantt. In RTL, ArrowLeft and ArrowRight read as the opposite keys of LTR, so ArrowLeft in move mode moves the bar left, that is, back in time. The same applies to arrows with Shift (end resize) and Alt (start resize), segment move mode, progress mode (ArrowLeft grows the fill left and raises progress), the type order in link mode (ArrowLeft goes FS, SS, FF, SF), and Alt+arrow row moves in grid cells (Alt+ArrowRight moves out of the parent, Alt+ArrowLeft makes the row a child of the summary above, because the grid tree indents from the right). Left and right in the keyboard table below are LTR.
- If a range marker is narrower than the sum of its border lines (2px on the start side, 1px on the end side), the box widens to the border width. In RTL it keeps the start-side (right) edge and widens to the left, mirroring LTR.

## Markers

`markers` (`GanttMarker[]`) draws project reference times unrelated to tasks (a release date, a freeze date, and the like) on the timeline.

- One `at` (Minute) draws a vertical line. If `end` is after `at`, a range from `at` to `end`. If `end` is before or equal to `at`, one vertical line.
- The position is computed with the current scale's `xOf` on every draw, so it points to the same time after zoom and scroll. It is drawn in the same `markers` layer as the today line (topmost), spans the full height of the visible rows, and scrolls vertically with the rows. It is not drawn in the scale header.
- The scale range includes marker times in addition to tasks, baselines, and deadlines. Markers before or after all tasks are reachable by scrolling.
- `label` is text beside the line and stays just below the scale during vertical scroll (`position: sticky`). `description` is text placed inside the marker but not visible on screen, so screen readers read it. The line and range themselves are decorative, with no role, accessible name, or tab stop, and markers do not take focus.
- `setMarkers(list)` replaces the whole list and updates the scale and drawing in the next frame. There is no global hide option. Pass an empty list.
- Classes are `fs-gantt-marker` (`data-range` for a range), text `fs-gantt-marker-label`, and hidden description `fs-gantt-marker-desc`. `className` is added to the marker element. The color is `--fs-gantt-marker` (default `#0f766e`), and the text color is `--fs-gantt-marker-fg` (default `#fff`).

## Timeline layers

`layers` (`GanttLayer[]`) adds consumer-drawn layers to the timeline body. It is the extension point for placing user visuals, such as marks beside tasks or charts on the time axis, in scale coordinates. Layers beside tasks and timeline overlays take one form.

- `after` names the fixed layer, one of 9 (`GanttLayerName`, the `LAYERS` order in the Structure section), directly above which the layer goes. Default `bars`, that is, above bars and below deadlines, edit indicators, links, and markers. Layers with the same `after` stack in list order.
- For each layer the Gantt creates one element covering the whole timeline body (class `fs-gantt-layer`, no `data-layer`) and passes it as `ctx.el`. Its contents belong to the consumer, and the Gantt does not touch them. Coordinates are timeline content px (same as `gantt.xOf`). The element passes pointer events through, so give clickable children `pointer-events: auto`.
- `ctx.tasks` holds only tasks whose bars are in the currently drawn rows and horizontal window (overscan included). Items are `GanttLayerTask` (`id`, bar box `x`, `width`, `barTop`, `barHeight`, row top `rowTop`), and a milestone is its diamond box. `ctx.range` (`from`, `to`) is the time at both ends of that horizontal window, and `ctx.xOf` gives the x of a time. Read records and spans from the store by `id`.
- `render` is called once per layer each time the timeline draws. That is the first frame, when vertical scroll changes the drawn rows, when horizontal scroll crosses a 200px window, on zoom, on store changes, and on collapse and selection changes. Horizontal scroll inside the window does not call it. The consumer decides by `id` whether to reuse task elements. Even at 10,000 tasks, the tasks received match the drawn row count, so the cost depends on the consumer's drawing.
- `setLayers(list)` replaces the whole list. Elements are reused by list position, and elements beyond the new list are removed. Removed layers are not called again.

## Several baselines

The `baselineStart` and `baselineEnd` field pair is one baseline. To keep more than one saved plan, let `fields.baselines` read a list of `TaskBaseline` (`key`, `start`, `end`) per task, and pick the ones to draw, in order, with the `baselines` option.

```ts
const gantt = createGantt(el, {
  fields: { ...fields, baselines: 'plans' },        // a TaskBaseline[] field of the record
  baselines: [{}, { key: '1', name: 'Plan 1' }, { key: '2', name: 'Plan 2', color: '#a78bfa' }],
});
gantt.setBaselines(undefined);                      // back to drawing the pair alone
```

- Without the `baselines` option nothing changes: the pair alone is drawn and `fields.baselines` is never read.
- With the option, the list is stacked under the bar, top to bottom, in order. The first entry is the active baseline, and `BarInfo.baselineStart` and `baselineEnd` are its dates. An entry with no `key` means the field pair. An empty array draws nothing.
- A `key` a task does not hold, an entry whose end precedes its start, and an entry whose dates are not integers are not drawn and are not in the accessible name either. The slot stays empty and the entries below keep their places. Of two entries with the same `key`, the first is read. A length of 0 is drawn 2px wide as a milestone mark.
- A summary uses the values of its own record. It rolls up no children.
- A row draws at most `floor((rowHeight - 4) / 6)`, at least 1: 4 in a 32px row, 3 in a 24px row, 11 in a 70px row. Entries past that are not drawn but stay in the bar name. The more baselines, the shorter the bar, so they all fit (a 32px row: 16px for 1, 16px for 2, 14px for 3, 8px for 4).
- The color is `color`, or `--fs-gantt-baseline`. Every baseline but the active one is drawn fainter (0.6 of `--fs-time-baseline-opacity`). The element carries `data-key`, and `data-dim` when it is not the active one. SVG and PDF output and print keep the same order, colors, and limit.
- The bar name gives the active baseline as `baseline <start> to <end>` and appends the ones under it by name (`, baseline Plan 1 2027-01-04 08:00 to 2027-01-08 17:00`). A task without the active one names every baseline it has.
- While an `alternative` is shown it takes the baseline layer whole. One layer does not mix two meanings.
- `setBaselines` compares the list by value. Passing a new array with the same entries does nothing, so scroll, focus, and an open editor survive a wrapper that builds the list on every render.
- `baselineColumn(store, fields, { side, calendar, baseline })` is the difference between the current value and the baseline. `side` is `'start'`, `'end'`, or `'duration'`. The value is work minutes on the task's calendar, positive when later or longer. Without `baseline` the field pair is used. With `inheritCalendar: true` the task's calendar is looked up through its ancestors. The column is read-only, and its header is `messages.baselineColumn(side, name)` or `header`. The column id is `baseline-start`, followed by the baseline's `key` when it has one (`baseline-start-1`), so columns of several baselines fit in one grid.
- Saving the current schedule as a baseline is the app's job. One `store.transact` makes it one undo step.

```ts
store.transact((d) => {
  for (const id of store.ids()) d.update(id, (r) => ({ ...r, plans: [{ key: '1', start: r.start, end: r.end }, ...(r.plans ?? [])] }));
});
```

### An S-curve from the baseline

An S-curve compares the work the baseline planned with the work earned up to a status date. It is not a part of the Gantt: a line plot of `flowact/chart` draws it from the same records. The planned work of a task is the working time of its baseline, and what it has earned is its progress of that. The records hold no progress of earlier days, so the earned line spreads it over the working time from the start of the task to its end or the status date. An app that keeps daily progress draws that in its place.

```ts
import { createPlot, line, referenceLine, timeAxis } from 'flowact/chart';
import { createStore } from 'flowact/data';
import { asMinute, WorkCalendar } from 'flowact/scheduling';

const at = (text) => asMinute(Date.parse(`${text}Z`) / 60_000);
const hours = [[480, 960]];
const calendar = new WorkCalendar({ week: [[], hours, hours, hours, hours, hours, []] });
const store = createStore({
  getId: (t) => t.id,
  records: [
    { id: 'a', plannedStart: at('2027-03-01T08:00'), plannedEnd: at('2027-03-05T16:00'), start: at('2027-03-01T08:00'), end: at('2027-03-09T16:00'), progress: 0.6 },
    { id: 'b', plannedStart: at('2027-03-04T08:00'), plannedEnd: at('2027-03-12T16:00'), start: at('2027-03-08T08:00'), end: at('2027-03-16T16:00'), progress: 0.1 },
  ],
});
const statusDate = at('2027-03-09T00:00');

function curve(days) {
  const tasks = store.ids().map((id) => store.get(id));
  const until = (t, a, b) => Math.max(0, calendar.workBetween(a, t < b ? t : b)); // the working time of a to b that is over at t
  const work = (t) => calendar.workBetween(t.plannedStart, t.plannedEnd);
  const share = (of) => tasks.reduce((n, t) => n + of(t), 0) / tasks.reduce((n, t) => n + work(t), 0);
  const earned = (now) =>
    share((t) => {
      const spent = until(statusDate, t.start, t.end);
      return t.progress * work(t) * (spent ? until(now, t.start, t.end) / spent : Number(now >= statusDate));
    });
  return days.map((day) => ({ day, planned: share((t) => until(day, t.plannedStart, t.plannedEnd)), earned: day <= statusDate ? earned(day) : null }));
}
const days = Array.from({ length: 17 }, (_, i) => at('2027-03-01T00:00') + i * 1440);
const plot = createPlot(document.getElementById('curve'), {
  label: 'Planned and earned work',
  dataset: curve(days),
  x: [timeAxis({ time: { read: (p) => ({ wall: p.day * 60_000, dateOnly: true }) }, zone: 'UTC' })],
  y: [{ label: 'Work', max: 1, format: (v) => `${Math.round(v * 100)}%` }],
  series: [line({ value: 'planned', label: 'Planned', marks: false }), line({ value: 'earned', label: 'Earned', marks: false })],
  references: [referenceLine({ x: statusDate * 60_000, label: 'Status date' })],
});
store.subscribe(() => plot.setDataset(curve(days)));
```

The demo page `gantt-s-curve.html` shows the plot above the Gantt it reads.

## What has happened and the status date

```ts
const fields = { ...others, actualStart: 'startedAt', actualEnd: 'finishedAt', remaining: 'minutesLeft' };
const gantt = createGantt(container, { ...options, fields, statusDate });
gantt.setStatusDate(nextStatusDate); // moves the line. null removes it
```

- A band along the bottom of a bar shows the work done. A finished task's band ends at its actual end, cut at a slant, so it is told from one under way by shape. One under way reaches its length less `remaining`, or the status date when no work left is given. With neither, only a short mark stands at the actual start, since nothing says how far it is.
- The status date is a vertical line. The Gantt only draws it: give the same value to `autoSchedule` when the schedule has to respect it.
- `statusDates` gives each project a status date of its own, a `Map` by `fields.projectKey` ([Several projects](#several-projects)). Its line and its progress line are drawn over the rows of that project only, and the outputs draw them the same way. The schedule behind `critical`, `slack`, `constraints`, `getSchedule()` and `recalculate()` holds each project to its date, as `autoSchedule` does with the same `statusDates`: work not reported as done does not lie before it. A project left out takes `statusDate`. `setStatusDate(at, projectKey)` moves one, and `update({ statusDates })` replaces them all. Without `statusDates` nothing of this applies.
- A finished task does not move by drag or key, and one under way moves only its end. The reason is shown and announced.
- The accessible name of a bar says when the task started and finished, or the work left. A summary's own actual dates are not read; its children carry them.
- The colors are `--fs-gantt-actual` and `--fs-gantt-status`, and `--fs-gantt-status-width` is the width of the line. The outputs draw both.
- `progressLine: true` also draws the progress line. It runs down the status date, and in the row of each task it goes out to where the work has reached: back to the left for a task that is behind, on to the right for one that is ahead (mirrored right to left). It reads `fields.progress`, or the actual dates of a task with no progress. A task that is due to start and has not is behind from its start. A finished task that was due, a task not due yet, a summary, and an inactive task leave the line straight. The color is `--fs-gantt-progress-line`, and every output draws the same line.

## Versions of a plan

A version is the list of your own records as they were, as plain data. Keep it where you like: the library stores none. Four functions read one.

```ts
import { createGantt, planRestore, planSpans, planTable } from 'flowact/gantt';
import { createGrid } from 'flowact/grid';

const plan = { fields, getId: (r) => r.id, calendar, calendars, resources }; // once, for all four
const kept = JSON.parse(saved);                                              // records, as they were
const now = store.ids().map((id) => store.get(id));

const { source, query, columns } = planTable(kept, now, plan);
createGrid(container, { source, query, columns, checkboxSelection: true });  // what changed since

const result = planRestore(store, kept, { ...plan, ids: ['glass'] });        // one task back; without ids all
status.textContent = result.text;                                            // 'Put back 1 task, 2 other tasks moved'
```

Give them the `fields`, `calendar`, `calendars`, `inheritCalendar`, `resources`, `zone`, and `locale` of the Gantt, and the `getId` of the store. `columns` adds values of your own to compare, such as a cost, as columns with an `id`, a `header`, a `value`, and a `format`.

### What changed

`planDiff(before, after, plan)` returns one `PlanChange` for each task that differs, in the order of `after`, with the removed tasks where they were.

| `kind` | Means | Holds |
|---|---|---|
| `'added'`, `'removed'` | Only one version has the task | `after` or `before`, its record |
| `'moved'` | It starts or ends at another time | Both records, its dates in `from` and `to`, and what else differs in `fields` |
| `'changed'` | Its dates are the same and something else is not | Both records, and `fields` |

- Each entry of `fields` names a mapped field, or the `id` of a column of yours, with the values `before` and `after`. An entry with no `before` is new, and one with no `after` is gone.
- Every link and every resource that differs is an entry of its own: `{ field: 'predecessors', before: { source: 'frames' } }` is a link that was taken away.
- A missing value is the same as the value it stands for, and as `undefined`, so a version read back from JSON equals the plan it was kept from. Baselines, fields nobody mapped, and the order of the tasks are not compared.
- `planTable(before, after, plan)` has the same list in `changes`, and its `rows`, `source`, `query`, and `columns` put it in a [`flowact/grid`](https://github.com/flowaction/flowact/blob/main/packages/grid/README.md): a row for each task, over a row for each value, in words. Every row says its `task`, so a selection of rows is a selection of tasks. The table is made once. Make another for another version or after an edit.
- To go from a row to its bar, call `gantt.focusBar(record.task)` in the grid's `onOpen`, and `event.preventDefault()` so that the row stays as open as it is.

### A version under the bars

`planSpans(version, plan)` gives the dates of every task of a version, which the Gantt draws as a [baseline](#several-baselines). The name of the version is then in the name of every bar. A task that is gone has no row to draw it on, so the table is where to read it.

```ts
const spans = planSpans(kept, plan);
const gantt = createGantt(container, {
  ...options,
  fields: { ...fields, baselines: (r) => (spans.has(r.id) ? [{ key: 'agreed', ...spans.get(r.id) }] : []) },
  baselines: [{ key: 'agreed', name: 'As agreed' }],
});
```

Give each version a `key` of its own: `setBaselines` with the same list draws nothing again. For a look that needs no mapping, `gantt.setAlternative(spans)` takes the dates as they are.

### Putting a version back

`planRestore(store, version, options)` writes the records of the version in one transaction, which is one undo step. With `ids` it writes only those tasks: a task that is gone comes back to its place, and one that the version does not have is removed.

**An `autoSchedule` on the store schedules the result as it does any edit.** So the tasks that wait for a restored one move, and a restored task that waits for one that now ends later starts later than it did. What is not as it was in the version is in `left`, each with its reason and a `text` to show:

| `kind` | What happened |
|---|---|
| `'link'` | The task the link came from is gone. The link is left out. |
| `'assignment'` | The resource is not in `resources`. The assignment is left out. |
| `'parent'` | The summary task is gone. The task has none. |
| `'loop'` | The summary task is now a subtask of this one. The task keeps the one it has. |
| `'children'` | The version does not have the task, but it has subtasks that stay. It stays too. |
| `'locked'` | `readOnly` locks the task. |
| `'schedule'` | The automatic schedule gave it other values, named in `fields`. |

- `restored` are the tasks it wrote, added, or removed, and `moved` the other tasks that changed with them. `text` says it in one sentence, for a live region.
- `ok: false` means that nothing was written. `refusal` and `text` say why: a cycle or a broken constraint the schedule refuses, an overlap `refuseOverlap` refuses, or a task a `readOnly` function locks that the schedule would move.
- A record goes back whole. An app that keeps more in it than the plan takes that from the record as it is: `merge: (kept, now) => ({ ...kept, comments: now.comments })`.
- A task that comes back stands where it was. The order of the other tasks is not put back.

The words are in `DEFAULT_PLAN_MESSAGES` (`PlanMessages`), and the `gantt` set of a [language pack](https://github.com/flowaction/flowact/blob/main/packages/locales/README.md) has them: give it as `messages`. A Gantt that does not import these functions does not bundle them or their words.

## What-if

`alternative` (`ReadonlyMap<Id, { start, end }>`) is an alternative schedule to view over the current one. It is not written to the store and has no storage format. The value shape is the same as `Preview.tasks` and `AutoScheduler.planLevel(request).tasks` in `flowact/scheduling`, so pass those results as is.

```ts
const plan = auto.planLevel(request);         // or auto.preview(write). 0 store changes
if (plan.ok) gantt.setAlternative(plan.tasks); // view the overlay
auto.level(request);                           // apply. One transaction, one undo
gantt.setAlternative(null);
const off = store.subscribe(() => gantt.setAlternative(null)); // clear when computed dates change
```

- For tasks in the Map, an alternative bar (`.fs-gantt-baseline[data-alt]`, color `--fs-gantt-alternative`) is drawn in the baseline slot of the baseline layer (below the bar, same row). The position uses the current scale's `xOf`, so it points to the same time after zoom, `hideNonWorking`, and group rows. Tasks not in the Map have no alternative bar.
- While an alternative is shown, bars from the `baselineStart` and `baselineEnd` fields are hidden. One layer does not mix two meanings. The baseline part of the bar name also changes to `alternative 2026-11-18 08:00 to 2026-11-24 17:00` (`BarInfo.alternativeStart`, `alternativeEnd`). The alternative bar itself is not in the accessibility tree.
- The scale range includes alternative times (the same rule as baselines, deadlines, and markers).
- `setAlternative` emits `messages.alternativeShown(count)` to the live region, and `messages.alternativeCleared` when cleared. Passing the same value again does nothing.
- The Gantt does not clear the alternative when the store changes. If the store changes between display and apply, the applied result differs from the display, so clearing is the caller's job (the subscription in the example above). Clearing automatically would make a wrapper's `alternative` prop and the Gantt state disagree.
- The Gantt does not call leveling. Call `planLevel` and `level` from the app's own buttons.

## Resource assignment and load

Given `resources` (`GanttResources`, the scheduling `ResourceSource` plus a display `name`), task calendars follow the same resolution as `autoSchedule` (`taskCalendars`). That is the intersection of the task's own calendar and the assigned resources' calendars, or the task's own calendar if the intersection has no weekly working time. Drag snapping, duration display, and the critical path use this calendar. Without a `fields.assignments` mapping, no calendar is resolved. The `resources` calendars are not read, and the task `calendar` key is used as is (the same rule as `autoSchedule`).

With `inheritCalendar: true`, a task with neither its own calendar nor an assigned resource with a calendar walks up `parent` and draws and drags its bar with the calendar of the first ancestor summary that has its own `calendar` value. Intermediate summaries without a value are skipped. Giving the same value to `autoSchedule` on the same store makes the bars and the schedule use the same calendar. Ancestors are read from the store at that moment, and editing a summary's `calendar` or `parent` recomputes the bars. Off by default.

The load panel attaches below the timeline and shares the timeline's ticks and horizontal scroll. One row per resource, one bucket per bottom tick cell. Bucket values come from `resourceLoad` (scheduling), and the input is the stored dates of tasks drawn as bars. If an assignment has range fields (`delay`, `duration`, `start` and `end`), the resource takes load only within that assignment range (`loadItems`). The range is computed on the task calendar. If the assignment has `phases`, each phase counts at its own units. Server-computed dates are counted as is, without realignment. Cells where load exceeds availability (`overAllocated`, so the float error of a sum of fractional units is not overallocation) get `data-over` and turn red, and each cell's accessible name (`messages.load`) reads the resource, the cell start, the load, and the availability. Rows are virtualized vertically, and only visible rows and visible cells are computed. The height is the CSS variable `--fs-gantt-load-h` (default 160px). A transaction that changes assignments or dates recomputes load in the redraw of the same frame.

### The tasks of a load cell

With `loadSelection: true` a cell of the load panel leads to the tasks behind it. Choosing a cell rings the bar of every task that books the resource in that period (`data-load` on the bar, in the colour of an overload), brings the first of them into view where none is, and says their names in the live region. The ring is on the screen alone, not in an output.

| Input | What it does |
|---|---|
| Click or tap | Chooses the cell. The same cell again lets it go |
| Arrow keys in the panel | Move from cell to cell, past days without one. The first press goes to the first overloaded cell in view, or the first cell |
| Enter or Space | Chooses the cell the keys are on, or lets it go |
| Escape | Lets the chosen cell go |

The focus stays on the panel, which names the cell the keys are on (`aria-activedescendant`), and each cell is a button that says whether it is chosen. `onLoadSelectionChange` gets the cell after each of these, and again when an edit changes its load or its tasks. `ids` holds tasks in a collapsed branch or behind a filter too. `setLoadSelection` takes any period, so an app can show a whole month of a resource.

```ts
import { createStore } from 'flowact/data';
import { createGantt } from 'flowact/gantt';
import { asMinute, WorkCalendar } from 'flowact/scheduling';

const at = (text) => asMinute(Date.parse(`${text}Z`) / 60_000);
const day = [[480, 960]];
const people = createStore({ getId: (r) => r.id, records: [{ id: 'kim', name: 'Kim' }] });
const tasks = createStore({
  getId: (r) => r.id,
  records: [
    { id: 'a', name: 'Dig', start: at('2027-03-01T08:00'), end: at('2027-03-03T16:00'), who: [{ resource: 'kim' }] },
    { id: 'b', name: 'Pour', start: at('2027-03-03T08:00'), end: at('2027-03-04T16:00'), who: [{ resource: 'kim' }] },
  ],
});
const gantt = createGantt(document.getElementById('plan'), {
  store: tasks,
  fields: { name: 'name', start: 'start', end: 'end', assignments: 'who' },
  columns: [{ id: 'name', header: 'Task', value: (r) => r.name }],
  calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }),
  resources: { records: people, name: (r) => r.name },
  loadSelection: true,
  onLoadSelectionChange: (cell) => console.log(cell?.over, cell?.ids),
});
gantt.setLoadSelection({ resource: 'kim', start: at('2027-03-03T00:00'), end: at('2027-03-04T00:00') }); // rings Dig and Pour
```

### Assignment columns

`assignmentColumn(fields, resources, { header }?)` returns one grid column. It shows the first resource (with ` +N` if there are more) and changes it with a select editor. The chosen resource replaces the first assignment, keeping its units. An empty choice removes the first assignment. It reads and writes only through `fields.assignments`.

```ts
const columns = [...taskColumns, assignmentColumn(fields, resources)];
```

`assignmentListColumn(fields, resources, options?)` returns one grid column that shows every assignment as text such as `Ann 50%, Bo` and edits it in the grid text editor. The options are `AssignmentListColumnOptions` (`header`, `messages`). `assignmentColumn` stays as it is, and a field that holds one assignment wants that column instead, because this one does not look at `AssignmentField.max`.

- The text. Items split on `,`. An item is the resource name, then `*` where the assignment has phases, then its units as a percentage unless they are 1 (`Ann 50%`). The percentage is read as units only when the last word of the item ends in `%`. A name is written as itself only where it is that resource's alone, holds no comma, and reads back as the same name with units 1, so `Team 50%`, `Star*` and a name padded with spaces are written as their ids. Where two resources would still share a text, because one is named after another's id, each is written as its own id. An id is always read unless it is another resource's display text.
- Writing. Only `fields.assignments` is written. A resource already on the task keeps its object and changes its units only where they write different text, so its `delay`, `phases` and assignment span survive. A percentage is written to four decimal places, so 2/3 shown as `66.6667%` stays 2/3 when another person is added. A new one is `{ resource }`, with `units` unless they are 1. Assignments to resources not in `resources` are not shown and are kept. Text that reads as the list already there writes nothing, so no transaction happens.
- Errors. A name that is no resource returns `messages.unknownResource(name)` and a word ending in `%` that is not a number returns `messages.notUnits(text)`, both as an Error, and the editor stays open. The default header is `messages.resourceColumn`.

```ts
const columns = [...taskColumns, assignmentListColumn(fields, resources, { messages })];
```

## Planned hours over time

`workGrid` shows the hours each person is planned for on each task, by day, week, or month, and takes typed ones. It gives a [`flowact/grid`](https://github.com/flowaction/flowact/blob/main/packages/grid/README.md) its rows and columns, so keys, paste, fill, undo, and the wrappers are the grid's.

```ts
import { workGrid } from 'flowact/gantt';
import { createGrid } from 'flowact/grid';

const plan = workGrid({ store, fields, calendar, calendars, resources, scheduler });
const grid = createGrid(container, {
  source: plan.source,
  query: plan.query,
  columns: plan.columns({ unit: 'week', from, to }),
  cellSelection: true,
});
grid.setColumns(plan.columns({ unit: 'day', from, to })); // another unit, or other dates
```

Give it the `store`, `fields`, `calendar`, `calendars`, `inheritCalendar`, `resources`, `readOnly`, and `scheduler` of the Gantt. It writes the assignments of the task and nothing of its own, so a Gantt with its load, a Scheduler by person, and this grid on one store agree after every edit.

- A row for each task, with a row under it for each person. The task's cell is the sum of its people, and a summary's the sum of its tasks.
- A cell is empty where the task does not work, and `0` where it works with no hours planned. Hours are typed as `4`, `4.5`, `4,5`, `4h 30m`, or `1d`. Anything else is refused in the cell.
- An exclamation mark and its text name a period in which the person is booked past the capacity, over all tasks.
- One edit, paste, or fill is one transaction and one undo step, and runs the schedule once. When the paste holds a task's row and the rows of its people, the later ones in the paste stand.

### Typed hours and the automatic schedule

**Typed hours win over the spread, and the schedule wins over the dates.** The schedule never changes hours someone typed in a cell. It decides when the task starts, and the hours follow the task when it moves.

| Typed | What happens |
|---|---|
| A cell of a person | That period holds those hours. The other periods stay. Inside a week or month the hours keep the shape they had, or are even where there were none. |
| A cell of a task | Its people share the hours in the proportion they have there, or by their units where they have none. |
| A total | Its days share the hours in the proportion they have, or evenly where they have none. |
| A cell after the end | The task gets longer, up to the end of that period's work. Everyone has `0` in between, and the successors move. |
| A cell before the start | Takes nothing. The start belongs to the schedule: move the task, or change its links or constraint. |
| `0`, or a cleared cell | No hours in that period. |

What `fields.fixed` says of the task still holds:

- **No value, or `'duration'`:** the length stands when hours are taken away. With `'duration'` no cell after the end takes hours.
- **`'units'` or `'work'`:** the task ends where its last hours do, so a `0` in its last days makes it shorter.
- `fields.work`, where mapped, is the sum of the cells after every edit. On a `'work'` task too: typed hours are a new amount of work.

A split task, a finished task, and an assignment with a length of its own take hours inside their time only. An edit that the schedule refuses, or that would move a task locked by a `readOnly` function, writes none of its cells, and the grid says why.

Saving the store saves the hours: they are in `phases` and `units` of each [`Assignment`](https://github.com/flowaction/flowact/blob/main/packages/scheduling/README.md), as plain data.

## Totals under the chart

`totals: ganttTotals(rows)` puts rows under the chart with one value per cell of the time scale: how many people work on each day, how many hours each week takes. The rows stay in view while the chart scrolls. Without the option the code stays out of the bundle.

```ts
import { createStore } from 'flowact/data';
import { createGantt, ganttTotals } from 'flowact/gantt';
import { minuteFromCivil, WorkCalendar } from 'flowact/scheduling';

const day = [[8 * 60, 17 * 60]] as const;
const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
const at = (d: number, hour: number) => minuteFromCivil({ year: 2027, month: 3, day: d, hour });
const tasks = [
  { id: 'floor', name: 'Floor', start: at(1, 8), end: at(3, 17), people: 2 },
  { id: 'walls', name: 'Walls', start: at(3, 8), end: at(4, 17), people: 3 },
];

createGantt(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<(typeof tasks)[number]>({ getId: (task) => task.id, records: tasks }),
  fields: { name: 'name', start: 'start', end: 'end' },
  calendar,
  columns: [{ id: 'name', header: 'Task', value: (task) => task.name }],
  totals: ganttTotals([
    {
      label: 'People',
      value: (list) => list.reduce((sum, task) => sum + task.people, 0),
      // Four people on a working day, and nothing to reach on the others.
      need: ({ start, end }) => (calendar.workBetween(start, end) > 0 ? 4 : null),
    },
  ]),
});
```

- `value(records, { start, end })` gets the tasks and milestones with a bar in the period, in the order of the store. Summaries and inactive tasks are left out, and a split task counts only where it has a segment. It returns a number, a text, or null for an empty cell. Numbers follow `locale`, and `format` writes them another way.
- `need` is what a period needs. The cell then shows `3/4`. A number below it is a shortage: bold, striped, and underlined on the screen, and `People, 2027-03-02: 2 of 4, 2 short` for a screen reader.
- The periods are the cells of the last row of the scale, so a zoom changes days to weeks or months. A value is counted again when a record, a filter, or the zoom changes. For a value that depends on something else, call `gantt.update()`.
- The filters of the table apply, those in a collapsed branch still count, and `ganttTotals(rows, { all: true })` counts every task whatever the filters hide.
- For a screen reader the rows are the last rows of the table. ArrowDown goes from the last row of the table to the label of the first one, and from the last bar to the period the bar starts in. From there the arrow keys go between the periods and the rows, Home goes to the label, End to the last period, and ArrowUp goes back. They add no Tab stop.
- `ganttScene` draws the rows at the end of the picture, and a PDF or a print repeats them on every page (`repeat.bottom`). `ganttTotalsSheet(gantt)` gives a sheet with one line per period, to put beside the one of the tasks: `toXlsx({ sheets: [ganttSheet(gantt), ganttTotalsSheet(gantt)] })`.
- The texts are `DEFAULT_TOTAL_MESSAGES`. Give others in `messages`; the language packs have them.

## Overview strip

`overview: ganttOverview()` puts a strip over the chart with the whole plan in it. A box is around the part on the screen, so a planner sees where that is in a long plan. Moving the box scrolls the chart, and resizing it zooms. Without the option the code stays out of the bundle.

```ts
import { createStore } from 'flowact/data';
import { createGantt, ganttOverview } from 'flowact/gantt';
import { minuteFromCivil, WorkCalendar } from 'flowact/scheduling';

const day = [[8 * 60, 17 * 60]] as const;
const at = (month: number, d: number, hour: number) => minuteFromCivil({ year: 2027, month, day: d, hour });
const tasks = [
  { id: 'design', name: 'Design', kind: 'task', start: at(1, 4, 8), end: at(2, 26, 17) },
  { id: 'permit', name: 'Permit', kind: 'milestone', start: at(3, 1, 8), end: at(3, 1, 8) },
  { id: 'build', name: 'Build', kind: 'task', start: at(3, 1, 8), end: at(9, 30, 17) },
];

createGantt(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<(typeof tasks)[number]>({ getId: (task) => task.id, records: tasks }),
  fields: { name: 'name', kind: (task) => task.kind as 'task' | 'milestone', start: 'start', end: 'end' },
  calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }),
  columns: [{ id: 'name', header: 'Task', value: (task) => task.name }],
  overview: ganttOverview({
    marks: (task) => task.kind === 'milestone',
    bars: (list) => list.length,
  }),
});
```

- `marks(record)` picks what is marked at its dates: true for the color of a milestone, or a CSS color. `bars(records, { start, end })` gives the height of one bar per period, from the tasks with a bar in it. The strip takes days, weeks, months, or years, whichever it has room for. Both follow the filters of the table. Without them the strip shows the periods and today.
- `height` is the height of the strip in px, 48 by default. The color of the box is `--fs-gantt-overview`, else `--fs-primary`.
- The strip covers the dates of the plan, inside `timeRange`.
- Drag the box to move it, or one of its ends to resize it. A press beside the box centers it there, and two buttons zoom in and out, so nothing needs a drag.
- The box is a slider named `Shown range`, with the days on the screen as its value. Its keys are those of the zoom slider of `flowact/chart`:

| Key on the box | Action |
|---|---|
| ArrowLeft, ArrowRight | Moves it by a tenth of its width |
| PageUp, PageDown | Moves it by its width, later or earlier |
| Home, End | Goes to the start or the end of the plan |
| `+`, `-` | Zooms in or out around the middle |
| `0` | Shows the whole plan |

- A resize gives the zoom level a density of its own, as `gantt.fit` does, and `onZoomChange` reports a level it lands on.
- `gantt.update()` draws the strip again when `marks` or `bars` depend on something else than the store. The texts are `DEFAULT_OVERVIEW_MESSAGES`, and the language packs have them. The strip is for the screen and is in no output.

## Bars out of view

`barJumps: ganttBarJumps` gives each row whose bar is out of view a button at the edge of the timeline that the bar is past. A press goes to the bar and gives it the focus. `stickyContent: true` keeps what `barContent` draws in the part of a long bar that is in view.

```ts
import { createStore } from 'flowact/data';
import { createGantt, ganttBarJumps } from 'flowact/gantt';
import { minuteFromCivil, WorkCalendar } from 'flowact/scheduling';

const day = [[8 * 60, 17 * 60]] as const;
const at = (month: number, d: number, hour: number) => minuteFromCivil({ year: 2027, month, day: d, hour });
const tasks = [
  { id: 'design', name: 'Design', start: at(1, 4, 8), end: at(2, 26, 17) },
  { id: 'build', name: 'Build', start: at(3, 1, 8), end: at(9, 30, 17) },
];

createGantt(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<(typeof tasks)[number]>({ getId: (task) => task.id, records: tasks }),
  fields: { name: 'name', start: 'start', end: 'end' },
  calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }),
  columns: [{ id: 'name', header: 'Task', value: (task) => task.name }],
  barJumps: ganttBarJumps,
  stickyContent: true,
  barContent: (el) => ({
    update: ({ record }) => {
      el.textContent = record.name;
    },
    destroy: () => {},
  }),
});
```

- Alt+G does the same for the row with the focus, in the table or on a bar. The focus stays where it is, and the bar's name and dates are announced. The buttons are no Tab stops, so a long plan does not fill the Tab order.
- A button is named after the task and its first day. The texts are `DEFAULT_JUMP_MESSAGES`, and the language packs have them. Without `barJumps` the code stays out of the bundle.
- A task whose dates are outside `timeRange` has no button, since no scroll gets to its bar.
- With `stickyContent` the content is as wide as what is in it, up to the bar. Where less of the bar is in view than that, the content ends with the bar. A milestone is not changed.

## WBS numbers

`wbsColumn(store, fields, { header }?)` returns one grid column of WBS numbers (`1`, `1.2`, `2.1.1`). A number joins with `.` the position (from 1) among siblings at each level from the root. Sibling order is store order, and the hierarchy is the tree the task grid shows without filters (a record whose parent is not in the store, or that is in a parent cycle, is a root). It is read only and does not write to records. It is derived again once per store version, so after an insert, move, or delete, later siblings and descendants are renumbered without gaps in the next draw. Header sort, filter, collapse, and grouping do not change the numbers. The slot of a task hidden by a filter shows as a missing number, and group rows show only the group name, with no number cell. Sorting by this column uses store order (`1.10` after `1.9`). `wbsCodes(source, fields)` returns the same numbers as a `Map<Id, string>`. To find a task by number, invert this map. One derivation costs about as much as one `deriveRows`.

```ts
const columns = [wbsColumn(store, fields), ...taskColumns];
createGantt(el, { store, fields, columns, treeColumn: 'name' /* tree collapse buttons go in the name column */ });
```

## Duration unit letters

`messages.units` (`flowact/time-editor` `DurationUnits`, `{ w, d, h, m }`) are the unit letters for the working lengths the Gantt shows. The default is `timeEditorMessages.units`. Without that too, English letters (`w`, `d`, `h`, `m`).

```ts
createGantt(el, { store, fields, columns, messages: { units: { w: 'wk', d: 'day', h: 'hr', m: 'min' } } }); // 720 minutes is 1day 4hr
```

- Where it changes. The accessible names of bars, segments, link lag, drag live messages, and load cells (`formatWorkDuration`, or `formatDecimalDuration` with `decimalDuration`). The text of task grid duration cells and their editors (without `timeEditorMessages.units`, these letters are passed to the grid as `timeEditorMessages.units`). Decimal duration cells (`1.5day`). `predecessorColumn` writes lag with the `messages.units` passed to that column (`1SS+1day 4hr`). A link's accessible name reads its lag in its own unit: work as a working duration, elapsed counted on a 24 hour day with `elapsed` after it, as in `lag 1d elapsed`, and a percentage as `lag 50%`.
- Other languages. The functions `bar`, `segment`, `links`, `editAt`, and the load ones get `lengths` as their last argument, which writes a length in these letters, so a text can build its own sentence around it. `messages.quarter` writes the quarter cells of the header. A [language pack](https://github.com/flowaction/flowact/blob/main/packages/locales/README.md) sets all of this.
- Reading. Duration cell editors, paste, and predecessor lag read both these letters and English letters. The rules for overlapping letters and letters with a shared prefix are in the unit letters item of the duration section of the `flowact/time-editor` README.
- What does not change. Store values and stored notation (a `workUnits` field writes `1d 4h` even when entered with table letters). The copy text and csv export text of duration cells and decimal duration cells (English letters, the same screen-text rule as Grid date cells. xlsx gets number cells, Excel sheet section). In the predecessor column the text is the cell value, so copy text also uses the table letters, and paste reads both. Do not put the item separators `,` and `;` in letters used for the predecessor column.

### The work day of the names

Without `workDay`, the accessible names count a day as 8 working hours, so a task of 360 minutes on a calendar of 6-hour days reads `6h`. With `workDay: { hoursPerDay: 6, daysPerWeek: 5 }` it reads `1d`. The length field of the task detail editor uses it too. It is one fixed length for the whole Gantt and is not taken from `calendar`. A grid column keeps its own `workDay`, so give both the same one.

## Decimal duration

With `decimalDuration: 'd'`, durations are written as working days with a decimal, like `1.5d` instead of `1d 4h`. With `'h'`, they are written as hours, like `12h` and `2.25h`. Without it, durations use the unit-combination notation (`formatWorkDuration`). Two places change.

- Working duration columns of the task grid (columns whose `duration` field is `basis: 'work'` and that have no `format`). A day is that column's `workDay.hoursPerDay`, so copying the cell text and pasting it, or entering it in the editor again, reads the same working minutes.
- The accessible names of bars, segments, link lag, drag live messages, and load cells. A day is `workDay` (below), 480 minutes without it, the same as the unit-combination notation.

Rounding. The value is first made into integer working minutes (0.5 rounds away from zero), then written with the fewest decimal places that read back as the same minutes. 720 minutes is `1.5d`, 487 minutes is `1.015d` (`1.01d` would read as 485 minutes), and 0 is `0d`. For a day of 1440 minutes or less, the decimal ends within four places. `d` is a fixed length, not the task calendar's working day, so the same text means the same length on every row.

What does not change. Store values and stored notation, the initial text of the cell editor (the exact `1d 4h`, though typing `1.5d` also reads), clock-time (`elapsed`) duration columns, and column aggregate text (`flowact/grid` writes it as a unit combination).

```ts
const units = { hoursPerDay: 8, daysPerWeek: 5 };
const columns = [...taskColumns, { id: 'work', header: 'Work', duration: keyDuration('duration', { parse: (raw) => raw, format: Math.round }, 'work'), workDay: units }];
createGantt(el, { store, fields, calendar, columns, decimalDuration: 'd' }); // a 720-minute cell shows 1.5d
```

## Duration text column

`durationColumn(fields, options?)` returns one grid column that shows a task's length in that task's unit and changes it with the grid text editor. Its column id is `duration`, so it goes in place of the duration column of `taskColumns`. Options are `DurationColumnOptions` (`header`, `workDay`, `messages`).

- Text. A work length is the `formatWorkDuration` unit combination (`1d 4h`), and an elapsed length is Microsoft Project's notation, with `messages.elapsed` (`e` by default) in front of the unit letter (`30em`, `24eh`, `1ed`, `1ew`). No length is an empty cell. Reading written text gives back the same minutes.
- Reading. Text that reads as work wins as work, and only text that does not read as work and does read as elapsed is elapsed. `d` and `w` count by `workDay` (8 hours a day and 5 days a week by default) when work, and by 24 hours a day and 7 days a week when elapsed. Mixed units such as `1d 12eh`, and a number with no unit, are errors (`messages.notDuration`).
- Writing. A commit writes the minutes to `fields.duration`, and `elapsed` or `work` to `fields.durationUnit` only when the unit changed. The two are one transaction, so one undo returns them together. Text that reads as the length and the unit already held writes nothing.
- Refusal. An elapsed length on a row with no `fields.durationUnit`, or on a row that is not a task (a milestone, a summary), is refused with `messages.notElapsed` and touches no store. The editor stays open with `aria-invalid="true"` and the message. A paste and a fill put the same message in the grid live region. A work length in the same cell still writes.
- Value. The cell value is the text, so copied text, a paste, and the csv export are what the screen shows. Sorting goes by the stored minutes through `sortValue`. An xlsx cell is text as well, so keep a duration column with `basis: 'work'` beside it where a number cell is needed.
- Bar name. The bar of an elapsed task reads in `messages.bar` as `duration 1d elapsed`, its length counted at 24 hours a day with `elapsed` after it (`BarInfo.elapsed`). When cells folded away by `hideNonWorking` hold time that task works through, `, 8h not shown` is added after it (`BarInfo.hidden`). The bar's width is the time shown, so it stays aligned with the axis.
- A message table like the Gantt's passed as `messages` changes the header (`durationColumn`, `Duration` by default), the error messages, the unit letters (`units`), and the elapsed mark (`elapsed`) together. English `e` reads whatever `messages.elapsed` is.

```ts
const columns = [...taskColumns.filter((c) => c.id !== 'duration'), durationColumn(fields, { messages })];
createGantt(el, { store, fields, columns, messages, treeColumn: 'name' }); // a 1,440 minute elapsed task cell is 1ed
```

## Predecessor text column

`predecessorColumn(store, fields, options?)` returns one grid column that shows a task's predecessors as text such as `t2, t5SS+1d` and changes them with the grid text editor. It is editable when `fields.predecessors` is a key or a `RecordField`. If it is a function, the column only displays. Options are `PredecessorColumnOptions` (`header`, `refs`, `workDay`, `messages`, `unloaded`).

- Text. Items are separated by `,` or `;`. An item is a task name, a type (`FS`, `SS`, `FF`, `SF`, case-insensitive, FS if absent), and a lag starting with `+` or `-`, in that order, with free whitespace between them. Written text omits the type when it is FS and the lag is 0, and writes the lag in the `formatWorkDuration` unit combination (`2SS+1d 4h`). Reading written text gives back the same list.
- Lag. The same reading as the work-based `createDurationEditor` (`flowact/time-editor` `parseLag`, the same as grid working duration columns), plus a sign. It reads `1d 4h`, `30m`, `1w`, and the decimal `1.5d` (with a point, because a comma starts the next item), and counts `d` and `w` with `workDay` (default 8 hours a day, 5 days a week). `decimalDuration` does not change this column's text, and `1.5d` input reads regardless of that option. Word units (`2 days`), unitless numbers, and `.5d` are errors. The engine measures lag in working minutes on the successor task's calendar, so on a calendar with a different working day, `1d` may differ from that calendar's day.
- Lag units. A unit letter with `messages.elapsed` (default `e`) in front is clock minutes, free of the calendar (`+24eh`, `-1ed`), and is stored as `elapsed` in `ScheduleLink.lagUnit`. `+50%` and `-12.5%` are a percentage of the predecessor's duration (`percent`). English `e` is read whatever `messages.elapsed` says, and text that reads as work wins. Mixing units, as in `1d 12eh`, and `50e%` are errors. A lag of 0 writes no unit key, so `+0eh` is the same item as no lag. A percentage is compared and written without rounding.
- Task names. The default is the record id text. With `refs: 'wbs'`, the WBS number from `wbsCodes` (`1.2.3SS+1d`), and after a row moves, the same predecessor shows with the new number in the next draw. For other names, such as service keys, use `refs: { of(id), id(ref) }` (`PredecessorRefs`). The name is the longest prefix of the item that points to a task and leaves a remainder that reads fully as type and lag (`ORB-5SS` is ORB-5 and SS, `ORB-50` is ORB-50). Row numbers are not accepted as names. They change with every sort, filter, collapse, and grouping, so the same text would point to different tasks.
- Writing. A commit writes only the `predecessors` field of that record, through its key or the `write` of its `RecordField`, so a record that keeps its links nested keeps its other keys as they were. Items equal to the current list (same `source`, type, lag, and lag unit) keep their objects as they are. New items are `{ source, type }`, plus `lag` only when it is nonzero and `lagUnit` only when it is not work. Text that reads the same as the current list (`t2FS`, or text differing only in whitespace) writes nothing. Predecessors that point to tasks not in the store are not removed; with `unloaded` they are shown by the name it gives, and hidden without it (Unloaded predecessors). If `autoSchedule` is on the same store, it aligns successor dates in the same transaction, and one undo reverts everything.
- Refusal. An unreadable item is refused with its position and the reason (`messages.notPredecessor`. No task matches the name, or the type, or the lag). Self links, same-type duplicates, and cycles are refused with the same `messages.refused` text as bar links. Neither touches the store. The editor stays open and shows `aria-invalid="true"` and the message. Paste and fill emit the same message to the grid live region. This column does not check self links and cycles on rows where the same paste also changed an earlier column, or cycles formed across several rows together. `autoSchedule` on the same store refuses those.
- Keyboard. Grid edit keys as is. A character key starts editing with that character, Enter and F2 start with the current text, Enter and Tab commit, and Escape cancels.
- Passing the same message object as the Gantt in `messages` changes the header (`predecessorColumn`, default `Predecessors`), the error messages, the lag unit letters (`units`), and the elapsed mark (`elapsed`) together.

```ts
const columns = [wbsColumn(store, fields), ...taskColumns, predecessorColumn(store, fields, { refs: 'wbs', messages })];
createGantt(el, { store, fields, columns, messages, treeColumn: 'name' });
```

## New task input row

Given `create`, one input row appears at the end of the task grid. The input row is only a grid row, not a store record. It does not enter store reads, scheduling, load, WBS numbers, or the critical path, and it has no bar.

- Look. The tree column cell shows `messages.newTask` (default `New task`) in dim italic text (`.fs-gantt-new`, color `--fs-gantt-new`), and the other cells are empty. It does not show or read dates that do not exist. It has no WBS number either.
- Creating. When a grid edit (typing, Enter, F2, paste, fill) is committed in one input row cell, the values that gesture wrote to the input row are written to an empty object with each column's `set` (time columns follow the field notation rules) and passed to `create(values)`. `values` holds only the committed fields. Committing a date cell does not invent an end or duration (nor a `defaultDuration` length), and a task with only a start draws as a start mark. The record `create` returns (the consumer sets the id and defaults) is appended to the end of the store in one store transaction. Returning `null` writes nothing. Escape, or a commit with no value, does not call `create`.
- Focus. After creation, grid focus goes to the same column of the new task row (Enter), or with Tab to the next column of that row. The input row stays empty at the end. If the commit happened because focus left the grid, focus does not move.
- Keyboard. Grid edit keys as is. ArrowDown or Ctrl+End goes to the input row, a character key or Enter or F2 opens the editor, and Enter and Tab commit. One Ctrl/Cmd+Z removes the created task.
- Sort and filter. All column values of the input row read as empty, so it stays at the end regardless of header sort direction. Header filters treat it like an empty record. If a filter that excludes empty values is active, the input row is hidden too, because a task created under that filter would be hidden at once and could not take focus.
- Selection. The grid source's `selectable` is false for the input row, so it is not part of row selection. The `N rows selected` of Ctrl/Cmd+A is the task count, and clicking the input row selects no row.
- When it is off. `readOnly: true`, `groupBy`. Groups only read record values, so a task created in the input row could not be placed in a visible group.
- The empty object columns receive. A `value` column does not call the consumer `value` on the input row and shows empty. `time` and `duration` fields, `render`, `mount`, `set`, and `parse` receive the empty object `{}`, so they must be able to read a record with no fields.

```ts
let next = 0;
createGantt(el, { store, fields, columns, create: (values) => ({ id: `new-${++next}`, kind: 'task', ...values }) });
```

## Copying and moving tasks

Pass `taskClipboard` and a `createCopy` that gives a copied task a new id. Ctrl/Cmd+C, X, and V then work on tasks, on the bars and in the task table. The page holds `<div id="app" style="height: 320px"></div>`.

```ts
import { createStore } from 'flowact/data';
import { createGantt, taskClipboard } from 'flowact/gantt';
import { minuteFromCivil, WorkCalendar, type Minute, type Predecessor } from 'flowact/scheduling';

interface Task { id: string; name: string; parent?: string; start?: Minute; end?: Minute; needs?: readonly Predecessor[] }
const at = (day: number) => minuteFromCivil({ year: 2027, month: 3, day });
const day = [[9 * 60, 17 * 60]] as const;

createGantt(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<Task>({
    getId: (task) => task.id,
    records: [
      { id: 'kitchen', name: 'Kitchen' },
      { id: 'floor', name: 'Floor', parent: 'kitchen', start: at(1), end: at(3) },
      { id: 'walls', name: 'Walls', parent: 'kitchen', start: at(3), end: at(4), needs: [{ source: 'floor', type: 'FS' }] },
    ],
  }),
  fields: { name: 'name', parent: 'parent', start: 'start', end: 'end', predecessors: 'needs' },
  calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }),
  columns: [{ id: 'name', header: 'Task', value: (task) => task.name }],
  clipboard: taskClipboard,
  createCopy: (task) => ({ ...task, id: crypto.randomUUID() }),
});
```

- What is taken. The focused bar, or every selected task when that bar is one of them. Everything under a task comes along. In the table the selected rows are taken.
- Paste. The tasks go after the focused one, under the same parent. The links between the copied tasks are made again between the copies, with their type and lag. A link to a task that was not copied is left out. All of it is one transaction and one undo step, and with `autoSchedule` on the store the schedule runs in that same transaction. A copy keeps its dates unless its new links or parent move it. A second paste adds a second copy after the first.
- Cut. Ctrl/Cmd+X changes nothing yet: the bars fade, and the next paste moves the tasks themselves. Their ids and all of their links stay. A cut pastes once.
- `createCopy` gets the record as it was copied. Leave out what a copy should not keep, such as an assignment, the progress, or the actual dates: `({ ...task, id: newId(), progress: 0, who: [] })`. The parent and the links are then written into it. Null for one task pastes none of them. Without `createCopy` only a cut pastes.
- Cells. Ctrl/Cmd+C in the table puts the same text on the clipboard as it does without this option, for a spreadsheet or another window. With rows selected their tasks are copied as well, and a paste in the table adds tasks only while the clipboard still holds that text. Any other text goes into the cells. With no row selected, Ctrl/Cmd+C copies the text of the focused cell alone.
- Text. A copy made on a bar, and a cut, put one line for each task on the clipboard: its name, start, and end, with tabs between them. Text from another window is not read back as tasks.
- Refusals. `canDrop` is asked with the new parent of each task that is not under another one. The whole paste is refused, and the live region says why, when `canDrop` answers false, `createCopy` gives null, the schedule or a booking rule refuses, or a cut would go under itself. A locked task is copied but not cut, and with `readOnly: true` nothing is pasted.
- From a menu. `gantt.copyTasks({ ids, cut })`, `gantt.pasteTasks({ id, place })`, and `gantt.duplicateTasks(ids)` do the same without a key, and return how many tasks they took, added, or moved. `place` is `before`, `after`, or `into`. Without arguments they use the focus and the selection. A duplicate goes after its original and leaves the clipboard as it was.
- A copy can be pasted in another Gantt of the page over the same store. A branch whose subtasks are not loaded is copied without them.

| Key | On a bar | In the table |
|---|---|---|
| Ctrl/Cmd+C | Copies the tasks | Copies the cell text, and the tasks of the selected rows |
| Ctrl/Cmd+X | Cuts the tasks | Cuts the tasks of the selected rows, else of the focused row |
| Ctrl/Cmd+V | Pastes the tasks after this one | Pastes the tasks after this row, or the text into the cells |

## Branch loading

Given `fields.hasUnloadedChildren`, `fields.parent`, and a `connection` whose provider has `loadRows`, expanding a branch loads its children. If any of the three is missing, the flag is not read. The provider is a `flowact/data` `DataProvider`.

- Display. A record whose flag is true starts collapsed and has an expand button and `aria-expanded` even with no children in the store. Below it is one row that exists only in the grid source (`.fs-gantt-more`, styled like the input row), so the grid sees that record as a parent. This row is not a store record and has no bar, WBS number, selection, or edit target. The grid source's `selectable` and `editable` are false, so click and Ctrl/Cmd+A do not select it, no editor opens, and paste and fill do not write. After loading, the real rows that arrive also start collapsed.
- Request. On the first expand (button click, Enter or Space on the tree cell, `setCollapsed(id, false)`), it opens one `connection.rows({ sort: [], filters: { parent: { kind: 'set', values: [id] } }, zone })` and fetches 100 rows at a time, in order, up to the last page. The provider must read the `parent` filter key as the children of that parent id. While fetching, the text of the row below is `messages.branchLoading` (default `Loading subtasks`).
- After fetching. The connection puts response records into the store in a load transaction, and they attach by their `parent`. There is no need to clear the parent record's flag and send it again. When the last page arrives, the branch is in the loaded state (held by the view, not written to the record), and expanding again does not request. On an empty response, the row below disappears and so does the expand button. Collapsing during the fetch leaves the children attached and collapsed.
- Failure. If the request is rejected, the row text and the live region become `messages.branchFailed` (default `Subtasks did not load`). The next expand (collapse and expand again) requests again.
- Dates. While children are absent, a summary draws with its stored dates, and with no dates it has no bar. After loading, the `summaryDates` rules apply as is. Loading alone does not write records. Scheduling also treats a dated summary without children as a task whose length is its stored range (start to end, or the duration value if there is no end), so it does not overwrite the end and duration, and it binds successors to that range. When a predecessor pushes it, the range moves as is and is not pinned (summary section of the `flowact/scheduling` README).
- What is left out. Children not yet loaded are not in the store, so they do not enter scheduling (`autoSchedule`, `recalculate`), the critical path, the load panel, or WBS numbers. All children of a parent arrive in one request, so WBS numbers have no gaps.
- `groupBy`. The row below is grouped by the parent record's group value and stays under the parent. With the `create` input row too, the input row stays at the end.
- Teardown. `destroy()` aborts in-flight requests, and their responses do not change the store. No requests after that. After `connection.dispose()`, expanding does not request, and the row below stays with the loading text.
- Cost. The grid reads the flag of each store record once each time it counts rows again.

```ts
const connection = connect(store, { save, loadRows: ({ query, start, count, signal }) => api.children(query.filters.parent, start, count, signal) }, { getId });
createGantt(el, { store, fields: { ...fields, hasUnloadedChildren: 'hasChild' }, columns, connection });
```

## Several projects

With records of several projects in one store and a `fields.projectKey`, `critical` and `slack` come out per project. The key is a record key or a function that reads the record, and it is never written. A record with no value takes its parent's, so a key on each project's top-level summary is enough.

- Each project measures its slack against the start and the end of its own schedule, so a project that ends late does not make every other project look slack. Without the key the whole store is one project.
- A predecessor across projects still applies. A task that holds up another project's task can be critical while its own project is idle.
- The `project` option (the anchor) stays single. It sets the schedule range of the whole screen, and the bounds per project are read from the schedule result.
- Only the bar colors and the slack lines differ. Row grouping, sorting, and filtering are grid features.

```ts
createGantt(el, { store, fields: { ...fields, projectKey: 'project' }, columns, calendar, critical: true, slack: true });
```

## Reading the plan

`getSchedule()` returns the one pass the Gantt runs for `critical`, `slack` and `constraints` (`scheduleStore`: `gaps: 'preserve'`, anchored on `project`). The colours on screen and the numbers an app reads come from one source, and no record is written.

```ts
const now = gantt.getSchedule();              // ScheduleResult | null
if (now?.ok) {
  now.tasks.get(id);                          // start, end, cause, totalSlack, freeSlack, critical, early and late dates
  now.conflicts;                              // { task, violated, by }: which bound beat which
  now.criticalLinks; now.start; now.finish;   // the whole plan
}
```

- `critical: true` counts the tasks with no slack. `{ slack: 480 }` also counts those with up to that many work minutes, and `'longest-path'` counts the chains of links that set the end of each project, so a task late against its own constraint is not on it. `criticalLinks` and the marks follow the same choice.
- There is one result per store version, so a column whose `value` calls it for every cell still costs one pass. The first call after a change runs it there and then. Null when no task has a date, and `{ ok: false, cycles }` when the links run in a circle.
- The app builds the slack column. One column in `columns` is used by the screen, by the Excel sheet of `ganttSheet` and by the output and print of `ganttScene`, so the value is the same in all of them. It is a number column, so filtering and sorting work as on any other grid column.
- The first paint is over before `createGantt` answers, so the app has no Gantt yet and such a column is blank. Call it once after you have it and the Gantt draws the grid again on every later pass.
- To give PERT the same numbers, pass the result to `pert(store, fields, { ..., result })`. Both views then show one set of numbers.

```ts
let gantt;
const slack = {
  id: 'slack', header: 'Total slack', type: 'number', align: 'end',
  value: (r) => {
    const now = gantt?.getSchedule();
    const t = now?.ok ? now.tasks.get(r.id) : undefined;
    return t && Number.isFinite(t.totalSlack) ? t.totalSlack / 480 : null;
  },
};
gantt = createGantt(el, { store, fields, calendar, columns: [...columns, slack], critical: true });
gantt.getSchedule();                           // once after the first paint. the grid follows every pass from then on
```

## Unloaded predecessors

A predecessor can point to a record the store does not hold. That is the ordinary state of a plan loaded in parts. Such a predecessor is shown, not hidden.

- What is shown. A muted mark in the waiting task's row, in the `deadlines` layer (`.fs-gantt-unloaded`, `data-id` the waiting task). The bar's accessible name ends with `waits for <name>, not loaded` (`BarInfo.unloaded`). Without the option these two still happen, with the id as the name.
- `unloaded`. `(id) => UnloadedTask | undefined`. `name` names it in the mark and the column. `start` and `end` turn the mark into a muted box at those dates, which the scale covers. `limit: true` puts it in the schedule, and only with both dates.
- When the answers change. The marks ask again on every draw, but the schedule is held per store version, so call `update({ unloaded })` after your answers change, with the same function or a new one. Passing the key is what says they moved, and the marks, the pass and the predecessor column's cells are all taken again. In a wrapper `unloaded` is an update prop, not one that makes the component again, so changing the prop does this for you. A new function on every render would run the schedule on every render, so pass a new one only when your answers change.
- The limit. A predecessor with `limit` joins the Gantt's scheduling pass as one task pinned at those dates. Slack and the critical path then count it, `recalculate` moves the waiting task after it, and a drag or keyboard move putting the waiting task before it is refused with a `scheduler` (`kind: 'conflict'`, `violated.kind === 'link'`). No record is written for it, and it is left out of `getSchedule().tasks`, so no id the store does not hold reaches the result.
- The predecessor column. `predecessorColumn` needs the same `unloaded` to show one, and shows it only by a text that reads back as that one id. A name that does not is replaced by the id under the same rule, and if that fails too the predecessor is not shown. So two sharing a name, a name a loaded task already answers to, and a name holding `,` or `;` never make a cell edit write another task's link.
- Never dropped. A predecessor that is not shown survives a cell edit, a paste and an undo. One that is shown is in the text, so taking it out of the text removes it. An edit that only adds another predecessor touches nothing else.
- When the real record reaches the store the mark and the stand-in go, and it becomes an ordinary predecessor. There is nothing to clean up.

```ts
createGantt(el, {
  store, fields, columns, calendar, scheduler,
  unloaded: (id) => plans.get(id),            // { name: 'Deck', start, end, limit: true }
});
gantt.update({ unloaded: (id) => plans.get(id) });   // after your answers change
```

## Full recalculation

One edit rewrites only the edited task and the tasks that edit moves. So records out of line with the schedule, such as dates the server sent, change only through `recalculate()`. This method runs the same full computation as the critical path (`gaps: 'preserve'`, based on `project`) on the store and writes dates to dated records whose stored start or end differs from the result. For a summary whose dates moved, if its duration field has a value, the working time between the new start and end (on that summary's calendar) is also written in the same transaction. Without a value, no duration is created. A summary without a start also receives the start and end of its scheduled children's span (and the duration, if its duration field has a value) when it has scheduled children. These are the same values `autoSchedule` on the same store writes. It does not invent an end for dated records that had none, and it leaves undated tasks and milestones, summaries whose children are all undated, and summaries with no children and no dates as they are. A summary with no children and a start is computed like a task whose length is its stored range, so its end and duration stay, and the range moves as a whole only when a link bound pushes it. Writes are one store transaction, so one undo reverts everything, and if `autoSchedule` on the same store refuses, the reason is shown in a badge and the live region. When done, it announces the changed record count with `messages.recalculated` and returns it. A Gantt with `readOnly: true` writes nothing and returns 0.

The view does not auto-schedule. When the user attaches `autoSchedule(store, fields, options)` to the same store, dates the engine writes usually arrive as store changes and are drawn as is. Drag saves take the same path. The engine adds the tasks it moved to the transaction the gantt wrote, so one undo reverts everything.

Without the scheduling engine (no `autoSchedule`, no `scheduler`), these work on a local store alone. Drawing, critical path and slack display (`scheduleStore`), bar move and resize, link creation (including refusal of self, duplicate, and cycle), summary move (the tasks below move along), row move, grid editing, scheduling drops for undated rows, and `recalculate()`. Only successor propagation after edits, successor ghosts during drag, and the count badge are left out, so edits write only the edited record. In this case the `summaryDates` default is `'rollup'`, so summary bars follow the child range.

## Changing the work calendar

When the user edits working hours or holidays, `setCalendars` brings that onto the screen. Dates are the schedule's to write (`AutoScheduler.setCalendars`); this method changes only what is drawn. Wired to an `autoSchedule` on the same store, one change is one transaction and one undo step.

```ts
const auto = autoSchedule(store, fields, { project, calendar, onCalendarsChange: (now) => {
  gantt.setCalendars(now);                            // undo and redo arrive here too
  if (changedCalendar(now.calendar.spec, shown)) showEditor((shown = now.calendar.spec));
} });
auto.setCalendars({ calendar: new WorkCalendar(spec) });  // from the editor's onChange
```

- What changes: the bars and their accessible names, the non-working shading, the `hideNonWorking` cells, the available minutes of the load panel, the critical path and slack, the drag snap, the days off of the date cell editors, and the output and print scenes. Scroll, collapsed groups, column state, focus and selection stay. An edit being dragged is cancelled.
- A set equal in contents is no change. A wrapper may build `new WorkCalendar(spec)` on every render and nothing is redrawn, so the scroll, the focus and an open cell editor stay. The comparison is by the contents of `WorkCalendar.spec` and ignores key order, the rule of `AutoScheduler.setCalendars`.
- The schedule owns the calendars. `setCalendars` writes no record and does not raise `store.version`, so it cannot double the transaction the schedule wrote. Calling it from `onCalendarsChange` does not go back into the schedule.
- Columns that count work minutes follow. A column with a `setCalendars(next)` of its own (`CalendarColumn`), such as `baselineColumn`, is handed the same calendars when it sits in `GanttOptions.columns`. `predecessorColumn` writes its lag text from `workDay` (hours per day, days per week), not from a calendar, so a calendar change does not touch it, and the assignment columns read no calendar.
- A Gantt without a schedule (no `autoSchedule`) takes it too. The dates stay and only the shading, `hideNonWorking`, the load and the critical path read the new calendars.

## Excel sheet

`ganttSheet(gantt, options?)` returns the left task grid as a `Sheet` from `flowact/export`. `format` in the options is `'xlsx'` (default) or `'csv'`. Pass the sheet as is to `toXlsx({ sheets: [sheet] })` or `toCsv(sheet.rows)`. It is a separate export, not an instance method, so it is not in a bundle that uses only `createGantt`.

- Cells follow the same rules as `gridSheet` (export section of the `flowact/grid` README). Visible columns in screen order, a bold header row, and all task rows after sort, filter, and collapse (including rows scrolled off screen). Hierarchy is the tree depth as outline level (Excel limit 7).
- Name cells (header, group rows) are screen text. Group row text includes the group duration text the Gantt appends.
- Values of date columns (`type: 'date'` or `time` columns) are date cells or date-time cells (Excel date values) in xlsx, and ISO 8601 text in csv. Wall time in the display zone.
- Duration columns (`duration`, decimal duration included) follow the Grid duration column rules: in xlsx a `[h]:mm` number cell of working hours (with 8 hours a day, `1d 4h` is `12:00`), in csv English letters (`1d 4h`, `1.5d`).
- Other columns with `format` use that text. `predecessorColumn` (`1.4.4SF, 1.4.10FS+1d`) falls here. Duration unit letters (`timeEditorMessages.units`) are used only on screen per the Grid rules, and the sheet gets English letters (paste reads both).
- Child tasks of a collapsed summary are left out, as on screen. For an expanded sheet, call it after `setCollapsed(id, false)`.
- The new task input row and rows loading in branch loading are not tasks and are left out.
- Column `render` and `mount` do not run. For a column with only a `render` that changes screen text, also give `format` so the sheet text matches the screen.
- Advanced settings. The options are `SheetOptions` from `flowact/grid`, with the same rules as those of `gridSheet` (advanced settings in the export section of the `flowact/grid` README). Ids in `columns` are column ids of the `columns` option (`predecessors` for `predecessorColumn`, `wbs` for the WBS column), and hidden columns can be chosen too. An unknown id throws `RangeError`. `style` is called only for task row cells, and `record` is the store record. It is not called for the new task input row or loading rows. The `value` of a time column is wall-clock ISO text in the display zone, as in Grid. The type argument `R` is the record type given to `createGantt`. `Gantt` has no record type, so the caller sets it. With no options or `{}`, the result is the same as the sheet without options.

```ts
const sheet = ganttSheet(gantt, {
  columns: [{ id: 'name', header: 'Task' }, { id: 'start' }, { id: 'end', format: 'date' }],
  style: ({ record, column }) => (column === 'end' && record.late ? { fill: '#ffc7ce' } : undefined),
});
```

## Output (PNG, SVG, PDF, print)

```ts
import { ganttScene } from 'flowact/gantt';
import { paginate, readFont, toPdf } from 'flowact/export';

const scene = ganttScene(gantt, { fonts: [readFont(fontBytes)] });   // Scene
const pdf = await toPdf(paginate(scene, { orientation: 'landscape' }));
```

For a drawing on large paper, `pageFrame` puts a title block, page numbers, and a legend on every page, and `scale: { pages }` fits the plan to a number of pages. The same pages go to `printPages` of `flowact/dom`.

```ts
import { pageFrame } from 'flowact/export';

const pages = paginate(scene, {
  size: 'A1',                             // A4 to A0, Letter, Tabloid, ANSI C to E, or { width, height } in px
  orientation: 'landscape',
  scale: { pages: 2 },
  frame: pageFrame({ title: [{ label: 'Project', value: 'North bridge' }, { label: 'Revision', value: 'C' }], legend: true }),
});
```

- `legend: true` explains the marks this Gantt draws (`Scene.legend`): tasks, summaries, milestones, critical tasks, progress, baselines, lines, and so on. The names come from `messages.legend(part)`. Give a list of `LegendEntry` instead to choose them.

- `ganttScene(gantt, options)` builds a draw list (`flowact/export` `Scene`) from the Gantt's current state. It is a separate export, so it is not in a bundle that uses only `createGantt`. PNG and print pass the same scene to `flowact/dom` helpers.
- Range. Rows are all derived rows of the inner task grid (collapse applied, rows outside the scroll included), and `rows: { from, to }` is a range of those row numbers. Time is the project range, changed with `time: { from, to }` (Minute), or fixed by the Gantt's `timeRange`. The project range runs from the earliest start to the latest end of tasks with bars, widened to the bottom zoom tick cell boundaries. On a side where a dependency line bend (10 px plus half the line width), half a milestone diamond, or a one-sided date bar mark extends past that boundary, the bottom tick cell is widened further by that width, skipping cells of width 0 hidden by `hideNonWorking`, up to 8 cells. Zoom is `getZoom()`. Giving a zoom level name in `zoom` uses that level. `visible: true` takes only the rows and time scrolled into view. All timeline layers (shading, lines, bars, dependency lines, markers) follow these rows and times. The timeline part is clipped to the time range and row range box, like the screen pane. So markers outside the range (for example, a marker before the project range) are left out, and in a scene with `time`, dependency line pieces that go outside the range are also left out.
- What it includes. The task grid (`flowact/grid` `gridScene`, without the filter row. The new task input row and branch loading rows use the screen tree cell text `messages.newTask` and `messages.branchLoading` in the `--fs-gantt-new` color), a 6 px splitter strip between grid and timeline (the screen splitter width and the `--fs-grid-line` color), time axis header cells and text (text outside a cell is clipped without an ellipsis. A cell reaching past an end of the timeline is cut to it, as on screen, so its text starts inside the timeline, and text that does not fit such a cut cell is not drawn), and then, in screen layer order (bottom to top), these. Non-working shading (bottom tick cells with no working minutes in `calendar`, the same function as the screen `nonWorkingRuns`), vertical tick lines and horizontal row lines, baseline bars (alternative schedule bars during `setAlternative`), slack (with `slack: true`, after the critical computation finishes), task bars (progress, critical, overdue marks, and the background-color border and dashed line of a `constraints` conflict), summary bars (the progress fill covers the whole box), milestone diamonds, one-sided date bars (progress and overdue marks in a box inside the 3 px date-side border), split tasks (a 2 px line through the middle of the full bar and segment bars, with progress per segment by working minute ratio), summary row rollups, group row duration bars, deadline ticks, the box of an unloaded predecessor or its mark at the row's leading edge, `constraints` marks and heads, dependency lines (`routeLinks`, the same path function as the screen, routed once over the whole chart and cut per page, so the vertical stretches have the same x on screen and on every page; milestones are left and entered at the diamond tips; with end arrows and the critical color), the today line, and markers (line, 12% opacity range and end line, name tag just below the axis). Bars are `figure` groups named with the screen accessible name (`messages.bar`, without the selection mark), segment bars with `messages.segment`, and markers with `label` and `description`. Shading, lines, baselines, slack, deadlines, dependency lines, and the today line are `artifact` groups. What it leaves out. Selection, focus, edit previews, badges, handles, and consumer layers (add `layers` directly to the returned `Scene.items`).
- The load panel. With `resources`, it sits under the rows: every resource's name and its buckets over the time drawn, filled as on screen, the over-allocated ones with the status pattern. Pages cut between resources. `visible: true` takes the resources scrolled into view, and `load: false` leaves the panel out.
- A bar's own content. The `bar` option (`(ctx) => SceneItem[]`) draws over the bar's fill and progress in place of the screen's `barContent`. `ctx` is `BarContentContext` with `box` (scene coordinates) added, and what it draws is cut to that box. A milestone's box is the square its diamond is turned from. Measure text with `layoutText` of `flowact/export`. SVG, PDF, PNG and print use the same scene, so it reaches all of them.
- Pages. The task grid repeats at the start side of every page (`repeat.start`), the time axis header repeats at the top of every page (`repeat.top`), and pages are cut at row boundaries and bottom tick cell boundaries. Bars and dependency lines that cross a page boundary go into both pages, clipped to the page box, and continue on the next page from the cut.
- Colors. `theme: 'screen'` (default) uses the Gantt root's computed `--fs-gantt-bar`, `--fs-gantt-bar-line`, `--fs-gantt-summary`, `--fs-gantt-milestone`, `--fs-gantt-critical`, `--fs-gantt-critical-bg`, `--fs-gantt-deadline`, `--fs-gantt-constraint`, `--fs-gantt-inactive`, `--fs-gantt-group`, `--fs-gantt-rollup`, `--fs-gantt-progress`, `--fs-gantt-shade`, `--fs-gantt-baseline`, `--fs-gantt-alternative`, `--fs-gantt-slack`, `--fs-gantt-link`, `--fs-gantt-today`, `--fs-gantt-status`, `--fs-gantt-progress-line`, `--fs-gantt-marker`, `--fs-gantt-marker-fg`, `--fs-gantt-new` and the grid variables. `'default'` uses the stylesheet defaults. The task grid takes the same `theme`. The gradient of one-sided date bars is drawn at 50% opacity of the bar color, and the 12% `color-mix()` of marker ranges at 12% opacity of the marker color.
- RTL. Like the screen, the grid is on the right and time flows to the left. The PDF writer draws RTL scenes in bidirectional order.
- Limits. Branch rows whose children failed to load are also drawn with the loading text. The screen shows `messages.branchFailed`, but the failed state is not in the Gantt state the scene reads. The italic of both row texts is left out. The width of the task grid part is the full width of the visible columns, not the width of the screen's left pane. So a grid whose column widths sum to more than about 690 px throws `RangeError` on the `paginate` default of A4 portrait, because the repeated header uses the whole page width. In that case use landscape (`orientation: 'landscape'`) or `scale` (a number or `'fit-width'`). Colors changed through a marker `className` are not Gantt root variables, so they are not read, and the marker color is used. The marker name tag width is measured with the scene font. Marker name tags are drawn once, above the first row of the scene. The screen keeps tags under the scale during vertical scroll, but on pages split by rows only the page that holds the first row has tags.

## Split tasks

Mapping `fields.segments` (scheduling `TaskFieldMap.segments`, a key or `SegmentField`) draws tasks with two or more remaining segments as split tasks. `taskTimes` reads and normalizes segments on the task calendar. A task with one remaining segment is a normal bar with that segment as its start and end.

- One `role="group"` box per row (`aria-label` is the task name). Inside it, a full bar (`role="button"`, `data-split`) draws the gaps as a thin line from the first segment start to the last segment end, and a `role="button"` bar (`.fs-gantt-segment`) sits on it for each segment. Bars of non-split tasks stay as they are, without a group.
- The full bar name is the normal bar name plus the segment count (`Task 1.2.1, start 2026-11-17 08:00, end 2026-11-24 17:00, duration 5d, 2 segments`). The duration is the sum of the segment working minutes. Segment names are `messages.segment` (`Segment 2 of 2, start 2026-11-20 13:00, end 2026-11-24 17:00, duration 2d 4h`).
- The tab stop is the single full bar, and focus that arrives through ArrowUp, ArrowDown, and `focusBar` also goes to the full bar. Segment bars have `tabindex="-1"`. `]` moves focus from the full bar to the first segment, from a segment to the next segment, and from the last segment to the full bar. `[` does the reverse. The name of the focused segment bar announces the chosen segment, so nothing goes to the live region. A segment bar pressed with a pointer also takes focus. If an edit joins that segment away, focus goes to the task's full bar.
- On segment focus, ArrowUp and ArrowDown (to other bars), ArrowLeft (to the grid), Space (selection), L (link), and P (progress) act on the task, like the full bar.
- Link lines, critical, selection, `late`, deadline, baseline, and slack attach to the full bar, per task. The deadline is compared with the last segment end.
- Progress is one task value and fills from the first segment by that ratio of the sum of segment working minutes. Within one segment, the working minute ratio is drawn as the width ratio. The progress handle sits at the fill end (`fillX`).
- Load is one `LoadItem` per segment. Gaps have no load.
- Grid start, end, and duration cells show the field values the column reads, as is. If loaded field values differ from the segments, the stored values show until the task is edited.
- `recalculate()` judges segmented tasks by their segment values. If the scheduled segments differ from the stored normalized segments, it writes the segment field and the start, end, and duration fields that had values. It does not create fields that were absent.

Editing. Computation uses the segment edit functions of `flowact/scheduling`, and snapping uses the same `dragStep` as bar drag. One keyboard arrow moves to the next snapped position, like a normal bar.

| Edit | Pointer | Keyboard | Result |
|---|---|---|---|
| Segment move | Drag the middle of a segment bar | Focus a segment, Enter for move mode, ArrowLeft, ArrowRight | Moves only that segment, keeping its working length. Does not pass neighbor segments, and stops where it touches and joins (`moveSegment`) |
| Segment resize | Drag the 6px at either end of a segment bar. The first segment start and the last segment end are the task start and end | In segment move mode, Shift+Arrow (end), Alt+Arrow (start). In full bar move mode, Shift+Arrow is the last segment end and Alt+Arrow the first segment start | Changes only that end. Does not get shorter than one snap unit (`clampSpan`). Joins when it touches a neighbor (`resizeSegment`) |
| Full move | Drag the connecting line visible in a gap | Focus the full bar, Enter for move mode, ArrowLeft, ArrowRight | Moves all segments by the same working minutes (`shiftSegments`). Segment bars move along during the drag |
| Split | Double click a segment bar or a non-split task bar | Focus a segment or a non-split task bar, S. Cuts at the snap unit boundary nearest the middle of that segment's working time | Cuts at the time snapped from the pressed x, like a move start, and pushes the rear piece and later segments back by one keyboard step (`splitSegment`). If one side of the cut has no working time, writes nothing and emits `messages.cannotSplit` in the badge beside the bar and the live region |
| Join | Double click the connecting line | Focus a segment, J. The gap after that segment (the gap before it for the last segment) | Removes that gap and pulls later segments in by the gap's working minutes (`joinSegments`). If one segment remains, a one-element list |
| Selection move | Drag a segment or connecting line of a task among two or more selected tasks | Enter on that task's full bar or a segment | Moves the whole selection by the same working minutes, and split tasks move their segment list as a block (`shiftMember`). Summary move is the same. Resize affects only the grabbed segment |
| Progress | Drag the handle | P (full bar or segment) | Segment working minutes up to x divided by the total segment working minutes. An x inside a gap counts as the end of the previous segment (`shareAt`) |

- With `hideNonWorking`, if two or more segments fall wholly within one hidden stretch, they are all drawn overlapping as the same milestone-width mark at the same collapsed x (`barBox`). The handle (`fillX`) fills from the earlier segment, so it moves from the mark's left end to its right end until the earlier segment is full, then starts again from the left end for the later segment's share. When the handle is dropped on overlapping marks, `shareAt` sums the working minutes of the overlapping segments and counts by the width ratio from the mark's left end (the left end is 0 for all overlapping segments, and the right end is all of them full). So the dropped x and the handle x after the drop can differ. Dropping in the middle of a 12px mark of two segments with 120 working minutes each uses half of the two segments' working time, that is, up to the end of the earlier segment, and the handle goes to the mark's right end. If the two segments have 60 and 180 working minutes, the same point uses up to 60 minutes of the later segment. Screen x cannot separate overlapping segments.
- The two double click edits and S and J work only with `fields.segments`. They do nothing for summaries, milestones, and tasks with only one date.
- Writes touch only the task's segment field and the start, end, and duration fields that had values (`taskTimes.write`). Other records are written only for tasks `autoSchedule` moved. One store transaction, so one undo reverts it. Even without `autoSchedule`, the segment field is written, so the bar follows.
- Dragging the first segment before a link bound makes `autoSchedule` (`gaps: 'preserve'`) push the task as a block to the bound. During the drag, the ghost draws where the engine will place it, one box per segment. The preview result gives only the start and end, so ghost segments are the drawn segments shifted by the working minutes the start moved.
- The full bar has no resize zones. The full bar is visible only in gaps, and its ends belong to the first and last segments.
- Keyboard move mode draws segment bars at the new position on each arrow, and Enter writes the segment field and the start, end, and duration fields that had values, like the pointer. The step announcement in segment move mode is that segment's start and end. A segment joined by touching a neighbor goes no further on arrows in the same direction, and splits again on one step in the opposite direction. Mixing move and resize within one move mode continues from the position reached so far.
- S and J save at once (one store transaction). After saving, focus stays on the front piece or the joined segment, and goes to the full bar if one segment remains. S and J on the full bar do nothing.
- Grid start, end, and duration cells write that one field, and `autoSchedule` on the same store turns it into segments in the same transaction. Start is a full move, end is the last segment end, and duration is the last segment length. An end or duration that leaves no working time in the last segment is refused with `messages.refused`, and clearing the start or end also makes the segment field an empty list.
- In a Gantt without `autoSchedule`, editing a time cell of a split task writes only that field, and the segments win, so the bar does not move. This is the same kind of limit as a normal task's start cell not moving the end without `autoSchedule`.

## Task grid time editing

The time columns of the left grid are `flowact/grid` `time` (`TimeField`) and `duration` (`DurationField`) columns, and the cell editors are the shared editors of `flowact/time-editor`. The Gantt passes four things to the grid.

- `zone`. Time cells show the wall clock of the Gantt `zone` and write in that zone. It is the same zone as bars, scheduling, and drag saves, so the time typed in a cell and the bar position agree.
- Non-working day calendar. Cell editors with dates mark non-working days with the calendar the task is scheduled on (the intersection of its own `calendar` and the assigned resources' calendars, the same resolution as `autoSchedule` and drag snapping). A task with no calendar key and no assignment uses `calendar`, so the days match the timeline shading. Days the task calendar works, like Saturday for a task on a 24-hour calendar, are not marked even if shaded. Shading uses the single project default calendar, but the edited date is scheduled on the task calendar.
- `timeEditorMessages`. Replaces editor messages. Same shape as the Scheduler option of the same name.
- Date grid. Given `dateGrid` (imported from `flowact/time-editor`), a date grid button attaches after the input of date and date-time cell editors such as start and end, and Alt+ArrowDown also opens it. The grid follows the Gantt's `locale`, `hourCycle`, `calendarSystem` (the same resolution as the Date and time text section) and `weekStart`. The week start matches the time axis week cells, by default Monday. The stored value of a chosen day is the same regardless of locale, `hourCycle`, and `calendarSystem`. Without it, the grid code is not in the bundle. Custom cell editors also receive the same five values through `ctx.time` (date grid item of the `flowact/grid` README).
- Date sections. Given `segmentedInput` (imported from `flowact/time-editor`), the task grid's date editors and `taskEditor` show their own sections: the same text and keys in every browser, in the order, digits and clock of `locale`, `hourCycle` and `calendarSystem`. In a cell, Tab moves between the sections and leaves from the last one, as in the `flowact/grid` README. Without it the browser's own inputs show and the section code is not in the bundle. A calendar `Intl` writes with words or restarted years (`chinese`, `dangi`, `hebrew`, `japanese`) keeps the browser's input.

The cell editor of a field with an original zone (the `zone` option of `keyField`) shows the original zone and offset through the `recordZone` the grid passes. The Gantt passes nothing extra.

Columns are built from the same fields as the Gantt `fields`. An edit writes that one field to the store, and `autoSchedule` on the same store aligns the schedule with the same rules as bar edits. Changing the start rewrites the end, keeping the duration, when `fields.duration` is mapped; without it the end stays and the length changes. Changing the end rewrites the duration (when there is a duration field). Successor tasks move. Absent fields are not created. An edit the engine refuses (an end before the start, and so on) keeps the editor open and emits `messages.refused`. A commit that does not change the value writes nothing.

```ts
const units = { hoursPerDay: 8, daysPerWeek: 5 };
const fields = { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime), duration: keyDuration('estimate', workUnits(units), 'work'), ... };
const columns = [
  { id: 'name', header: 'Task', value: (r) => r.name },
  { id: 'start', header: 'Start', time: fields.start },
  { id: 'end', header: 'End', time: fields.end },
  { id: 'duration', header: 'Duration', duration: fields.duration, workDay: units }, // working durations need workDay
];
```

- A `Minute` key field (`start: 'start'`) passes `keyField('start', minutes)`, which reads the same value, to the column. A working-minute key duration is `keyDuration('duration', { parse: (raw) => raw, format: Math.round }, 'work')`. Both are floating, so the editor shows `Same time in every time zone` instead of a zone, because scheduling reads these values without a zone.
- A date-only end is an inclusive end, so the cell also shows and writes the last day.
- `value` columns that are not time columns (display-only columns) stay read only.

## Selecting and opening

- Without `selection` the Gantt holds and draws the picked tasks itself. Every time the user picks on a bar or a grid row it reports `onSelectionChange({ ids })`. Given `selection`, it is controlled: it draws that list only and gestures are reported, not applied. They are applied when the app calls `setSelection(ids)`. The same meaning as the grid options of the same name.
- `setSelection(ids)` does not call `onSelectionChange`, because the app already knows the value. The same set of ids again does nothing. Ids the Gantt does not hold and repeated ids are dropped, so they are neither drawn nor reported as a change. The last id left is what a Shift range extends from. `getSelection()` returns the ids picked now.
- A Gantt selection is always a list of ids. The task grid is given no `selectAll: 'query'`, so no query selection arises; one arriving from elsewhere names no ids and is reported as an empty list.
- The picked tasks show on both the grid rows and the bars. They are picked with a pointer or with a keyboard (gestures section). A `readOnly` Gantt still selects.
- Given `onOpen`, a double click and Ctrl/Cmd+Enter each report `{ id, record, part, event }` once. `part` is `'row'` for a grid row and `'item'` for a bar, a segment or a rollup mark. A task with no dates opens from its row too. Inside a text box, a button or an open cell editor nothing opens.
- Given `onMenu`, a right click, a long press lifted in place, and Shift+F10 or the menu key each report `{ id, record, part, x, y, event }` once, with the `part` of `onOpen` and the place in client pixels, so the app draws a menu of its own there. `event.preventDefault()` keeps the built-in menu shut. From the keyboard the place is under the focused bar or cell. A long press that moves is a drag and reports nothing. Whether it is set is read when the Gantt is created.
- Calling `event.preventDefault()` in the handler stops what the Gantt itself does with that gesture (splitting and joining on a double click on a bar, the task grid's cell editor and branch toggle). Without that call those actions run as usual.
- The `SelectionChange` and `OpenInfo` types live in [`flowact/dom`](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#what-a-view-reports-about-selecting-and-opening) and every view uses the same ones. `OpenInfo.part` can gain values in a minor version, so a `switch` on it needs a `default` branch. `OpenInfo.start` is filled only by views that draw one record as several boxes.

## Task detail editor

`editor` opens one modal dialog for a task. Pass `taskEditor` for the editor this package ships, or your own factory to fill the body; the dialog, its buttons, Escape, the focus and the save stay with the Gantt.

```ts
import { createGantt, taskEditor } from 'flowact/gantt';

const gantt = createGantt(container, { ...options, editor: taskEditor });
gantt.openEditor('task-1'); // also reaches a task with no dates and no bar
```

- Opening. F2 on a bar, a double click (two taps on a finger) on one, or `openEditor(id)`. With `fields.segments` a double click splits the task, so F2 is the way in. The double click calls `onOpen` first, and `preventDefault()` keeps the dialog shut. A locked task opens none, and F2 says why.
- Fields. Name, dates, length, progress, constraint, the second constraint when `fields.secondConstraint` maps it, and the predecessors when `columns` holds a `predecessorColumn`. Only fields that `fields` maps to something it can write are shown. A summary shows no dates, length or progress, as those come from its children.
- Saving. The same path as a drag, so one transaction and one undo step cover the task and everything the scheduler moved with it. Only what was typed is written, and an emptied field is removed from the record. A refusal keeps the dialog open and shows the reason. The dialog does not clear a date; the grid's date cell does.
- Your own factory. `(el, { record, bar }) => ({ read, destroy })`. `read()` returns a patch: a missing key is unchanged, a key given as `undefined` is cleared, and a throw refuses the save with its message. An optional `related()` names other records the save changes, in the same transaction.

### A dialog in sections

`taskSections` is an `editor` whose dialog changes everything about a task: its dates, who works on it, its links both ways, and its calendar.

```ts
import { assignmentSection, calendarSection, createGantt, generalSection, linkSection, taskSections } from 'flowact/gantt';

const gantt = createGantt(container, {
  ...options,
  editor: taskSections([generalSection, assignmentSection, linkSection, calendarSection]),
});
```

- The list is the dialog. Leave a section out, or put your own between them. The first is open and the others open on their titles, where a few words say what each holds. A section shows only where `fields` maps something it can write and the task has a use for it: a milestone has no assignments.
- `generalSection` has the fields of `taskEditor`: name, dates, length, and progress.
- `assignmentSection` needs `resources` and `fields.assignments`. Each person has units (`50` and `50%` are the same) and work. Typed units change the work and typed work changes the units. On a task with a `fields.fixed` value, the save is the edit of units or work that the schedule answers with the third value, and the section also shows the total work where `fields.work` maps it. A change of both the length and the units is two of the three, so it gives the work.
- `linkSection` needs `fields.predecessors`. It lists the links into the task and out of it, each with its type and lag. A task is picked by its name, with its id where two tasks share one. A link out is written on the successor, in the same save.
- `calendarSection` has the task's calendar, where `fields.calendar` and `calendars` give a choice, and its constraints.
- **Before the save**, a line in the section that changed says what the schedule would do: the new dates, the tasks that would move, the project finish, and the tasks whose links change. It says a refusal the same way. It needs the `scheduler`, and a screen reader hears it.
- **At the save**, what is refused is said at its field, which takes the focus: units that do not read, an unknown task, a repeated link, a dependency cycle. Nothing is written until all of it holds. One save runs the schedule once and is one undo step, the successors' links included.
- A locked successor shows its link and cannot change it. A save that would move a locked task is refused with the name of that task.

Your own section fills an element and answers what it holds:

```ts
import { TaskFieldError, type TaskSection } from 'flowact/gantt';

const noteSection: TaskSection<Task> = (el, { record }) => {
  const note = el.appendChild(document.createElement('textarea'));
  note.setAttribute('aria-label', 'Note');
  note.value = record.note ?? '';
  return {
    title: 'Note',
    write(task) {
      if (note.value.length > 500) throw new TaskFieldError('Keep the note under 500 letters', note);
      return note.value === (record.note ?? '') ? task : { ...task, note: note.value };
    },
  };
};
```

`write` runs at every pause in the typing and at the save, so it changes nothing but the record it answers. Answer the record itself when nothing changed, and `null` in place of a section to leave it out for this task.

## Collapsed rows

`getCollapsed()` answers `{ ids, groups }`: the collapsed records and, with `groupBy`, the keys of the collapsed group rows. It is plain data, so save it as JSON and give it back as `collapsed` or to `setCollapsed(rows)`, and the same rows show. `collapseAll()` and `expandAll()` cover every branch and group.

- `onCollapsedChange` reports what the user collapses or expands, with the whole state. The methods do not call it.
- `collapsed` lists what is closed. A branch it leaves out is open, a new one too. Ids the store does not hold are kept, so data that arrives later finds its row collapsed.
- With branch loading, a branch the state leaves open loads its children, and so do the open branches among them. `expandAll()` loads nothing: a branch whose children have not arrived stays collapsed.
- A `flowact/react` or `flowact/svelte` component takes `collapsed` and `onCollapsedChange` as props. `flowact/vue` and `flowact/angular` take `collapsed` and emit `collapsedChange`. A new value goes through `setCollapsed`.

## Locking edits

Gathering records from several services onto one screen mixes in read-only sources. The app gives the rule as a function and the Gantt only shows its answer. The Gantt holds no meaning of its own for permissions, statuses or qualifications.

- `readOnly` is `true`, or a function that takes one record and answers true or false. `true` locks the whole view; a function locks the tasks it answers true for. Default `false`.
- A locked task draws no end resize zones and no progress handle, and carries `data-locked`. No pointer, finger or keyboard gesture moves it, resizes it, splits it, joins it or changes its row parent. Rollup marks follow the same rule.
- **A link is locked by its successor.** The link is written on the successor's predecessors field, so that is the record the lock stops. A locked task keeps its link handles and may start a link from them or with L. If the receiving end is locked, nothing is saved and `messages.readOnly(name of that end)` is read out. A task of your own waiting for a read-only task of another service is a normal case, so that end is not blocked. Removing a link is done in the successor's Predecessors cell, which a locked successor cannot open either. With `readOnly: true` even the handles go.
- A locked task's **grid cells** are locked too. No cell editor opens, Delete and Backspace clear nothing, and paste and fill skip that row's cells (the same path as `GridSource.editable`; see [`flowact/grid`](https://github.com/flowaction/flowact/blob/main/packages/grid/README.md)). A paste that crosses a locked row skips only that row and writes the others.
- A locked task is still selected, opened, copied and exported. The lock stops writes only.
- A keyboard edit of a locked task (Enter, L, P, S, J, and Alt+Arrow on a grid cell) does nothing and the live region reads `messages.readOnly(name)` (default `<name> is read only`).
- With `readOnly: true` the input row (`create`) is gone, and Ctrl/Cmd+Z and redo do nothing in either pane: nothing on this screen could have written, so there is nothing of its own to rewind. **With `readOnly` as a function, undo stays.** Undo rewinds the store's own history, and the Gantt cannot tell whether a step of it touched a locked task. The lock is on this screen's gestures, not on rewriting the store's history.
- `readOnly` can be changed through `update`. Turning it to `true` ends the edit under way, a waiting long press and an open conflict question. Changing the function so that it locks the task being dragged ends that edit alone. Both are decided by what the function answers, not by its identity, so a new function every render never cuts an edit short.
- `canDrop({ record, to })` asks whether the dragged record may take that place and answers true or false. `to` is the snapped `{ start, end }` in wall-clock minutes. The Gantt moves a bar only on its own row, so it fills in neither `lane` nor `column`. It is the one shape all four views use, so one function can be passed to all of them ([`flowact/dom`](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#locking-edits)).
- On false, the bar shows the place as blocked while the drag runs, with a dashed border, `cursor: not-allowed` and `data-refused`, so it is never colour alone. Releasing there writes nothing and puts `messages.cannotDrop(name)` (default `<name> cannot go here`) in the badge and the live region. A keyboard step reads the same text and Enter saves nothing.
- It is asked only when the place changes. Moving the pointer without moving the snapped dates asks nothing, so one drag costs as many calls as the dates changed. This is the same throttle as `scheduler.preview`.
- Row drags and Alt+Arrow ask too. There `to` is `{ parent }`, the tree parent the record would hang under, `null` for the top level, and no time. Only a move that changes the parent is asked about, so a reorder among siblings is not (`DropPlace` has no axis for it). On false the drop line shows red with `data-refused` while the drag runs, releasing or pressing Alt+Arrow writes nothing, and `messages.cannotDrop` is read out. A move into one's own subtree is still refused on the spot. On a screen that gathers several projects into one tree, this is where moving a task under another project's parent is refused. Whether a locked parent may take a child is the app's answer through `canDrop`, not the Gantt's.
- **A schedule that pushes a locked task.** With a `scheduler`, moving one open task writes its successors in the same transaction. If a locked leaf task is among them, the Gantt marks the bar `data-refused` while the drag runs, reads out `messages.readOnly` with that task's name, and the drop writes nothing at all, not even the open task. Summaries are not counted: their dates follow from their children rather than being written for themselves. The check covers every edit of this view: a bar move or resize, a split or join, an undated row dropped on a date, a row drag that changes a parent, a link, a progress change and the conflict dialog's choice. A cell edit in the task grid (End, Duration, Predecessors, paste, fill) meets the same check on the grid's own write path, where the grid reads the text out through `messages.writeFailed` and a paste or fill writes none of its cells. `recalculate()` is an app call rather than a gesture and is not held by it (`readOnly: true` still returns 0). The answer comes from the preview the drag already ran, so a drop does not preview twice, and it is only looked at when `readOnly` is a function.
- `readOnly` and `canDrop` are different jobs: `readOnly` locks a record, `canDrop` refuses a place. Both are answered by the app's function, and the Gantt holds no rule of its own.
- One limit is left. With a scheduler that answers a preview later (a worker), a drop made before the last step's preview has landed can still save a write that pushes a locked successor. A scheduler that answers at once is asked once more for the place being saved, which closes it. Where it must not happen, make that task manually scheduled (`manual`) so the schedule never pushes it.

## Editing

| Action | Pointer | Keyboard (focus on a bar) |
|---|---|---|
| Move | Drag the middle of a bar. A summary bar moves with all tasks below it. Dragging a selected bar moves all selected tasks with it | Enter for move mode, ArrowLeft, ArrowRight. On a selected bar, the whole selection |
| Stretch or shrink the end | Drag the right 6px of a bar (under a coarse pointer, the smaller of 24px and 1/3 of the bar length) | In move mode, Shift+ArrowLeft, ArrowRight. The view follows the end and announces the end and duration |
| Stretch or shrink the start | Drag the left 6px of a bar (under a coarse pointer, the smaller of 24px and 1/3 of the bar length) | In move mode, Alt+ArrowLeft, ArrowRight. The end stays. The view follows the start and announces the start and duration |
| Progress | Drag the triangle handle below the bar (when there is a `progress` field). The handle sits above both resize zones, so it can be grabbed even near 0%. Under a coarse pointer it is a 24x24px square and appears on the selected bar only | P for progress mode. ArrowLeft and ArrowRight step 10%, and with Shift 1%. Stops at 0% and 100% |
| Create a link | Drag a circle that appears at either end when hovering a bar onto another bar (when `predecessors` is a key or a `RecordField`. If it is a function, links are only drawn). Under a coarse pointer the circle is 24px and appears on the selected bar only | L on the predecessor bar for link mode. ArrowUp and ArrowDown choose the successor bar and focus follows. ArrowLeft and ArrowRight cycle the type through FS, SS, FF, SF. A dashed line joins the two chosen ends |
| Delete a link (`linkSelection: true`) | Click a line to choose it, or tap it. Ctrl or Cmd with a click adds one. The round button on the chosen line deletes it, and a click elsewhere lets it go | K on a bar steps through its links, Shift+K back. Delete or Backspace deletes the chosen links in one undo step, Escape lets them go |
| Change row order or parent | Drag a grid row. The upper half of a row is before, the lower half after. For a summary row, the upper quarter is before and the rest is first child | In a grid cell, Alt+ArrowUp, ArrowDown (among siblings), Alt+ArrowLeft (out of the parent, after the parent), Alt+ArrowRight (last child of the summary above) |
| Give dates to an undated task | Drag its grid row onto the timeline | Edit the grid start cell. A task with neither duration nor end also receives the same length as the drag |
| Save | Release the pointer | Enter |
| Cancel | Escape. A drag of a dated row is also canceled when released outside the grid (on the timeline) | Escape, or focus leaves the bar. Escape in link mode returns focus to the predecessor bar |

- The end snaps to the bottom scale unit (one day at day zoom). The start snaps to the next working time and the end to the previous working time. Moves keep the working time length. Computation is `dragStep` in `flowact/timeline`.
- One keyboard arrow moves to the nearest snapped position in that direction. The reference is the cell holding the moving end (the start for move and start resize, the end for end resize), so it moves only one cell even if the start is in the middle of a cell or later (12:00, 13:00 after lunch). If the next cell has no working time, it skips to a cell with work (Monday after Friday on a 5x8 calendar). On a shift calendar that works every day, weekends also step one day at a time.
- Resize does not go shorter than one snap unit (`clampSpan`). Milestones and summaries only move.
- Tasks with only an end value (duration also empty) and milestones (issues with only a due date, and so on) also only move. A move writes only the end field, in its original notation, and does not create a start field. Dragging the end of the bar is also a move, and keyboard Shift or Alt+Arrow does nothing. Creating a start through resize would silently produce a date the user did not set, so it is blocked (the same rule as single-value events in the Scheduler). These records are left out of scheduling (display rules below), so they snap only to the bottom scale unit, not to working time. So a date-only due date can move onto a weekend date too. Selection moves and summary moves shift only the end of these records by the same working time.
- Tasks with only a start value (end and duration both empty) follow the same rules. A move writes only the start field, in its original notation, and does not create end or duration fields. Dragging the front of the bar is also a move, and Shift or Alt+Arrow does nothing. They are left out of scheduling, so they snap only to the bottom scale unit. Selection moves and summary moves shift only the start.
- Tasks with only an end and a duration (start empty) are normal bars, so they move and resize at both ends and snap to working time. Only fields that existed are written, and the drawn start is not written. A move writes the end (the working time length is the same, so the duration stays), start resize writes the duration, and end resize writes the end and duration. Selection moves and summary moves shift only the end.
- A selection move shifts the selected tasks and the records below selected summaries by the working time the dragged bar moved. The rules are the same as summary move below, and each task moves on its own calendar. One transaction, so one undo reverts it, and the only records written are the selected tasks and the tasks `autoSchedule` moved (edit scope rule). The selection is the grid row selection as is, so selected tasks hidden by a filter move too. End and start resize change only the grabbed bar.
- A summary move shifts the summary itself and all dated records below it by the working time the bar moved (`shiftWork`). Starts snap as starts and ends as ends, so each task's working duration and the working gaps between linked tasks stay. A date-only start reads as 00:00, which is outside working time, so it moves from the next working time. Minute-precision times move according to their nature, so a milestone at a time outside working time (for example, 17:00) moves its start and end together.
- If a saved transaction changes no value (for example, a link moved all tasks back into place), nothing is written to the store and no save notice is given.
- If a bar goes past either end of the scale, the scale widens during the edit and the scroll position shifts by that amount, so the bar stays on screen. Canceling restores the original width.
- The link type is set by the grabbed side and the dropped side. End to start is FS, start to start SS, end to end FF, and start to end SF. The nearer half of the dropped bar is the dropped side. A new link is appended to the end of the successor task's `predecessors` as `{ source, type }`, written through that field's key or the `write` of its `RecordField`.
- Links that create a cycle, links that already exist with the same type, and links to the task itself are refused without touching the store, and the reason goes to a badge beside the bar and the live region. Links of a different type between the same two tasks are saved. Saves the engine refuses (`ScheduleRefusal`) are handled the same way.
- If a time field write from a bar move, resize, keyboard edit, date drop, or `recalculate()` throws `flowact/time` `AmbiguousTimeError` (writing the second occurrence of a time that occurs twice in the original zone in wall-clock notation), it is also refused, and `timeEditorMessages.ambiguousTime(zone)` goes to the badge and the live region. Task grid cell edits emit the same message per the grid rules.
- If the engine refuses a cell edit in the grid pane (for example, a task that loses all working time when its assignee changes), the editor stays open and the `messages.refused` text goes to the editor error and the grid's live region. It is the same message function as bar edits, so changing `messages.refused` changes both. Cell edits (the Resource column `assignmentColumn`, and others) and bar edits refused by `flowact/scheduling` `refuseOverlap` (store-wide overlap refusal) emit `messages.overlap(task, resource, start, end)` in the same place (default `Not saved: Task 1.1.2 would overlap on Resource 5, <start> to <end>`, where the range is the first overlap). The resource name is `resources.name`, or the id if absent. Other write errors use `gridMessages.writeFailed` (the grid default if absent). If the engine refuses paste and fill in the grid pane, the same `messages.refused` text goes to the grid's live region.
- During a row drag, the drop position is shown with the same line in both the grid and timeline panes. A position inside a summary shows that row as a box, and a position that would be refused shows red. When the pointer is outside the grid, the indicator disappears, and releasing there cancels. However, rows of tasks and milestones with neither start nor end receive dates when released over the timeline. The time at the dropped x is snapped to the bottom scale unit and the next working time, like a bar move, and written as the start. The dropped y is ignored, so row order stays. During the drag, a ghost from the snapped start for the length is drawn on that row. Through the same `scheduler.preview` path as bar drag (one at a time, only when the snapped start changed, at 100ms intervals), ghosts of the successor tasks that drop would move and a count badge are drawn. The badge sits to the right of that row's ghost. When that drop's preview arrives, the row's ghost also moves to where the engine will place it (pushed to the link bound if it is before the bound), so it matches the bar after the drop. Before the preview arrives, and after the snapped start changes until a new preview arrives, it is drawn at the snapped position. The write is one store transaction, so the start `autoSchedule` pushed to the link bound and the successor moves revert in one undo. If there is a duration value or it is a milestone, only the start field is written. For a task with neither duration nor end, `defaultDuration` (working minutes, default 480) is written to the `duration` field, or, if `duration` is not mapped, the end at that length is written to the `end` field. The save is announced with `messages.saved`. Summary rows and dated rows cancel. There is no action that drags a bar onto the grid to clear its dates.
- When a grid start cell commit, paste, or fill gives a start to a task with neither start nor end, the same length rule as the drag above (`defaultDuration` or the end) is written in the same transaction. So the task enters the schedule with the keyboard alone, and one undo reverts both. If there is a duration value or it is a milestone, only the start is written, and if the same paste also enters an end or duration, that value sets the length. A commit that does not change the value writes nothing. API transactions written directly to the store do not get the length added.
- A row move is one transaction that moves one record in the store (`dropIndex`), and if the parent changes, the `parent` field is written too. If `parent` or `progress` is a `RecordField`, it writes through its `write`, so the stored record keeps its nested structure and only the path the accessor points to changes. Moves into its own subtree are refused. Only summaries can be parents (the engine does not accept non-summary parents). While the grid is sorted by a column, it does not accept row moves, because row order is not store order.
- During a drag, only the grabbed bar redraws on each pointermove. The engine is not called. `scheduler.preview` is called one at a time, only when the snapped date changed, 100ms after the previous preview finishes. It draws ghosts (dashed boxes) of the tasks the result would move and a count badge. If the preview refuses, the bar turns red, the reason appears in the badge, and dropping there does not save.
- Constraint conflict choices (`conflictChoices: true`, needs `scheduler`). When saving a user edit (bar drag, keyboard move, drop of an undated row, splitting and joining split segments, pointer and keyboard link adds, progress, grid cell edit) is refused with `kind: 'conflict'` (from the preview result or from the store hook at save) and some task in the conflicts has a dated constraint as the violated bound (`violated.kind === 'constraint'`), the edit is refused with the badge and live region, and then two choices are previewed with `scheduler.preview`. Remove adds, to the drop's same write, writes that clear those tasks' `fields.constraint` (deleting the field for a key, `write(r, undefined)` for a `RecordField`). Move keeps the constraint type and adds writes that change its date to where the drop puts the task (the date of the remove preview: the start for SNET, SNLT, MSO, the end for FNET, FNLT, MFO). If either passes, a modal `dialog` opens (`role="alertdialog"`, `aria-modal`, title `messages.conflictTitle`, description `messages.conflictText(task, constraint, date to move to)`, one sentence per task), with focus on Cancel (`messages.conflictCancel`), which writes nothing. The buttons are `messages.conflictRemove(count)`, `messages.conflictMove(count)`, and Cancel, in that order, and a choice whose preview is still refused is `disabled` (Tab skips it). A move whose every new date equals the current constraint date (such as an own-start SNET of a task a predecessor already holds there, which would write the refused edit again) is `disabled` too. If both are refused, only the refusal remains, with no dialog. A choice saves the drop and the constraint writes as one store transaction (including tasks `autoSchedule` moves), so one undo reverts everything, and it announces `messages.saved`. If the engine refuses again at save, the badge refuses it. Cancel and Escape write nothing and leave the badge, and on close focus returns to where it was before opening (the bar, for a keyboard move). If the store changed or a new edit started while waiting for the preview, nothing is asked. A constraint write redraws the constraint marks, critical, and the conflict pass like any other store change. Inactive tasks leave the engine, so they have neither conflicts nor choices. A bound a manual task violates is not refused, so nothing is asked. A grid cell edit puts the refusal text under the cell editor (no badge) and opens the same dialog, and once a choice is saved, the editor closes and the cell shows the saved value. If the store changed while the dialog was open and the choice's save is refused, the editor and the refusal note stay and the badge shows the new refusal. On Cancel the editor and the refusal note stay, so the value can be changed or Enter asks again. When off (default), only the refusal is shown. The look is `.fs-dialog` and `.fs-btn` of `flowact/ui-css` (Cancel the filled default, the others outline), so it follows the preset, brightness, high contrast, and forced colors, and as an element inside the Gantt root its button row flips in RTL. There is no choice to make a link inactive.
- Edits that break the task's own constraint. With `scheduler`, when a user edit above writes dates of a task that break that task's own dated constraint (`SNET` and `FNET` before the date, `SNLT` and `FNLT` after it, `MSO` and `MFO` anywhere else, comparing the start or end in working time of that task's calendar), it is not saved and is refused like other conflicts (`kind: 'conflict'`, `violated.kind === 'constraint'`, default text `Not saved: conflicts with <task>`). With `conflictChoices`, the same dialog asks remove or move (the constraint date to where the task was dropped). Drag and keyboard move make this check before the engine preview and show the refusal in that step's badge and live region. Manual tasks, inactive tasks, summaries, and undated records are not checked (the engine does not bind them by that constraint). `recalculate()` writes engine positions, so it is not checked. A Gantt without a scheduler is not checked, as constraints do not bind dates there. Edits that break the task's own constraint are refused even when the store's `onConflict` is `'accept'`, because the engine keeps the task at its own constraint, so accepting would write nothing and show no conflict mark.
- A finger picks a bar up only after a 500ms long press (`LONG_PRESS_MS` in `flowact/dom/internal`). Moving more than 15px (`LONG_PRESS_TOLERANCE_PX`) before that, or the browser starting a scroll, drops the press: it only scrolls and saves nothing. Bar move, resize at both ends, the progress handle, the link handles, and grid row drags all work this way. Once picked up, that bar takes the dashed editing outline (`data-editing`), so it says so before the finger has moved. Mouse and pen still start at the press. No `touch-action` is set on bars, handles, or rows, and that touch's moves are taken only while a drag holds (`holdPan` in `flowact/dom/internal`), so a finger that was not picked up always scrolls both panes. A Gantt with `readOnly: true` picks nothing up, so a swipe over a bar always scrolls too. `contextmenu` is prevented while a press and a drag run. The waiting press is watched on the window, so a redraw that takes the pressed bar out of the DOM cannot lose the finger's move, lift, or cancel. A second finger (a pinch or a two-finger scroll) drops the press that was waiting. The session is built from the store at the moment of the pick-up, so a task moved, dropped, or taken by another edit during that half second is either not picked up or dragged from its new dates. After the pick-up, moves within 15px of where the finger landed are not a drag yet (mouse and pen keep the 4px of `dragStep`), so the bar does not jump and a press let go in place saves nothing. A finger selects a bar on the tap, not on the press, as grid rows do, so a swipe that starts on a bar leaves the selection and the marks on it alone.
- Under `(pointer: coarse)` the targets a finger hits grow to 24px (WCAG 2.5.8 Target Size (Minimum), https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). A bar's resize zones become the smaller of 24px and 1/3 of the bar length instead of 6px, a link handle 24px instead of 10px, and the progress handle a 24x24px square instead of 10x5px (the triangle is drawn inside it unchanged, with the square centred on the bar's bottom edge). A finger has no hover, so both handles appear on the one selected bar rather than the bar under the pointer. Tapping a bar selects it and brings up its handles. A fine pointer keeps 6px, 10px, and 10x5px on the hovered bar.
- During a bar drag, when the pointer is within 32px of the timeline's left or right edge, the timeline scrolls horizontally that way. A link drag also scrolls vertically at the top and bottom edges. A row drag scrolls only vertically at the top and bottom edges, with no horizontal auto-scroll. To drop an undated row on a date not currently visible, scroll the timeline or change the zoom first.
- Keyboard move mode announces the start, each step's dates and the number of tasks that will move, the save, and the cancel in the live region (`role="status"`). When an edit moves the project finish (the latest end of dated tasks; summaries with children cover their own tasks, so they are not looked at, while a dated summary without children counts, as the engine places it like a task, and so does an undated task the step's preview gave dates), `messages.finishMoved(before, after)` (default `project finish from <before> to <after>`, `formatMinute` text) is appended to the step text. Before is the drawn date, and after is computed over the dates the step's `scheduler.preview` returned, so it is appended only on steps whose preview arrived. The save text gets the same text when the finish differs before and after the save. Pointer drags, links, and `recalculate()` saves do the same. Link mode announces the chosen successor task and type (`messages.linkAt`), and progress mode each step's value (`messages.progressAt`). Progress saves are announced with `messages.progressSaved` for both pointer and keyboard.
- Keyboard links follow the same refusal rules as pointer links. If the chosen bar is the predecessor bar itself (Enter right after L), it is refused as a link to itself.
- Every keyboard edit is one store transaction, so one Ctrl/Cmd+Z reverts it.

### Dragging in from outside

`dropIn` takes an element of the app dragged in from outside, as the [shared part](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#dragging-in-from-outside) describes.

```ts
createGantt(el, {
  store, fields, columns, calendar,
  dropIn: ({ data, to, row }) => ({ id: newId(), name: data.title, kind: 'task' }),
});
```

- Over the timeline, `to` has the snapped `start` and `end`, and the Gantt writes the start. A task without a length gets the item's `duration`, in work minutes, or `defaultDuration`. Over the task grid `to` has no dates, and the record keeps its own, or none.
- `row` is `{ id, place }`: the task under the pointer and `'before'`, `'after'` or `'into'`, by the same rules as a row drag, and `to.parent` is the parent that gives. The Gantt writes the parent and puts the record at that place. `row` is null, and the record goes last, while the grid is sorted or grouped and when no task is there.
- The same lines as a row drag and a dashed box show where it lands. A place `dropIn`, `canDrop` or `readOnly` refuses is red, with the reason beside the box, and a drop there writes nothing. The scheduler runs in the same transaction, so one undo takes everything back.
- A record the store already holds moves with its length. A parent does not go under its own child, and a task with actual dates keeps them.
- `gantt.dropIn(item)` is the way without a drag. It starts on today when the timeline reaches it, else on the first date in view. With an `editor` it opens the task detail dialog, and Save writes it. Without one it writes the record at once and focuses its bar.

At 10,000 tasks, one `autoSchedule` preview can take about 32ms, and longer on a slow device. To keep that work off the main thread during a drag, run a store copy and `autoSchedule` in a worker and pass its `preview` in `scheduler`, which also accepts a preview that returns a Promise.

## Structure

| Part | Behavior |
|---|---|
| Scroll | Each pane has its own scroll container, and their vertical positions stay the same. Both panes always draw a horizontal scrollbar, and only the timeline's vertical scrollbar shows |
| Header height | The larger of the grid header and the scale row count (24px per row). The first body row has the same y in both panes |
| Layers | The timeline body stacks 9 layers in a fixed order (`LAYERS`). Shading, grid lines, baseline, slack, bars, deadline, edit indicators, links, markers. Later layers draw over earlier ones. Elements from `layers` are inserted right after the fixed layer chosen by `after` |
| Layer classes | Layer element classes are `fs-gantt-layer` and `fs-gantt-<LAYERS name>`. The slack layer is `fs-gantt-slacks`, the slack line of each task inside it is `fs-gantt-slack`, and the line color is the `--fs-gantt-slack` variable. Use the layer class to hide the whole slack layer or change stacking, and the line class for the line shape |
| Overscan | 400px vertically, and 400px horizontally in 200px steps, so small horizontal scrolls do not redraw |
| Critical path | Computed in a separate task after the first frame and after edits, with `aria-busy` on the timeline meanwhile |
| Bar height | Bars sit in the middle of the row. With a baseline, the bar height shrinks to half the row and the baselines stack below it. The more of them, the shorter the bar and the thinner each band. Every row has the same bar height |

## Interaction

| Action | Pointer | Keyboard |
|---|---|---|
| Collapse | Click the grid tree column toggle | Space or Enter on a tree cell |
| Select tasks | Click on a bar or grid row selects only it (pressing a selected bar selects on release, so it can still be dragged), Ctrl/Cmd+click toggles, Shift+click selects a display-order range from the anchor row | On a bar or grid cell, Space toggles, Shift+Space selects a range, Shift+ArrowUp and ArrowDown select a range. Ctrl/Cmd+A on a bar or in the grid selects all (every task that passes header filters, collapsed ones included, ignored on a bar during keyboard edit mode). Escape clears |
| Copy, cut, and paste tasks | | Ctrl/Cmd+C, X, and V, with `clipboard` (Copying and moving tasks section) |
| Grid to bar | | ArrowRight in the last column of a row (ArrowLeft in RTL) |
| Between bars | | ArrowUp, ArrowDown. Goes to the bar of the neighboring row, scrolling if needed |
| Bar to grid | | ArrowLeft (ArrowRight in RTL). The last column of the same row |
| Totals, with `totals` | Click a cell | ArrowDown on the last row or the last bar (Totals under the chart section) |
| Zoom | Ctrl+wheel (touchpad pinch). Pins the time under the pointer | On the timeline (a bar or the timeline pane), `+` or `=` zooms in and `-` zooms out. Pins the start of the focused bar if any (the segment start if a split task segment has focus), else the timeline center time. The live region gets `messages.zoom` (default `Zoom level week`). Ignored during keyboard edit mode, and passed to browser zoom with Ctrl, Cmd, or Alt. Keys in the grid pane are handled by the grid (including characters inside cell editors) |
| Move and zoom in the whole plan, with `overview` | Drag the box of the strip or its ends, press beside it, or press the two buttons | The keys of the box (Overview strip section) |
| Go to a bar out of view, with `barJumps` | The button at the edge of its row | Alt+G in the table or on a bar |
| Pane width | Drag the splitter | ArrowLeft, ArrowRight on the splitter (16px, the splitter moves toward the pressed side), Home, End |

- Bars are `role="button"`, named with the task name, start, end, duration, baseline (`baseline 2026-11-18 08:00 to 2026-11-24 17:00` when both `baselineStart` and `baselineEnd` exist), deadline, whether it is inactive (`inactive`) or manual (`manual`), and whether the task is critical. If the end is after the deadline, `late` is added to the name and a strip (`data-late`) appears below the bar. The deadline is drawn as a vertical line in that row. It is display only and does not change scheduling (the engine has no deadline concept. To constrain the schedule, use an `FNLT` constraint). Times are `YYYY-MM-DD HH:mm`, and durations are `2d 4h` based on 480 working minutes a day. A milestone has one time. `aria-describedby` reads the predecessor and successor tasks with link type and lag.
- A task with only an end value (duration also empty) is drawn as a milestone-width mark that ends at that end (`data-single="end"`, faded on the left with a bold line at the right end). A date-only due date ends at the end of that day (00:00 the next day), so the mark sits inside the due date cell. Its shape differs from the start-only task mark and the milestone diamond. A milestone with only an end value is a diamond at that end. The name says the start is missing, like `Name, end 2026-10-31 00:00, no start` (`messages.bar`, `BarInfo.single`). These records are `unscheduled` in `scheduleStore` and `autoSchedule`, so they do not enter the critical path, slack, or link propagation, and no scheduling computation writes a start to them. Once a start exists, they enter the schedule from then on.
- A task with only an end and a duration (start empty) is drawn as a normal bar from the time reached by going back the duration in working time from the end, up to that end. That start is used only for drawing and the bar name and is not written to the record, so the grid start cell stays empty. Without a start, it is `unscheduled` in `scheduleStore` and `autoSchedule`, like end-only records, so it does not enter the critical path, slack, or link propagation. Link lines touching this bar (on the predecessor or successor side) are drawn, and link descriptions do not get `not scheduled`, but scheduling ignores those links. When a predecessor moves, this bar does not follow. Moving this bar does not move successors. `recalculate()` does not write this record. Once a start exists, it enters the schedule from then on. Summary bars extend to include this bar.
- Undated tasks and milestones (start and end both empty) exist only as grid rows and have no bar, mark, load item, or link lines touching them. If there is a duration value, it shows in the duration cell. They are `unscheduled` in `scheduleStore` and `autoSchedule`, so they do not enter the critical path, slack, link propagation, or `recalculate()`, and no computation writes dates to them. Summaries whose children are all undated are the same. Even a summary with stored dates has no bar once all its children become undated, regardless of `summaryDates`. No computation writes that record, so the stored start and end remain in the record, and grid columns that read those fields show them. Link descriptions on other bars do not drop this task but add `not scheduled` (`LinkInfo.unscheduled`, `Depends on Task U (finish to start, not scheduled).`).
- A task with only a start value (end and duration both empty) is drawn as a milestone-width mark that starts at that start (`data-single="start"`, a bold line at the left end, fading to the right, the mirror of the end mark). A date-only start begins at 00:00 that day, so the mark sits inside the start date cell. The name is `Name, start 2026-11-16 00:00, no end`. Like end-only records, it is `unscheduled`, so it does not enter the critical path, slack, or link propagation, and no scheduling computation writes an end or duration. Putting it in the schedule as a zero-length task would let an unset zero length drag successor tasks, and writing it back would create an end that did not exist. Once an end or duration exists, it enters the schedule from then on. A milestone with only a start value stays a diamond at that time, and a move writes only the start field without creating an end field (`autoSchedule` too). A task with a start and duration and an empty end is a normal bar whose end is set by the duration. A move writes only the start, a resize writes only the duration, and no end field is created (`autoSchedule` too). Conversely, a task with a start and end and an empty duration writes only the start and end on move and only the end (or start) on resize, and no duration field is created (`autoSchedule` too).
- Manual tasks. A bar whose `fields.manual` (scheduling `TaskFieldMap.manual`) is true gets the `data-manual` attribute, and `manual` is added to its name before critical (`BarInfo.manual`, `Task A, start 2026-11-05 08:00, end 2026-11-05 17:00, duration 1d, manual`). The default CSS gives the attribute no look; a consumer styles it with `.fs-gantt-bar[data-manual]`. The scheduling rules are in the manual task section of the scheduling README. `scheduleStore` (critical path, slack, `recalculate()`) and `autoSchedule` fix the start with the same read (`TaskTimes.manual`), so moving a predecessor bar leaves this bar in place, and the default `onConflict: 'refuse'` does not refuse that move either. Moving the bar itself puts it where it is dropped. The accessor that keeps finished tasks in place is `manual: (r) => (r.progress ?? 0) >= 1`.
- Inactive tasks. The bars of a task whose `fields.active` (scheduling `TaskFieldMap.active`) is false, and of every record under such a summary, get the `data-inactive` attribute, are dimmed to 40% opacity (`filter: opacity(.4)`) and covered with hatching over the whole bar (`--fs-gantt-inactive` color, default `--fs-fg`, a 1.5px line every 6px, rising to the upper right), and `inactive` is added to the name before `manual` (`BarInfo.inactive`, `Task A, start 2026-11-05 08:00, end 2026-11-05 17:00, duration 1d, inactive`). Milestones, split segments, one-sided date marks (over their gradient), and summary boxes get the same hatching. In forced colors there is no dimming, with `CanvasText` hatching on a `Canvas` background. The grid tree column (`treeColumn`, except the `mount` column) strikes through inactive task names (`text-decoration: line-through`, class `fs-gantt-off`). The bar is drawn at its stored dates. `scheduleStore` (critical path, slack, constraint conflicts, `recalculate()`) and `autoSchedule` pass this task as `unscheduled` with the same read (`TaskTimes.active`), so it has no critical, slack, or conflict marks, and links to it do not hold its successors. It is left out of an active summary's span and progress, the load panel, and the summary rollup marks. An inactive summary's span and progress count the inactive tasks under it. An active summary whose children are all inactive has no span, like a summary whose children are all undated (the engine leaves that summary out too). Even with `constraints: true` there is no constraint mark and no constraint text in the name. Moving the bar itself or changing dates in the grid saves as written and moves no other task. A change of the `active` value is compared by value and runs the span, load, and critical passes again (other changes such as a name edit add only this one comparison). The output scene (PNG, print) is dimmed too (40% per drawn item) with the same hatching clipped to the bar box. Milestones get a 2px line in the middle instead of hatching. The grid text of the output scene has no strike-through.
- Constraint marks. With `constraints: true`, a dated constraint of `fields.constraint` (`SNET`, `SNLT`, `FNET`, `FNLT`, `MSO`, `MFO`) is drawn in the `deadlines` layer of its row as a 2px vertical tick at the constraint date (`.fs-gantt-constraint`, `data-id`, `data-side`). The head on top of the tick points to the side the constraint binds the task to. `after` (SNET, FNET: that date and later) is a triangle toward the later time, `before` (SNLT, FNLT: that date and earlier) a triangle toward the earlier time, and `fixed` (MSO, MFO) horizontal caps above and below. RTL swaps left and right. The color is `--fs-gantt-constraint` (default `--fs-muted-fg`). The bar of a task that the full scheduling pass (`scheduleStore`, the same pass as the critical calculation) reported in `conflicts` gets `data-conflict` and is drawn with a 2px dashed outline in the `--fs-gantt-critical` color over a 2px border in the background color (`--fs-grid-bg`). The background-color gap breaks the dashed line over a critical bar's border too (the conflict mark covers the critical border, so the two never sit in the same place). The bar name gets the constraint after the deadline (`finish no later than 2026-11-05 17:00`, `as late as possible`; the default `ASAP` is not said) and `schedule conflict` (`BarInfo.constraint`, `BarInfo.conflict`, `messages.bar`). The scale includes the constraint dates. It only shows; the schedule calculation does not change (constraint rules are in the scheduling README). After the store changes, there are no conflict marks until the pass ends (timeline `aria-busy`). An edit that changes only the constraint field does not read the bars again and only runs the pass again. Constraints are compared by type and date value (so an accessor that makes a new object at every read does not run the pass on a name edit), and they are not looked at when `critical`, `slack`, and `constraints` are all off. When off (default), there are no marks, attributes, or name text, and a Gantt with critical and slack also off does not run the pass. The output scene draws the same ticks and the dashed line over the background-color border. In the presets, the default colors meet these contrasts against the background (`--fs-muted-fg` 4.5:1, `--fs-time-critical` 3:1), and the background color of the dash gaps is at least 3:1 against the critical fill. In forced colors the ticks are `CanvasText`, and a conflict bar is told apart by a `CanvasText` dashed line over a `Canvas` border. When `constraints` changes in a wrapper, the Gantt is created again.
- Summary progress. With `fields.progress`, summary bars draw a progress fill too (no option). The value is the mean of the progress of the dated leaf tasks at every depth below, weighted by each task's working minutes (its own calendar; for a split task the sum of segment working minutes): `Σ(working minutes × progress) / Σ working minutes`. Milestones, undated tasks, and the summary's own `progress` value do not count, a leaf without progress counts as 0, and values outside 0..1 are cut to the bounds. If the leaf working minutes sum to 0, there is no fill. It is read-only, so a summary has no handle and no P mode and writes nothing. The value is `BarInfo.progress` (for a task, the read value or the value during a progress edit). When a leaf's progress, dates, or parent change, it is computed again at the next draw. A draw counts only the summaries it draws and reads only the tasks under them, so a Gantt of 100,000 tasks pays for the few values on screen. A value counted once is kept until the next change, so scrolling counts only the summaries newly in view. An output scene and an accessible name that read a summary off screen count that summary the same way. During a progress drag nothing is saved yet, so the summary fill stays. The output scene draws the same fill.
- Rollup. Dated tasks and milestones whose `fields.rollup` is true draw, in addition to their own row bar, a mark (`.fs-gantt-rollup`, `data-id`, `data-summary`) on every summary ancestor row with the same coordinate function (`xOf`). Marks stay regardless of ancestor collapse, and undated tasks and tasks without the flag are not drawn. Marks are `aria-hidden`, and a list like `, includes M1 2026-11-04 08:00, B 2026-11-05 08:00 to 2026-11-09 08:00` is appended to the summary bar name (`BarInfo.rollup`, `RollupInfo`). The field is read only and is not used in scheduling or summary spans. Link lines attach only to the own row bar. Dragging a mark moves only that task. It follows the same snap unit, single transaction, and `autoSchedule` propagation as moving the own row bar, and does not move other selected tasks or the summary under the mark. A press on a mark is received by the mark before the summary bar. During the drag, the mark, ghost, and count badge are drawn on the summary row that holds the mark, so they are visible even if the own row is collapsed. Marks have no resize or link handles, and keyboard edits happen only on the own row bar. A mark click is the same selection as a click on that task's bar (Ctrl/Cmd+click adds or removes, Shift+click selects a range, and releasing without dragging during a multiple selection selects only that task). Marks of selected tasks draw a border through `data-selected`, so the selection is visible even when the own row is collapsed. On a locked task, marks do not accept drag and only select on click.
- Grouping. Given `groupBy` (`GroupLevel<R>[]`, the same form as Grid `query.groupBy`), rows are grouped with `deriveRows`. In tree mode, grouping uses root values, and summaries and their descendants stay in the same group. A group row draws the member span (from the earliest start to the latest end of dated members) on the timeline as a thin strip (`.fs-gantt-group`, with the group key in `data-group`). The strip is `aria-hidden` and is not a drag or link endpoint. The group row name is the same as the Grid group row text (the level's `label`, else `String(value)`; date, time, and number text section of the Grid README). The same span is appended to the group row's text and `title`, like ` · 2026-11-02 08:00 to 2026-11-10 08:00`, so screen readers read it as part of the name (`messages.groupDates`, layered over Grid `messages.groupRow`). When every dated member holds dates without a time, it names days and the last one is the last day: ` · 2026-11-02 to 2026-11-09`. If all members are undated, there is no strip and no span text. Header filters reduce only the group row's count, not the span. The span covers all members, collapsed ones included, the same as summary rollup bars, which draw regardless of filters. Collapse is the same as Grid group rows (Enter, Space). Grid row drag is off while grouped. Records are not written. The service meaning of group values (assignee, status, and so on) is set by whoever supplies the `value` function.
- Bars have one tab stop (roving). The focused bar stays even when scrolled out of the window. If no bar is drawn, the timeline pane itself is the tab stop.
- The splitter has `role="separator"` and `aria-valuenow`.
- Selection lives in one place, the grid row selection (`rowSelection`). Grid rows get `aria-selected`. Bars get `data-selected` and `selected` at the end of the name (`role="button"` does not accept `aria-selected`). The grid's live region announces the selection count.

## Behavior rules

| Behavior | Rule |
|---|---|
| Grid and timeline side by side, a splitter between them, shared vertical scroll | Both panes use one row axis and one `scrollTop`. The splitter changes the pane width with pointer and keyboard |
| Rows and a time axis longer than a browser lays out | One `ScrollCap` slides a window of each axis. The grid and the timeline pane share the row cap, so they always face the same rows. This covers, for example, 400,000 rows and 100 years at the hour zoom |
| A summary task spans from the earliest child start to the latest child end. A milestone is one point | With `summaryDates: 'stored'`, a summary with both start and end draws its stored dates as is. This avoids recomputing summary dates the server computed differently from the children. With a `scheduler`, the default is `'stored'`, and when an edit moves the child range, `autoSchedule` rewrites the summary record. Without a `scheduler`, the default is `'rollup'`. Nothing rewrites the summary record then, so drawing stored dates would leave the summary bar unable to cover the children after a child drag. To show server values without a scheduler, set `'stored'`. An undated summary always takes its span from its descendants |
| Baseline drawn with the bar inside the task row | With a baseline, the bar height shrinks to half the row with the baseline below it |
| Critical task and link highlight, slack display | `critical: true` draws critical tasks and links, and `slack: true` draws free slack |
| Zoom level list and Ctrl+wheel zoom | Ctrl+wheel and the `+`, `-` keys change the level within `zoomLevels` and pin the time under the pointer (for keys, the focused bar start) |
| Today vertical line | Draws a vertical line at the time `now` gives in the same top layer as markers |
| Marker lines and ranges at arbitrary times | The scale extends to marker times, list changes apply in the next frame, and descriptions are read as hidden text, not hover tooltips |
| Task layers and timeline overlays | Taken through one `layers`. Bar boxes and row tops are passed, `render` is called once per draw with all drawn tasks, and elements stay attached and are called again after zoom and store changes |
| Deadline vertical line and late indicator | The scale range includes deadline times. Shown as a vertical line in the row, a strip below the bar, and `late` in the accessible name |
| Keyboard navigation | A row is treated as one line of grid cells and the bar, crossed with arrow keys |
| treegrid ARIA | The grid follows the [treegrid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/treegrid/) |
| Bar move, resize at both ends, progress drag | Dragging the middle of a bar moves it, the 6px at each end resizes (start side included), and the triangle handle sets progress |
| Display and move of end-only and start-only records | A mark at the existing date, moves that write only that field, no resize, excluded from scheduling. The same rule as single-value events in the Scheduler. Records with only an end and a duration draw as a bar from the end minus the duration and write only the existing fields |
| Summary bar drag moves all tasks below | Always on. One undo reverts it. Children move by working time (`shiftWork`) |
| Link rules | Refuses self links, same-type duplicates, and cycles. Does not block links of a different type between the same two tasks |
| Bars outside the scale | After store changes, the scale always fits the data range, and it widens during edits too. The data range includes baseline and deadline times in addition to bars, so marks outside bars are reachable by scrolling |
| Grid row drag changes order and parent | Moves within the same level and to other levels. Before, after, and into are judged by the row height ratio, and the keyboard uses Alt+arrows |
| Drag dates snap to scale ticks | Start and end snap to the bottom scale unit, then to working time (`dragStep`) |
| Resize minimum length | The minimum is one snap unit (`clampSpan`) |
| Edge auto-scroll during drag | Scrolls that way within 32px of the edge |
| Link creation by dragging the circle at a bar end, four types | Link types FS, SS, FF, SF. The rule that sets the type from the grabbed and dropped sides is `flowact/timeline` `dragStep` |
| Successor recalculation on save, one undo | `autoSchedule` moves successors in the same transaction after a task change. Ghost preview and refusal reason before saving |
| Manual tasks | The start stays when a predecessor moves, a violated bound stays only as a conflict and is not refused. Bar `data-manual` and name `manual` |
| Inactive tasks | Out of the engine with dates kept in the record, successors as if the link were absent, descendants of an inactive summary inactive, left out of summary spans, load, critical, and the PERT schedule. Bar `data-inactive` (dimmed and hatched), grid name struck through, and name `inactive` |
| Constraint and conflict marks | With `constraints: true` (off by default), an in-row tick and direction head at the constraint date, a conflict bar `data-conflict` with a dashed line over a background-color border, and the constraint and `schedule conflict` in the bar name. Drawn in the `deadlines` layer |
| Constraint conflict choices | With `conflictChoices: true` (off by default), after a drop is refused for breaking a constraint, an alertdialog asks remove, move the date, or Cancel (the default focus). Each choice is added to the drop's write, checked first with a preview, and saved as one transaction. Scheduling `onConflict` is unchanged |
| Touch input | No `touch-action`: a press is picked up after a 500ms long press, and only that touch's moves are then held back. Same values and same `holdPan` as Grid, Scheduler, and Timeline view. Under a coarse pointer the handles and resize zones are 24px |
| Keyboard editing | Select, then arrow keys, Enter to confirm, Escape to cancel. NVDA hands the keys to a focused bar without a switch of its mode: the timeline is a `toolbar`, said as `messages.timeline`. NVDA takes the first Escape to go back to its browse mode, so under NVDA a move is cancelled with a second Escape. |
