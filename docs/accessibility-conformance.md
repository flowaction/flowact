# Accessibility conformance report

This report says how flowact meets WCAG 2.2 levels A and AA, the Revised Section 508 standards, and EN 301 549.
It is a list of the present state, faults included. It is not a certificate, and nobody outside the project has
reviewed it.

- Product: flowact 0.5.0, a UI library for web pages.
- Date: 2026-12-31.
- Structure: the sections follow the order of the VPAT 2.5Rev International edition (April 2025). The wording and the
  tables are our own, and this is not a completed VPAT form. One difference matters to a reviewer: the form keeps "Not
  Evaluated" for level AAA, and this report uses it at levels A and AA wherever we have no evidence. VPAT is a service
  mark of the Information Technology Industry Council, which has no part in this report.

## What was evaluated

| Column | What it covers |
|---|---|
| Views | Grid with its pivot, Gantt, Scheduler, Kanban, Timeline view, Chart, Graph, and the date and time editors, drawn by the plain functions. The React, Vue, Svelte, and Angular wrappers draw the same elements |
| Basic UI | The other components, such as buttons, fields, dialogs, menus, and lists, in all four frameworks |

The evidence is of two kinds. A file name with a quoted title is an automated browser or unit test in this
repository, and `tools/check-conformance.test.mjs` fails when a named test does not exist. A bare file name is in
`apps/demo/test/`. A mark such as M1 is a check made by hand once, listed under [measurements](#measurements).

What was not done:

- **No person has used the library with a screen reader.** JAWS, VoiceOver, and TalkBack have not been run. NVDA
  was run by a script in Chrome on Windows (`tools/nvda.mjs`), which moves through the views and moves an item. The
  tests read roles, names, and announcements from the page and from the browser's accessibility tree.
- **No person has used it on an iPhone or on any other touch device.** Touch was tested by emulation in Chrome.
- No user with a disability has tested it, and no outside auditor has.
- Menus, pickers, and dialogs were not tested while open at 200% or 400% zoom, or with a user's own text spacing. The
  pages under them were.

An app that uses the library stays responsible for its own page: its title, language, headings, colors, and the texts it
passes in.

## Verdicts

| Verdict | Meaning here |
|---|---|
| Supports | The named evidence covers the parts the row speaks of, and we know of no fault |
| Partially Supports | Some of it meets the criterion by the named evidence. The remark names the fault, or the part without evidence |
| Does Not Support | Most of it fails |
| Not Applicable | The library has nothing the criterion speaks of, or the matter belongs to the app. The remark says why |
| Not Evaluated | We have no evidence. A remark may say what the code looks like, which is not a test |

## Known faults

| Criterion | Fault |
|---|---|
| 2.5.7 | Some moves need a drag or a keyboard, with no way by single presses. The [list](#moves-that-need-a-drag-or-a-keyboard) is below |
| 2.5.8 | With a mouse, a few targets are still smaller than 24 by 24 CSS pixels: a bound filter input in a column narrower than about 7em and the 6 pixel wide edges and pane lines (M3). The `dense` preset makes the controls of the basic UI 16 to 22 pixels high (M6) |

### Moves that need a drag or a keyboard

| View | No way by single presses | A way that exists |
|---|---|---|
| Timeline view | Put an item in a period group (the band row) | The item editor (a double click, a double tap, or F2) types the start, the end, and the lane, and dates a record that has none |
| Gantt | Reorder rows, set the progress on the bar, move the line between table and timeline | Dates, length, predecessors, and assignments are typed in table cells |
| Kanban | Change the order inside a column | The card editor changes the column when the app lists that field |
| Graph | Move a node, draw an edge | None built in |
| Grid | Set a column to a chosen width | The column menu moves, pins, and autosizes a column |
| Chart | Select a range with the brush, pan a zoomed axis | Zoom and range buttons, where the app adds them to the toolbar |
| Basic UI | Set the width of Resizable panels and of the Sidebar | The Sidebar button folds it |

## WCAG 2.2 level A

| Criterion | Views | Basic UI | Evidence and remarks |
|---|---|---|---|
| 1.1.1 Non-text Content (A) | Supports | Supports | Each chart has a name and a table of its values: `chart-plot-a11y.test.mjs` "every kind page has a summary name", "every kind page opens a table equal to its drawn values". A graph has a table of its edges: `graph-a11y.test.mjs` "graph.html: table alternative lists the same incoming and outgoing edges as the graph". What a Gantt draws beside a bar is in the bar's name: `gantt-keyboard.test.mjs` "a bar with a baseline names the baseline dates; one without names none". Icons and pictures: `ui-kit/parts.mjs` "icon and spinner: a label names them, without one an icon is not read" and `ui-kit/display.mjs` "image: a failed one keeps its name, a second picture takes its place" |
| 1.2.1 Audio-only and Video-only (A) | Not Applicable | Not Applicable | The library plays no audio and no video |
| 1.2.2 Captions, Prerecorded (A) | Not Applicable | Not Applicable | The library plays no video |
| 1.2.3 Audio Description or Media Alternative (A) | Not Applicable | Not Applicable | The library plays no video |
| 1.3.1 Info and Relationships (A) | Supports | Supports | Rows, columns, and their places: `grid.test.mjs` "after scrolling both axes, aria indexes, cell texts, and column positions match the row model". Lists and groups: `scheduler-perf.test.mjs` "week agenda items name their place in the day box list", `kanban.test.mjs` "cell names count the cards the cell shows, with the total when the filter hides some", `graph-groups.test.mjs` "a container is a group named by its label; its collapse button is a named button at least 24 px square; Enter or Space on it collapses". Basic UI: `ui-kit/fields.mjs` "field: names a radio group and a checkbox group, whose items keep their names" and `ui-kit/parts.mjs` "table: headers name the columns and say how it is sorted" |
| 1.3.2 Meaningful Sequence (A) | Partially Supports | Not Evaluated | A view that reuses row elements puts them back in the page in the order they are drawn, so a reader that walks the page meets them in screen order. `reading-order.test.mjs` "grid.html: row elements are in reading order, before and after a scroll", "gantt.html: row elements are in reading order, before and after a scroll", "scheduler.html?view=agenda: row elements are in reading order, before and after a scroll", "kanban.html: row elements are in reading order, before and after a scroll" each check every drawn row or card against its neighbour before a scroll and after six steps of one, down and back up. Timeline view draws a lane's items and "+K" in the order of time its arrow keys walk, which a scroll does not change, and not in the order they are stacked: `timeline-view.test.mjs` "resource, plain field, and parent lanes place every item as the layout does; axe 0 for each". Graph keeps the order of its nodes: `graph-a11y.test.mjs` "graph.html?layered: node elements are in reading order, rows top to bottom and each row from its start, before and after a scroll". No evidence for Chart, whose values are read in the table under it, and none for the editors |
| 1.3.3 Sensory Characteristics (A) | Not Evaluated | Not Evaluated | The default texts were not checked for instructions that rely on shape or place alone |
| 1.4.1 Use of Color (A) | Supports | Not Evaluated | A critical bar is told apart by a thicker line of its kind, on screen and in a picture: `gantt-bar-content.test.mjs` "under the default theme every kind of critical bar is drawn thicker, not only in another color", "the scene draws a critical summary band and split line at the screen thickness", "the scene marks a critical bar and milestone as the screen does: outline". An over-allocated or over-limit cell carries the stripe pattern by default: `theme-pattern.test.mjs` "Gantt: an over-allocated load bucket carries the status pattern by default; a late bar keeps its bottom line", "Timeline view: an over-allocated load cell carries the status pattern by default", "Kanban: an over-limit cell and a blocked drop carry the status pattern by default", and in a picture too: `timeline-view-output.test.mjs` "the scene marks an over-allocated load cell with the status pattern, as the screen does". Other states: `kanban.test.mjs` "relations: the focused card marks its related cards with a dashed outline, not color alone", "cardEnd shows one range text; a card past due gets data-overdue and says so; now is injected". In the basic UI only links inside a text were checked, by axe |
| 1.4.2 Audio Control (A) | Not Applicable | Not Applicable | The library makes no sound |
| 2.1.1 Keyboard (A) | Supports | Supports | Moves and edits by key: `gantt-drag.test.mjs` "keyboard move mode: Enter picks up, arrows nudge over working days, Shift+arrow resizes, Enter saves, Escape cancels", `scheduler.test.mjs` "keyboard: Enter picks up an event, arrows move it by 15 minutes and by days, Enter drops, Escape cancels", `kanban.test.mjs` "keyboard: Space picks up, arrows move the slot, Space drops, with announcements; undo puts the card back", `timeline-view.test.mjs` "Enter picks an item up; Left and Right move it a day, with Shift its end only; Up and Down change the lane; Enter writes it in one transaction and focus stays on it", `graph.test.mjs` "every node and edge is reachable by keyboard", `chart-plot-a11y.test.mjs` "ArrowDown moves to the next series at the same category", `grid-editing.test.mjs` "text: a printable key replaces the value, Enter commits one transaction and moves down, Escape discards, undo and redo keys restore". An event goes to another resource and to another Scheduler by key through the editor's place fields: `scheduler-resources.test.mjs` "the editor's resource field moves the event to another row with no drag, by keyboard and by presses", `scheduler-between.test.mjs` "the editor's calendar field moves the event to the other scheduler with no drag, by keyboard and by presses". Basic UI: `ui-kit/overlays.mjs` "menu: opens by keyboard on the first row, letters and arrows move, disabled rows do nothing", `ui-kit/select.mjs` "combobox: typing narrows the list, marks the match and Enter takes it", `ui-kit/shell.mjs` "panels: the keyboard and a drag resize them, and Enter folds the list", `ui-kit/inputs.mjs` "slider: the keys step, jump and stop at the ends" |
| 2.1.2 No Keyboard Trap (A) | Supports | Supports | Tab left every view and every React page of the basic UI (M1). A dialog holds Tab and gives focus back when it closes: `ui-kit/overlays.mjs` "dialog: takes focus, says what it is, keeps Tab in and gives focus back" |
| 2.1.4 Character Key Shortcuts (A) | Supports | Supports | Single letters and signs, such as L on a Gantt bar or + on a timeline, work only while the item or the timeline has focus: `gantt.test.mjs` "+ and = zoom in, - zooms out, on the timeline: the live region names the level and the focused bar keeps its start in place; a grid editor and a keyboard edit ignore them", `graph.test.mjs` "keys typed into an input in a node template's shadow root stay in the input". The page-wide shortcuts of the basic UI use a modifier or a function key by default, and the app can turn them off: `ui-kit/feedback.mjs` "toast: its key moves focus in, holds the time, and moves focus back" |
| 2.2.1 Timing Adjustable (A) | Not Applicable | Partially Supports | A view sets no time limit. A toast with an action stays until it is closed, and any toast waits while the pointer or the focus is on it: `ui-kit/feedback.mjs` "toast: the pointer on it holds the time". A plain toast leaves by itself, and only the app can make it stay longer, with `duration` |
| 2.2.2 Pause, Stop, Hide (A) | Not Evaluated | Supports | `ui-kit/display.mjs` "carousel: the keyboard stops a slide show, its button starts it again", "carousel: a slide show turns by itself and waits under the mouse", "carousel: a slide show does not start for less motion". In the views, the Scheduler moves its line for the present time once a minute, with no switch for it |
| 2.3.1 Three Flashes or Below Threshold (A) | Not Evaluated | Not Evaluated | In the code, only loading marks and the carousel move by themselves, and neither flashes. No test measures it |
| 2.4.1 Bypass Blocks (A) | Not Applicable | Supports | A page's landmarks belong to the app. `ui-kit/times.mjs` "skip link: the first Tab shows it, Enter goes to the target" |
| 2.4.2 Page Titled (A) | Not Applicable | Not Applicable | The app writes the page title |
| 2.4.3 Focus Order (A) | Supports | Supports | One Tab stop per grid, and focus comes back after an editor: `scheduler-grid.test.mjs` "APG grid keys move between cells with one Tab stop, a row drag writes nothing, and axe finds no serious violation", `scheduler.test.mjs` "editor: F2 on an event opens a modal editor; a title edit is one transaction and one undo; focus returns to the event", `grid.test.mjs` "the focused cell stays mounted and focused while scrolled far away, and the next key brings it back", `shadow-focus.mjs` "Gantt in a shadow root: two presses walk two boxes and the edit there writes", which `shadow-focus.test.mjs` runs for every view in an open shadow root. Basic UI: `ui-kit/overlays.mjs` "dialog: menu, second dialog and first dialog close one Escape at a time", "popover: opens beside its trigger, takes focus and gives it back". In a shadow root: `ui-basics.test.mjs` "one page of its own > shadow root: closing a fold and removing a tag keep focus inside one" |
| 2.4.4 Link Purpose, In Context (A) | Not Applicable | Supports | A view draws no link of its own. `ui-kit/parts.mjs` "link parts: are links with their target", "breadcrumb: a named list whose last item is the current page". The link text is the app's |
| 2.5.1 Pointer Gestures (A) | Not Evaluated | Supports | Swiping has a button beside it: `ui-kit/display.mjs` "carousel: the arrows and the dots turn the page and the app hears it", `ui-kit/shell.mjs` "drawer: it is a named window that a drag, Escape or its button closes". In the views, zoom takes Ctrl with the wheel, which a trackpad pinch also sends, and keys. No test looks for a function that needs two fingers |
| 2.5.2 Pointer Cancellation (A) | Partially Supports | Not Evaluated | A drag writes on release, and Escape or a lost pointer cancels it: `scheduler.test.mjs` "pointer: Escape during a drag cancels it and writes nothing", `kanban.test.mjs` "Escape cancels a pointer drag mid-way: no placeholder, card back, store unchanged", `graph.test.mjs` "Escape during a pointer drag cancels without page errors". Selecting a graph node with a mouse happens on the press, and no test lists every action that does |
| 2.5.3 Label in Name (A) | Supports | Supports | axe checks it on every view page: `theme-a11y.test.mjs` "scheduler under default: no CSP violation or external request, axe serious and critical 0, focus seen in forced colors" and the same test for the other views. For the basic UI: `ui-kit/display.mjs` "no accessibility violation apart from the names of a nested tree item". That test leaves out one finding on an open Tree branch: the rule takes the text of the items inside the branch for its label, and the test checks that the name of the branch is its own text |
| 2.5.4 Motion Actuation (A) | Not Applicable | Not Applicable | Nothing reads the motion of the device |
| 3.1.1 Language of Page (A) | Not Applicable | Not Applicable | The app sets the language of the page |
| 3.2.1 On Focus (A) | Not Evaluated | Not Evaluated | No test looks for a change of context on focus alone |
| 3.2.2 On Input (A) | Not Evaluated | Not Evaluated | No test looks for a change of context on input alone |
| 3.2.6 Consistent Help (A) | Not Applicable | Not Applicable | It speaks of help repeated over a set of pages, which is the app's |
| 3.3.1 Error Identification (A) | Supports | Supports | The reason stands beside the field and describes it: `grid-editing.test.mjs` "number: locale-free parse, parse and range errors keep the editor open with aria-invalid and a described message", `kanban.test.mjs` "a refused draft keeps the editor open with the reason on the field: a blocking lane limit, a native number check, and a field validate", `scheduler.test.mjs` "blocked: an editor Save of times in a span is refused beside the time fields; all-day events move and are made on a blocked day", `time-editor.test.mjs` "an end entered before the start is marked on the end and nothing saves until it is fixed", `graph-editor.test.mjs` "a beforeCommit refusal of each node edit writes nothing and is announced; the dialogs stay open with the reason". Basic UI: `ui-kit/fields.mjs` "form: a refused submit shows every error, focuses the first wrong field and sends nothing" |
| 3.3.2 Labels or Instructions (A) | Supports | Supports | axe finds no unnamed field with the editors open: `grid-editing.test.mjs` "axe finds no serious or critical violation with an editor open, with an error, and with a select editor". A pickup by key says which keys move and drop it: `timeline-view.test.mjs` "the list takes the keys of items: Up and Down walk it, Enter picks a record up, arrows place it, Enter writes it and focus follows to its item". Basic UI: `ui-kit/fields.mjs` "field: the label names the control, and description and count describe it" |
| 3.3.7 Redundant Entry (A) | Not Applicable | Not Applicable | No part of the library asks for the same thing twice in one process |
| 4.1.2 Name, Role, Value (A) | Partially Supports | Supports | Grid: `grid-touch.test.mjs` "column headers: the name a screen reader reads is the header, without the menu button", "tree rows: the expand control reads as a named button outside the Tab order, and a screen reader press works". Gantt: `gantt.test.mjs` "keyboard moves from a task row into its bar and back; the bar names the task with its dates and links". The rest is in the table of [promised roles](compatibility.md#roles-and-names-your-tests-may-use). Limits: a Kanban card is a list item that also takes keys, which only its description says, and the selected state of a Scheduler event, a Timeline view item, and a Kanban card is a word in the name or the description, not a state. Basic UI: `ui-kit-suite.mjs` "every control has a name", "has no accessibility violation" |

## WCAG 2.2 level AA

| Criterion | Views | Basic UI | Evidence and remarks |
|---|---|---|---|
| 1.2.4 Captions, Live (AA) | Not Applicable | Not Applicable | The library plays no video |
| 1.2.5 Audio Description, Prerecorded (AA) | Not Applicable | Not Applicable | The library plays no video |
| 1.3.4 Orientation (AA) | Not Evaluated | Not Evaluated | No code reads or locks the orientation, and no test turns the screen |
| 1.3.5 Identify Input Purpose (AA) | Not Applicable | Partially Supports | A view has no field about the user. A password and a one-time code carry their purpose: `ui-kit/fields.mjs` "password: showing it keeps the value, the focus and the caret", `ui-kit/inputs.mjs` "code: takes only its characters and tells when it is full". Other fields take the `autocomplete` the app gives, which no test checks |
| 1.4.3 Contrast, Minimum (AA) | Supports | Supports | axe finds no low contrast on any view in four themes: `theme-a11y.test.mjs` "gantt under default: no CSP violation or external request, axe serious and critical 0, focus seen in forced colors", "gantt under dark: no CSP violation or external request, axe serious and critical 0, focus seen in forced colors", and the same test for the other views and themes. The text pairs of every preset: `packages/theme/test/theme.test.ts` "every built-in preset passes its contrast pairs in every brightness and contrast". Basic UI: `ui-kit-suite.mjs` "has no accessibility violation". Colors the app passes in are the app's to check |
| 1.4.4 Resize Text (AA) | Partially Supports | Partially Supports | At 640 by 400 CSS pixels, which is 200% zoom of a 1280 by 800 window, no page scrolls sideways and no control is cut off: `zoom.test.mjs` "scheduler loses nothing at 200% zoom", "ui-fields-react loses nothing at 200% zoom", and the same test for the other pages. Open menus, pickers, and dialogs were not tested at that size |
| 1.4.5 Images of Text (AA) | Not Applicable | Not Applicable | Text is drawn as text, in charts too. A chart saved as PNG is a picture the reader asked for, and SVG and PDF keep the text |
| 1.4.10 Reflow (AA) | Partially Supports | Partially Supports | At 320 CSS pixels wide the page never scrolls sideways, and toolbars, fields, and panels fit: `zoom.test.mjs` "scheduler loses nothing at 320 CSS pixels", "time-editor loses nothing at 320 CSS pixels", "ui-inputs-react loses nothing at 320 CSS pixels", and the same test for the other pages. Tables, timelines, boards, and graphs scroll in two directions, which the criterion exempts. Tabs, steps, and carousels scroll sideways in a strip of their own. Open menus, pickers, and dialogs were not tested at that size |
| 1.4.11 Non-text Contrast (AA) | Supports | Partially Supports | The parts every preset checks, such as the focus color and the strong border fields use: `packages/theme/test/theme.test.ts` "every built-in preset passes its contrast pairs in every brightness and contrast". `gantt.test.mjs` "constraint marks and conflict borders keep 3:1 on the timeline and on a critical bar under theme=default&mode=light". `packages/theme/test/values.test.ts` "every step of the sequential palette keeps 3:1 against the plot background in every built-in preset and brightness, in order". The item colors are in that first check too (M5). Fault: not every part of the basic UI is in a checked pair |
| 1.4.12 Text Spacing (AA) | Partially Supports | Partially Supports | With the spacing the criterion names, no text outside cells and bars is cut that was whole before: `zoom.test.mjs` "work-calendar cuts no text under wide text spacing", "ui-times-react cuts no text under wide text spacing", and the same test for the other pages. Text in a table cell or on a bar is cut where the column or the bar is too narrow for it, and so is the work in progress note of a Kanban column, whose full text is in the heading's name |
| 1.4.13 Content on Hover or Focus (AA) | Partially Supports | Partially Supports | The description box of Gantt, Scheduler, and Timeline view: `tooltip.test.mjs` "gantt: a pointer that rests on a record opens the box, and may then rest on the box", "gantt: Escape dismisses the box without moving focus, and the next Escape is the view's". The chart tooltip closes by Escape: `chart-plot-tooltip.test.mjs` "the focused point shows its tooltip and Escape hides it". Basic UI: `ui-kit/overlays.mjs` "tooltip: opens on keyboard focus, Escape closes it". Whether the pointer may rest on a chart tooltip or a basic UI tooltip was not tested |
| 2.4.5 Multiple Ways (AA) | Not Applicable | Not Applicable | It speaks of ways to a page within a set of pages, which is the app's |
| 2.4.6 Headings and Labels (AA) | Supports | Supports | `kanban.test.mjs` "columns and lanes collapse and expand; headers expose counts and WIP state", `ui-kit/choices.mjs` "accordion: several open together, under headings of the chosen level", `ui-kit/fields.mjs` "field: the label names the control, and description and count describe it". Kanban column headings are always level 2 |
| 2.4.7 Focus Visible (AA) | Supports | Supports | Every Tab stop looks different with focus (M2), and stays visible in forced colors: `theme-a11y.test.mjs` "kanban under default: no CSP violation or external request, axe serious and critical 0, focus seen in forced colors" and the same test for the other views. In the search box of the command list the only mark is the text caret |
| 2.4.11 Focus Not Obscured, Minimum (AA) | Partially Supports | Not Evaluated | `grid-rtl.test.mjs` "in RTL the arrows move the way they point and the grid scrolls the focused cell into view", `kanban.test.mjs` "scrollToCard and focusCard bring a card into view in its cell and the board; focusCard reports no event". The other views have no test that looks for a covered focus |
| 2.5.7 Dragging Movements (AA) | Partially Supports | Partially Supports | Without a drag: `gantt-predecessors.test.mjs` "vanilla: typed predecessor text saves the predecessors field alone; bad text and a self link are refused", `scheduler-resources.test.mjs` "the editor's resource field moves the event to another row with no drag, by keyboard and by presses", `scheduler-between.test.mjs` "the editor's calendar field moves the event to the other scheduler with no drag, by keyboard and by presses", `scheduler-editor-paths.test.mjs` "agenda: Tab reaches the first event, arrows walk the events, Enter and a click open the editor; a save persists and focus returns to the row", `timeline-view-editor.test.mjs` "a double click opens the dates and lane of an item, and typing them moves and resizes it in one transaction", "a record with no dates is dated by typing in the same editor, and leaves the list", `kanban.test.mjs` "a save that changes the column field is refused like a drop when a blocking WIP limit would be passed", `ui-kit/inputs.mjs` "color: a swatch, a typed color and the keys change it". A key path is not enough for this criterion. The moves without a way by single presses are [listed above](#moves-that-need-a-drag-or-a-keyboard) |
| 2.5.8 Target Size, Minimum (AA) | Partially Supports | Partially Supports | The small controls of the views press 24 pixels or more, in a box that is not drawn where the drawn one is smaller: `target-size.test.mjs` "grid.html: every small control is at least 24 px high where a mouse presses it", "gantt.html: every small control is at least 24 px high where a mouse presses it", "scheduler.html?view=month: every small control is at least 24 px high where a mouse presses it", "timeline-view.html: every small control is at least 24 px high where a mouse presses it", "grid.html: a tree toggle is at least 24 px wide where a mouse presses it, over the 16 px it draws" measure, from the centre outward, as far as a press still lands on the control. For a finger the handles grow: `touch.test.mjs` "Gantt: the link handles and the progress grip grow to 24px on the selected bar, under a coarse pointer only", `grid-touch.test.mjs` "grid CSS: a coarse pointer gets 16px fields and a 24px grip". A press beside the parts of a date field goes to the nearest part, so the field is the target: `ui-kit/times.mjs` "a press beside the parts goes to the nearest one". The steppers of a number field fall under the exception "Equivalent": typing in the box beside them sets the same value, and that box is at least 24 pixels high, except in the presets and sizes of M6. A bar, an event, and an item are as long as the time they hold, so their height falls under "Essential": making a short one taller would say a longer time. Each is also moved and resized from the keyboard and from a cell or an editor that is 24 pixels or more, which is the exception "Equivalent". Fault: with a mouse the small ones left in M3 stay, and those of M6 |
| 3.1.2 Language of Parts (AA) | Not Evaluated | Not Evaluated | The default texts are English and carry no `lang`. On a page in another language, pass your texts in `messages` |
| 3.2.3 Consistent Navigation (AA) | Not Applicable | Not Applicable | It speaks of navigation repeated over a set of pages, which is the app's |
| 3.2.4 Consistent Identification (AA) | Not Evaluated | Not Evaluated | Nobody compared the names of the same control across the views |
| 3.3.3 Error Suggestion (AA) | Supports | Supports | The message says what is allowed: `kanban.test.mjs` "a refused draft keeps the editor open with the reason on the field: a blocking lane limit, a native number check, and a field validate", `gantt-time-editor.test.mjs` "a refused length is described and announced by why it is refused, not as a partly entered value". Basic UI: `ui-kit/inputs.mjs` "files: every reason for a refusal is said and reported", `ui-kit/fields.mjs` "form: without a schema the checks of the browser speak in the words of the kit" |
| 3.3.4 Error Prevention, Legal, Financial, Data (AA) | Supports | Not Applicable | An edit in a view is one step that undo takes back: `gantt-drag.test.mjs` "moving a bar two days moves its successors on drop, and one undo restores every task", `scheduler.test.mjs` "pointer: move a timed event across days and resize it from the bottom edge; each undo restores it", `kanban.test.mjs` "Enter opens the card editor as a modal dialog; Save writes one undoable transaction and returns focus to the card". What a form of the basic UI sends is the app's to check |
| 3.3.8 Accessible Authentication, Minimum (AA) | Not Applicable | Not Applicable | The library has no login. Its code field takes a pasted code: `ui-kit/inputs.mjs` "code: a pasted code loses its signs and fills the boxes" |
| 4.1.3 Status Messages (AA) | Supports | Supports | Results and refusals go to a live region: `graph.test.mjs` "a beforeCommit refusal writes nothing and is announced, by keyboard and by drag", `gantt-keyboard.test.mjs` "moving a critical task announces the new project finish". Every view writes that region through the one `announce` of `@flowact/dom`, which marks a repeat so a reader that compares a message with the last one it read says the second one too: `live-region.test.mjs` "gantt.html: the same message twice reaches the live region as two texts a reader tells apart", "scheduler.html: the same message twice reaches the live region as two texts a reader tells apart", "kanban.html: the same message twice reaches the live region as two texts a reader tells apart", "timeline-view.html: the same message twice reaches the live region as two texts a reader tells apart", "graph.html: the same message twice reaches the live region as two texts a reader tells apart", "chart-plot-zoom.html: the same message twice reaches the live region as two texts a reader tells apart", and `grid-touch.test.mjs` "live region: the same announcement twice reaches the DOM twice". Basic UI: `ui-kit/feedback.mjs` "toast: danger interrupts a screen reader, the rest wait", `ui-kit/fields.mjs` "form: a field is checked when it is left, and the error is announced" |

WCAG 2.2 has no criterion 4.1.1. Editions of the other two standards that still list it count it as met by any HTML page.

## Revised Section 508

The standards take levels A and AA of WCAG 2.0, so the tables above hold the web part.

| Provision | Verdict | Remarks |
|---|---|---|
| 302.1 Without Vision | Not Evaluated | Nobody has worked with it through a screen reader. What the tests read is under 1.1.1, 1.3.1, and 4.1.2 |
| 302.2 With Limited Vision | Partially Supports | Contrast and magnification are tested, open menus and dialogs under magnification are not. See 1.4.3 and 1.4.4 |
| 302.3 Without Perception of Color | Supports | See 1.4.1. The views mark every default state by more than its color; the basic UI was not evaluated |
| 302.4 Without Hearing | Not Applicable | The library makes no sound |
| 302.5 With Limited Hearing | Not Applicable | The library makes no sound |
| 302.6 Without Speech | Not Applicable | Nothing takes speech |
| 302.7 With Limited Manipulation | Partially Supports | See 2.1.1, 2.5.7, and 2.5.8. Every move has a key path; some moves have no way by single presses |
| 302.8 With Limited Reach and Strength | Not Evaluated | See 2.5.7 and 2.5.8 for the sizes and the drags |
| 302.9 With Limited Language, Cognitive, and Learning Abilities | Not Evaluated | No study was made |
| Chapter 4 Hardware | Not Applicable | The library is software |
| 501.1 Scope, WCAG conformance | Partially Supports | See the WCAG tables, 1.3.2 to 4.1.3 |
| 502 Interoperability with Assistive Technology | Not Evaluated | The library reaches assistive technology only through the browser. See 4.1.2 for roles, names, and values |
| 503.2 User Preferences | Partially Supports | Forced colors are followed: `ui-kit-suite.mjs` "forced colors have no accessibility violation". Less motion is followed in the carousel: `ui-kit/display.mjs` "carousel: a slide show does not start for less motion". System font sizes were not tested |
| 503.3 Alternative User Interfaces | Not Applicable | The library is not assistive technology |
| 503.4 User Controls for Captions and Audio Description | Not Applicable | The library plays no video |
| 504.2 Content Creation or Editing | Partially Supports | A PDF of a view keeps its tables, the names of its figures, and its language: `packages/export/test/pdf-tags.test.ts` "a table scene becomes Table, TR and TD structure", "figure Alt equals the group accessible name", `packages/export/test/pdf.test.ts` "document info carries /Title and the catalog /Lang". It was not checked against PDF/UA-1, which 504.2.2 asks for |
| 504.3 Prompts | Does Not Support | Nothing asks an author for alternatives. See 1.1.1 for the names an export takes from the view |
| 504.4 Templates | Not Applicable | The library ships no document templates |
| 602.2 Accessibility and Compatibility Features | Supports | This report, the [support page](compatibility.md), and the keyboard tables in the README of each package. That this report stays true to its evidence is itself tested: `tools/check-conformance.test.mjs` "the conformance report names only tests that exist and gives every criterion a verdict" |
| 602.3 Electronic Support Documentation | Partially Supports | `apps/site/test/site.test.mjs` "axe finds nothing serious on the pages the site writes". Nobody has read the site with a screen reader |
| 602.4 Alternate Formats for Non-Electronic Documentation | Not Applicable | There is no printed documentation |
| 603 Support Services | Not Applicable | There is no support service. Questions go to the issues of the repository |

## EN 301 549

This section follows V3.2.1, the edition the VPAT structure uses. The newer V4.1.1 of September 2026, which takes WCAG
2.2, was not used. The web clause of V3.2.1 takes WCAG 2.1, so the criteria new in 2.2 (2.4.11, 2.5.7, 2.5.8, 3.2.6,
3.3.7, 3.3.8) are not part of it.

| Clause | Verdict | Remarks |
|---|---|---|
| 4.2.1 Usage without vision | Not Evaluated | As 302.1 |
| 4.2.2 Usage with limited vision | Partially Supports | As 302.2. See 1.4.4 |
| 4.2.3 Usage without perception of colour | Supports | As 302.3. See 1.4.1 |
| 4.2.4 Usage without hearing | Not Applicable | The library makes no sound |
| 4.2.5 Usage with limited hearing | Not Applicable | The library makes no sound |
| 4.2.6 Usage with no or limited vocal capability | Not Applicable | Nothing takes speech |
| 4.2.7 Usage with limited manipulation or strength | Partially Supports | As 302.7. See 2.1.1 and 2.5.7 |
| 4.2.8 Usage with limited reach | Not Applicable | It speaks of the device |
| 4.2.9 Minimize photosensitive seizure triggers | Not Evaluated | See 2.3.1 |
| 4.2.10 Usage with limited cognition, language or learning | Not Evaluated | No study was made |
| 4.2.11 Privacy | Not Applicable | No accessibility feature shows or sends anything private. The library sends nothing |
| 5.2 Activation of accessibility features | Not Applicable | Keyboard use, names, and announcements are always on |
| 5.3 Biometrics | Not Applicable | None are used |
| 5.4 Preservation of accessibility information during conversion | Partially Supports | PDF and SVG keep roles and names: `packages/export/test/svg.test.ts` "groups with a role become g with an ARIA role and name", `packages/export/test/pdf-tags.test.ts` "reading order follows scene order". An XLSX or CSV file holds the cells only |
| 5.5 to 5.8 Operable parts, toggles, key repeat, double-strike | Not Applicable | They speak of hardware and of the system's keyboard settings |
| 5.9 Simultaneous user actions | Not Evaluated | Some shortcuts and some selections hold a modifier key. The system's sticky keys were not tried |
| 6 Two-way voice communication | Not Applicable | None |
| 7 Video capabilities | Not Applicable | None |
| 8 Hardware | Not Applicable | The library is software |
| 9.1 to 9.4 Web | Partially Supports | See the WCAG tables, 1.1.1 to 4.1.3 |
| 9.6 WCAG conformance requirements | Does Not Support | Full conformance needs every criterion of a level, and the faults above stand. See 2.5.7 |
| 10 Non-web documents | Not Evaluated | It would apply to the files the library writes. See 5.4 for what they carry |
| 11 Software | Not Applicable | The library runs in web pages, which clause 9 covers. For preferences and content creation see 503.2 and 504 above |
| 12.1.1 Accessibility and compatibility features | Supports | See 602.2 above: `tools/check-conformance.test.mjs` "the conformance report names only tests that exist and gives every criterion a verdict" |
| 12.1.2 Accessible documentation | Partially Supports | See 602.3 above: `apps/site/test/site.test.mjs` "axe finds nothing serious on the pages the site writes" |
| 12.2 Support services | Not Applicable | There is no support service |
| 13 Relay and emergency services | Not Applicable | None |

## Measurements

Made by hand once, in Chrome 159 on macOS, on the demo pages at 1280 by 800 CSS pixels with the default theme. The basic
UI pages were the React ones. No test repeats them.

| Mark | Date | What was done | Result |
|---|---|---|---|
| M1 | 2026-12-26 | Tab was pressed from the top of the page until focus left it | It left Grid, the pivot, Gantt, the Scheduler in week, month, and agenda, Kanban, Timeline view, Graph, both chart kinds, the work calendar editor, the time editors, and all 13 basic UI pages |
| M2 | 2026-12-26 | At each of those Tab stops, up to 140 a page, the drawn style with focus was compared with the style without it | All differ, but for the search box of the command list, where only the text caret shows. Items that only the arrow keys reach, and the browser's own date fields on the time editor page, were not measured |
| M3 | 2026-12-26 | Every control of the view pages was measured where a press lands on it: from its centre outward, as far as `elementFromPoint` still answers the control, which counts the boxes that are not drawn and what lies over them. The `target-size` rule of axe-core 4.14.0, which is off by default and so not in our tests, was run first and reads the drawn box instead, so it named the tree toggles, which press 24 wide | Under 24 pixels after the fixes of this report: a bound filter input in a column narrower than about 7em (23 wide), short Gantt bars (16 high), short Scheduler events (20 to 22 high), narrow Timeline view items (13 to 34 wide, 20 high), the parts of a date field in the basic UI (17 high), and the steppers of a number field (18 high). Column, bar, and event edges, the Timeline view resize handles, and the line between the Gantt panes are 6 to 7 wide with a mouse. Nothing else on Grid with its pivot and filter panel, Gantt, Scheduler, Kanban, Graph, Chart, and the time editor page. The editor a view opens over itself was measured on that page alone, not in each view |
| M5 | 2026-12-26 | The contrast of each `--fs-item-*` color with `--fs-bg` was computed for every built-in preset, in all four brightnesses and both contrast levels | 3,840 pairs, the lowest 3.00 (`retro` light, sky) and the highest 16.83. Before the item colors were raised to the part minimum, yellow was between 1.91 and 2.20, lime between 1.60 and 1.85, and cyan between 2.58 and 2.97 in light mode in every preset but `wireframe`. `packages/theme/test/theme.test.ts` "every built-in preset passes its contrast pairs in every brightness and contrast" now holds the same pairs |
| M6 | 2026-12-26 | The `--fs-control-*` heights of every built-in preset were read, and the text box of a number field was measured in Chrome 159: 34 high in the default size and 30 in the small one, 2 less than the control | In `dense` the controls are 16, 20, and 22 high in the sizes `xs`, `sm`, and `md`. In `classic`, `print`, `retro`, `terminal`, and `wireframe` they are 20, 24, and 28, so `xs` is under 24, and so is the text box of a small number field. In all other presets both are 24 or more |
