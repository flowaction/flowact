// The theme bundle gate. Fails when
// `@flowact/theme`'s core and apply helpers pass 11.5 KiB gzip (8 KB start value; 7,259 B at first, +3,215 B of
// the `ui` axis values, +360 B of the icon contract, +110 B of measuring a color a theme handed over by what it
// paints: the blend behind a translucent one, and the branch that moves a mid-tone primary away from the page
// rather than toward its ink), when a bundle of the core with one finished preset and one icon
// set holds another preset or icon set module, or when a component's `createX` alone moves past 8 B from its recorded
// size or holds a theme module. A component's recorded size changes with a note in the pull request.
// BASE: commit cec38ce8, before the components moved to theme tokens. Measured with
//   git archive cec38ce8 packages | tar -x -C <dir> && node test/bundle-gzip.mjs <dir> "export { createGrid } from '@flowact/grid';"
// createChart and createPlot with bar are held by chart-plot-bundle.test.mjs.
// No browser: runs in the Chrome pass only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserName } from '../../../tools/browser-gate.mjs';
import { bundle, slack } from './bundle-gzip.mjs';

const skip = browserName() === 'chromium' ? false : 'node only: runs in the Chrome pass';
const CORE_LIMIT = 11.5 * 1024;
const CORE = `export { definePreset, resolvePreset, applyPreset, applyDisplay } from '@flowact/theme';`;
const PRESET = `export { ocean } from '@flowact/theme/presets/ocean';`;
/** Icon set entry file and the export measured from it (`weight` also holds `weightLight` and `weightBold`). */
const ICON_SETS = { line: 'line', 'line-bold': 'lineBold', filled: 'filled', weight: 'weight', rounded: 'rounded', compact: 'compact' };
const SET_MODULE = /packages\/theme\/src\/(presets\/[^/]+|icons\/(?!names\.ts)[^/]+)\.ts$/;
/**
 * [entry function, package, gzip at BASE, recorded gzip now].
 */
const COMPONENTS = [
  // The icon markup builder every copy of icons.ts holds: an icon set's markup (the `filled`, `rounded`, `compact`
  // and `weight` sets) is built tag by tag, because a page that enforces Trusted Types blocks `innerHTML`.
  // +1,350 B: paste and fill put every cell through the column's `validate` (waiting out an asynchronous one, and
  // leaving alone what changed meanwhile), text becomes a value by the column's `options` labels, and a number or a
  // day is also read in the form the grid's locale writes. A grid whose columns have none of these still carries the
  // readers.
  // +158 B: a column's `values`, read by the filters, the filter tree, the set filter list and the search text. A
  // grid whose columns hold one value each still carries the branch.
  // +281 B: the icon markup builder at the top of this list.
  // +694 B: `selectAll: 'query'`, which lets select all in range mode stand for the server query less the rows the
  // user takes out: the second selection shape, the exceptions the checkbox column and the keyboard write, the count
  // announced for it, and dropping it when another filter answers. A grid that leaves the option alone still carries it.
  // +177 B: `onOpen` (E6), the capture listeners for a double click and Ctrl/Cmd+Enter that report the record a row
  // holds and let `preventDefault` stop the cell editor and the branch toggle. A grid without the option still
  // carries them.
  // +267 B: E18, what a large grid tells a screen reader. `aria-rowcount`, the query selection count and the server
  // search count of -1 while the server has not said how many rows there are, `aria-readonly` on a cell no editor
  // opens on, and Delete clearing the cells a copy would take through the paste path. A grid with one page of rows
  // and no editing still carries them.
  // +32 B: a column's own `format` writing its aggregates (E15), in the group rows, the summary row and a pivot
  // value. Every grid carries it; only a column that has both a `format` and an `aggregate` runs it.
  // +12 B: E17, reading focus and the element under the pointer from the tree the grid is drawn in rather than the
  // document, so a grid inside a shadow root keeps its edit and its column drag. Every grid carries it.
  // +753 B: WCAG 1.3.2, 2.5.8 and 4.1.3. Every draw hands the rows back in page order with the fewest moves
  // (`placeInOrder` and its rising run), the live region goes through `announce`, and the filter group carries the
  // two rules that make its controls 24 px to a mouse. A grid of one screen of rows and no filter row carries them.
  // +77 B: `segmentedInput` handed to the date editors, and the Tab that goes through its sections before it leaves the cell.
  // +36 B: date and time fields that shrink and wrap on a narrow or zoomed page.
  // +10 B: the last button of a field stands in its place before a hidden textarea too, here and in the views below.
  // +134 B: a column's `compare` for its sort and a function as its aggregate. +3,497 B: rows grouped by columns, from
  // the menu and from a saved state, with the calendar cells of dates (about 700 B, which a Gantt already holds), the
  // server's groups and trees over a window a branch, and the whole view as data. +305 B: the text of a pivot value
  // shown as a percent and the filter behind a pivot cell. A grid that groups nothing still carries them.
  // +3,137 B: rows the user moves (`rowOrder`), with the handle, its menu, the keys, and the order key they write.
  // +1,076 B: pinned rows and the summary row at the top. +749 B: group headers that stay, and +340 B to read them
  // from a server's groups and to refuse a move while the user groups. +1,804 B: the detail area under a row.
  // +498 B: merged cells, `flex`, and cells locked one by one. +1,055 B: pages. A grid with none of them carries them.
  // +244 B: those together: keys inside a detail, an edit whose check outlasts its page, and a server's groups asked again.
  // -3,023 B: the text cell editors hold no time list and no clock, and the alias table of time zones comes only with a
  // key field or `zoneName`. The four views below lose the same.
  // -1,004 B: the sheet comes with `gridSheet`, less the checks of a pin side and of an old option name, and `scrollToRecord`.
  // +641 B: `onMenu`, the watcher of a right click, a long press and Shift+F10 the other views hold. A grid without it still carries it.
  // +5,967 B: editing a whole row, the headers and the cut of a copy, the sums of the selected cells, row numbers, cells
  // over several columns and the mark of a change. Each is a part that only this grid holds, and 1,370 B of it is below.
  // +270 B: what a wide cell covers is left out of a fill and of the search, and the editor of a cell that takes no
  // edit any more leaves an edited row alone. 83 B of it is below.
  // +109 B: the places notes on cells are called from, and their texts. The notes come with `gridNotes`.
  // +4,555 B: the filter operators, moving dates and long value lists of 1.2. +402 B: the places calculated columns are
  // called from. What computes and edits them comes with `gridCalculated`, about 9,400 B.
  // +288 B: the places the header bands that collapse and move are called from. What does it comes with `gridBands`, about
  // 3,600 B.
  // +38 B: the places the Gantt's totals rows are called from. What draws them comes with `ganttTotals`.
  // +219 B: the places that pivot columns that fold and formatting rules are called from, and a popup kept inside the
  // screen. What folds, ranks and formats comes with `gridPivotFolds`, `gridPivotTop` and `gridFormatRules`.
  // +66 B: a saved state without a column the grid adds gets that column at the front, whichever it is. The column panel
  // leaves these columns out. It is an export of its own, `createColumnPanel`, about 5,100 B.
  ['createGrid', 'grid', 41_265, 89_391],
  // The grid without its optional parts, which the Gantt draws its task list with.
  // +261 B: those checks and `scrollToRecord`.
  // +607 B: the same `onMenu`. The Gantt already holds the watcher.
  // +1,370 B: the places those parts are called from, and their texts.
  // +93 B: the same places for notes.
  // +4,485 B: the filter operators, moving dates and long value lists of 1.2. +363 B: the places calculated columns are
  // called from. What computes and edits them comes with `gridCalculated`, about 9,400 B.
  // +319 B: the places the header bands that collapse and move are called from. What does it comes with `gridBands`, about
  // 3,600 B.
  // +22 B: the places the Gantt's totals rows are called from. What draws them comes with `ganttTotals`.
  // +229 B: the places that pivot columns that fold and formatting rules are called from, and a popup kept inside the
  // screen. What folds, ranks and formats comes with `gridPivotFolds`, `gridPivotTop` and `gridFormatRules`.
  ['createPlainGrid', 'grid', 41_265, 68_215],
  // +747 B: `barColor` and `barContent` (the color and content rules of the stylesheet, the per-bar color and
  // content views, the second link group, and the border width of a critical bar in the export scene), which a
  // Gantt that sets neither option still carries.
  // +447 B: elapsed task lengths in a bar's accessible name (`BarInfo.elapsed`), the minutes `hideNonWorking` folds
  // away from a bar that works through them (`BarInfo.hidden` and its walk over the hidden spans), and the default
  // text color rule of `barContent`. A Gantt that maps no `durationUnit` field still carries them; `durationColumn`
  // is a separate export and is not in this bundle.
  // +1,790 B: the shared description box (`@flowact/dom`'s `createTooltip`, its stylesheet and the placement
  // helper the chart tooltip also uses). A Gantt that sets no `tooltip` builds none of it but still carries the module.
  // +311 B: the children index and the scope that let a redraw count only the summaries it draws, plus the Gantt's
  // cache of what it has counted. A Gantt that maps no `progress` field still carries them.
  // +19 B: no new code; the shared output module it already carried has moved.
  // +1,360 B: the grid's paste and fill checks above, which the task grid carries.
  // +257 B: `Gantt.update`, which applies `critical`, `slack`, `constraints`, `conflictChoices`, `hideNonWorking`,
  // `readOnly`, `today` and `project` on a Gantt already on screen, the lazy reads of `readOnly` and `critical` it
  // needs, holding the time at the middle of the timeline when `hideNonWorking` rescales it, and ending the edit
  // under way when `readOnly` comes on. Every Gantt carries it; a wrapper calls it in place of making one again.
  // +462 B: selecting and opening (E6). `selection` and `onSelectionChange` route the grid's and the bars' gestures
  // through one funnel that a controlled Gantt only reports, `setSelection` and `getSelection`, and the `onOpen`
  // listeners for a double click and Ctrl/Cmd+Enter. A Gantt with none of these options still carries them.
  // +162 B: the same `values` branch, which the task grid carries.
  // +257 B: the icon markup builder at the top of this list.
  // +873 B: the grid's query selection above, which the task grid carries, and reading its own selection as an id
  // list whatever shape the grid holds.
  // +324 B: locking edits (E7). `readOnly` as a function asked per shown record, which also carries to the task
  // grid's cells through `GridSource.editable`, the handles and the keyboard edits it takes away with the reason
  // it reads out, `canDrop` with the cache that asks it only when the snapped place changes, and the two
  // messages. A Gantt with neither option still carries them.
  // +340 B: the rest of E7. `canDrop` on a row drag and Alt+Arrow with the parent it would take, links decided by
  // the successor rather than the bar the drag starts on, and the one check in `save`, beside `ownBreaks`, that
  // refuses any edit whose schedule would push a locked leaf task, with the task grid's own write checked where it
  // leaves the grid. Only a Gantt whose `readOnly` is a function runs the last one.
  // +50 B: `getSchedule` (E13), which hands an app the pass the Gantt already runs for `critical`, `slack` and
  // `constraints`, holds it until the store changes, and draws the grid again once a column reads it. The
  // engine's early and late dates ride along in the pass it already made. Every Gantt carries it.
  // +161 B: the grid's `onOpen` above, which the task grid carries. The Gantt gives its grid no `onOpen`, so a row
  // still reports once, through the Gantt.
  // +230 B: the grid's E18 above, which the task grid carries.
  // +41 B: the grid's aggregate `format` above, which the task grid carries, in its duration and time columns too.
  // +926 B: unloaded predecessors (E12). Reading the predecessors with no record, the muted mark and box drawn for
  // them, their place in the bar's accessible name, the stand-in pinned in the scheduling pass and taken out of the
  // answer, weighing a drop against one the app holds to its dates, and the round-trip rule the predecessor column
  // names them by. A Gantt that answers for none still carries it.
  // +56 B: the critical mark by thickness. One width variable per bar, the split line, the summary band and end
  // marks and a one-date bar's long edges reading it, and the same three in the export scene.
  // +7 B: E17, reading focus from the tree the Gantt is drawn in rather than the document, so a Gantt inside a
  // shadow root keeps the bar the arrows walk. Every Gantt carries it.
  // +723 B: the reading order, live region and filter rules of Grid, which draws the Gantt table.
  // +560 B: both axes slide past the length a browser lays out, which places every mark through the two caps.
  // +194 B: the today band of a preset's `time.today: 'band'`, clear in every other.
  // +1_345 B: the task detail dialog (G5), which F2 on a bar, a double click on one and `openEditor` open, so a
  // name, a length, a progress, a constraint and the dates are typed without a drag. Only the window is here: the
  // dialog, the two gestures, the save through the drop path and the texts of its labels. `taskEditor`, the editor
  // that fills it, is a separate export carrying `@flowact/time-editor`, so only a Gantt that passes one has it.
  // +787 B: what each task has done and the status date (G12), drawn from the fields the scheduler already reads:
  // the band under each bar, the line, the texts of the bar name, and the rule that a finished bar does not drag.
  // +124 B: `segmentedInput` handed to the date editors: the grid's part above, and the task dialog's.
  // +33 B: date and time fields that shrink and wrap on a narrow or zoomed page.
  // +3,271 B: the grid's grouping and data options, as in the grid above. `groupable` is off in a Gantt, whose own
  // `groupBy` groups it, and the pane still carries the code.
  // +8,619 B: the grid's rows, pages and column options above, which its task grid carries.
  // +4,116 B: the collapsed state as data, critical by a measure, capacity over time, a second constraint and its marks
  // and texts, the progress line, choosing and deleting links, rows shaded by their own calendar, the fixed axis, and
  // the menu gestures. A Gantt with none of these options still carries them.
  // +606 B: a status date per project, over its own rows and in the scheduling pass.
  // -17,789 B: the task list is a plain grid.
  // +1,669 B: a drop from outside. The date, the task and the place under the pointer, the record written there in one
  // step or in the task dialog, and the choice of links that stays on the same one.
  // +79 B: an ALAP task ends with its own project, and a new project key runs the pass again.
  // +382 B: the same, and a today line that follows the clock.
  // -67 B: the grid reads the record of a gesture in one place, less the place a menu gesture can also be.
  // +131 B: the rules of a link and its choosing come from the package the Scheduler shares them in.
  // +1,411 B: the plain grid's places and texts above.
  // +130 B: half of it the plain grid's part above, half from before it.
  // +166 B: the plain grid's places for notes.
  // +362 B: `clipboard`, its three methods, and its messages. What does the copying is a separate export,
  // `taskClipboard` (about 1,760 B), so only a Gantt that passes it has it.
  // +4,430 B: the filter operators, moving dates and long value lists of 1.2. +414 B: the places calculated columns are
  // called from. What computes and edits them comes with `gridCalculated`, about 9,400 B.
  // +431 B: the places the header bands that collapse and move are called from. What does it comes with `gridBands`, about
  // 3,600 B.
  // +421 B: the texts of the task dialog's sections and of the hours grid, and a save that writes other tasks too. The
  // sections come with `taskSections`, about 9,300 B with all four, and the hours with `workGrid`, about 3,600 B.
  // +594 B: the places the totals rows, the overview strip and the buttons to bars out of view are called from, and
  // `stickyContent`. What draws them comes with `ganttTotals`, `ganttOverview` and `ganttBarJumps`.
  // +204 B: the places that pivot columns that fold and formatting rules are called from, and a popup kept inside the
  // screen. What folds, ranks and formats comes with `gridPivotFolds`, `gridPivotTop` and `gridFormatRules`.
  ['createGantt', 'gantt', 84_308, 142_071],
  // +1,707 B: the same shared description box.
  // +124 B: `fillDays`.
  // +12 B: `Scheduler.update`, which draws again from the options it has for a wrapper whose `title`, `blocked` or
  // `eventContent` now answers differently.
  // +52 B: `reportFault`, which hands a fault in app code behind a refused write to the page.
  // +271 B: the icon markup builder at the top of this list.
  // +795 B: selecting and opening (E6). `selection` and `onSelectionChange` route every view's gestures through one
  // funnel that a controlled scheduler only reports, `setSelection` and `getSelection`, the mark on every box and
  // agenda row of one record, and the `onOpen` listeners for a double click and Ctrl/Cmd+Enter. A scheduler with
  // none of these options still carries them.
  // +369 B: locking records and refusing drop places (E7). `readOnly` beside the record group's rule, `canDrop`
  // asked once per place and answered on the ghost and the keyboard, and the check in the one commit the pointer
  // and the keyboard share. A scheduler with neither option still carries them.
  // +47 B: E17, reading focus and the element under the pointer from the tree the scheduler is drawn in rather than
  // the document, so one inside a shadow root keeps its focused event and its drag. Every scheduler carries it.
  // +658 B: moving an event without a drag (E16). The editor's resource and scheduler selects, the lane rows read
  // for their names, the receiving scheduler's own judgement of a move made in the editor, and the lane field,
  // `canDrop` and overlap checks the save makes. A scheduler with neither resources nor a member still carries them.
  // +514 B more: rows in page order and the one `announce`, both from `@flowact/dom`, and the box that makes
  // "+N more" 24 px high (WCAG 1.3.2, 4.1.3, 2.5.8).
  // +44 B: `filter` and `setFilter`, and the one `shows` answer the views, the output scene and the print sheet
  // share for it, the hidden groups and the member key. A scheduler with no filter still carries them.
  // +52 B: the same today band.
  // +854 B: editing several selected events at once. The members a move or a delete takes along, the same time
  // shift written for each in one transaction, the scope asked once for the group, the overlap check that weighs
  // the group where it lands, and the overlay each member's ops are read against so two members of one series do
  // not undo each other, with a series run before its own detached occurrences so a delete does not turn on which
  // member the gesture held. A scheduler nobody multi-selects in still carries them.
  // +1220 B: copying and pasting events. The copy, cut and paste listeners, the clipboard text an app's own copy
  // reads and writes, the ISO reader that checks text from anywhere else part by part, and the paste that makes one
  // event per line in one transaction, hands `create` the record it copies, clears that record's repeat rule, moves
  // by whole days from a day cell, and takes the lane the keyboard holds. A scheduler nobody copies in carries them.
  // +54 B: `segmentedInput` handed to the date editors, its recurrence rule and its grid view.
  // +11 B: the quiet text of tabs and segments reads a color of its own, checked against the fill it is on.
  // +94 B: a focused event whose time changes from outside keeps the focus, and the grid its scroll.
  // +63 B: date and time fields that shrink and wrap on a narrow or zoomed page.
  // +142 B: the one page order pass of `@flowact/dom` leaves an open grid detail where it is, here and in the views below.
  // +188 B: a resource capacity that changes over time, in the load and overlap rules of scheduling.
  // +88 B: the folded resource groups as one state to save and hand back.
  // -21 B: `weekStart` is a number.
  // +923 B: the resource timeline over two weeks, a month and a range and cells of the app: the header row over the
  // cells, the texts of each unit and the lines of cells that differ in width.
  // +4 B: what a menu gesture hit can also be a place, for the marks of a chart.
  // +31 B: the room under the sticky head is a margin on the events, not a padding on the pane.
  // +266 B: the places where `links` hooks in. The links themselves come with `schedulerLinks`.
  // +89 B: a Scheduler made in a closed tab starts at `scrollHour` when that opens.
  // +1,861 B: `unitsPeriod`, the time grid with a column for each resource on each day, its header rows, and the keys
  // that go through them. Every Scheduler carries it.
  // +2,247 B: `monthWeeks`, its title and texts, and a gesture that goes over the edge of the month (`turnAtEdge`), which
  // is in the pointer and key paths; and the places the small month is called from, over the agenda's list. The small
  // month comes with `schedulerMonthList`, about 1,800 B. Every Scheduler carries these.
  // +1,222 B: the places the month that scrolls is called from: its weeks drawn one by one, the focus and the gesture in
  // progress when weeks come and go, the keys past the weeks drawn, and what is asked for. The pane, its scroll and the
  // month that follows it come with `schedulerMonthScroll`, about 1,800 B. Every Scheduler carries these.
  ['createScheduler', 'scheduler', 57_511, 90_878],
  // +22 B: `Kanban.update`, which applies `overdue` and `now` on a board already on screen and reads the card date
  // rule again.
  // +165 B: the icon markup builder at the top of this list.
  // +213 B: selecting and opening (E6). `selection` and the one funnel a controlled board only reports through,
  // `setSelection` and `getSelection`, and the `onOpen` report of a double click, Enter and Ctrl/Cmd+Enter. A board
  // with none of these options still carries them.
  // +30 B: a key and a double click from a control the app drew in a card are the control's own.
  // +254 B: locking cards and refusing drop places (E7). `readOnly` at the drag and the editor, and `canDrop`
  // folded into `dropRefusal` as a new `not-allowed` refusal, which the blocked cell, the keyboard text and the
  // commit all read. A board with neither option still carries them.
  // +51 B: E17, the same reads of focus and of the element under the pointer from the board's own tree, which let a
  // card inside a shadow root keep focus and find the cell it is dropped on. Every board carries them.
  // +35 B: the press on a card refused and its focus given by the board, so Safari does not scroll the cell itself.
  // +380 B more: WCAG 1.3.2 and 4.1.3. Each paint hands a cell's cards back in screen order and the live region
  // goes through the one `announce`.
  // +34 B: `segmentedInput` handed to the date editors.
  // +14 B: date and time fields that shrink and wrap on a narrow or zoomed page.
  // +92 B: the collapsed columns and lanes as one state to save and hand back, less the event listeners of `on`.
  // +11 B: what a menu gesture hit can also be a place, for the marks of a chart.
  // -98 B: the places where `columnEdit` hooks in, which pack no larger. The editing comes with `kanbanColumnEdit`.
  // +15 B: the Enter and the Escape that end a composition in Safari.
  ['createKanban', 'kanban', 28_882, 37_634],
  // +1,664 B: the same shared description box.
  // +198 B: `itemColor`, `defaultDuration` as a function, and the axis fitted to the shown cells under `hideNonWorking`.
  // +208 B: `filter` and `setFilter`, with the focus and the running move of a record that goes.
  // +44 B: `now`, and the today line's place for the scene.
  // +121 B: the pointer is taken once a drag starts, not at the press, so a click keeps the item for its target.
  // +15 B: `TimelineView.update`, which applies `hideNonWorking` on a view already on screen and draws it again for a
  // wrapper whose `title` now answers differently.
  // +63 B: the same `reportFault`.
  // +130 B: the icon markup builder at the top of this list.
  // +817 B: selecting and opening (E6). `selection` and `onSelectionChange` route the items', the list entries' and
  // the "+K" entries' gestures through one funnel that a controlled view only reports, `setSelection` and
  // `getSelection`, the mark on every lane box of one record, and the `onOpen` listeners for a double click and
  // Ctrl/Cmd+Enter. A view with none of these options still carries them.
  // +12 B: `fields.predecessors` also takes a `RecordField`, so the link reader branches on an accessor (E10). A view
  // that gives a key still carries the branch.
  // +360 B: locking records and refusing drop places (E7), which this view had none of. `readOnly` at the two
  // gesture starts the lane boxes and the undated list share, and `canDrop` asked once per place and answered
  // on the drop box, the live region and the commit. A view with neither option still carries them.
  // +545 B: the app's item content and the lane header columns (E14). `itemContent` with one content view per drawn
  // box, updated when the box shows another record and destroyed at the end of the draw that took the box out, and
  // `lanes.columns` with the head cells, each column's sticky stop and the lane header width the time axis, the
  // scroll padding and the upper label read. A view with neither option still carries them.
  // +7 B: the status pattern over an over-allocated load cell in the scene, and the stripe reader taking a color
  // with an alpha.
  // +48 B: E17, the same reads from the view's own tree, which let an item inside a shadow root keep focus and find
  // the lane it is dropped on. Every timeline carries them.
  // +16_356 B: the item editor (E16), which a double click, a double tap or F2 opens, so a move, a resize, a lane
  // change and the dates of a record that has none are done without a drag. Almost all of it is
  // `@flowact/time-editor` (`createTimeEditor` alone is 18_318 B in this list), which the Scheduler's editor
  // already carries for the same reason; the dialog, the lane select and the save path are the rest. A view that
  // never opens the editor still carries it.
  // +362 B more: the one `announce` of WCAG 4.1.3, and the page order the virtual list of its undated column keeps.
  // +229 B: the two today tokens the Gantt and the Scheduler already read. `--fs-time-today-width` sizes the line
  // and its dot in the stylesheet, and `--fs-time-today-band` tints the day of now: one more node, that day's own
  // span at each draw, and the scene reading both tokens. A theme that sets neither still carries them.
  // +411 B: a drop on the list of records with no dates. The time fields and every lane are emptied through the
  // same `drop` as any other place, with its own refusal, the drop box over the list, and the editor's button.
  // +77 B: `segmentedInput` handed to the date editors, `dateGrid` with it, and a submit button so Enter saves.
  // +43 B: date and time fields that shrink and wrap on a narrow or zoomed page.
  // +195 B: the same capacity over time.
  // +27 B: the check of an old option name.
  // +31 B: `fitZoom` of `@flowact/timeline`, the fitting of a preset to the pane, shared with the Scheduler.
  // +24 B: what a menu gesture hit can also be a place, for the marks of a chart.
  // +156 B: the link lines come from the package the Scheduler shares them in.
  ['createTimelineView', 'timeline-view', 24_717, 54_341],
  // +82 B: the same `reportFault`, at two catches, and the `@flowact/dom` entry this view did not import before.
  // +138 B: the icon markup builder at the top of this list.
  // +821 B: selecting and opening (E6). `selection` and `onSelectionChange` route the pointer and keyboard picks of
  // the nodes through one funnel that a controlled graph only reports, `setSelection` and `getSelection`, the reading
  // order range of Shift, the selected node's own description and ring, and the `onOpen` listeners for a double click
  // and Ctrl/Cmd+Enter, and the tap a finger picks on. A graph with none of these options still carries them.
  // +27 B: a key and a double click from a control the app drew in a node template are the control's own.
  // +60 B: E17, the same reads from the graph's own tree, which let a node inside a shadow root keep focus and let a
  // double click, a connect aim and a parent drop find what is under the pointer. Every graph carries them.
  // +510 B: fitting the box on a resize (`fit`), the lines a hierarchy with no edge accessor draws, cutting a text
  // node to one line with its whole text in the `title`, and locking records (`readOnly`), which this view had none
  // of: the lock at every gesture start and at both ends of an edge, and the layout's parent paths joined into the
  // scene as read-only edges. A graph with none of these options still carries them.
  // +38 B more: the live region goes through the one `announce` (WCAG 4.1.3).
  // +1,786 B: the view as data (`view`, `getView`, `setView`, `onViewChange`, `fit(ids)`, `scrollToNode`, `focusNode`),
  // `filter`, the selection box by mouse, finger and key, and a move that takes the whole selection. A graph with none
  // of these options still carries them.
  // +25 B: what a menu gesture hit can also be a place, for the marks of a chart.
  // +2,242 B: layered layout and routing that follow the ports of a node, a link that names its ports, and the places the
  // minimap, the resize handles and the ports plug into. Each of the three is its own import and is not in here.
  // +1,059 B: folded nodes as data, and the places where history, removal, the clipboard and moving an end of an edge
  // plug in. Each of the four is its own import and is not in here.
  // +1,309 B: nodes as large as their content (`nodeSize` with `'auto'`), measured and laid out before a frame is painted.
  // +1,174 B: what `snap` and `nodeToolbar` need of a move and a connect: to ask where a node stops, and to wait for a
  // press in place of a drag. Both are their own import and are not in here.
  // +1,756 B: what `insert` and `animation` need of the view (76 B and 362 B), both their own import and not in here, and
  // a `layout` that answers later (1,318 B): the places meanwhile, the busy and failed notices, and Retry.
  ['createGraph', 'graph', 22_569, 46_793],
  // +153 B: the icon markup builder at the top of this list.
  // +48 B: E17, reading focus from the tree the editor is drawn in, in one shared function in place of the editor's
  // own copy. Every editor carries it.
  // +36 B: date and time fields that shrink and wrap on a narrow or zoomed page.
  // -3,298 B: the rule editor's styles come with the rule editor, and no alias table of time zones.
  ['createTimeEditor', 'time-editor', 10_916, 15_211],
  // The editor without `picker`, which the views and the date pickers of the kit use.
  ['createPlainTimeEditor', 'time-editor', 10_916, 12_648],
];

/** What only an option of the full grid, the `picker` of a time editor or a key field needs. */
const OPTIONAL = /packages\/(grid\/src\/(parts\/|pivot-panel|filter-panel|column-panel)|time-editor\/src\/time-picker|time\/src\/tz-aliases)/;
const FULL = ['createGrid', 'createTimeEditor'];

const setModules = (modules) => modules.filter((m) => SET_MODULE.test(m)).map((m) => m.replace(/.*theme\/src\/(.*)\.ts$/, '$1')).sort();

test('theme core and apply helpers stay within 11 KiB gzip and hold no preset or icon set', { skip }, async (t) => {
  const { gzip, modules } = await bundle(CORE);
  t.diagnostic(`core ${gzip} B gzip, budget ${CORE_LIMIT} B`);
  assert.ok(gzip <= CORE_LIMIT, `core ${gzip} B over ${CORE_LIMIT} B`);
  assert.deepEqual(setModules(modules), []);
});

test('one finished preset and one icon set bring only their own module', { skip }, async (t) => {
  const core = (await bundle(CORE)).gzip;
  const preset = await bundle(CORE + PRESET);
  t.diagnostic(`preset ocean +${preset.gzip - core} B (${preset.gzip} B)`);
  assert.deepEqual(setModules(preset.modules), ['presets/ocean']);
  for (const [file, name] of Object.entries(ICON_SETS)) {
    const r = await bundle(`${CORE}${PRESET}export { ${name} } from '@flowact/theme/icons/${file}';`);
    t.diagnostic(`icons ${file} (${name}) +${r.gzip - preset.gzip} B over core and ocean (${r.gzip} B)`);
    assert.deepEqual(setModules(r.modules), [`icons/${file}`, 'presets/ocean']);
  }
});

test('each component alone stays at its recorded gzip and holds no theme module', { skip }, async (t) => {
  for (const [entry, pkg, base, now] of COMPONENTS) {
    const { gzip, modules } = await bundle(`export { ${entry} } from '@flowact/${pkg}';`);
    t.diagnostic(`${entry} ${gzip} B gzip, recorded ${now} B, +${gzip - base} B since cec38ce8`);
    assert.ok(Math.abs(gzip - now) <= slack(now), `${entry} ${gzip} B, ${gzip - now} B from ${now} B`);
    assert.deepEqual(modules.filter((m) => m.includes('packages/theme/')), [], entry);
    if (!FULL.includes(entry)) assert.deepEqual(modules.filter((m) => OPTIONAL.test(m)), [], entry);
  }
});

// 4 KiB until 1.4. A wrapper holds the name of every option, and that list grows with the view: nothing else of it did.
test('a view of a framework adds at most 4.5 KiB to its createX and brings no other view', { skip }, async (t) => {
  const external = ['react', 'react-dom', 'react-dom/client', 'vue', 'svelte', 'svelte/*', '@angular/*', 'rxjs', 'rxjs/*'];
  for (const [view, pkg] of [['Gantt', 'gantt'], ['Scheduler', 'scheduler'], ['Kanban', 'kanban'], ['TimelineView', 'timeline-view'], ['Graph', 'graph']]) {
    const alone = (await bundle(`export { create${view} } from '@flowact/${pkg}';`)).gzip;
    for (const framework of ['react', 'vue', 'svelte', 'angular']) {
      const { gzip, modules } = await bundle(`export { ${view} } from '@flowact/${framework}';`, undefined, { external });
      t.diagnostic(`${framework} ${view} ${gzip} B gzip, +${gzip - alone} B`);
      assert.ok(gzip - alone <= 4608, `${framework} ${view} adds ${gzip - alone} B`);
      assert.deepEqual(modules.filter((m) => OPTIONAL.test(m)), [], `${framework} ${view}`);
    }
  }
});
