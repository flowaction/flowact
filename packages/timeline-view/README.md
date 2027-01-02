# flowact/timeline-view

A Timeline view that stacks multiple items in one lane. It does not do dependency scheduling. The lane criterion is any field (resource, plain field, or hierarchy), and the view takes it as one `LaneField` from `flowact/timeline`.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/timeline-view`.

| nature light | graphite dark |
| --- | --- |
| ![Timeline, nature light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/timeline-nature-light.png) | ![Timeline, graphite dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/timeline-graphite-dark.png) |

| pastel light | midnight dark |
| --- | --- |
| ![Workload, pastel light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/workload-pastel-light.png) | ![Workload, midnight dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/workload-midnight-dark.png) |

More samples and presets are in the [Timeline gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#timeline).

## First example

Two bookings, one row per room. The page holds `<div id="app" style="height: 360px"></div>`. The view fills it, so it needs a height.

```ts
import { createStore } from 'flowact/data';
import { wallTime } from 'flowact/recurrence';
import { isoDate, keyField } from 'flowact/time';
import { valueLanes } from 'flowact/timeline';
import { createTimelineView } from 'flowact/timeline-view';

interface Job { id: number; title: string; room: string; start: string; end: string }

const rooms = createStore({ getId: (room) => room.id, records: [{ id: 'north', name: 'North hall' }, { id: 'south', name: 'South hall' }] });
const store = createStore<Job>({
  getId: (job) => job.id,
  records: [
    { id: 1, title: 'Trade fair', room: 'north', start: '2027-03-01', end: '2027-03-05' },
    { id: 2, title: 'Exhibition', room: 'south', start: '2027-03-03', end: '2027-03-12' },
  ],
});

createTimelineView(document.querySelector<HTMLElement>('#app')!, {
  store,
  fields: { start: keyField<Job>('start', isoDate), end: keyField<Job>('end', isoDate) },
  title: (job) => job.title,
  lanes: { records: rooms, name: (room) => room.name, field: valueLanes<Job, string>('room') },
  date: wallTime(2027, 3, 1),
});
```

## Usage

```ts
import { createTimelineView } from 'flowact/timeline-view';
import { assignmentLanes, parentLanes, valueLanes } from 'flowact/timeline';
import { assignmentField } from 'flowact/scheduling';
import { isoDate, keyField } from 'flowact/time';

const view = createTimelineView(container, {
  store,                                                  // Store<R>
  fields: { start: keyField('start', isoDate), end: keyField('end', isoDate) },
  title: (r) => r.title,
  lanes: { records: people, name: (p) => p.name, field: assignmentLanes(assignmentField('who')) },
  periods: { records: periods, name: (p) => p.name, start: keyField('start', isoDate), end: keyField('end', isoDate), member }, // Optional. member is optional too
  preset: 'month',                                        // Optional. 'day' | 'week' | 'month' | 'quarter'
  dateGrid, segmentedInput,                               // optional. Both from flowact/time-editor: the item editor's date grid and its own date sections (editor section)
  selection: ['t1', 't2'],                                // optional. Given, it is controlled: gestures are only reported, and setSelection applies them (selecting and opening section)
  onSelectionChange: ({ ids }) => save(ids),              // the records the user picked. Not called for a setSelection change
  onOpen: ({ id, record, part, start, event }) => panel(record), // a double click and Ctrl/Cmd+Enter. part is 'item' | 'undated' | 'more'
  onMenu: ({ record, x, y, event }) => (event.preventDefault(), menu(record, x, y)), // a right click, a long press, and Shift+F10
});
view.next(); view.previous(); view.today(); view.setDate(wall); view.setPreset('week');
view.setCalendars({ calendar: office });               // changes the work calendar. The argument type is TimelineCalendars
view.getSelection(); view.setSelection(ids);           // the picked records. setSelection drops ids it does not hold and does not call onSelectionChange
```

| Lane criterion | `lanes.records` | `lanes.field` |
|---|---|---|
| resource | resource store | `assignmentLanes(assignmentField(...))` |
| plain field | value list `RowSource`. Example: `{ ids: () => ['todo', 'doing'], get: String }` | `valueLanes('status')`. Pass a field that is cleared with null as a `RecordField` |
| hierarchy | `RowSource` filtered to the records that can be a parent | `parentLanes('parent', store, (r) => r.id)` |

- The lane key is the id in `lanes.records`. A record whose key is not in the list, or that has only empty values, goes in the "None" lane at the top.
- A record with a multi-valued lane field (two assignments, for example) gets one item for each listed lane. Each item stacks with the items of its lane, and its accessible name ends with the lane name. When the time changes, the items in all lanes move together.
- If `lanes.records` is a `Store`, the view subscribes to it and redraws on change. If it is a `RowSource`, the view rereads it when the item store changes.
- Item shapes. A start and an end give a range bar. A date-only end covers that whole day (`endInclusive`, default true). If the exclusive end equals the start, the item is a milestone. With only one value, the item is a marker (one day if date-only). If the end is before the start, the item is a start marker. With neither value, nothing is drawn.
- Row numbers come from stacking all dated items in the lane by their drawn, unclipped spans. Moving the range does not change the rows. Lane height is the number of rows among items that overlap the visible range (clipped at `maxStack`, default 3) plus one "+K" row.

## Presets

| preset | Range | Tick cell | Upper row | Minimum cell width | Drag snap |
|---|---|---|---|---|---|
| `day` | 00:00 that day to 00:00 the next day | Hour | None | 40px | 15 minutes |
| `week` | 7 days from the `weekStart` weekday (default 1, Monday) | Day | None | 48px | One day, time of day kept |
| `month` (default) | The 1st of the month to the 1st of the next month | Day | Week (starting on `weekStart`) | 32px | One day, time of day kept |
| `quarter` | 3 months from the 1st of the quarter's first month (quarters count from `fiscalYearStart`) | Week (starting on `weekStart`) | Month | 40px | One day, time of day kept |

- Growing unions. `TimelinePreset` may gain members in a minor release. Give a `switch` over one a `default` branch that refuses or skips what it does not know ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).
- The axis is linear in wall clock minutes. Cell width is proportional to wall clock length. A daylight saving day still has 24 cells, and the repeated 01:00 hour is one cell.
- The axis fits the pane width, but no cell gets narrower than the minimum cell width. Overflow scrolls horizontally. In the quarter preset, the first and last cells are whole weeks that extend past the range.
- The month and quarter presets have a two-row header. An upper row cell is the week that groups the tick cells (text: the first and last day of that week, for example `Mar 2 – 8`) or the month (text: the month name, for example `January`), clipped to the range. When scrolling hides the start of an upper row cell, its text sticks next to the lane name column and stays visible while the cell is (CSS `position: sticky`). The upper row is `aria-hidden`, and the header's accessible name is the range title, as with one row. The day and week presets have one row. The header height is the row count x 28px x `--fs-density`.
- Change the preset with the toolbar preset radio group (`role=radiogroup`, name `messages.presets`, item names `messages.preset`, the chosen item has `aria-checked=true`) or with `setPreset`. The items are native buttons, and the chosen one is the only Tab stop. Arrow keys choose the neighboring preset and move focus (left and right flip in RTL). Enter and Space work too. After a change, the time at the center of the viewport stays at the center. If the new axis fits the pane and there is no scroll, the view shows the range that contains that time. Until the view moves, the next change goes by the same time, so month, quarter, month shows the first month again. A change from a button calls `onPresetChange`, and a date change calls `onDateChange`.
- Inside the view (toolbar, items, undated list), `+` and `=` show the next finer preset (in the order quarter, month, week, day), and `-` shows the next coarser preset. Keeping the center time and the callbacks called are the same as for the preset buttons. After the change, the status region announces the preset name (`messages.preset`). At the last step, the preset does not change and the same name is announced. These keys are ignored during a drag and in keyboard move mode. With Ctrl, Cmd, or Alt, they pass through to browser zoom.
- Previous and next move by one preset range (one day, one week, one month, one quarter). The date is clamped at the end of the month (the next month after January 31 is February 28).
- Navigation callbacks. Only user actions (preset buttons, `+`, `=`, `-`, and the Today, previous, and next buttons) call `onPresetChange` and `onDateChange`. The `setPreset`, `setDate`, `today`, `next`, and `previous` methods redraw and load periods but do not call them. The consumer already knows the values it passed, and it reads the date that `setPreset` moved to from `date`. This is the same rule as Scheduler `navigate`. So a change to the wrapper's `preset` or `date` prop does not come back through a callback, and if only the `preset` prop changes, the `date` prop does not follow the date the view moved to.
- A toolbar drawn outside. With `toolbar: false` the toolbar draws no navigation or preset control. The range title stays in the DOM, hidden from the screen only (`fs-tl-sr`), and still names the grid, and the loading, error and Retry line is a state nothing outside can draw instead, so it still shows. While that line is empty the bar takes no height and the grid grows by it. It is read when the view is created, so a wrapper makes the view again on a change. A toolbar outside calls `today()`, `previous()`, `next()`, `setPreset` and `setDate`, and draws the title from `getRangeTitle()`, which gives the new value right after the call. The `+`, `=` and `-` keys inside the view still work, and only they call the callbacks.

## Date text and calendar systems

```ts
createTimelineView(container, { store, fields, title, lanes, locale: 'de-DE', hourCycle: 'h23', calendarSystem: 'persian' });
```

- Dates in the title, tick cell text, accessible names, and status announcements are written with `flowact/time` `dateText({ locale, hourCycle, calendarSystem })`. A missing option takes the locale default. Workload sum text uses `Intl.NumberFormat` for `locale`.
- `hourCycle` (`h11`, `h12`, `h23`, `h24`) applies to the day preset hour cells and to date text that has a time of day. In en-US, the hour cells are `12 AM`, `1 AM` with `h12`, and `00`, `01` with `h23`.
- Text and the month and quarter preset ranges use one calendar. If `calendarSystem` (an `Intl` calendar id) is given, that id is used. Otherwise the `Intl` default calendar of `locale` (or of the runtime locale if `locale` is absent) is used. Example. Giving only `locale: 'fa-IR'` yields Persian months. If the normalized id is `gregory` or `iso8601`, the boundaries are Gregorian (the timeline functions get no calendar).
- If that calendar is not Gregorian, the month and quarter preset ranges are that calendar's months and quarters. The boundaries match `flowact/data` `bucketStart` and `bucketEnd`, which `flowact/timeline` `unitStart` and `addUnits` use. Example. In `persian`, 2026-03-10 is in Esfand 1404 (from 2026-02-20 up to before 2026-03-21, 29 day cells). The day and week preset ranges and the tick cells (hour, day, week) do not depend on the calendar. The month cells of the quarter preset's upper row are that calendar's months (for example, a `persian` quarter is Dey, Bahman, Esfand).
- If that calendar is not Gregorian, previous and next in the month and quarter presets go to the start of the previous or next month or quarter in that calendar. The day of the month is not kept.
- Calendars whose months are not always 1 to 12 (`hebrew`, `chinese`, `dangi`, `ethiopic`, `ethioaa`, `coptic`, and others) have no quarter preset. It is left out of the preset button group and the `+` and `-` steps, and `preset: 'quarter'` (at creation) and `setPreset('quarter')` throw RangeError. An id that Intl does not know (for example `foo`) throws RangeError at creation.
- Stored values stay Gregorian ISO. The three options change only text and the visible range, and the values that drag and keyboard move write are the same. In the wrappers, a change to any of the three options recreates the view.
- The `calendar` option is the work calendar (`WorkCalendar`), not the calendar system.

## Header text and fiscal year

```ts
import { minuteFromCivil } from 'flowact/scheduling';

const kickoff = minuteFromCivil({ year: 2026, month: 3, day: 2 }); // a Monday, as the week cells start
createTimelineView(container, {
  store, fields, title, lanes, preset: 'quarter',
  fiscalYearStart: 2,                                              // the quarter preset shows February to April, May to July, ...
  scaleText: ({ unit, start, end }) =>
    unit === 'week' && start >= kickoff ? `Week ${(start - kickoff) / (end - start) + 1}` : undefined,
});
```

- `scaleText` writes a header cell, upper row and tick cells, in the app's words. It is called with `{ unit, start, end, text }`: the whole cell in minutes (`Minute` of `flowact/scheduling`, as `minuteFromCivil` gives them) and the text the view would show. Undefined keeps that text. A load cell is named by the same text, and the output writes it. The range title does not change. A new function takes effect with `update({ scaleText })`, and the wrappers do that for you.
- `fiscalYearStart` is the month, 1 to 12, the quarters of the quarter preset count from. Another value, and any value past 1 with a calendar that is not Gregorian, throws a RangeError at creation.

## Icons

Buttons and toggles draw `currentColor` inline SVG icons instead of text symbols (`aria-hidden`; the button carries the name). The names drawn are `chevron-left` and `chevron-right` (the previous and next buttons, named by `aria-label` and `title`). The `icons` option (`Partial<Record<IconName, string>>`, SVG path data or an SVG fragment) overrides some names. A missing name takes the preset icon set that `applyPreset` put on an ancestor root, and without one the default `line`. Size is `--fs-icon-size` and stroke width `--fs-icon-stroke`. Changing the preset redraws the attached icons. The option is read at creation, so changing it in a wrapper recreates the view.

## Rows in the first HTML

`timelineViewFirstView(options)` gives the rows as an HTML table for a page a server sends, and the framework components do it with `firstView`. See [`flowact/first-view`](https://github.com/flowaction/flowact/blob/main/packages/first-view/README.md).

## Strict CSP

Strict CSP support: works under `style-src 'self'`. No inline styles. The default CSS is not a `<style>` element but a `CSSStyleSheet` added once per root and text to `adoptedStyleSheets` of the container's root node (the document or a shadow root), and positions and sizes are written through CSSOM (`el.style`). So the rules also reach a container inside a shadow root. Destroying one instance keeps the rules another instance on the same root uses. The Svelte wrapper sets the host height through CSSOM, not a `style` attribute in its markup.

## Theme tokens

The screen CSS variables `--fs-tl-*` keep their names, and their defaults point to the shared theme tokens (`--fs-*` of `flowact/theme`). A `--fs-tl-*` set on an ancestor takes precedence over the token.

The toolbar is `fs-toolbar`, `fs-group` (previous, Today, next icon buttons), `fs-toolbar-title`, and `fs-seg` (presets) of `flowact/ui-css`, and the "+K" list is `fs-pop`, `fs-menu`, `fs-item`. A page with no theme gets the ui-css default tokens (`TOKENS_CSS`, clean) added to the document, so it looks the same. Items, bands, and the undated list follow the event rules (background mixed from the item color, the start-side bar, ring, or dot follows the ui variant, name weight 600). When today falls in the visible range, a `--fs-time-today` line `--fs-time-today-width` wide (2px without a theme) and a header dot are drawn, and `--fs-time-today-band` tints the whole day over the shading and under the boxes. The band shows with a theme whose `time.today` is `band`, and `none` draws neither line nor dot. The line is placed at each draw and does not move on a timer. The current time comes from `now: () => WallTime`, by default the clock in `zone`. The today line, the Today button, the first range without a `date`, and the start cell of an undated record picked up by keyboard use it, as the Scheduler's `now`. The output scene draws all three too.

| Variable, part | token |
|---|---|
| `--fs-tl-bg`, text, `--fs-tl-line`, `--fs-tl-accent` | `--fs-bg`, `--fs-fg`, `--fs-border`, `--fs-primary` |
| Item and undated list color, band color | `--fs-item-blue`, `--fs-item-violet` |
| Event background mix, start-side bar, ring, dot, shadow, corners | `--fs-event-mix`, `--fs-event-bar`, `--fs-event-outline`, `--fs-event-dot`, `--fs-event-shadow`, `--fs-radius-event`, milestone `--fs-radius-check` |
| Today line, dot and band, header cells | `--fs-time-today`, `--fs-time-today-width`, `--fs-time-today-band`, `--fs-surface-1`, `--fs-muted-fg` |
| `--fs-tl-load`, `--fs-tl-capacity`, `--fs-tl-over` | `--fs-border-strong`, `--fs-muted`, `--fs-time-overallocated` (pattern `--fs-status-pattern`) |
| `--fs-tl-shade`, `--fs-tl-free`, `--fs-tl-link` | `--fs-time-nonworking` (pattern `--fs-time-nonworking-pattern`), 12% of `--fs-success`, `--fs-time-dependency` |
| `--fs-tl-assigned`, "+K" background, milestone | `--fs-accent`, `--fs-muted`, `--fs-time-milestone` |
| Drop box, band drop mark, refused drop | `--fs-time-drop`, `--fs-muted`, `--fs-surface-3`, `--fs-danger` |
| "+K" list hover | `--fs-item-active-bg` |
| Font, focus, dragged "+K" and undated list | `--fs-font`, `--fs-text-scale`, `--fs-focus-width`, `--fs-ring`, `--fs-focus-offset`, `--fs-selection`. Popup corners and shadow are ui-css `fs-pop` |

Density. Item height, the gap between rows, lane padding and minimum height, and the undated list row height are `default x --fs-density` (`flowact/dom` `readDensity`). There is no height option. When `fs-themechange` is sent from the root or an ancestor, lanes read the density again and redraw. The undated list row height keeps the value read at creation (the virtual list has no row height setter). `timelineViewScene` reads the drawn item height and, on a page that sets no `--fs-tl-*`, the token values, so it gives the same colors as the screen. With `theme: 'screen'`, when `--fs-time-nonworking-pattern` is the diagonal form the theme writes, the scene draws the same diagonal lines as the screen over the lane non-working shading, and when `--fs-status-pattern` is that form, over an over-allocated cell (`print` output and the `print` preset, `flowact/export` `cssStripes`). Any other form uses the color only.

## Filter

`filter` picks the records to show. `setFilter(filter)` changes it, and `setFilter(undefined)` shows every record. It has the shape of the Kanban's `filter` and `setFilter`.

```ts
const view = createTimelineView(container, { store, fields, title, lanes, filter: (r) => r.area === 'North' });
view.setFilter((r: Visit) => r.urgent);
```

- A record that fails it has no item, no entry in the undated list, no dependency line to it, and no place in the `timelineViewScene` output. The `aria-description` that reads predecessor titles does not change.
- The load is not filtered. Load cells, free time, and `refuseOverlap` count every record in the store, so work that is not shown can refuse a drop.
- Bands are periods, not records of the store, so they stay. Lanes stay too. Pick lanes through `lanes.records`.
- When the focused item or list entry is filtered out, focus goes to the Tab stop of the grid or the list. A drag or keyboard move of a record that is filtered out ends without a write.
- In the wrappers, a new `filter` does not make the view again. An inline function is new at every render of the app, so the view filters again each time. On large data, pass the same function (`useCallback` in React).
- The scroll position stays, and the load is not counted again.

## Item color

`itemColor` returns the color of one record. The value is an item color name (`--fs-item-<color>`) or any CSS color, and without one the theme color stays. It follows the rule of the Gantt's `barColor`.

```ts
createTimelineView(container, { store, fields, title, lanes, itemColor: (r) => (r.urgent ? 'red' : undefined) });
```

- The color is the leading bar or dot, the border of a one-value item, and the milestone. The fill is that color mixed into the card surface by `--fs-event-mix`. The text color does not change.
- An entry in the undated list and the `timelineViewScene` output take the same color. Load cells, assigned spans, bands, and "+K" do not.
- Do not tell something by color alone. Say it in `title` too.

## Item content

`itemContent` lets the app draw what is inside an item box. The box, its color, its resize handles and its accessible name stay; only what is seen changes. It is the shape of the Scheduler's `eventContent` and the Gantt's `barContent`.

```ts
createTimelineView(container, {
  store, fields, title, lanes,
  itemContent: (el, ctx) => {
    const write = (c) => void (el.textContent = `${c.record.title} ${c.record.owner}`);
    write(ctx);
    return { update: write, destroy: () => el.replaceChildren() };
  },
});
```

- `el` is a `span` inside the box, not yet in the document, and `aria-hidden`. The name read out stays the view's own: the title, the dates and the lane.
- One view per box. The same box showing another record gets one `update`; a box that leaves the drawn window, or the view destroyed, gets one `destroy`.
- A box that shows no title shows no content either: one too narrow for a word (`data-narrow`) and a milestone. That way the screen, the PNG, the PDF and the print read the same text.
- Output. A scene runs no DOM, so draw the same content as `SceneItem`s in `timelineViewScene`'s `item` (output section). Without it the scene draws the title.
- Each wrapper takes it its own way: React `renderItem`, a Vue `item` slot, a Svelte `item` snippet, and Angular `<ng-template fsTimelineViewItem let-record>`. Read when the view is created.

## Lane header columns

`lanes.columns` puts text columns beside the lane name, for what the name alone does not say: a role, a skill, a rate.

```ts
createTimelineView(container, {
  store, fields, title,
  lanes: {
    records: people, name: (p) => p.name, field,
    columns: [
      { header: 'Role', width: 90, text: (p) => p.role },
      { header: 'Rate', text: (p) => `${p.rate}%` },      // width defaults to 80
    ],
  },
});
```

- The lane name stays the row's `rowheader` and each column cell is a `gridcell`, so a reader hears the lane name first. `aria-colcount` is 2 plus the number of columns.
- The column list and the widths are read when the view is created, and `text` at each draw. A width that is not a finite number above 0 is 80 px. The time axis starts past the name cell and the column widths.
- The "None" lane at the top is not asked for text and stays empty, and so does the period band row.
- Text only, so the screen, the PNG, the PDF and the print show the same text. There is no sorting, no resizing and no pinning.
- The header keeps its width and stays in place while the time axis scrolls. On a narrow screen it covers that much of the axis, so make the view with fewer columns there.

## Right to left (RTL)

- The view reads the direction from the container's computed CSS `direction` when it is created. There is no option. The direction read is fixed on the view root's `dir` (`ltr`, `rtl`), so layout and arrows stay consistent even if the host direction changes later. To change direction, recreate the view. The wrappers work the same way (the container inherits the host's direction).
- In RTL, time flows from right to left. The scale is `flowact/timeline` `timeScale({ direction: 'rtl' })`. Tick cells, item boxes, "+K", bands, non-working shading, available slots, load cells, assignment span bars, drop boxes, and dependency lines are the left-right mirror image of the LTR screen. The lane name column and the undated list are on the start side (right), and the button order in the header bar is also reversed (CSS logical properties and flex direction).
- Rows and "+K" groups do not depend on direction, and the box list and DOM order are in time order in both directions. This also holds with hidden non-working time (`hideNonWorking`). A milestone at the range start is drawn as a minimum-width box at the right edge (it does not drop off the axis origin).
- Dependency lines flip the LTR path within the range width (the same way as `linksInView`). FS leaves from the predecessor's end (left edge) and reaches the successor's start (right edge).
- Arrow keys follow the visible direction. ArrowLeft goes to the next target in time within the lane (left on screen), and in move mode it moves one snap later in time. Shift (end only) and Alt (start only) work the same, so Shift+ArrowLeft extends the end. In the band row, ArrowLeft goes to the next band in time. Home goes to the first target in time (right end), and End to the last (left end). The Workload load cell row works the same. Up, down, PageUp, and PageDown do not depend on direction.
- The resize handles use physical properties (`left`, `right`) picked by the view root's `dir`, so the start handle is at the right edge. They follow the view's direction even though an item box takes its own text direction (`dir="auto"`). Pointer drag converts screen distance with the RTL scale's `minuteAt`, so mirrored drags (move, resize at either end, lane move, band drop, undated list drop) write the same diff as LTR.
- Virtualization, scrolling for keyboard focus, and keeping the center time on preset change work as in LTR. The grid's `scroll-padding-inline-start` is the lane name column width, so a focused box is not hidden under the fixed name column in either direction.
- Overflowing name text keeps the start of its own direction and ends in the ellipsis. The text boxes of items, bands, undated list entries, and lane names are `dir="auto"`, so an English name in an RTL view shows from the left (`Task 5…`) and an Arabic or Hebrew name in an LTR view from the right. Text that fits keeps the view's start-side alignment (right in RTL). The output scene (`timelineViewScene`) does the same. Text that the scene font cuts with an ellipsis sits at the inner edge on the start side of the direction `textDirection` (`flowact/export`) gives it, and text that fits sits at the view's start side.
- The "+K" list popover opens below the "+K" button, aligned to its right edge. The "+K" button is positioned from its start-side edge, so its CSS minimum width grows toward the end side.

## Period group bands

- If `periods` is given, a band row (`messages.periods`) is drawn below the ticks and above the first lane. Each period group gets one box with its name and start and end dates (`messages.period`).
- The view reads only `name`, `start`, and `end`. Start and end are read the same way as for items. A date-only end covers that whole day (inclusive end), and an end with a time of day is an exclusive end. A period group whose start or end cannot be read, or whose end is before its start, is not drawn.
- Overlapping period groups stack in the band row like items. The row cap is the same `maxStack` as for lanes (default 3), and period groups in rows past the cap are grouped into a "+K" button (`messages.more`, with `messages.periods` in place of the lane name) by the same rule as lanes. Pressing it opens a list popover of the hidden period groups' names and dates (`messages.period`). Like band boxes, list entries are not buttons. The band row height is the number of rows among bands that overlap the visible range (clipped at the cap) plus one "+K" row.
- Items cannot be dropped on hidden period groups (pointer or keyboard). To drop on one, raise `maxStack`.
- If `periods.records` is a `Store`, the view subscribes to it and redraws on change.
- To use period groups as the lane criterion, pass the period group list as `lanes.records` and a `LaneField` for the membership field as `lanes.field`.

## Selecting and opening

- Without `selection` the view holds and draws the picked records itself. Every time the user picks on an item or on an undated list entry it reports `onSelectionChange({ ids })`. Given `selection`, it is controlled: it draws that list only and gestures are reported, not applied. They are applied when the app calls `setSelection(ids)`. The same meaning as the Gantt and grid options of the same name.
- `setSelection(ids)` does not call `onSelectionChange`, because the app already knows the value. The same set of ids again does nothing. Ids the store does not hold and repeated ids are dropped, so they are neither drawn nor reported as a change. `getSelection()` returns the ids picked now.
- A record drawn in several lanes carries the mark on every one of its boxes, and on its undated list entry too. The mark is a 2px ring inside the box (`--fs-selection-line`), so it is not colour alone and it shows beside the focus ring. In forced colours it is a `Highlight` border. The accessible name ends with `messages.selected` (default `selected`).
- A pointer press picks that one record, and Ctrl/Cmd with it adds or drops it. A touch settles on the tap, so a swipe does not change the selection. On the keyboard Space adds or drops (on an item and on a list entry). Enter starts move mode.
- Given `onOpen`, a double click and Ctrl/Cmd+Enter each report `{ id, record, part, start, event }` once. `part` is `'item'` for an item in a lane, `'undated'` for an undated list entry, and `'more'` for an entry of a "+K" list. `start` is the wall-clock minute the box starts at, and an undated record has none.
- Given `onMenu`, a right click, a long press lifted in place, and Shift+F10 or the menu key each ask the app for a menu on an item, an undated entry, or an entry of a "+K" list: `{ id, record, part, x, y, event }`, with `x` and `y` in client pixels. `event.preventDefault()` keeps the browser's menu shut. The rules are in the [shared part](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#a-menu-the-app-draws).
- Calling `event.preventDefault()` in the handler stops what the view itself does with that gesture. On a double click that is opening the editor (editor section). Ctrl/Cmd+Enter has no action of its own.
- The `SelectionChange` and `OpenInfo` types live in [`flowact/dom`](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#what-a-view-reports-about-selecting-and-opening) and every view uses the same ones. `OpenInfo.part` can gain values in a minor version, so a `switch` on it needs a `default` branch.

## Drag to edit

- Drag an item with the pointer to move it. The drag starts only after 4px or more of movement. A release before that is a click. The `click` and `dblclick` that the app hears have the item, or the entry of the undated list, for a target. After a drag, no item gets a click.
- A touch picks the item up only after a 500ms long press (`LONG_PRESS_MS`). A touch that travels more than 15px (`LONG_PRESS_TOLERANCE_PX`) before that scrolls in the browser and starts no drag. The box fades to show it was picked up, and the drag that follows moves from 15px on. Items and undated list entries behave the same. Mouse and pen start at once. No `touch-action` is set: the touch moves are taken only while the item is held (`flowact/dom/internal` `holdPan`), so a finger that did not hold it always scrolls.
- Edge auto-scroll. While a drag holds the pointer within a 32px band inside the grid, the grid scrolls that way by up to 20px a frame (`flowact/dom/internal` `edgeScroll`) and the drag follows. The band starts below the sticky header row. Drop, pointer cancel, Escape, window focus loss, lost capture, and `destroy` stop it.
- Scrolling during a drag. The drag counts in time-axis coordinates, not viewport ones, so the item lands on the date under the pointer whether the auto-scroll, a wheel, the keyboard, or code moved the scroll.
- During the drag, the original box fades, and a dashed box (showing the new dates) shows the time and lane that a drop would write. Over a band, the band is highlighted and there is no dashed box.
- Time snapping. Day cells and week cells (week, month, quarter presets) move in whole days and keep the time of day. Hour cells (day preset) snap the moved end to the nearest 15-minute boundary. A drop in the repeated 01:00 hour on the day daylight saving time ends writes the first instant. If the value before the change was the second instant, the second is kept.
- Resize. Dragging a handle at either end of a range bar (each at most 1/3 of the box width, at most 6px) changes only that end. It does not cross the opposite end and leaves one snap (15 minutes for hour cells, one day with the end's time of day kept for day cells and larger). An item already shorter than that does not shrink. Milestones, single-value markers, and ends clipped outside the visible range have no handles. Pressing the middle always moves.
- Lane move. The drop goes to the lane of the row under the pointer. Lanes passed over do not affect the result. For a record with a multi-valued lane field, only the grabbed item's lane changes, through `lanes.field.move(record, that lane, drop lane)`. The "None" lane is null. A drop on the header row, the band row (other than on a band), or outside the grid writes nothing.
- Write. The changed time fields (in the `fields` notation as is, date-only values as date-only) and the changed lane field are written in one transaction (one undo). If nothing changed, there are zero writes. If `lanes.field.move` refuses (undefined, or no `move`) or the record is already in that lane, nothing is written and `messages.notMoved` is announced in the status region. On a write, `messages.moved` (title, new dates, drop lane) is announced. If `store.transact` throws (for example a `beforeCommit` refusal from an auto scheduler attached to the same store), there are zero writes, `messages.refused` (title, drop lane or period group) is announced, and the Tab stop stays on the item from before the drop. If the throw is an `OverlapRefusal` from `flowact/scheduling` `refuseOverlap` (store-wide overlap refusal), the view announces `messages.overlap(title, lane name of that resource, first overlap)` the same as `TimelineLoad.refuseOverlap` instead of `messages.refused` (the id for a resource with no lane). In that case the drop box gets `data-refused` only when `TimelineLoad.refuseOverlap` is on. If a time field write throws `AmbiguousTimeError` from `flowact/time` (writing the second occurrence of a time that occurs twice in the original zone in wall clock notation), there are zero writes and `messages.ambiguousTime(zone)` is announced. During a drag, the drop box at that spot gets `data-refused` regardless of `refuseOverlap`. Drops on lanes, period groups, and the undated list all work the same.
- Cancel. Escape, window focus loss, and pointer cancel end the drag and write nothing.
- Redraw during a drag. Store changes (including period load responses) and pane width changes continue the drag and redraw the drop box in the new layout. On drop, only the changed time and lane fields are written to the record as it is at that moment. In the following cases, the drag ends and nothing is written. The grabbed record is deleted. The grabbed record's time or lane field value differs from when it was grabbed. Another lane takes the place of the grabbed lane or the drop lane (lane list change). The visible range changes (date or preset navigation). If the period group of the target band disappears, there is no drop target.

## Keyboard

- The grid has one Tab stop (roving tabindex). It is whichever of the items and "+K" buttons (including the band row "+K") last received focus. At first it is the first target in DOM order (the band row "+K" if present, otherwise the first item). The grid's `aria-describedby` describes the keys (`messages.keys`).
- Focus movement. Targets are found from the layout, so focus reaches lanes that virtualization has not drawn. A target that is not drawn (outside the scroll window) is scrolled into view and drawn, then focused.
- A row's item and "+K" elements are in the page in the layout's order on every draw, which is the order of time the arrow keys walk. A scroll that reuses the boxes keeps that order, so a screen reader walking the page meets them in the order the arrow keys do (WCAG 1.3.2). An item pushed to a lower row by an overlap is still in its place in time.
- When the same message is announced twice in a row, the second text carries one zero-width space at its end, so a screen reader reads it again (`announce` of `flowact/dom/internal`).

| Key | Focus target |
|---|---|
| Left, right | The previous or next item and "+K" in the lane (time order, by start-side edge). For RTL, see the RTL section above |
| Up, down | The target nearest in x in the next lane that has targets. Up from the top lane goes to the band row "+K" (if present) |
| Home, End | The first or last target in time in the lane (or band row) |
| PageUp, PageDown | Among the lanes whose top edge lies within one grid height (excluding the header row) from the current lane's top edge, the farthest lane with targets. If there is none, the first lane with targets beyond that. In that lane, the target nearest in x |

- The band row "+K" opens its list with Enter or Space, like a lane "+K". Escape closes the list and focus returns to that "+K". Focus stays on that "+K" even when a period group store change redraws the band row.
- F2 on an item opens the editor of its start, end and lane (editor section); the same on an undated list entry. Enter starts move mode (`messages.moving`). Space selects it (selecting and opening section). Left and right move one snap (15 minutes in the day preset, one day with the time of day kept otherwise). With Shift only the end moves, and with Alt only the start moves (both for range bars only, leaving at least one snap). Up and down go to the adjacent lane. Up from the top lane goes to the band row (when `member` is given and bands exist), starting at the band nearest the item, and left and right pick a band. Down from the band row goes to the top lane. Each step announces the title, dates, and lane or period group name in the status region.
- Steps that do nothing are also announced. A step that would leave the visible range entirely announces `messages.edge`. A Shift step that cannot change the end (not a range bar, or only one snap left) announces `messages.endUnchanged`. An Alt step that cannot change the start (same conditions) announces `messages.startUnchanged`.
- Enter or Space on "+K" opens the hidden item list (popover), and focus moves into the list. List entries are buttons, and their names are the same as the items' (title, dates, lane). Enter or Space (or a click) on an entry picks up that item in move mode. The list closes, and focus and the move stay on that "+K". A "+K" that holds a move shows a dashed border and a light background like the list buttons, so a mouse user who picked up with a click and has no focus ring can also see that a move is in progress. Keys are the same as in item move mode. Escape and focus loss cancel, and focus stays on the "+K". On drop, focus goes to that item as drawn.
- Enter or Space drops. The write is the same as a pointer drop (for a lane, time and lane in one transaction; for a band, membership only). After the drop, focus goes to the item in the new lane. If nothing changed, the announcement is `messages.moveCancelled`.
- Escape and focus loss cancel the move and announce `messages.moveCancelled`. NVDA takes the first Escape to go back to its browse mode, so under NVDA a move is cancelled with a second Escape.
- NVDA hands the keys to a focused item or "+K" without a switch of its mode: the area that holds the undated list and the grid is a `toolbar`, said as `messages.timeline`.
- A redraw continues the move (no announcement) or cancels it (`messages.moveCancelled`) by the same rules as pointer drag. If the grabbed item goes into "+K" and is not drawn, focus leaves with it, so the move is cancelled. If the period group of the target band disappears, the move returns to the top lane (None). For a record picked up from the undated list, the highlight and focus follow that record's row even when the list rows change.
- If the Tab stop item leaves the DOM (deleted, range moved, went into "+K", scrolled out of the window), the grid itself becomes the Tab stop, and if focus was inside the grid it moves to the grid. On the grid, the keys in the table above and Enter and Space go to the first drawn target.
- In move mode, the grabbed item and its lane are drawn even when scrolled out of the window. If the item was picked from a "+K" list, that "+K" is drawn. The drop box is scrolled into view.

## Editor

A small dialog that changes the start, the end and the lane without a drag. A double click (two taps on a finger) or F2 opens it, on an item and on an undated list entry alike, so a record with no dates is dated without a drag (WCAG 2.5.7).

- Opening. A double click on an item or a list entry, or F2 while it has focus. `onOpen` is called first, and a handler that calls `preventDefault()` keeps the dialog shut (selecting and opening section). Enter still picks the item up for a keyboard move. A record `readOnly` locks does not open; `messages.readOnly` is announced.
- Inside. The heading (`messages.editItem`), the time inputs (the range editor of `flowact/time-editor`; one input for a record with one value alone or no end field), the lane select (only with `lanes.field.move`), Cancel and Save. A date-only value takes date inputs, and the end shows the last day it covers. The inputs' text follows `locale`, `hourCycle`, `calendarSystem` and `weekStart`, and `timeEditorMessages` replaces it.
- Date grid and sections. `dateGrid` (imported from `flowact/time-editor`) adds a date grid button to the editor's date inputs, and Alt+ArrowDown opens it. `segmentedInput` shows the inputs as sections: the same text and keys in every browser, in the order, digits and clock of `locale`, `hourCycle` and `calendarSystem`. Without it the browser's own inputs show and the section code is not in the bundle. A calendar `Intl` writes with words or restarted years (`chinese`, `dangi`, `hebrew`, `japanese`) keeps the browser's input.
- It is a modal `<dialog>` (APG dialog). Focus starts in the first input and stays in the dialog, and goes back to the box it opened from. Escape and Cancel write nothing.
- Saving. Save, or Enter in an input. It writes through the same path as a drop: the changed time fields and lane field in one transaction (one undo), through `canDrop`, `TimelineLoad.refuseOverlap`, the store's refusals and `AmbiguousTimeError`. A refusal keeps the dialog open, shows why in its `role="alert"`, and writes nothing. A write closes the dialog and announces `messages.moved`. With nothing changed it closes and writes nothing.
- An empty input stops the save (native `required`). A half-entered value, or an end before the start, shows the browser's message in the alert and focuses that input.

## Dropping on bands

- If `periods.member` (a `LaneField` that reads and moves the id of the period group the record belongs to) is given, items can be dropped on bands. Without it, bands are not drop targets.
- A drop on a band writes only the result of `member.move(record, from, band id)`, in one transaction (one undo). Time fields, lane fields, and period group records are not written. Turning this into a service write call is the job of the data provider adapter.
- `from` is the one period group, among those the record belongs to, that has a band (one whose start and end can be read, regardless of the visible range). If there is none, it is null (add). If there are two or more, nothing is written and `messages.notMoved` is announced in the status region. The same happens when `member.move` refuses (undefined, or no `move`). On a write, `messages.moved` (title, dates, period group name) is announced.
- If the record already belongs to that period group, there are zero writes.
- If the lane criterion is the same membership field, the dropped item is redrawn in that period group's lane.

## Dependency lines

```ts
createTimelineView(container, {
  store, title, lanes,
  fields: { start, end, predecessors: 'preds' },          // Same value as Gantt fields.predecessors. A key, a RecordField, or (r) => Predecessor[]
});
```

- The view reads the same `predecessors` value as Gantt (`source` and `type` of `flowact/scheduling` `Predecessor`) and draws only the lines. It does not compute a schedule, so drag and keyboard move write only the moved record. The successor item's dates do not change, and the line follows the moved box.
- A line joins the ends that `type` points to (FS from predecessor end to successor start, SS start to start, FF, SF) with the same right-angle path as Gantt (`flowact/timeline` `routeLink`) and ends in an arrow. Without `type`, it is FS. `lag` is not read.
- One line per link. For a record with copies in several lanes, the first drawn box in lane order is used.
- Links that are not drawn. The `source` is not in the store. One end has no drawn box (undated, outside the visible range, "+K").
- Lines are decoration (`aria-hidden`) and do not take pointer input. An item whose predecessors are in the store has the predecessor titles in `aria-description` (`messages.predecessors`, default `After Task 3, Task 4`). Predecessors without a line are included too.
- The color is `--fs-tl-link` (default `#57606a`). Only lines that overlap the scroll window are drawn (see the virtualization section).

## Undated records

- A record whose start and end both cannot be read is not drawn in a lane. It goes in a list on the start side (`messages.undated`, `role=list`) in store order. A value that is not empty but cannot be read (for example `"garbage"`) counts as undated, and a drop overwrites it. With only one value, the record is a marker, not a list entry. The list does not depend on the visible range. The list is a virtual list with a fixed row height (`flowact/dom` `createVirtualList`).
- If there are no undated records, the list area is not drawn. When one appears or all of them go away, the grid width changes and the axis is refit. With `undated: false`, there is no list.
- Drag a list entry and drop it on a lane time cell. The start is the start of the snap cell under the pointer (00:00 that day for day cells and larger, a 15-minute cell in the day preset). The end is start + `defaultDuration` (wall clock minutes, default 1440). Without `fields.end`, only the start is written. Each field is written in its own notation (an empty field is date-only if `TimeField.dateOnly`). During the drag, a dashed box appears in the drop lane.
- Lane. If the record already reads the drop lane, the lane field is not written. If it reads one drawn lane, it moves from that lane (`lanes.field.move(record, that lane, drop lane)`, which clears that lane for "None"). Otherwise (no lane, or two or more), the view uses `move(record, null, drop lane)`. A record with no lane dropped on "None" gets only its time fields written.
- Only the time fields that were empty and the lane field are written, in one transaction (one undo). Other fields are not written. Announcements are the same as for an item drop (`messages.moved`, `messages.notMoved`).
- A list entry dropped on a band, the header row, a lane name cell, or the list writes nothing. A band gives no dates, so it is not a drop target.
- Taking the dates off an item. Drag an item onto the list and it loses its dates and its lanes. The editor's "Remove dates" button does the same without a drag, and is the only way while the list is not drawn. Both ask `canDrop` (with `to: { lane: null }`) and `readOnly`, and write in one transaction (one undo). When a time field will not take an empty value, nothing is written and `messages.cannotClear` says so.
- Dates without a drag. A double click on a list entry (two taps on a finger) or F2 opens the editor (editor section). Its inputs hold the times and the lane a drop would give it, and Save writes what a drop would write.
- Keyboard. The list has one Tab stop (before the grid). If the Tab stop entry is not drawn because of scrolling or a list size change, the list itself is the Tab stop, and up, down, Home, End, PageUp, PageDown, Enter, and Space on the list scroll the Tab stop entry into view and focus it. Space on an entry picks that record. Up and down move between entries, Home and End go to the first and last entries, and PageUp and PageDown move by the number of rows in the list height (stopping at the ends). Entries that are not drawn are also scrolled into view and focused. Picking up with Enter starts in today's cell if today is in the visible range, otherwise in the first cell of the range, in the one lane the record reads ("None" if it reads none or two or more). After that, keys are the same as in item move mode, except that they do not go to the band row. Writing with Enter moves focus to the new item. Escape writes nothing.
- With a function, `defaultDuration` gives each record its own length. The drop box, pointer, touch, and keyboard use the same length. A result that is not a finite number above 0 is 1440.
- `defaultDuration` is in wall clock minutes. Its unit differs from Gantt `defaultDuration` (working minutes, default 480). The view does not compute a schedule, so it does not look at the work calendar. Only when `hideNonWorking` is on does it align the drop time to working time (see the hidden non-working time section).
- Period load (section below) does not remove undated records from the store. The list shows records that the consumer put in the store in advance or that came in by paths other than period load (`connection.rows`, server push).

## Period load

```ts
const connection = connect(store, provider, { getId: (r) => r.id });   // the provider has loadPeriod
createTimelineView(container, { store, fields, title, lanes, zone: 'Asia/Seoul', connection });
```

- If `connection.period` exists (the provider has `loadPeriod`), the view is in period mode. A full load connection or no connection gives local mode, which looks only at the store.
- On the first draw and when the range or preset changes (Today, previous, next, preset buttons, `setDate`, `setPreset`), the view requests the visible range with `period(range, zone, overlaps)`. When that range arrives, it then requests one preset range before and one after (the ranges the previous and next buttons would show). The data layer does not request received spans or spans in progress again, so widening and then narrowing the preset makes zero requests. Horizontal and vertical scroll do not change the visible range, so they make no requests.
- `overlaps` is the same read that draws items. It is true if the item span read from `fields` in the view `zone` overlaps the range. A single-value record uses its marker span (that whole day if date-only, length 0 if it has a time of day, and a length 0 span counts only when inside `[from, to)`). A record whose start and end both cannot be read is false, so it is not removed even if it is absent from the period response. Among records absent from the response, the data layer removes from the store only those that overlap the requested span.
- When received records enter the store, the view redraws. Row numbers and lane heights can change at that point, and scrolling alone does not change them. A response that arrives during a drag or a keyboard move cancels that action like any other store change.
- The zone is fixed at creation, so a zone change recreates the view. With the same connection, the data layer aborts the requests for the previous zone and clears the received spans.
- While the visible range loads, the grid has `aria-busy="true"` and the toolbar shows `messages.loading`. On failure, the toolbar shows `messages.loadError(error)` and a `messages.retry` button, and the status region reads out the error. Retry requests the same range again. Moving to another range clears the error, and a failed span is requested again when it becomes visible again. Failures of the before and after ranges are not shown. If a focused Retry disappears, focus goes to the grid's Tab stop (or to the grid if there is none).
- Requests from a previous navigation are not aborted. A late response goes into the store but does not change the busy and error display of the current range.

## Workload mode

Giving `load` turns on Workload mode. Each resource lane except "None" gets one load cell row below its item rows.

```ts
const team = assignmentField<Task>('team');
createTimelineView(container, {
  store, fields, title, calendar: office,
  lanes: { records: people, name: (p) => p.name, field: assignmentLanes(team), calendar: (p) => p.calendar, capacity: (p) => p.capacity },
  load: { assignments: team, calendar: (r) => auto.calendarOf(r) },
});
```

- Build `lanes.field` and `load.assignments` from the same assignment field. Lane layout reads `lanes.field`, and load reads `load.assignments`. If different fields are passed, lanes and load diverge.
- A cell is one bottom tick cell. Its value collects `loadItems(item time, assignment, load.calendar(record))` for each dated record assigned to the lane resource, then computes `resourceLoad(items, cell, lane calendar, lanes.capacity(lane))`. The lane calendar is `lanes.calendar ?? calendar ?? 24 hours`, and the task calendar is `load.calendar ?? calendar ?? 24 hours`. `capacity` defaults to 1. If the assignment has `phases`, each phase counts at its own units.
- Fill height is `min(1, load / available)`. If `overAllocated(load, available)`, the cell gets `data-over`; the float error of a sum of fractional units is not overallocation. The colors are `--fs-tl-load`, `--fs-tl-capacity`, and `--fs-tl-over`. A cell where `load` and `available` are both 0 is not drawn.
- A cell has `role=img`, and its name is `messages.load(lane, date, load, available, over)` (default `Hana Seo, Mar 10, 16h of 8h, over-allocated`).
- For an assignment whose span differs from the item time (`delay`, `duration`, fixed `start` and `end`), an assignment span strip (`aria-hidden`, color `--fs-tl-assigned`) is drawn inside the item box in that lane, and `messages.assigned(span)` (default `assigned Mar 10, 2026, 12:00 PM – Mar 12, 2026, 12:00 AM`) is appended to the item name. The span is `assignmentSpan(item time, assignment, task calendar)`. The box stays the task span (because drag writes the task time fields).
- Reassignment is dropping the item on another lane (drag to edit and keyboard move mode as is). The stored diff contains only the assignment field. After the write, in addition to `messages.moved`, the view announces `messages.overCount(lane, count)` (default `Person 0 has 0 over-allocated cells`) for each lane whose count of over-allocated cells across the whole visible range changed.
- Keyboard. The roving target rows are in the order band row, lane 0 items, lane 1 items, lane 1 cell row, and so on. In a cell row, left and right go to the previous and next cell, Home and End to the first and last cell of the visible range, up and down to the target nearest in x in the previous or next row that has targets, and PageUp and PageDown follow the same height rule as item rows. Enter and Space do nothing. Cells that are not drawn are also scrolled into view and focused. Up and down in move mode go only between lanes (they skip cell rows).
- Load items are built once per data version, and range moves and zoom reuse them as is (the version goes up when the store, `lanes.records`, or `periods.records` changes).

### Available time slots and overlap refusal

Both are off by default.

```ts
load: { assignments: team, slots: true, refuseOverlap: true, need: 1 },
```

- The test is per instant. The reserved units at time t are the sum of the units of entries that cover t and for which t is working time on their own task calendar. This differs from a cell's period total. Two tasks from 9 to 11 on the same day overlap even if the day cell is not over-allocated.
- `slots`. For each resource lane, the maximal spans where the lane calendar is working and `capacity - reserved units >= need` (`need` default 1) are painted as light boxes below the items (`fs-tl-free`, `aria-hidden`, color `--fs-tl-free`). They are computed in the same tile window as non-working shading. They are decoration, and the information is in the cell names.
- `refuseOverlap`. For each assignment of the record that a lane drop (pointer, keyboard move mode, undated list) would write, if adding the new entry to the entries of the other records in that resource lane gives any instant in lane calendar working time where the reserved units exceed `capacity`, nothing is written. There are zero writes, and `messages.overlap(title, lane, span)` is announced (default `Not moved: Task b would overlap on Person 0, Mar 10, 2026, 8:00 AM – 12:00 PM`, the span is the first overlap). The record's own original entry is left out (a horizontal move within the same lane). All lanes the record is assigned to are checked, not only the drop target lane (moving the time moves the load of every assignment together). During the drag, the drop box gets `data-refused`.
- When off, overlapping drops are written too and show only as over-allocated cells. Refusal applies only to drops in this view. It does not block other views, API transactions, or data that already overlapped. However, a drop that moves an already overlapping record a little to a spot where overlap remains is also refused.
- `freeRuns` and `overlapOf` are pure functions in `flowact/scheduling` (the load calculation section of its README). The Scheduler resource view (`SchedulerResources.slots`, `refuseOverlap`) uses the same functions.

### Summing any field

Giving `load.sum` makes cells show the sum of that value instead of working minute load. Without it, cells show the working minute load above as is.

```ts
load: { assignments: team, sum: (r) => r.points ?? null },
```

- Grouping uses `flowact/data` `deriveBuckets`. The buckets are consumer spans made by converting the bottom tick cells of the lane cell row to wall clock ms, and the aggregation is a single `{ fn: 'sum' }`. It is called separately for each resource lane.
- A record is grouped at one time, the item start (the wall clock start where the item box is drawn). It is not split across the cells it spans up to its end. If it starts in time hidden by `hideNonWorking`, it counts at the end of that hidden span, that is, in the next cell where the item starts being drawn (a Saturday start goes in the Monday cell, a midnight start in the first working hour cell). If the start is before the visible range, it falls in no cell. Assignment `delay` and `units` are not used in the sum.
- A record counts once with its full value for each resource lane it is assigned to. Even with two assignments to the same resource, it counts once in that lane. Undated records and the "None" lane are not counted.
- A value that is null or not a finite number is skipped. Only cells where a record starts are drawn, and a cell whose values are all null shows 0.
- Cell text is the sum written with `Intl.NumberFormat` for `locale`. Fill height is 0, there is no `data-over`, and there is no over-allocation count announcement after reassignment. The name is `messages.sum(lane, date, sum text)` (default `Hana Seo, 10, total 6.5`). The cell element's `data-sum` is the sum.
- `capacity`, `slots`, and `refuseOverlap` still judge by working minute load. Keyboard follows the cell row rules above as is.
- The sum list is built once per data version like load items, and cells call `deriveBuckets` with the cells of the visible window when drawn.

## Non-working shading

```ts
createTimelineView(container, {
  store, fields, title, zone: 'UTC',
  calendar: workCalendar,                                 // WorkCalendar(flowact/scheduling). No shading if absent
  lanes: { records: people, name: (p) => p.name, field, calendar: (p) => calendarOf(p) }, // Optional. Per-lane calendar
});
```

- Tick cells with no working minutes are shaded. Adjacent cells form one box. The cells are tick cells (hours in the day preset, days in week and month, weeks in quarter), so the day preset shades the hours before work, at lunch, and after work on working days, and the quarter preset does not shade weeks that have working minutes.
- It uses `nonWorkingRuns` from `flowact/timeline` with the same cell rules as Gantt. With the same calendar and the same cell unit, the same time spans are shaded as in Gantt.
- Each lane uses the calendar from `lanes.calendar(lane)`, or the view's `calendar` if that is undefined. The "None" lane uses the view's `calendar`. If neither exists, that lane is not shaded. Lanes with the same calendar are computed once.
- Display only. Drag and keyboard move snapping does not look at the calendar (no schedule computation). The only exception is when `hideNonWorking` is on (section below).
- Shading is a translucent box below items and above grid lines (`--fs-tl-shade`, default `rgba(87,96,106,.12)`). It does not take pointer input and is `aria-hidden`.
- After creation it is changed with `setCalendars({ calendar })` (`TimelineCalendars`; there is no map, a lane's calendar comes from `lanes.calendar` and a task's from `load.calendar`, which the same draw reads again). The shading, the `hideNonWorking` axis, the Workload cells and free time, the overlap refusal and the output scene all read the new calendar, and the scroll and the focus stay. A `WorkCalendar` is a class instance, so an app that builds one from the same spec on every render passes a new object; when the working time it holds is the same and the lane and task calendars are unchanged that is not a change and nothing is drawn again. On a change a drag or keyboard move in progress is cancelled (`messages.moveCancelled`) and an open "+K" list closes. No transaction is written to the store, so undo belongs to the records beside it.

## Hiding non-working time

```ts
createTimelineView(container, { store, fields, title, lanes, calendar: workCalendar, hideNonWorking: true });
```

- Tick cells with 0 working minutes on the view's `calendar` are drawn at width 0. It uses the same `flowact/timeline` `timeScale({ hideNonWorking })` as Gantt's `hideNonWorking`, so with the same calendar the same spans are hidden as in Gantt. Without `calendar`, it has no effect. Per-lane calendars are used only for shading.
- The cells that are left fill the pane width. Hidden time does not count in the cell width.
- All time-to-px conversion goes through that scale's `xOf` and `minuteAt`. Item boxes, the drop box during a drag, the drop time of a record dragged from the list, and dependency line endpoints use the same conversion. Parts that span hidden time have width 0, and an item entirely inside hidden time is a minimum-width box at the x after that span.
- Drag passes the same calendar to `DragConfig.calendar`. A start goes to the next working time, an end to the previous working end, and a move keeps the length in working minutes. This aligns to working time instead of the "time of day kept" rule of the day cell presets. A resize that would make the length 0 does not change that end.
- A record dropped from the list (pointer and keyboard both) is aligned the same way as a drag. The start is the next working time from the snap cell start, and the end is the previous working end from that start + `defaultDuration` (wall clock minutes). So neither the start nor the end falls inside a hidden span. Example. A one-day item dropped at Friday 10:30 ends at Friday 17:00, not Saturday 10:30. With `defaultDuration` 0 (milestone) and for records without an end field, only the start is aligned.
- One keyboard step is one snap. If the start is inside a hidden span or the end is in the interior of a hidden span, it goes one more snap at a time. Leaving the visible range announces and stops.
- With hiding on, row stacking is computed in drawn px and redone when the range changes. The row of an item that crosses a range boundary can differ by range.

## Description box

`tooltip` draws the description box of the item the pointer rests on, or of the one the keyboard holds. Without it there is no box, and the item's `title` attribute and accessible name are the ones they were. The shape is the Scheduler's `eventContent`'s, `(box, ctx) => { update, destroy }`, and `ctx` is a `TimelineViewTooltipContext` (the record, the `item`, and the `anchor`).

- `box` is the Timeline view's own `popover="manual"` element. The top layer draws it over a scrolling container and over a modal `<dialog>`, and it does not close the "+K" list the view uses.
- It goes after the item in the reading direction, before it where it would not fit, and then inside the viewport. Right to left turns that around.
- A pointer that rests 0.3 s opens it, and it closes 0.15 s after the pointer has left both the item and the box. In between the pointer can cross to the box (WCAG 1.4.13).
- The keyboard opens it as soon as the focus arrives `:focus-visible`. While it is open the item's `aria-describedby` names the box, and the box is a `role="tooltip"`.
- Escape closes the box, moves no focus, and stops there. The next Escape is the view's.
- A press, a drag, a keyboard move, the item scrolling out of view, a reuse for another record, a delete, and destroying the view all close it. A changed record calls `update` with the box still open.
- Touch opens none. A 0.5 s press is already the gesture that picks an item up.
- To open its own kit's box instead (Radix, Floating UI and others), an app leaves `box` empty. An empty box is hidden, `ctx.anchor` is what to attach to, the factory call is the open, and `destroy` is the close.
- The wrappers take it as they take other content. A React `renderTooltip` prop, a Vue `tooltip` slot, a Svelte `tooltip` snippet, an Angular `<ng-template fsTimelineViewTooltip>`.

## Virtualization

- The view draws the lanes that intersect the scroll window and 400px above and below it, and within those lanes the items, "+K", tick cells, and non-working shading that intersect the window and 400px to its left and right (widened in 200px steps). The heights of all lanes are computed in advance when the range changes, so the scroll height does not depend on the number of drawn lanes. `aria-rowcount` and `aria-rowindex` count undrawn lanes too. The scroll window is relative to the grid, so it is the same even with other page content above the view.
- DOM nodes are kept by key. Lane rows use the lane key, and items use `record id/lane key` (the item's `data-nav`). Scroll and store changes create only what came in and remove only what left. Remaining nodes stay as they are, and only those whose values changed are redrawn. `data-key` is the record id, so the copies in two lanes have the same value.
- The item list is computed only when the data version changes, and row numbers only then and when px per minute changes. Scrolling and range moves at the same px per minute do not restack.
- An item's accessible name is `aria-label` (title, dates, lane name). The visible text is the title.

## Output (`timelineViewScene`)

`timelineViewScene(view, { fonts })` returns the view's current range as one `flowact/export` scene. `paginate`, `toSvg`, and `toPdf` accept it. The options are `SceneOptions` (`fonts`, `theme`, `title`) plus one more, `item`, and the `theme` names are the screen CSS variables `--fs-tl-*`.

- The range is the instance `range` and the zoom of the last draw. It covers all lanes and the full range, without virtualization. For another range, call it again after `setDate` or `setPreset`.
- Included. The tick header (two rows with the upper row for month and quarter; upper row text sits where it does on a screen scrolled to the range start) and lane name header (`repeat.top`, `repeat.start`), period group bands and their "+K", lane and row lines, items (bars, dashed points, diamond milestones) and assignment spans, "+K" (text only), non-working shading, `slots` free time, Workload mode load cells (load filled from the bottom over capacity, red on overflow, sum text with `sum`), and dependency lines (clipped to the lane area).
- Excluded. The toolbar, undated list, drag shadow, resize handles, popups, and focus ring.
- Box positions match the screen. Items, bands, "+K", and load cells are `figure` groups whose `name` is the screen accessible name (`aria-label`, text for bands). The whole is a `table` like the screen grid (named by the toolbar title), with a `row` for each row, `header` for name cells, and `cell` for time cells. The scene `title` defaults to the view's accessible name (`label`, or `messages.timeline` if absent).
- Text uses the same messages and date text as the screen (`locale`, `hourCycle`, `calendarSystem`). Overflowing text gets an ellipsis, and tick text is clipped to its cell. An item narrower than 40px has no name text, as on the screen (where its box also has no padding, so a 12px box does not grow to its 13px of padding).
- An RTL view gives a flipped scene like the screen (`direction: 'rtl'`, name cells on the right). `toPdf` draws RTL scenes in bidirectional order.
- `item`. Draws in the scene what `itemContent` draws on screen. It gets `{ record, item, box }` and returns `SceneItem[]`; `box` is the item's box with the time axis offset already in it (`x`, `y`, `width`, `height`). Without it the scene draws the title. A box that shows no title (narrower than 40px, and a milestone) is not asked.
- Lane header columns (`lanes.columns`) are drawn after the name cell, at the screen's widths and with the screen's text. In each row the name is a `header` and each column a `cell`. `repeat.start` is the name cell plus the column widths.
- `visible: true` is not accepted (`RangeError`).
- A bundle that uses only `createTimelineView` does not pull in the scene function, and a bundle that uses only the scene function does not pull in the view CSS.

## Accepting server-computed data

The view does not compute a schedule, so it only reads the dates the server sent. Drawing, date and preset navigation, period load, pane resize, scroll, a drag that returns to its spot, and a keyboard move that changes nothing do not write to the store. A record whose end is before its start is drawn as a start marker and is not corrected.

## Locking edits

`readOnly` locks the whole view when `true`, or one record at a time when a function. A locked item draws no resize handle and takes no move or resize, by pointer, touch or keyboard, and the live region reads why. A press still selects it, opening and reading out are unchanged, and it is not announced as `disabled` to a screen reader. Scheduling it from the undated list is held at the same place.

`canDrop({ record, to })` asks whether the record may go there. It is asked while a drag runs and at each keyboard step, and only when the place changes. A refused place turns the drop box dashed and writes its reason in place of a time it will not write, and a drop there writes nothing. `to.start` and `to.end` are wall-clock minutes, `to.lane` the lane's key. A drop on a period band is not asked about: `DropPlace` has no member for a period. `readOnly` still holds on the band row.

`dropIn` takes an element of the app dragged in from outside, as the [shared part](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#dragging-in-from-outside) describes. It lands on the lane and the snap cell under the pointer, for its `duration` or `defaultDuration`, a day when that is a function. `TimelineLoad.refuseOverlap` is asked too. `view.dropIn(item)` opens the editor on it instead, on today when the range shows it, else at the range start.

## Current scope

- The wrappers are `TimelineView` in `flowact/react`, `flowact/vue`, `flowact/angular`, and `flowact/svelte`.

## Source notice

The icon paths in `src/icons.ts` come from Lucide `lucide-static` 1.94.0 (ISC), a copy that `tools/icons.mjs` makes from the `line` set of `flowact/theme`. Icons derived from Feather (chevrons, `x`, `plus`, `calendar`, `clock`, and others) are MIT. The tarball `LICENSE` text follows.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
