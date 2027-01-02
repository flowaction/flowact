# Changelog

The library is released as one package, `flowact`, with one version; the parts below are inside it. [Versioning](docs/compatibility.md#versioning) says what a version change means.

## 1.7.1 (2027-01-02)

Fixes only. Most of them stop a value from being saved that nobody meant.

**Two rules changed.** They were documented the other way, and the old ones saved wrong values:

- Grid: a number that is typed, pasted, or put into a filter is read in the grid's `locale`. In `de-DE`, `1.234` is 1234, where it was saved as 1.234 before, and `1.5` is refused. A grid without a `locale` still reads the plain form.
- Scheduler: "All events" and "This and following" keep the occurrences that were changed on their own. Before, every such edit removed them, a new title too. The dialog says how many would go when a new repeat rule leaves them out.

Numbers, dates, and filters:

- Grid: an amount copied from a cell, such as `€2,001.00`, comes back as the same value in its own column.
- Grid, Gantt: a date typed over a selected cell is saved as typed. `2/15/27` came out as December 2027.
- Date sections (`DatePicker`, `segmentedInput`): a year of one or two digits is asked for again and not saved as the year 27, and `2027-02-15` is read as that date whatever the order of the sections.
- Grid: typing over several selected cells edits the one the selection started from.
- Grid: Space and Shift+Space no longer empty a number cell.
- Grid: a saved filter value that no record has now stays in the filter.
- `NumberInput`: a number changed to fit `min` and `max`, or a text it cannot read, is shown with the reason before the form is sent.
- `Combobox`: the list opens at the chosen option, as `Select` does. Down and Enter keep that value, where they took the first option before.
- `numberReader(locale)` in `flowact/export` is the reader all of them share. `FilterPanel` takes the grid's `locale`.

Scheduler:

- An editor of your own can no longer save an end before the start.
- With `readOnly: true` there is no "New event" button, and no key starts an event.
- The editor windows of the Scheduler, the Gantt, and the board keep their height in Safari's engine.
- The documentation of `refuseOverlap` now starts with its limit: it does not see the repeats of a recurring event.

Gantt, timeline, charts, and board:

- Gantt: the first view and group rows name the last day of tasks that have dates without a time. They named the day after.
- Gantt, Timeline view: zooming out and back shows the same dates again.
- Gantt: dragging a bar no longer selects the text of other bars.
- Charts: opening "Data table" keeps the focus on it.
- Board: a swipe or the wheel over a column at its end scrolls the page.
- Forced colors: timeline items, month events, today lines, deadlines, baselines, days off, and chart legends are visible.

Print and theme:

- A page beside a `Sidebar` prints in full and not only its first screen.
- PDF and print: every page names its month where it fits, and the empty "New task" row is left out.
- `readColor` and `shadcnPreset` read `lab()`, `lch()`, `oklab()`, and `color()`, which build tools write in place of `oklch()`.

Documentation:

- The Project screen lets you edit a task, and the Gantt example has people to level.
- The import example keeps its Undo button when the server answers.
- Corrected: where popups are drawn and which `lang` they have, which views describe their keys, the one tag a strict content security policy needs, and where a FullCalendar `resourceId` goes.

## 1.7.0 (2027-01-02)

- For coding agents:
  - Four skills in the open [Agent Skills](https://agentskills.io) format, in [`skills`](skills): setup and a first screen, choosing a component, several views over one store, and moving from another library. `npx skills add flowaction/flowact` installs them.
  - A Claude Code plugin with the skills and the documentation server. It starts the server of the flowact version your app has, and downloads nothing when there is none.
  - `mcpName` in the package and a `server.json`, which the MCP Registry asks for.
- Documentation:
  - The Vue guide says where a `WorkCalendar` may be kept, the chart guide what `kind: 'records'` draws, and the migration guide which tasks are summaries.
  - The count of basic components is 118. `TileLayout`, from 1.3.0, was missing from it.

## 1.6.1 (2027-01-02)

Fixes only, in parts that came with 1.5.0 and 1.6.0.

- Importing a file (`readTable`, `checkRows`):
  - A cell with an elapsed time, such as `36:00`, came in as its 1.5 days, and a number field took it without a word. It is now the text `36:00:00`, which a number field reports. Check hours you imported from such cells with 1.6.0.
  - A date cell that also holds a time came in as a serial number, such as `45000.5`. It is now the date with its time.
  - A cell of many thousand spaces could stop the page for seconds. A text of more than 100 characters is now no date and no number.
  - Fractions of 16 or 17 digits and small numbers such as `1e-7`, as programs write them, are numbers.
  - `maxCells` raises the limit of 2,097,152 cells, which was there and had no option.
  - A hidden sheet is no longer read before one the user sees.
- Scheduler, `monthScroll`: another view, or a date step, right after a scroll left `onDateChange` out, so the app kept the old date.
- Grid, formatting rules:
  - A rule on a moving date, such as today, moves on at midnight.
  - A column of equal decimals is no longer marked as under or over its own average.
  - In a sheet, a rule with a text of more than 255 characters is a plain look. A spreadsheet takes no longer text in a formula.
- Grid, column panel: Reset leaves calculated columns last. They went to the front.
- Types: [growing unions](docs/compatibility.md#growing-unions) names `GridPivotLevel`, which got a member in 1.5.0. Code that takes every object level without `ranges` for one with a `unit` has to check for `unit`.

## 1.6.0 (2027-01-01)

- [`flowact/scheduler`](packages/scheduler/README.md#a-month-that-goes-on): `monthScroll: schedulerMonthScroll()` makes the month view scroll on from month to month without an end. The title and the date follow the view, a drag at the edge carries an event into another month in one undo step, the keys reach every day, and only the weeks near the view are in the page. In all four wrappers, and the language packs have the words.
- Fixed: dragging an event of several days to the edge of a month higher than its room did not scroll the month.
- [`flowact/grid`](packages/grid/README.md#column-panel): `createColumnPanel` is a list of the grid's columns beside it, to find, show, hide, order by drag or keys, and pin, and to bring back their first state. The grid and the panel share one column state, so a saved state holds it all. In all four wrappers as `ColumnPanel`, and the language packs have its words.
- [`flowact/export`](packages/export/README.md#import-from-a-file): functions that bring in an Excel or CSV file with its errors shown first. `readTable` reads it within limits, `matchColumns` finds the column of each field, `importQuestions` asks once about dates and numbers that can be read in two ways, and `checkRows` gives typed values and every problem with its row and column. The language packs have their words.
- A guide, [importing Excel and CSV files](apps/site/src/content/docs/guides/import-file.mdx), with a screen for React, Vue, Svelte, and Angular to copy: choose a file, match its columns, put right the cells with problems, and import as one undo step.
- [`flowact/grid`](packages/grid/README.md#column-state): a column the grid adds itself, such as the checkboxes, stands before the pinned columns also when a saved state does not know it.

## 1.5.0 (2027-01-01)

- [`flowact/grid`](packages/grid/README.md#the-largest-members-of-a-level): a level of a pivot shows its largest or smallest members (`keep`), with the others in one line, hidden, or left out of the totals, and the header and the totals say so. It comes with `pivotEngine: gridPivotWith(gridPivotTop)`, the panel sets it with `topMembers: pivotTopSettings`, and a server gets it as data. In all four wrappers and the language packs.
- [`flowact/grid`](packages/grid/README.md#column-groups-that-fold): with `gridPivotWith(gridPivotFolds)` the column groups of a pivot fold by a press or by keys, and the saved state has which.
- [`flowact/data`](packages/data/README.md#the-largest-members-of-a-level): `deriveTopPivot` is `derivePivot` with the largest or smallest members of a level. `QuerySupport.pivot` says what a server does with the new parts of a `PivotRequest`.
- [`flowact/grid`](packages/grid/README.md#formatting-rules): `formatRules: gridFormatRules()` gives cells a look by their value: what a filter finds, the largest or smallest, over or under the average, a scale of two or three colors, and a bar. The rules are in the saved state, and with `formatRulesDialog` the user adds, orders, and deletes them from the column menu. They work in a pivot, a cell says its rule to a screen reader, and PNG, SVG, PDF, and print show them. In all four wrappers and the language packs.
- [`flowact/grid`](packages/grid/README.md#looks-by-value-in-a-sheet): `gridSheet` with `formatRules: sheetFormatRules` takes those looks to Excel, as conditional formats where it has the same rule.
- [`flowact/export`](packages/export/README.md#conditional-formats): `conditionalFormats([...])` puts conditional formats in an XLSX sheet: comparisons, texts, formulas, largest and smallest, average, scales, and bars.
- The 200 blocks come into an app with one command, in React, Vue, Svelte, and Angular: [the site](https://flowact.vercel.app/blocks) has a registry of them and shows the command at each block. They now compile with the settings a new app of each framework has.
- [`npx flowact mcp`](README.md#with-a-coding-agent) has a fourth tool, `get_block`: a coding agent finds a block by what it does and gets its code for the framework of the app. The code is in the package, so the server still makes no network request.
- [`flowact/theme`](packages/theme/README.md#a-token-file): `presetTokens` gives a preset in the Design Tokens format, and [the theme page](https://flowact.vercel.app/create) has it as a file for light and for dark, for a design tool.
- [A page for a security and legal review](https://flowact-docs.vercel.app/guides/approval/): the license, the bill of materials, the signature, the security policy, the accessibility report, and what there is not.
- [`flowact/grid`](packages/grid/README.md#a-view-from-words): `viewSchema`, `readView`, and `describeView` let a user ask for a view in words. They give a JSON Schema of what may change in the grid and on its server, read the answer of a language model as untrusted data and say what was refused and why, and put a change in words. They call no model, and no value of a record is in the schema unless the app gives it. The language packs have their words.
- Guides, each with an example that runs in React, Vue, Svelte, and Angular and the files to copy: [a table that changes by words](apps/site/src/content/docs/guides/view-words.mdx), and [a PDF viewer, a signature, a QR code, and a phone number](apps/site/src/content/docs/guides/documents.mdx) made with free libraries your app installs. None of them is a dependency of `flowact`.

## 1.4.0 (2027-01-01)

- [`flowact/gantt`](packages/gantt/README.md#versions-of-a-plan): `planDiff` and `planTable` compare two versions of a plan, as data and as rows of a Grid: added, removed, and moved tasks, and every other value, link, and resource that differs. `planSpans` draws a version under the bars, and `planRestore` puts all of one or chosen tasks back, in one undo step and through the automatic schedule, and says what it could not put back and why. The language packs have their words.
- [`flowact/scheduling`](packages/scheduling/README.md#why-an-overload-is-left): with `explain: explainLevel`, leveling says which overloads are left and why each task stays: it has started, has a fixed date, has too little slack, needs more than there is, and so on. `withinSlack: true` levels without moving the finish of the project.
- [`flowact/scheduling`](packages/scheduling/README.md#who-could-take-a-task-over): `suggestAssignees` lists who could take over a task of someone with too much, in order, with the dates and the load each would give. The app says who can do it and who comes first.
- [`flowact/gantt`](packages/gantt/README.md#a-dialog-in-sections): `editor: taskSections([...])` is a task dialog with sections for assignments, links both ways, and the calendar and constraints. It says what a save would move before the save, and a refusal at its field. A page leaves sections out and adds its own. The language packs have its words.
- [`flowact/gantt`](packages/gantt/README.md#planned-hours-over-time): `workGrid` gives a Grid the planned hours of every person on every task, by day, week, or month. Typed, pasted, and filled hours, and a total spread over its days, keep the work, the end of the task, the resource load, and the schedule in step.
- [`flowact/gantt`](packages/gantt/README.md#task-detail-editor): an editor of your own can change other records in its save, with `related()`.
- [`flowact/gantt`](packages/gantt/README.md#totals-under-the-chart): `totals: ganttTotals(rows)` shows a value per day, week, or month under the chart, such as the people at work, and marks a shortage. The rows follow the zoom and the filters, take the arrow keys as the last rows of the table, and are in the picture, on every page of a PDF or a print, and with `ganttTotalsSheet` in Excel. In all four wrappers and the language packs.
- [`flowact/gantt`](packages/gantt/README.md#overview-strip): `overview: ganttOverview()` puts the whole plan small over the chart, with a box around the part on the screen that a drag, a press, keys, and two buttons move and resize. It marks the tasks the app picks and draws bars from a function. In all four wrappers and the language packs.
- [`flowact/gantt`](packages/gantt/README.md#bars-out-of-view): `barJumps: ganttBarJumps` gives a row whose bar is out of view a button that goes to it, with Alt+G for the row with the focus. `stickyContent` keeps the content of a long bar in view. In all four wrappers and the language packs.
- [`flowact/export`](packages/export/README.md): `repeat.bottom` of a `Scene` is a band every page shows under its rows.
- [`flowact/scheduler`](packages/scheduler/README.md#a-number-of-weeks): `monthWeeks` makes the month view any number of weeks, such as two or six. Previous and next go as many weeks, and the title, the exports, and the loaded range are those weeks.
- [`flowact/scheduler`](packages/scheduler/README.md#a-drag-over-the-edge): with `turnAtEdge`, an event held at the edge of the month view goes on to the next or previous range while the drag goes on, by mouse, finger, or keys. Escape brings everything back.
- [`flowact/scheduler`](packages/scheduler/README.md#a-month-for-a-phone): `monthList: schedulerMonthList()` adds a month for a phone, whose days show dots, a count, or a shade, over the events of the chosen day. With `narrow` it shows only where there is little room. In all four wrappers, and the language packs have the words.

## 1.3.0 (2027-01-01)

- [`flowact/graph`](packages/graph/README.md#putting-a-node-into-an-edge): `insert: graphInsert` puts a node into the middle of an edge, by a button on the edge or with `N`, in one undo step. The edge keeps its values and a second one goes on from the new node.
- [`flowact/graph`](packages/graph/README.md#a-layout-that-moves): `animation: graphAnimation()` slides nodes and edges to their new places after a layout. It follows the user's wish for reduced motion, and an export is never half way.
- [`flowact/graph`](packages/graph/README.md#a-layout-that-answers-later): `layout` may return a Promise, such as of a layout engine in a worker. The graph stays in use at the old places meanwhile, says that it is busy, and shows a failure with a Retry button.
- [`flowact/graph`](packages/graph/README.md#a-whole-flow-editor): an example of a whole flow editor in React, to copy, with a check that names the steps with no way out.
- [`TileLayout`](packages/ui-react/README.md#tilelayout) in `flowact/react`, `flowact/vue`, `flowact/svelte`, and `flowact/angular`: a dashboard whose cards a person moves and resizes by drag, from a menu, or by key, with a layout the app saves. Under 640 px the cards stand in one column. The language packs have its words.
- [`flowact/chart`](packages/chart/README.md#trendline): `trendLine` draws the straight trend or the moving average of a series in the general chart, with its own legend entry, keys, and table column.
- [`flowact/chart`](packages/chart/README.md#histogram): `histogram` counts numbers in bins, by how many there are or by their width, as bars of the general chart. The language packs have its words.
- [`flowact/chart`](packages/chart/README.md#drill-down-plotdrill): `plotDrill` opens the level under a pressed mark of the general chart, from rows at hand or a Promise, with a path that goes back, and a path the app can save and set (`drilled`, `onDrillChange`, `setDrill`). A level that fails to load can be retried. In all four wrappers and the language packs.
- [`flowact/chart`](packages/chart/README.md#overview-strip-plotoverview): `zoom: { slider: plotOverview() }` draws the whole plot small in the zoom slider of an x axis. Its window moves and resizes by drag, touch, keys, a press on the strip, and two buttons. The outputs have it, and the language packs have its words.
- Fixed: on a right-to-left page the zoom slider of the general chart did not stand under the plot area.
- [`flowact/graph`](packages/graph/README.md#nodes-as-large-as-their-content): a side of `nodeSize` can be `'auto'`, so a node is as large as its text or its template, up to `maxNodeSize`. Links, neighbors, pictures and PDFs follow, and no frame shows the wrong size.
- [`flowact/graph`](packages/graph/README.md#lining-nodes-up): `snap: graphSnap()` lines a moved node up with the others, by pointer and by key, with a line on the screen and a text in the live region, or to a grid. `A` or `graph.align` and `graph.distribute` line up the selected nodes in one undo step.
- [`flowact/graph`](packages/graph/README.md#changing-a-graph-with-single-presses): `nodeToolbar: graphToolbar()` puts a toolbar on the selected node, with Connect, Move, Duplicate, Delete, and the buttons of the app. Everything a drag does in a graph can be done with single presses, which WCAG 2.5.7 asks for.

## 1.2.0 (2027-01-01)

- [`flowact/grid`](packages/grid/README.md#header-filters): the list of a set filter has a search and a checkbox over what the search shows, and draws only the values in sight, so a column of 10,000 values opens about ten times as fast.
- [`flowact/grid`](packages/grid/README.md#header-filters): more filter operators. Text: ends with, does not contain, is not, empty, not empty. Number: equals, is not, greater than, less than, empty, not empty. A server takes the new ones once it declares them (`'endsWith'`, `'notContains'`, `'notEquals'`, `'compare'`), and a filter it did not declare is never sent.
- [`flowact/grid`](packages/grid/README.md#header-filters): date filters that move with the day, such as this week and last 30 days. A saved view keeps the range and not its dates, and a server gets the dates. `relativeDates` of [`flowact/data`](packages/data/README.md) turns one into dates.
- [`flowact/grid`](packages/grid/README.md#filter-condition-panel): `apply: true` of `createFilterPanel` holds changes until its Apply button is pressed.
- [`flowact/grid`](packages/grid/README.md#calculated-columns): `calculatedColumns: gridCalculated()` lets a user make a column out of others, such as `[Price] * [Quantity]`, from the column menu, with suggestions, a preview and errors that name their place. It sorts, filters, groups, totals and exports like any column, and a saved view keeps it.
- [`flowact/grid`](packages/grid/README.md#calculated-pivot-values): `calculated` of a pivot holds values made out of aggregates, such as `sum([Revenue]) / sum([Hours])`. The pivot configuration panel writes them.
- [`flowact/data`](packages/data/README.md): a server that declares `calculated` in its `QuerySupport` gets the formulas as data, in `ServerQuery.calculated` and `PivotRequest.formulas`.
- [`flowact/gantt`](packages/gantt/README.md): `calculatedColumns` does the same for the task table.
- [`flowact/export`](packages/export/README.md#looks-formulas-and-page-setup): XLSX files with borders, alignment, italic, wrapped text, any number format code, formulas with their results, filter buttons, lists of allowed values, rows that repeat on each printed page, and page setup. `currencyFormat` makes the format of a currency in a locale. Text that starts with `=` stays text. A sheet that uses none of it is the same file, byte for byte.
- [`flowact/export`](packages/export/README.md#looks-formulas-and-page-setup): `readXlsx` reads filters, lists, and page setup, and with `full: true` the formula and every style of a cell.
- [`flowact/grid`](packages/grid/README.md#a-sheet-with-filters-lists-and-currencies): `gridSheet` takes `autoFilter`, `lists`, which offers the `options` of each column, and `currency`, which writes money in the grid's `locale`.
- [`flowact/grid`](packages/grid/README.md#every-row-of-a-server): `loadAllRows` reads every row of a server grid's query for an export, with progress, a stop, and a limit, and leaves the grid and the store as they are. `gridSheet(grid, { rows })` writes them.
- [`flowact/data`](packages/data/README.md#server-connection): `connection.loadRows` asks the server for one page past the store.
- [`flowact/grid`](packages/grid/README.md#collapsing-and-moving-bands): `bands: gridBands()` lets a user collapse a header band to the columns that stand for it (`bandShow`) and move a band with its columns, by drag, by key, and from its menu. A saved view keeps what is collapsed, and exports follow the screen. A Gantt takes it for its table.
- [`flowact/grid`](packages/grid/README.md#calculated-columns-as-formulas): `formulas: sheetFormulas()` of `gridSheet` and `ganttSheet` writes calculated columns as spreadsheet formulas over the cells of their row. A cell whose formula could give another value than the grid stays a value.
- Fixed: `ganttSheet` left out a wrong row in place of the input row when the table has header bands.
- Fixed: a pivot orders its row and column members by the `compare` of their column. It used to ignore it and order them by value, so a pivot over a column with a `compare` may now show its rows or columns in another order. Without one the order is as before.

## 1.1.0 (2027-01-01)

- [`flowact/grid`](packages/grid/README.md#notes-on-cells): `notes: gridNotes({ read, write })` lets a user leave a note on a cell, by pointer, finger, and keys. The app keeps it in the record. Notes go into XLSX files, and their marks into PDF and pictures.
- [`flowact/export`](packages/export/README.md): a cell of a `Sheet` takes a `note`, which `toXlsx` writes and `readXlsx` reads.
- [`flowact/react`, `flowact/vue`, `flowact/svelte`, `flowact/angular`](packages/ui/README.md#controls-of-other-libraries): `connectControl` puts a control of another library, such as a rich text editor, in a `Field`, with its label, help, error, `required`, `disabled`, value and reset. The documentation has a rich text editor for a form and a grid cell, and a Markdown answer that comes in bit by bit, in the four frameworks.
- Basic UI: a `Field` no longer takes a control in a `Toolbar` for its own.
- Basic UI: `MessageScroller` also reads out an answer that began in an empty conversation.
- `flowact/svelte`: `{@attach ...}` on the plain parts of the basic UI, such as `Prose` and `Card`, runs.
- [`flowact/scheduler`](packages/scheduler/README.md#days-and-resources-as-columns): `unitsPeriod` adds the `units-period` view, a time grid with a column for each resource on each day, in either order. A drag goes to another day and another resource in one step.
- [`flowact/gantt`](packages/gantt/README.md#copying-and-moving-tasks): `clipboard: taskClipboard` with `createCopy` copies, cuts, and pastes whole tasks by key on the bars and in the table, with everything under them and the links between them. `copyTasks`, `pasteTasks`, and `duplicateTasks` do it from a menu. A Gantt without it does not bundle it.
- Fixed: `editor` of the Gantt, which fills the task detail dialog, now works in `flowact/vue`, `flowact/svelte`, and `flowact/angular`. Only React and plain JavaScript had it.
- `flowact/data`: `add` of a transaction's draft returns the id of the record.
- [`flowact/graph`](packages/graph/README.md#collapsed-groups): the collapsed groups are data. `collapsed` starts with some closed, `onCollapsedChange` reports what the user closes and opens, and `getCollapsed`, `setCollapsed`, `isCollapsed`, `collapseAll`, and `expandAll` read and set them, as in the Gantt.
- [`flowact/graph`](packages/graph/README.md#undo-delete-and-copy-by-key): `history: graphHistory`, `removal: graphRemoval`, and `clipboard: graphClipboard({ copy })` let the user undo and redo, delete nodes with their edges, and copy, cut, paste, and duplicate them by key. Each is one undo step, and `canRemove` refuses a delete. Without them the graph leaves those keys to the app, as before.
- [`flowact/graph`](packages/graph/README.md#contract): `create` of `storeEdges` gets the record of the edge it copies as its second argument.
- [`flowact/graph`](packages/graph/README.md#moving-an-end-of-an-edge): `reconnect: graphReconnect` moves an end of an edge to another node or port, by a handle at each end or with `S` and `T`. The edge keeps its other values, and its id with `storeEdges`.
- [`flowact/graph`](packages/graph/README.md#which-edges-may-be-made): `canConnect` refuses an edge while it is drawn and when it is saved, as `canLink` does in the Scheduler. Nodes it cannot go to are drawn faint.

## 1.0.0 (2027-01-01)

- The API is stable. From this version on, only a major release breaks it ([compatibility](docs/compatibility.md#versioning)). No export or option of 0.5 was removed on the way to 1.0. Some accessibility roles changed in 0.6.0, which a test that finds elements by role may notice.
- [`flowact/locales`](packages/locales/README.md): language packs with every text of the views and the basic UI in German, Spanish, French, Japanese, Korean, and Simplified Chinese. `Language` (`fsLanguage` in Angular) gives it to a whole app or a part of it, popups included, with the locale of dates and numbers. An app that imports no pack gets none of it. The texts are translated by the project and not yet checked by a native reader.
- [`flowact/gantt`](packages/gantt/README.md#duration-unit-letters): the message functions that name a length also get `lengths`, and `messages.quarter` writes the quarters of the header.
- [`flowact/chart`](packages/chart/README.md#rtl-css-messages): `partMessages` of a plot sets the texts of every kind of series at once.
- [`flowact/graph`](packages/graph/README.md): `messages` of `pert` takes `units` and `elapsed`.
- `flowact/gantt`, `flowact/grid`, and the time editor: a typed length takes a decimal comma, as in `1,5d`. In the text of predecessors a comma still separates tasks.
- `flowact/scheduler`: the all-day row grows with its label, so a label of two lines stays inside it.

## 0.8.0 (2027-01-01)

- [`flowact/chart`](packages/chart/README.md#boxplot): `boxPlot` shows how values are spread, from five numbers the app has or worked out from raw values, with outliers as points.
- [`flowact/chart`](packages/chart/README.md#rangearea): `rangeArea` fills the band between a low and a high value, alone or behind a line.
- [`flowact/chart`](packages/chart/README.md#error-bars): `errorBars` puts a whisker at each bar, line point, or scatter point, the same distance both ways or with a low and a high end.
- [`flowact/chart`](packages/chart/README.md#one-cursor-over-several-plots): `plotCursor` links plots that share a time or a category axis, so that all show the cursor and the tooltip at the same place, by pointer, touch, and keys.
- [`flowact/chart`](packages/chart/README.md#zoom-pan-brush-zoom-brush): two fingers zoom and pan a plot and a chart with `zoom`. In a zoomed `createChart` one finger pans, and in a plot zoomed only along x a finger that moves up or down scrolls the page again.
- [`flowact/scheduler`](packages/scheduler/README.md#links-between-events): `links: schedulerLinks` draws the links between events in the resource timelines and the day timeline, and lets the user make, choose, and delete them by drag, touch, and keys. `canLink` refuses one.
- [`flowact/kanban`](packages/kanban/README.md#columns-moved-and-renamed-by-hand): `columnEdit: kanbanColumnEdit` lets the user reorder columns by dragging their headers or by keys, and rename one in place. `onColumnChange` gives the app the new columns, and `canChangeColumn` refuses a change.
- [`flowact/graph`](packages/graph/README.md#the-minimap): `minimap: graphMinimap` draws the whole graph small in a corner with the part in view marked. A press or a drag on it moves the view.
- [`flowact/graph`](packages/graph/README.md#ports): `ports: graphPorts(...)` gives nodes named points where links start and end, chosen by drag, by drop, or with `O` while a link is made. Layouts and lines follow them, and `attachPorts` does so for a layout without a view.
- [`flowact/graph`](packages/graph/README.md#resizing-a-node): `resizeHandles: graphResizeHandles` resizes a node by its edges and corners. `minNodeSize` sets the least size and `canResize` refuses one, for the pointer and for `R`.
- [`flowact/mspdi`](packages/mspdi/README.md#primavera-xer): `readXer` reads a Primavera XER file into the same plan as a project XML file, with its WBS, activities, links, calendars, resources, constraints, and progress. It names the line of a broken row and lists what it did not read.
- [`flowact/grid`](packages/grid/README.md#edit-a-whole-row): `rowEditing` and `editRow(id)` open the editors of every cell of a row at once. Tab goes through them, Enter saves them as one undo step, and Escape gives them all back.
- [`flowact/grid`](packages/grid/README.md#selection-clipboard-fill): `clipboard` puts the column headers in a copy and turns on cut, which clears the copied cells as one undo step. `copy()` does both from a button of the app's own.
- [`flowact/grid`](packages/grid/README.md#the-sum-of-the-selected-cells): `selectionSummary` shows the count, sum, average, minimum, and maximum of the selected cells under the rows, and `onSelectionSummaryChange` gives them to the app.
- [`flowact/grid`](packages/grid/README.md#row-numbers): `rowNumbers` adds a column that numbers the rows as they are shown, over groups, filters, and pages, on screen and in the PDF and the picture.
- [`flowact/grid`](packages/grid/README.md#a-cell-over-several-columns): `colSpan` of a column lets a record's cell cover the columns after it, to the eye, the keys, a selection, a copy, a screen reader, and the exports.
- [`flowact/grid`](packages/grid/README.md#flash-on-change): `flashChanges` marks a cell for a moment when its value changes from outside, with a ring and an arrow, and not for a person who asked for less motion.
- [`flowact/grid`](packages/grid/README.md#pivot): in a pivot, `pivotResize` lets the user set the widths of the columns, which the column state keeps and restores; a value can show as a running total down the rows or across the columns; and `fn: 'own'` takes the column's own `aggregate` function. The settings panel offers the last two with `moreValues`, and looks as before without it.
- [`flowact/grid`](packages/grid/README.md#cell-editing): Fixed: when a cell stops taking edits while its editor is open, the editor closes and says that the draft is gone. Before, the draft was dropped at Enter without a word.
- Fixed in Safari: the key that ends a Korean, Japanese, or Chinese composition no longer also closes an editor of the Scheduler or the Timeline view, clears a `SearchInput`, or moves in a `TreeSelect` or a time editor.

## 0.7.0 (2027-01-01)

- **The default look changes**, all views and [`flowact/ui`](packages/ui/README.md): what is chosen now carries a thin line beside its tint, so a person who cannot tell light tints apart sees it. It is at the start edge of a selected row, a marked command, a tree row, and a chosen pivot field, and under an open tab, a pressed button, and the days of a range. A checkbox or radio with an error has a second ring. The size of nothing changes, and printed and exported output stays as it was. For the look from before, set `:root { --fs-selected-bar: 0px !important; --fs-check-invalid-width: 0px !important }`.
- [`flowact/theme`](packages/theme/README.md): `--fs-selected-bar` and `--fs-check-invalid-width` are new. `--fs-selection-line` is now the `--fs-primary` a preset ends up with, one set by hand included, moved until it keeps its contrast minimum on every fill it is drawn on. This changes the ring of a selected bar, event, or node a little in some presets. Without a preset the line follows a `--fs-primary` the page sets, and the rings stay as they were. The red of `frost` and `symmetric` in the dark modes is lighter.
- [`flowact/gantt`](packages/gantt/README.md#zoom-to-fit): `fit()` shows the whole plan across the timeline, and `fit(ids)` the tasks it names.
- [`flowact/gantt`](packages/gantt/README.md#header-text-and-fiscal-year), [`flowact/timeline-view`](packages/timeline-view/README.md#header-text-and-fiscal-year): `scaleText` writes a header cell in the app's words, such as a project week, and `fiscalYearStart` starts quarters and years at another month, in the output too.
- [`flowact/gantt`](packages/gantt/README.md#parents-that-stay): `stickyParents` keeps open parents at the top of both panes while their tasks scroll under them.
- [`flowact/gantt`](packages/gantt/README.md#the-tasks-of-a-load-cell): `loadSelection` goes from a cell of the load panel to the tasks behind it, by click, tap, or keys: their bars are marked, and `onLoadSelectionChange` gives the app the cell, its load, and the tasks.
- [`flowact/mspdi`](packages/mspdi/README.md#gantt-task-export): `mspdiTasks` writes the whole plan of an app's own records: task calendars, resources with their assignments, split parts, and baselines, from the options the Gantt has.
- [`flowact/gantt`](packages/gantt/README.md#an-s-curve-from-the-baseline): an example draws the S-curve of a plan, planned and earned, from a line plot and the baseline of the Gantt.
- [`flowact/scheduler`](packages/scheduler/README.md#longer-resource-timelines): The resource timeline goes over two weeks (`resource-two-weeks`), a month (`resource-month`), and a range and cells of the app (`resource-period` with `resourcePeriod`). A short bar of a timeline can be moved by its middle: its two resize edges no longer cover it.
- [`flowact/scheduler`](packages/scheduler/README.md#resource-headers): A resource can show more than its name. `resourceContent` draws it in its row or column header (`renderResource` in React, the `resource` slot in Vue, the `resource` snippet in Svelte, `fsSchedulerResource` in Angular), `resources.columns` puts text columns beside the names, and `minRowHeight` makes room. The PDF and the picture have the columns, and the `resource` option of `schedulerScene` draws the header there.
- [`flowact/scheduler`](packages/scheduler/README.md#one-occurrence-on-another-resource): One occurrence of a repeating event can move to another resource, by drag, by key, and in the editor. It is written as an exception of the series, in one undo step. The text `keepsResources` is no longer said.
- [`flowact/grid`](packages/grid/README.md#selection-clipboard-fill), [`flowact/chart`](packages/chart/README.md#pressing-and-menus-onpress-onmenu): `onMenu` tells the app the record or the mark and the place of a right click, a long press, or Shift+F10, as in the other views, so it can draw a menu of its own.
- [`flowact/grid`](packages/grid/README.md#export): `rows: 'selected'` of `gridSheet` and `gridScene` writes or draws the selected rows alone.
- [`flowact/grid`](packages/grid/README.md#group-totals-under-their-columns): `groupTotals` shows the totals of each group under their own columns, in the group row, in a row after the group, or in both.
- [`flowact/grid`](packages/grid/README.md#a-grid-as-tall-as-its-rows): `autoHeight` makes a grid as tall as its rows. The page scrolls it, the header sticks to the page, and only the rows on the screen are drawn.
- [`flowact/grid`](packages/grid/README.md#columns-on-a-narrow-screen): a column with a `priority` leaves a grid that is too narrow, and its value is shown and edited in the row's detail.
- [`flowact/kanban`](packages/kanban/README.md#cards-as-tall-as-their-content): `cardHeight: 'auto'` makes each card as tall as what it holds, on screen and in the PDF and the picture. Only the cards near the screen are drawn, and the place being read stays still while cards are measured.
- `flowact/react`: React 18.2 and later works too, with every component and block and the same props and types as on React 19. [What differs on React 18](docs/compatibility.md#supported-environments) is a short list.
- Blocks: Fixed: three blocks put a box inside a paragraph, which HTML does not allow. "Milestones" failed to hydrate in a server-rendered React app, and "Answer with sources" and "Profile card" made React warn when their popup opened. If you copied one, copy it again, or put `as="div"` on the `EventTimelineDescription` or `Text` around the box (in Angular, a `div` in place of the `p`).
- [`flowact/grid`](packages/grid/README.md), [`flowact/gantt`](packages/gantt/README.md), and the lists that draw only what is on screen: Fixed: past about 500,000 rows the wheel could stop a few rows before the last one.
- [`flowact/scheduler`](packages/scheduler/README.md): Fixed: a Scheduler made in a closed tab or dialog starts at `scrollHour` when that opens, and one drawn again while hidden comes back where it was scrolled. Both started at midnight.
- [`flowact/grid`](packages/grid/README.md#pivot): Fixed: after a change of the data, a pivot value shown as a share (`percent-of-total`, `percent-of-row`, `percent-of-column`) could be worked out from the totals of before the change.
- [`flowact/grid`](packages/grid/README.md), [`flowact/gantt`](packages/gantt/README.md): Fixed in Firefox: the header stays in place in a grid of more than about 280,000 rows. Before, it left the screen. `MAX_EXTENT_PX` is 8,388,608 now.
- `flowact/grid`, `flowact/gantt`, `flowact/chart`, and the other views: a right click after a menu opened with a key opens its menu in a Firefox that sends no pointer event for the press.

## 0.6.0 (2026-12-31)

- `flowact/react`, `flowact/vue`, `flowact/svelte`, `flowact/angular`: `useForm` says which fields of a `Form` were changed and visited, resets it, and adds, removes, and moves the rows of a repeated part, without another form library.
- `flowact/react`, `flowact/vue`, `flowact/svelte`, `flowact/angular`: three components. `Tour` leads through a screen one part at a time, `TableOfContents` follows the headings of a long page, and `FloatingPanel` is a window to move and size while the page stays usable.
- `flowact/react`, `flowact/vue`, `flowact/svelte`, `flowact/angular`: four helpers the components use themselves: `useShortcut` for keys anywhere on the page, `useClipboard`, `useElementSize`, and `useOpen` for an open and closed state.
- `flowact/ui`: The `shortcut` of a `CommandDialog` and a `Sidebar` no longer runs while a person types in a field, when it is a single letter or sign.
- `flowact/chart`: `bullet` (a value against its target and grades), `waterfall` (how a sum came about), and `sunburst` (a hierarchy as rings), with the table, the keys, and the PNG, SVG, and PDF output of the other kinds.
- [`flowact/first-view`](packages/first-view/README.md): `firstView` puts the rows of a Grid, Gantt, Scheduler, Timeline view, or Kanban into the first HTML of a server render as a table, in React, Vue, Svelte, and Angular. The view takes its place with no jump and no hydration warning. Without a framework, `gridFirstView` and the others give the HTML.
- [`flowact/scheduler`](packages/scheduler/README.md), [`flowact/timeline-view`](packages/timeline-view/README.md): Fixed: a slot, an event, or an item that an arrow key reaches no longer stops under the day names or the date header. A focus or a press inside the day names or the row headers leaves the view where it is scrolled.
- **Changed roles**, [`flowact/gantt`](packages/gantt/README.md), [`flowact/scheduler`](packages/scheduler/README.md), [`flowact/kanban`](packages/kanban/README.md), [`flowact/timeline-view`](packages/timeline-view/README.md), [`flowact/graph`](packages/graph/README.md): NVDA hands the arrow keys to a focused bar, event, card, item, or node, so a person can move it without switching the reader by hand. The timeline of the Gantt is now a `toolbar` and not a `group`, the graph sits inside one, and a Kanban cell with no card is a `listbox`. `messages.graph` of the graph is new.

## 0.5.0 (2026-12-31)

- **Breaking**, [`flowact/ui`](packages/ui/README.md#api), [`flowact/dom`](packages/dom/README.md#api): Both export only what their READMEs list. What the framework packages and the views share is in `flowact/ui/internal` and `flowact/dom/internal`, which [no version promises anything about](docs/compatibility.md#internal-entries).
- **Breaking**, [`flowact/ui`](packages/ui/README.md): One name for one thing. `look` of Badge, Tag, and InputGroupAddon is `variant`, `onSizesCommit` of Resizable is `onSizesChangeEnd`, `onEndReached` of VirtualScroller is `onReachEnd`, `spacing` of ToggleGroup is `gap`, `placement` of Indicator is `position`, and `shortcut` of Toaster is turned off with `false`. In a menu, a checkbox row takes `onChange` and a radio group takes `items`. [The list](docs/migration-0.5.md#ui-kit) has an example of each.
- **Breaking**, [`flowact/ui`](packages/ui/README.md): FileUpload and PromptInput speak alike. Both take `onReject`, `fileStatus` with one `FileStatus`, and a list in `accept`. `hint` of FileUpload is `description`. It now shows a file that is being processed.
- Renamed and removed names in the Grid, Gantt, Scheduler, Kanban, Timeline view, Chart, `flowact/data` and `flowact/scheduling`: [Migrating to 0.5](docs/migration-0.5.md) lists each one, old and new. Saved column states and selections still read.
- [`flowact/grid`](packages/grid/README.md), [`flowact/gantt`](packages/gantt/README.md): `scrollToRecord(id)` scrolls a record into view and leaves focus where it is.
- [`flowact/gantt`](packages/gantt/README.md), [`flowact/chart`](packages/chart/README.md): The today line follows the clock on a page that stays open.
- [`flowact/kanban`](packages/kanban/README.md): `collapsed`, `getCollapsed` and `setCollapsed` hold the collapsed columns and lanes as data an app can save.
- [`flowact/gantt`](packages/gantt/README.md), [`flowact/scheduler`](packages/scheduler/README.md), [`flowact/timeline-view`](packages/timeline-view/README.md), [`flowact/kanban`](packages/kanban/README.md), [`flowact/grid`](packages/grid/README.md), [`flowact/ui`](packages/ui/README.md): Smaller scripts. A Gantt is 17 kB smaller with gzip and the others 2 to 6 kB. A view of the Vue and Angular packages no longer brings the Grid along. The [sizes](apps/site/src/content/docs/guides/license.mdx) are in the guide.
- [`flowact/grid`](packages/grid/README.md#a-plain-grid): `createPlainGrid` makes a grid without the code for row order, details, pages, cell ranges, search, a server, and pivots.
- [`flowact/time-editor`](packages/time-editor/README.md#api): `createPlainTimeEditor` and `createPlainRangeEditor` leave out the time list and the clock of `picker`.
- [`flowact/time`](packages/time/README.md#original-zone): `zonesDiffer` says whether two zone names are of two places.
- [`flowact/graph`](packages/graph/README.md#the-view-as-data): The view is data an app can save. `view` and `setView` show a zoom and a place, `getView` reads them, and `onViewChange` reports what changes them. `fit(ids)` fits chosen nodes, and `scrollToNode` and `focusNode` bring one into view.
- [`flowact/graph`](packages/graph/README.md#selecting-several-nodes): `boxSelection` lets a person select nodes by drawing a box with a mouse or a finger, or with Ctrl/Cmd+A. A move of a selected node now moves every selected node, as one undo step.
- [`flowact/graph`](packages/graph/README.md#showing-some-of-the-nodes): `filter` and `setFilter` show only the nodes a rule keeps, and the links between them.

## 0.4.0 (2026-12-31)

- [`flowact/scheduler`](packages/scheduler/README.md), [`flowact/timeline-view`](packages/timeline-view/README.md), [`flowact/kanban`](packages/kanban/README.md), [`flowact/graph`](packages/graph/README.md): `onMenu` tells the app the record and the place of a right click, a long press, or Shift+F10, so it can draw a menu of its own.
- [`flowact/scheduler`](packages/scheduler/README.md), [`flowact/timeline-view`](packages/timeline-view/README.md): an element of the app can be dragged in from outside with `dragSource`, by mouse, pen, or finger. `dropIn` makes the record, and a `dropIn(item)` method opens the editor on it for a person who does not drag.
- [`flowact/gantt`](packages/gantt/README.md#dragging-in-from-outside): `dropIn` and `dropIn(item)` as in the Scheduler. The drop says the date, the task, and whether it goes before it, after it, or into it.
- [`flowact/scheduler`](packages/scheduler/README.md): `narrow` names the view to show while the scheduler is narrower than a width, and the view from before comes back with the room. The event editor fits a 320 px screen.
- [`flowact/scheduler`](packages/scheduler/README.md): resource groups. `resources.parent` puts resources under one another in the resource timeline, with folding and a total on each parent. Each row then has its own height. The folded groups are data an app can save, with `collapsed`, `getCollapsed`, `setCollapsed`, and `onCollapsedChange`.
- [`flowact/dom`](packages/dom/README.md): `rowHeight` of `createVirtualList` can be a function, for rows of different heights.
- [`flowact/ui`](packages/ui/README.md): `unit="week"` makes a DatePicker or a Calendar pick a whole week, which starts and is numbered as the locale does. The up and down arrows on the day go by a week. `unit="quarter"` makes a MonthPicker pick a quarter.
- [`flowact/time-editor`](packages/time-editor/README.md): The date grid takes `unit: 'week'`, and `weekRows` gives the week of a day.
- [`flowact/ui`](packages/ui/README.md): `searchable` puts a search box into a TreeSelect. Typing narrows the tree, and what the search hides keeps its state.
- [`flowact/gantt`](packages/gantt/README.md#selecting-and-opening): `onMenu` tells the app the task and the place of a right click, a long press, or Shift+F10, so it can draw a menu of its own.
- [`flowact/export`](packages/export/README.md#pages-for-drawings): Pages for drawings. `pageFrame` puts a title block, page numbers, and a legend on every page, `scale: { pages: 2 }` fits a scene to a number of pages, and `size` takes A3 to A0, Tabloid, and ANSI C to E. PDF and print draw the same pages.
- [`flowact/gantt`](packages/gantt/README.md#editing): With `linkSelection` the user chooses dependency lines with a pointer, a finger, or K, and deletes them with Delete or the button on the line. `onLinkSelectionChange` reports the chosen ids.
- [`flowact/gantt`](packages/gantt/README.md#api): `timeRange` fixes the start and the end of the time axis, and `rowShading` shades the row of a task by the task's own calendar. Both hold in every output.
- [`flowact/gantt`](packages/gantt/README.md#what-has-happened-and-the-status-date): `progressLine` draws the progress line at the status date, back for the tasks that are behind and on for the ones that are ahead, on screen and in every output.
- [`flowact/scheduling`](packages/scheduling/README.md#rules), [`flowact/gantt`](packages/gantt/README.md#api): A task can have two dated constraints, such as start no earlier than one day and finish no later than another. `fields.secondConstraint` maps the second, and the task detail editor edits it.
- [`flowact/scheduling`](packages/scheduling/README.md#cycles-and-other-time-zones): `expandCalendar` makes a calendar from a cycle longer than a week or from office hours in another time zone.
- [`flowact/scheduling`](packages/scheduling/README.md#load-calculation): The capacity of a resource can change over time. `capacity` gives a number or intervals with units of their own, and the load, free time, overlap refusal, and leveling follow it in the Gantt and the Scheduler. [`flowact/mspdi`](packages/mspdi/README.md#working-calendar) reads `AvailabilityPeriods` and writes them with `setMspdiCapacity`.
- [`flowact/scheduling`](packages/scheduling/README.md#critical-path), [`flowact/gantt`](packages/gantt/README.md#reading-the-plan): `critical` takes a number of work minutes of slack (`{ slack: 480 }`) or `'longest-path'`.
- [`flowact/scheduling`](packages/scheduling/README.md#rules): Each project can have a status date of its own, with `statusDates` and `setStatusDate(at, projectKey)`. [`flowact/gantt`](packages/gantt/README.md#what-has-happened-and-the-status-date) draws each over the rows of its project and counts the critical path from it.
- [`flowact/gantt`](packages/gantt/README.md#collapsed-rows): The collapsed rows are data an app can save. `collapsed` and `setCollapsed` show them, `getCollapsed` reads them, `onCollapsedChange` reports what the user folds, and `collapseAll` and `expandAll` cover every branch.
- [`flowact/scheduling`](packages/scheduling/README.md#rules): Fixed: with project keys, an ALAP task goes to the end of its own project, where its slack is already measured, and no longer to the end of the latest one. A change of the project key places it again.
- [`flowact/gantt`](packages/gantt/README.md#reading-the-plan): Fixed: a change of a task's project key measures the critical path and the slack again.

## 0.3.0 (2026-12-31)

- [`flowact/grid`](packages/grid/README.md#row-order): `rowOrder` lets a person put rows in order by drag, Alt with an arrow key, or a menu, one row or all selected ones, and under another parent in a tree. The order is kept in a field you name.
- [`flowact/grid`](packages/grid/README.md#pinned-rows): `pinnedRows` keeps records above or below the rows while those scroll, and can put the summary row at the top.
- [`flowact/grid`](packages/grid/README.md#group-headers-that-stay): `stickyGroups` keeps the headers of a group and of the groups around it in view while the group scrolls.
- [`flowact/grid`](packages/grid/README.md#row-details): `rowDetail` draws an area of your own under a row. It opens with a button or a key, takes the height of its content, and keeps what was typed in it while its row is scrolled away.
- [`flowact/grid`](packages/grid/README.md#merged-cells): `merge` on a column shows equal neighboring values as one cell, and every record keeps its own value.
- [`flowact/grid`](packages/grid/README.md#pages): `page` shows the rows a page at a time, of local records or a server's, next to the kit's `Pagination`.
- [`flowact/grid`](packages/grid/README.md#column-state): `flex` on a column shares the free width of the grid, and `editable(record)` locks single cells.
- [`flowact/data`](packages/data/README.md#saving-in-batches): `connect({ hold: true })` keeps edits until `flush()` sends them as one save or `discard()` puts back the server's values.
- [`flowact/data`](packages/data/README.md#groups-and-trees-the-server-makes): A server can group and nest the rows it pages. It declares so in `QuerySupport.group` and `tree`, and `RowRequest.parent` names the branch. Adapters without them are asked what they always were.
- [`flowact/grid`](packages/grid/README.md#column-state): A column takes `compare`, the order its values sort and group in, and `aggregate` takes a function of the records.
- [`flowact/grid`](packages/grid/README.md#grouping-by-the-user): Users group rows from the column menu of a column with `groupable`, by its values or by a calendar unit. The levels are plain data in `ColumnState.group`.
- [`flowact/grid`](packages/grid/README.md#one-view-as-data): `getView()` returns groups, open rows, sort, filters, and pivot as one JSON value, and the `view` option restores it.
- [`flowact/grid`](packages/grid/README.md#range-mode): With a server that pages its rows, groups and trees come from the server, each branch when it is opened.
- [`flowact/grid`](packages/grid/README.md#pivot): A pivot value takes `show`, a percent of the total, of its row, or of its column. The pivot panel has it as Show as.
- [`flowact/grid`](packages/grid/README.md#pivot): `getPivotFilter(row, col)` gives the condition of the records behind a pivot cell, for the filter of another grid or a server.
- [`flowact/data`](packages/data/README.md): `refresh()` asks again for a query that had no rows, so records added since show. A save that is refused after an earlier one was taken no longer puts back a value the server sent before that earlier save.

## 0.2.1 (2026-12-31)

- [`flowact/ui`](packages/ui/README.md): A long description in a grouped row of a `Command` ends in dots inside its row. Before, it was cut off.
- `npx flowact mcp` serves the documentation, the props, and an example of each component to a coding agent, for the version you installed ([setup](README.md#with-a-coding-agent)). It makes no network request. The same pages are in the `docs` folder of the package, which adds 2.8 MB to the installed size and 0.7 MB to the download.
- [`flowact/ui`](packages/ui/README.md): The list of a `Mention` follows Korean and Japanese text while it is still being composed. Before, it waited until the input method was done, so the last syllable did not count. The first letter of a Korean name is enough to find it.
- [`flowact/angular`](packages/ui-angular/README.md): A screen reader no longer reads an error of a Form a second time after a submit. A `Checkbox` or a `Switch` without a label takes no more height than in the other frameworks. A table head written with `scope="row"` keeps it.
- [`flowact/vue`](packages/ui-vue/README.md): A Combobox shows the chosen value once. Before, a screen reader heard it twice.
- [`flowact/svelte`](packages/ui-svelte/README.md): A `ToolbarButton`, a menu, a `SearchInput`, an `AlertDialog`, and five other components no longer stop with a `TypeError` when an optional prop such as `size` or `disabled` is left out.
- `flowact/vue`, `flowact/svelte`: `scope` and `type` pass the type check on every part.
- [`flowact/ui`](packages/ui/README.md): An `ItemDescription` with `as="div"` is not cut to two lines. Safari cut tags inside it by three pixels.
- [`flowact/ui`](packages/ui/README.md): The open button of a Combobox in a form stands at the same place in every framework.
- [`flowact/scheduling`](packages/scheduling/README.md): Types only. The answer of `setCalendars` also checks in a project with `exactOptionalPropertyTypes` off.

## 0.2.0 (2026-12-31)

- `flowact/react`, `flowact/vue`, `flowact/svelte`, `flowact/angular`: Five new components. `Banner` holds one message for the whole page. `MaskedInput` writes the fixed characters of a format, such as a phone number. `Mention` offers names after an `@`. `SortableList` lets a person put rows in order by drag, press, or keys. `TreeSelect` is a field that opens a tree. Nothing that worked in 0.1 changes.
- [`flowact/ui`](packages/ui/README.md): A Textarea keeps its rows when a field of another part, such as a date picker, is on the page. Before, it could be one row high.

## 0.1.3 (2026-12-31)

- [`flowact/angular`](packages/ui-angular/README.md): The rows of a VirtualScroller stand in their places from the first draw. Before, those after the twelfth lay on the first row until the reader scrolled.
- [`flowact/ui`](packages/ui/README.md): `align` on a table cell moves the text of that cell only. Before, a Stack inside the cell took it too.
- [`flowact/ui`](packages/ui/README.md): Hidden text in a wide Table no longer makes a phone page scroll sideways.

## 0.1.2 (2026-12-31)

- [`flowact/ui`](packages/ui/README.md): In `flowact/ui.css`, the description of a Card stands under its title again, not beside it.
- [`flowact/ui`](packages/ui/README.md): A Card that has only content keeps the same space above it as below it.
- [`flowact/ui`](packages/ui/README.md): A Button in a table head lines up with the text of its column.
- [`flowact/react`](packages/ui-react/README.md): A menu with a checkbox or radio row that starts open no longer makes React drop the server's markup now and then (error 418).
- [`flowact/ui`](packages/ui/README.md): An `svg` without a size in an icon button is 16 pixels wide. Before, it filled the button.
- [`flowact/ui`](packages/ui/README.md): On a page 320 pixels wide, which is what 400% zoom gives, toggle groups and the buttons under a Stepper wrap, the note of an Attachment breaks into lines, and a month picker grows with its text.
- [`flowact/scheduler`](packages/scheduler/README.md): The view switch wraps on a narrow page, and no longer runs past it.
- [`flowact/time-editor`](packages/time-editor/README.md): Date and time fields shrink to the room they have, and a calendar of two months puts one under the other on a page 520 pixels wide or less.
- The [accessibility report](docs/accessibility-conformance.md) now gives a verdict for resized text, reflow, and text spacing (WCAG 1.4.4, 1.4.10, and 1.4.12).

## 0.1.1 (2026-12-30)

- [`flowact/timeline-view`](packages/timeline-view/README.md): Each row in the list of records without dates is 24 pixels high at the default density, up from 22, so it meets the target size of WCAG 2.2 (2.5.8).
- [`flowact/scheduler`](packages/scheduler/README.md): A focused event keeps the focus, and the time grid its scroll, when an undo or a change from outside moves the event's time. Before, the focus went to the 7:00 slot and the grid jumped to it.
- The [accessibility report](docs/accessibility-conformance.md) no longer lists a focus fault of the folded NavigationMenu in a shadow root. A test covers it.

## 0.1.0 (2026-12-29)

First public release: seven data views and 109 basic components, for React, Vue, Svelte, Angular, and plain JavaScript.

- [`flowact/data`](packages/data/README.md): Framework-agnostic record store with transactions, undo, tree and group row model, period buckets, pivot model and a server data provider contract.
  - Keep your own record objects in one store; every edit is one transaction and one undo step.
  - Derive tree, grouped and aggregated rows, period buckets and pivot results from the same records.
  - Connect a server through a data provider adapter: lazy loading, server sort, filter and aggregation.
- [`flowact/time`](packages/time/README.md): Reads project date and time values (date-only, offset, epoch, floating, duration) into one time value and writes edits back in the original format.
- [`flowact/recurrence`](packages/recurrence/README.md): RFC 5545 RRULE parsing and wall-clock expansion of recurring instances, with no dependencies.
- [`flowact/scheduling`](packages/scheduling/README.md): Project scheduling engine: working calendars, dependency scheduling, constraints, critical path and resource leveling. Runs in the browser and Node.
  - Schedule forward or backward over working calendars with FS, SS, FF, SF dependencies, lag and constraints.
  - Compute the critical path and slack, and level overallocated resources, in the browser or on a Node server.
  - Give a task a length in clock time (`durationUnit: 'elapsed'`) so 24 hours of curing stays 24 hours across a weekend.
- [`flowact/timeline`](packages/timeline/README.md): Time-axis engine shared by the Gantt and Scheduler timelines: scales, zoom levels and bar geometry as pure functions.
- [`flowact/virtual`](packages/virtual/README.md): Virtualization window math and grid keyboard navigation as pure functions.
- [`flowact/dom`](packages/dom/README.md): Framework-free DOM virtual list with reusable row views, plus scene PNG and print helpers.
- [`flowact/export`](packages/export/README.md): CSV and XLSX read and write, output scene pagination, and SVG and PDF writers with font subsetting, for the browser and Node.
  - Split any component's output scene into pages and write SVG or PDF (PNG and print come from flowact/dom), with repeated headers and right-to-left text.
  - Read and write CSV and XLSX in the browser or Node, without a server or external URLs.
- [`flowact/grid`](packages/grid/README.md): Framework-agnostic data grid and tree grid with virtualization, grouping, aggregation, pivot, cell range selection and CSV and XLSX export.
  - Show tens of thousands of rows and columns with virtualization, tree data and row grouping together, aggregation and summary rows.
  - Pin, resize, reorder, hide, sort and filter columns; the column state is one serializable value.
  - Select ranges, paste, fill, undo and redo; export CSV and XLSX; build pivots from a drag-and-drop panel.
  - Work against a server in range mode with lazy loading and server sort and filter.
- [`flowact/gantt`](packages/gantt/README.md): Framework-agnostic Gantt chart with dependencies, auto scheduling, critical path, baselines, resource load and leveling.
  - Edit tasks in one grid and timeline: drag to move, resize and set progress, link tasks, zoom from hours to years.
  - Auto schedule with constraints and working calendars, show the critical path, baselines, deadlines and what-if schedules.
  - Assign resources, see their load and overallocation, and level them.
- [`flowact/scheduler`](packages/scheduler/README.md): Framework-agnostic event calendar and resource scheduler: day, week, month, year, agenda, units and resource timeline views with recurring events.
  - Switch between day, week, month, year, agenda, units, timeline and grid views of the same events.
  - Drag, resize and edit events, including recurring series with exceptions and partial edits.
  - Show resource availability, reject overlapping assignments, switch the display time zone and load by range.
- [`flowact/kanban`](packages/kanban/README.md): Framework-agnostic Kanban board with swimlanes, WIP limits, virtualized columns and keyboard and touch card moves.
  - Move cards across columns and swimlanes by pointer, keyboard or touch, with WIP limits and collapsible columns and lanes.
  - Keep large boards fast with per-column virtualization; select several cards, undo and redo.
- [`flowact/timeline-view`](packages/timeline-view/README.md): Framework-agnostic timeline view that stacks items in lanes keyed by any field, with a workload mode for capacity per period.
  - Lay out items in lanes by resource, any field or hierarchy; drag to edit and schedule undated records.
  - Switch to workload mode to see load per period and the cells over capacity.
- [`flowact/chart`](packages/chart/README.md): Framework-agnostic SVG and canvas charts: time-axis flow and burn charts plus general-purpose bar, line, pie, scatter, heatmap, sankey, treemap and more.
  - Draw cumulative flow, burndown, burnup, throughput and lead time charts from the history of value changes.
  - Combine fourteen general-purpose chart kinds in one plot with tooltips, legend, zoom, brush and reference lines; add only the parts you use to the bundle.
  - Navigate points by keyboard, read a table alternative, and draw large series on canvas.
- [`flowact/graph`](packages/graph/README.md): Framework-agnostic graph view for dependency networks and diagrams: PERT, layered and tree layouts, orthogonal connectors.
  - Show store records as nodes and connectors with layered, tree or orthogonal layouts, for flowcharts, org charts and mind maps.
  - Plan with a PERT network that shares the Gantt's schedule, slack and critical path.
  - Connect, move and edit nodes by pointer or keyboard; collapse groups; zoom and fit.
- [`flowact/time-editor`](packages/time-editor/README.md): Keyboard-first editor for dates, times, ranges, durations and recurrence rules, with date grid and time picker popups.
  - Enter a date, time, range, working duration or recurrence rule by keyboard alone, or pick it from a date grid, time list or clock.
- [`flowact/theme`](packages/theme/README.md): Theme tokens and built-in presets for every flowact component, with light, dark and high contrast modes, densities and contrast checks.
  - Restyle every component with one preset: color, corners, fonts, density, brightness mode, high contrast and color-vision variants.
- [`flowact/ui-css`](packages/ui-css/README.md): Control primitive CSS (buttons, fields, menus, calendar) and default tokens shared by flowact components.
- [`flowact/ui`](packages/ui/README.md): Framework-free part of the basic UI kit: the rules, texts, behaviour glue and prop types the four framework packages share.
  - Keep one definition of what a button and a select are, so the four framework packages differ only in how they draw it.
- [`flowact/react`](packages/ui-react/README.md): React components for app screens: forms, dates, overlays, navigation, feedback, layout and chat, on the same tokens and classes as the grid and the Gantt.
  - Put a button, a select and a dialog beside a grid or a Gantt and have one preset style all of them.
- [`flowact/vue`](packages/ui-vue/README.md): Vue components for app screens: forms, dates, overlays, navigation, feedback, layout and chat, on the same tokens and classes as the grid and the Gantt.
- [`flowact/svelte`](packages/ui-svelte/README.md): Svelte components for app screens: forms, dates, overlays, navigation, feedback, layout and chat, on the same tokens and classes as the grid and the Gantt.
- [`flowact/angular`](packages/ui-angular/README.md): Angular components for app screens: forms, dates, overlays, navigation, feedback, layout and chat, on the same tokens and classes as the grid and the Gantt.
- [`flowact/icalendar`](packages/icalendar/README.md): iCalendar (RFC 5545) .ics import and export adapter for store records.
  - Import .ics text into store records and export edited events or Gantt tasks back to .ics.
- [`flowact/mspdi`](packages/mspdi/README.md): Read and write MSPDI project XML: tasks, hierarchy, dependencies, constraints, calendars and assignments as store records.
  - Read MSPDI project XML into store records and write it back; an unedited file round-trips byte for byte.
- [`flowact/react`](packages/react/README.md): React components for the flowact grid, Gantt, scheduler, Kanban, timeline view, time editor and charts.
  - Use every component as a React component, with React content in cells, cards and editors; safe to import from server components.
- [`flowact/vue`](packages/vue/README.md): Vue components for the flowact grid, Gantt, scheduler, Kanban, timeline view, time editor and charts.
  - Use every component as a Vue component, with Vue content in cells, cards and editors.
- [`flowact/angular`](packages/angular/README.md): Angular standalone components for the flowact grid, Gantt, scheduler, Kanban, timeline view, time editor and charts.
  - Use every component as an Angular standalone component, with Angular templates in cells, cards and editors.
- [`flowact/svelte`](packages/svelte/README.md): Svelte components for the flowact grid, Gantt, scheduler, Kanban, timeline view, time editor and charts.
  - Use every component as a Svelte component, with Svelte content in cells, cards and editors.
