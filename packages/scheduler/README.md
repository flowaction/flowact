# flowact/scheduler

Scheduler (calendar) component. The pure core reads events from user records, expands recurring events, and computes the layout that the day, week, week agenda, month, agenda and units views, the resource timeline and the day timeline draw. The grid view draws with the Grid from `flowact/grid` and enters the bundle only when `schedulerGridView` is passed as the `gridView` option. On top of the core sits a framework-free DOM view (`createScheduler`). It uses `flowact/recurrence` for recurrence rules, the `flowact/data` store for record storage, `dragStep` from `flowact/timeline` for drag state transitions, the `flowact/dom` virtual list for agenda and resource timeline virtualization, a fixed-width column window inside the view for units view column virtualization, and `flowact/timeline` (`timeScale`, `packLanes`, `nonWorkingRuns`, `assignmentLanes`) with the `flowact/scheduling` assignment model for the resource timeline time axis, lanes, non-working shading and assignment writes. The pure functions (`eventOccurrences`, `timeGrid`, `monthGrid`, `agenda`, `resourceRows`, `editOccurrence`, `viewRange`, `stepDate`) do not read the DOM, so they also run in Node.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/scheduler`.

| soft light | nocturne dark |
| --- | --- |
| ![Scheduler week, soft light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/scheduler-week-soft-light.png) | ![Scheduler week, nocturne dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/scheduler-week-nocturne-dark.png) |

| sunset light | ocean dark |
| --- | --- |
| ![Scheduler month, sunset light](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/scheduler-month-sunset-light.png) | ![Scheduler month, ocean dark](https://raw.githubusercontent.com/flowaction/flowact/main/docs/screenshots/components/scheduler-month-ocean-dark.png) |

More samples and presets are in the [Scheduler gallery](https://github.com/flowaction/flowact/blob/main/docs/gallery.md#scheduler).

## First example

One event in a week. The page holds `<div id="app" style="height: 360px"></div>`. The view fills it, so it needs a height.

```ts
import { createStore } from 'flowact/data';
import { wallTime } from 'flowact/recurrence';
import { createScheduler } from 'flowact/scheduler';
import { isoLocalDateTime, keyField } from 'flowact/time';

interface Meeting { id: string; title: string; start: string; end: string }

const store = createStore<Meeting>({
  getId: (meeting) => meeting.id,
  records: [{ id: '1', title: 'Design review', start: '2027-03-02T10:00', end: '2027-03-02T11:30' }],
});
const fields = { start: keyField<Meeting>('start', isoLocalDateTime), end: keyField<Meeting>('end', isoLocalDateTime) };

createScheduler(document.querySelector<HTMLElement>('#app')!, {
  store,
  fields,
  title: (meeting) => meeting.title,
  date: wallTime(2027, 3, 2),
  // How an edit of the title is written, and the ids of new records. Dates are written through the fields.
  writer: { write: (meeting, { title = meeting.title }) => ({ ...meeting, title }), newId: () => crypto.randomUUID() },
});
```

## API

```ts
const source = { records: store, fields: { start: (r) => r.start, end: (r) => r.end, allDay: (r) => r.allDay, rrule: (r) => r.rrule, exdate: (r) => r.exdate, recurrenceId: (r) => r.rid } };

const occs = eventOccurrences(source, { from, to }); // expand recurrence, exclude EXDATE, apply exception records
timeGrid(occs, { start: startOfWeek(from), days: 7, minDuration: 15 * MINUTE, hours: { from: 7, to: 20 } }); // day and week view. hours is optional, the hours shown
monthGrid(occs, { year: 2026, month: 3, weekStart: 0, maxLanes: 3 }); // month view
monthGrid(occs, { date, calendarSystem: 'persian', weekStart: 6 }); // month view of the persian month that contains date
agenda(occs, { from, to }); // agenda view
resourceRows(occs, { rows, rowsOf: (o) => [0], x: (t) => px, width, minWidth: 12, maxLanes: 3 }); // resource timeline: lanes and "+K" per row
viewRange('week', date, { weekStart: 1, agendaDays: 12 }); // range the view shows (WallRange)
stepDate('month', date, 1);                                    // date moved back (-1) or forward (1). Returns date unchanged outside years 1 to 9999 or the calendar contract range

// Edit one instance of a recurring event. scope is 'this' | 'following' | 'all'
const ops = editOccurrence(source, writer, occ, 'following', (r) => ({ ...r, start, end }));
if ('refused' in ops) showMessage(ops.refused); // 'unshiftable-rule': the moved series cannot be expressed as an RRULE, 'rdate': following on a series with RDATE
else store.transact((d) => applyPatch(d, ops));
// New rule and exception dates (series zone wall clock). Only 'following' or 'all'. rrule null stops the recurrence
editOccurrence(source, writer, occ, 'all', (r) => r, { rrule: 'FREQ=WEEKLY;BYDAY=MO,FR', exdate: [] });
store.transact((d) => applyPatch(d, deleteOccurrence(source, writer, occ, 'this'))); // 'following' can be refused on a series with RDATE
```

- `Occurrence` has `id` (the record that produced it), `start`, `end` (exclusive), `allDay`, and, only for recurring events, `instance: { series, start }` (the original start).
- `writer` has `write(record, fields)` and `newId()`. The edit helpers do not know the shape of user records, so they take a way to write fields. `null` deletes the field. The DOM view event editor also writes the changed `title`, and `allDay` when the all-day switch is shown, through this writer. A recurrence rule changed in the editor becomes `rrule` and `exdate` through the `repeat` argument of `editOccurrence` and goes to this writer.
- The optional `repeat` argument of `editOccurrence` (`{ rrule, exdate }`, the shape of `RecurrenceValue` in `flowact/time-editor`) changes the series rule and exception dates relative to the series start. `all` and `following` apply the same rules as a time edit to the series with the changed rule. `following` keeps the instances before the instance on the old rule, and the new series holds, out of the instances the new rule expands from the series start, those from that instance onward. So COUNT also counts from the series start (if nothing remains, it is refused with `unshiftable-rule`). With `rrule: null`, the first instance the scope covers becomes a single event at the edited time. Passing it to `this` throws `RangeError`. For a non-recurring event, `rrule` and `exdate` are written after `change`.
- The edit helpers do not change the store. They only return a list of `PatchOp` (`add`, `update`, `remove`). Applied in one transaction, the list is one undo step.
- The source type is `EventSource` (`records`, `fields`, `zone`), the field type is `EventFields`. `start` and `end` are `EventTime` (a function returning `WallTime`, or a `TimeField`), `recurrenceId` is `RecurrenceId` (`series`, `start`). The optional accessor `rdate(record, zone)` returns the RDATE starts of the series (series zone wall clock), and `instanceEnd(record, start, zone)` returns the end of an occurrence that has its own length (series zone wall clock, see the recurrence row below). `instanceRemoved(record)` is read only on exception records that have `recurrenceId`; when true, that occurrence is taken out of the series and nothing is drawn (see Recurring event exceptions below). The writer type is `EventWriter`, and the field set `write` takes is `EventWrite`. The scope is `EditScope`, the refusal is `SchedulerRefusal` (`{ kind: 'unshiftable-rule' | 'rdate' }`). `deleteOccurrence` returns only `PatchOp[]` for `'this'` and `'all'`, and also `SchedulerRefusal` for the full `EditScope`.
- Options and result types of the layout functions. `timeGrid` takes `TimeGridOptions` and returns `TimeGrid` (`allDay: DaySegment[]`, `allDayLanes`, per day `columns: TimedItem[]`, `more: TimedMore[]`). `monthGrid` takes `MonthGridOptions` (Gregorian `year` and `month`, or `date` and `calendarSystem`; the latter selects the month of that calendar that contains `date`) and returns `MonthWeek[]` (`start`, `segments: DaySegment[]`, `more` per cell). `agenda` returns `AgendaDay[]` (`day`, `eventOccurrences`). `resourceRows` takes `ResourceRowsOptions` and returns `ResourceRow[]` (`items: LaneItem[]`, `lanes`, `more: LaneMore[]`). `viewRange` and `stepDate` take `RangeOptions` (`weekStart`, `agendaDays`, `period`, `calendarSystem`). `period` is `SchedulerPeriod` (date and week start → half-open interval) and is required for the `'period'` view.

### Time fields

`start` and `end` can be given as a `TimeField` from `flowact/time` instead of a function returning `WallTime`. Service records stay in the store as they are and are read and written in their original notation.

```ts
const fields = { start: keyField(['fields', 'startDate'], isoDate), end: keyField(['fields', 'duedate'], isoDate) };
const source = { records: store, fields, zone: 'Asia/Seoul' };
```

| Item | Behavior |
|---|---|
| All day | If the start is a date-only value, the event is all-day. `allDay` is then not read |
| Date-only end | Read as an inclusive end (through that day), so the next day 00:00 is used as the end. On write, the date that contains the minute before the end. With `endInclusive: false`, the end date is taken as is as an exclusive end (iCalendar DTEND) |
| zone | Values with a time (offset, epoch) are read as wall clock in `zone`. On write, the instant that wall clock points to in `zone` is written in the original notation. A date-only value is the same date in any zone. The default is the runtime zone. When several people edit the same data, fix `zone` so they see the same wall clock |
| Write | Drag and recurrence edits write times to fields. A field equal to the read value is not written, and if both are equal the same record object is returned. The end is compared with the end the record reads after the start is written, so an end defined as start plus length (iCalendar `DURATION`) also stays as given. `writer.write` does not take times or `allDay`. It takes only `id`, `rrule`, `exdate`, `rdate`, `recurrenceId` and the `title` the editor changed. `rdate` holds the RDATE starts an `all` move shifted, in the order `fields.rdate` returned them, so the writer pairs the per-value information it holds (iCalendar `PERIOD` length) by position |
| Single value | A record where only one of start and end can be read (an issue with only a due date, etc.) is drawn from that one value. A date-only value gives an all-day event on that day. A value with a time gives a zero-length event at that time (drawn at minimum height in the time grid). It is not extended to one snap length. For this event, `Occurrence.single` names the present side (`'start'`, `'end'`). A move writes only that field and does not write the empty field. Resizing is off (no end handle, keyboard Shift ignored). To fill the empty field, edit the record directly |
| Empty value | A record whose start and end are both empty or unreadable is not on the calendar |
| Recurrence | Expanded in the series zone wall clock. The series zone is the original zone of the start field (`TimeField.zone`, the `zone` option of `flowact/time` `keyField`), or `zone` if there is none. A series with an original zone lasts, per instance, the elapsed time between the start and end instants and is drawn in the `zone` wall clock, so it keeps the original zone time even when the two zones have different DST dates. An occurrence whose end `instanceEnd` gives lasts until that end (days and weeks of iCalendar `DURATION` are in the original zone wall clock, so a `P1D` occurrence on a DST transition day is 23 or 25 hours; an RDATE `PERIOD` has its own length). A record with `rrule` or `rdate` is a series, and its occurrences are the start, the rule occurrences and the RDATEs minus EXDATE. `Occurrence.start` is in the `zone` wall clock, `Occurrence.instance.start` in the series zone wall clock. EXDATE and recurrence-id are `WallTime` in the series zone wall clock, and `exdate(record, zone)`, `recurrenceId(record, zone)` and `writer.write(record, fields, zone)` receive that zone. The recurrence-id of an exception record placed in another zone is aligned to the series zone through the instant. A following cut uses a UTC UNTIL for a series whose start has a zone, and a local UNTIL for a floating start (`isFloating`) and for a series with function accessors (RFC 5545 3.3.10). Starts with a zone include values with an original zone and also values with an offset but no zone name (offset-form times, a `TZID` defined only by iCalendar `VTIMEZONE`). In that case UNTIL is written by converting the cut point in the display zone wall clock to an instant |

Read values are cached per record object. Store records are immutable, so the same object means the same values.

### Event buffers

`bufferBefore` and `bufferAfter` read, in minutes, the travel or setup time held before and after an event. The event's own `start` and `end` do not move; only the span it holds grows.

```ts
const fields = { start: (r) => r.start, end: (r) => r.end, bufferBefore: (r) => r.travel, bufferAfter: (r) => r.cleanUp };
const occs = eventOccurrences(source, { from, to }, { held: true }); // including events whose buffer alone reaches the window
```

| Item | Behavior |
|---|---|
| Value | Minutes, rounded. None when it is not finite or not above 0 |
| Held span | `[heldFrom, heldTo)`. Only the side with a buffer has a key; on the other side `start` and `end` stand in its place |
| Elapsed time | Taken off the start instant and added to the end instant, then converted back to the display zone wall clock. The 30 minutes before the New York `2027-03-14 03:15` event start at `01:45`. The engine knows the zone, so the length holds on a DST day too |
| All day | An all-day event does not read a buffer. An event with a single time holds its buffers alone |
| Recurrence | Every instance takes the series value, and an exception record takes its own |
| Window | By default `eventOccurrences` lists what it lists without buffers. With `held` an event whose buffer alone reaches the window is listed too, and the caller tells them apart by `heldFrom` and `heldTo` |
| Layout | `timeGrid` and `resourceRows` cluster by the held span. An end at `10:00` and a start at `10:10` share one column, but with 15 minutes after and 15 minutes before they take two, so a buffer strip never covers another event box |
| Where to draw | `TimeGrid.buffers` holds `TimedBuffer` per day and `ResourceRow.buffers` holds `LaneBuffer`. They are cut to the day and to `hours`, and a day only the buffer reaches has its part too. Events a "+K" hides and events of a day or longer count toward the held span but are not listed. An event only whose buffer reaches the window has its strip and no box, and no place in a "+K". Neither key is present when no shown event uses a buffer |
| Which view | The time grid, the resource rows, the day timeline and the output scene read with `held: true`, so they take an event whose buffer alone reaches the window. The month, the week list, the year, the agenda, the grid view, keyboard navigation and every count see the events of the window alone |
| Strip | `.fs-sched-buffer` draws the held span as a hatch in the event's colour. It is `aria-hidden` and takes no pointer, and `messages.buffers` puts its name on the event button. Forced colors draw it in `Highlight`. A drag or resize preview draws it too |
| Editor | The default editor shows one minute input per field mapped to `bufferBefore` or `bufferAfter` (`messages.bufferBeforeField`, `bufferAfterField`), and none on an all-day event. An emptied field writes 0, which holds nothing. `EventWrite` takes `null` for a writer that drops the key |
| Overlap | A move or a resize gives `resources.refuseOverlap` the held span. A create and an editor save are refused by the `refuseOverlap` store hook of `flowact/scheduling`, whose `span` must return the held span too. That hook does not see the later occurrences of a recurring event |
| Output | `schedulerScene` draws the same hatch where the screen draws it |
| Server | An app that reads only the visible range widens its read by the longest buffer |

## Messages

All text shown on screen or read by the live region is in one table, `SchedulerMessages`. The defaults are exported as `DEFAULT_MESSAGES`. `messages` may pass only part of the table, and missing entries use the defaults. Messages that insert values are functions. Dates and times arrive as strings formatted with `locale`, `hourCycle` and `calendarSystem` (see the date format and calendar row). The English defaults of the count messages `moreEvents`, `moreOnDay` and `yearDay` are singular for 1 (`1 more event`) and plural otherwise (`2 more events`, `0 events`). For plural rules of other languages, choose inside that function with `Intl.PluralRules` or similar. Recurrence rules arrive in `repeats` as `RepeatInfo` (frequency, interval, weekday names, days, count or end date). The English default count is `once` for 1 and `3 times` otherwise. Keyboard move hints arrive in `keys` as `MoveKeys`. Read at creation. The built-in text is English only, and translations go in through this table.

## DOM view

```ts
const scheduler = createScheduler(container, {
  store, fields, writer,                 // store and fields of the source above, writer for the edit helpers
  title: (r) => r.title,
  create: ({ start, end, allDay }) => ({ id: nextId(), title: 'New event', start, end, allDay }), // without it, drag create is off. null means no create. Times are written back to the returned record through the fields
  view: 'week', date, weekStart: 1 /* 0 Sunday to 6 Saturday */, zone: 'Asia/Seoul', // display zone. Used for time fields, the current time and UTC UNTIL
  views: ['day', 'week', 'month'],      // view buttons to show and their order. Without it, all views. A view not chosen throws TypeError in view and setView
  monthWeeks: 2,                   // the month view as 2 weeks (Months of any length, and a month for a phone section)
  turnAtEdge: true,                // in the month view, a drag held at the edge goes on to the next range (the same section)
  monthScroll: schedulerMonthScroll(), // the month view scrolls on from month to month, without monthWeeks (the same section)
  monthList: schedulerMonthList(), // enables the 'month-list' view, a month for a phone (the same section)
  narrow: { width: 600, view: 'agenda' }, // the view below 600 px of the scheduler's own width
  hours: { from: 7, to: 20 },             // hours the time grid shows [from, to). Whole hours. Without it, 0 to 24
  calendar: office,                       // work WorkCalendar (flowact/scheduling). Shades non-working time, display only. Without it, no shading
  blocked: (range) => holds(range),       // blocked spans (WallRange[]) in the visible range or the span being changed. Refuses creating, moving, resizing and saving a timed event that overlaps one. A pure function, called once per visible range. Without it, nothing is blocked
  maxAllDayLanes: 2,                      // lanes shown in the time grid all-day row. Overflow becomes "+N" per day. Without it, no limit
  snapMinutes: 15, hourHeight: 48, minEventWidth: 40, scrollHour: 7, maxLanes: 3, agendaDays: 12, locale: 'ko-KR', hourCycle: 'h23', calendarSystem: 'persian',
  gridView: schedulerGridView([{ id: 'place', header: 'Place', value: (r) => r.place }]), // enables the 'grid' view. Arguments are the columns after Title, Start, End (flowact/grid ColumnDef)
  hiddenWeekdays: [6, 0],          // weekdays to drop from the week, week agenda, day timeline, month, year and period views. All seven throws RangeError. 0 Sunday to 6 Saturday, any other value throws RangeError
  resourcePeriod: { range: (date, weekStart) => range, step: { unit: 'hour', step: 6 } },    // enables the 'resource-period' view (Longer resource timelines section)
  period: (date, weekStart) => range,    // enables the 'period' view. A half-open interval [from, to) in day units that contains date
  groups: {                              // list of record groups. A show checkbox per group in the header
    field: valueLanes('calendar'),       // LaneField that reads the group key (flowact/timeline). The scheduler uses only read
    list: [{ key: 'home', name: 'Home', color: '#c2410c' }, { key: 'team', name: 'Team', readOnly: true }],
    hidden: ['team'], color: (r) => r.color, onHiddenChange: (hidden) => {}, // initially hidden, the record's own color, hidden change notification
  },
  member: { field: valueLanes('calendar'), key: 'home' }, // this scheduler's member key when shared with other schedulers on the same store. Only records with that key show, and dragging to another scheduler moves them
  filter: (r) => r.team === 'Design',    // records to show. Without it, every record. setFilter(filter) changes it later
  now: () => fixedNow,                   // wall clock (WallTime) for the current time line and the Today button. Omitted: now in zone
  label: 'Team calendar',                // accessible name of the scheduler region
  timeEditorMessages: { floating: '…' }, // part of the default editor time and recurrence rule input messages (flowact/time-editor TimeEditorMessages)
  dateGrid,                              // optional. dateGrid from flowact/time-editor. Date grid button on the default editor time inputs and the recurrence rule UNTIL input
  segmentedInput,                        // optional. segmentedInput from flowact/time-editor. The default editor's and the grid view's own date sections
  eventContent: (el, { record, occurrence, surface }) => ({ update(ctx) {}, destroy() {} }), // without it, title and time
  resourceContent: (el, { resource, id, surface }) => ({ update(ctx) {}, destroy() {} }), // a resource's row or column header in place of its name (Resource headers section)
  onViewChange: (view) => {}, onDateChange: (date) => {},   // only when the user moved through the header
  selection: ['e1', 'e2'],                // optional. Given, it is controlled: gestures are only reported, and setSelection applies them (selecting and opening row)
  collapsed: saved, onCollapsedChange: (rows) => save(rows), // the resource groups folded at creation, and each fold or opening by the user
  onSelectionChange: ({ ids }) => save(ids), // the records the user picked. Not called for a setSelection change
  onOpen: ({ id, record, part, start, event }) => panel(record), // a double click and Ctrl/Cmd+Enter. part is 'item' | 'more'
  onMenu: ({ record, x, y, event }) => (event.preventDefault(), menu(record, x, y)), // a right click, a long press, and Shift+F10
  unitsPeriod: { order: 'date' },        // enables the 'units-period' view, with `resources` (Days and resources as columns section)
  resources: {                           // enables the 'units', 'resource-day' and 'resource-week' views. Same shape as autoSchedule's ResourceSource
    records: people, name: (p) => p.name, // one row per resource
    assignments: 'assignees',            // assignment key or AssignmentField. Dragging to another row writes this field
    calendar: (p) => p.calendar, calendars, // non-working time shading in resource timeline rows and units columns. A resource without one uses the calendar above
    capacity: (p) => p.capacity,          // units handled at the same time. Default 1
    slots: true, need: 1, refuseOverlap: true, // free time display and refusal of overlapping moves. Same keys and computation as Timeline view TimelineLoad
  },
});
scheduler.setView('month'); scheduler.next(); scheduler.today(); scheduler.getRange(); scheduler.destroy();
scheduler.getView(); scheduler.getDate(); scheduler.setDate(date); scheduler.previous();
scheduler.setCalendars({ calendar: office, calendars });  // changes the work calendars. The argument type is SchedulerCalendars
scheduler.getRangeTitle(); scheduler.createEvent(); scheduler.createEvent({ start, end, allDay: false });  // the title text and the new event editor for a toolbar drawn outside
scheduler.getCollapsed(); scheduler.setCollapsed(rows);  // the folded resource groups as plain data, and back. setCollapsed(id, true) folds one
scheduler.getSelection(); scheduler.setSelection(ids);   // the picked records. setSelection drops ids it does not hold and does not call onSelectionChange
```

- The option type is `SchedulerOptions<R, U>` (`U` is the resource record), `resources` is `SchedulerResources`, view names are `SchedulerView` (`'day'`, `'week'`, `'week-agenda'`, `'day-timeline'`, `'month'`, `'year'`, `'agenda'`, `'grid'`, `'resource-day'`, `'resource-week'`, `'resource-two-weeks'`, `'resource-month'`, `'resource-period'`, `'units'`, `'units-period'`, `'period'`), the time axis of `'resource-period'` is `SchedulerResourcePeriod`, and the returned instance is `Scheduler`. `SchedulerView` may gain members in a minor release. Give a `switch` over one a `default` branch that refuses or skips what it does not know ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).
- `gridView` is `SchedulerGridView` (a function that takes `SchedulerGridViewContext` and returns a `Grid` from `flowact/grid`). The context holds the `container` to draw in, a `source` that yields that month's records in pre-sort order and refuses the writes the scheduler refuses, `fields`, `title`, `writer`, `messages`, `zone`, `label`, the previous month grid's `columnState`, `timeEditorMessages`, the scheduler's `dateGrid`, `segmentedInput`, `locale`, `hourCycle`, `calendarSystem` (`undefined` if not given), and `weekStart` (a number, 0 Sunday to 6 Saturday, default 1). It is a function, so wrappers compare it by object identity; do not create a new one on every render.
- `eventContent` is `EventContentFactory`. It receives `EventContentContext` (`record`, `occurrence`, `surface: EventSurface`) and returns `EventContent` (`update`, `destroy`). `editor` is `EventEditorFactory`. It receives `EventEditorContext` (`record`, `occurrence`) and returns `EventEditor` (`read`, optional `destroy`).

| Item | Behavior |
|---|---|
| Views and navigation | The header is a `role=toolbar`: on the left an attached outline button group (previous, Today, next) and the range title, on the right the group checkboxes, with `create` the primary button New event (it opens the editor of a new one-hour event at the next whole hour when the range holds today, else at 9:00 on the range's first day; nothing is written before Save) and a separator, then a segmented view switch. The view buttons are the Tab stop just before the view. Previous and next move by the view length (day 1 day, week, week agenda and day timeline 7 days, month 1 month (the day is clamped to that month's length), year 1 year (same), agenda `agendaDays` days, period one period). The range is `viewRange`. `stepDate` returns the date unchanged, without RangeError, when the date falls outside years 1 to 9999, or when, in the month, grid and year views, the target month or year falls outside the `calendarCell` contract range ([0000-12-25, 10000-01-08) wall clock). Every `calendarSystem` follows the same rule. So on every draw the previous and next buttons check whether `stepDate` can go further, and a button that cannot is `aria-disabled="true"` (`disabled` is not used, so focus is not lost). A disabled button and `previous()`/`next()` do nothing (no redraw, no neighbor period load, no notification). For non-Gregorian calendars, and for `japanese`, `buddhist` and `roc`, which use Julian dates before 1582, a button can be disabled only on days where the date moved from the range end month falls outside years 1 to 9999 (other days of the same month stay enabled) |
| A toolbar drawn outside | With `toolbar: false` the header draws no navigation, view, group or New event control and has no `role=toolbar`. The range title stays in the DOM, hidden from the screen only (`fs-sched-sr`), and still names the grid. The loading, error and Retry line is a state nothing outside can draw instead, so it still shows; while that line is empty the bar takes no height and the grid grows by it. It is read when the scheduler is created, so a wrapper makes the scheduler again on a change. A toolbar outside calls `today()`, `previous()`, `next()`, `setView`, `setDate` and `createEvent`, and draws the title from `getRangeTitle()`, which gives the new value right after the call. `onViewChange` and `onDateChange` fire only for a change the user makes inside, so a toolbar outside is never told what it asked for and writing back what it was told does not loop. `createEvent()` uses the same times as the toolbar's New event, and `createEvent(range)` opens the editor at those times without moving the shown range. Without a `create` option, or with an editor already open, it does nothing and returns `false` |
| Hidden weekdays | The weekdays in `hiddenWeekdays` are not drawn in the week, week agenda, day timeline, month, year and period views: header, all-day cell, time column, day cell, day box and day row (`hidden`, width 0). The range (`viewRange`) and previous/next moves stay in 7-day units. The day, agenda and resource views do not hide. An event spanning hidden weekdays is drawn only over the visible days. It is one bar from the first visible day to the last visible day, and hidden weekdays in between have no width and are skipped. If the start or end is on a hidden weekday, that end shows a continuation mark (no resize handle). An event only on hidden weekdays is not drawn in week, week agenda and month, and shows in the day and agenda views. Left and right arrows, Home, End, and left/right in keyboard move mode, on time slots, month day cells and week agenda day boxes, skip hidden weekdays to the next visible day. The Shift+left/right step that extends the end stays one day, so the end can land on a hidden weekday. There is no settings menu |
| View button selection | With `views`, only the view buttons in that list are drawn, in list order (the toolbar Tab order is the same). If the same view appears twice, only the first is used. Without it, all views (Day, Week, Month, Year, Week agenda, Day timeline, Agenda, and, when their option is present, Grid, Month list, Period, Units, Resource columns, Resource day, Resource week, Resource period). Resource 2 weeks and Resource month are added when `view` or `narrow` names them. An empty list, an unknown name, or a view without its option (`'grid'` without `gridView`, `'period'` without `period`, `'units'` and the `'resource-...'` views without `resources`, `'resource-period'` without `resourcePeriod`, `'units-period'` without `unitsPeriod` or `resources`) throws TypeError at creation (nothing is drawn). A view not in the list has no button even if its option is present. The `view` default is `'week'`, or the first view in the list if `'week'` is not in the list. Giving a view not in the list through the `view` option or `setView` throws TypeError before any state changes, so the shown view, date and range stay (same rule as `'period'` without `period`). The list is read at creation, so wrappers recreate the scheduler when it changes |
| Narrow box | With `narrow: { width, view }`, the scheduler shows `view` while it is itself narrower than `width` px, whatever the window is, and the view from before comes back at `width` or wider. A view picked in between stays. The date stays. `onViewChange` is not called, as no person picked it, so a controlled `view` keeps its value. `narrow: { width: 600, view: 'agenda' }` gives a phone a list, whose rows open the editor on a tap, and `'day'` a grid a finger drags on |
| Custom period view | With `period`, a Period view button appears, and the `'period'` view draws the days of the half-open interval `[from, to)` returned by `period(date, weekStart)` as time grid columns. The `to` day is not drawn. `weekStart` is the component's `weekStart` (0 Sunday to 6 Saturday, default 1). An interval that is not in day units or does not contain date throws RangeError, and a `'period'` view without `period` throws TypeError. Next is the period that starts at `to`. Previous is the period of the day before if that period ends at this period's `from`, and otherwise the period of the same length before, so two periods never share a day. The default title runs from the interval's first day to the day before `to`. The interval is wall time, so a DST transition day also has 24 slots. Weekday hiding and record group hiding apply as is. There is no month-shaped layout |
| Date format and calendar | Time text (time grid ticks, event times, intervals) follows `hourCycle` (default: the locale value). Date text (titles, day headers, month names, accessible names) follows `locale` and the calendar. Text is written with `dateText` from `flowact/time`. Text and the month and year boundaries of the month, grid and year views use one and the same calendar. With `calendarSystem` (an `Intl` calendar id), that calendar. Without it, the `Intl` default calendar of `locale` (or of the browser locale if `locale` is absent) (persian for `fa-IR`, Gregorian for `en-US`). If the calendar is not Gregorian (`gregory`, `iso8601`), month and year boundaries are computed with `bucketStart` and `bucketEnd` from `flowact/data`. The month view shows the weeks containing that calendar's month, the grid view that month, and the year view one grid per month of that year (the month count is that year's month count). Day cell numbers in month and year are the `Intl` day part of that calendar. Previous/next and year view Page Up/Page Down move by that calendar's months and years and keep the month order within the year and the day (the day is clamped to that month's length). Stored values stay Gregorian wall clock, so the three options do not change the diffs that drag, keyboard and editor saves write. An unknown id throws RangeError at creation. There is no quarter view, so calendars without quarters (`hebrew`, etc.) also work in every view. All three options are read at creation. The default editor date inputs do not follow these options |
| Right to left (RTL) | Direction is read from the container's computed CSS `direction` when the scheduler is created. There is no option. The read direction is fixed on the scheduler root `dir`, so layout and arrows stay consistent even if the host direction changes later. To change direction, recreate the scheduler. In time grid column views (day, week, period, units), under `rtl` the columns run right to left (the first day and Unassigned at the right end) and the time axis stays vertical. The time tick gutter is on the right, all-day bars extend left from the first day cell, and side-by-side columns of overlapping events, event color stripes, resize handles (the start handle of an all-day bar at the right end), time slots, the drag preview and the editor button row flip together through CSS logical properties (`inset-inline`, `border-inline-start`, `padding-inline`). Only the `box-shadow` that draws the color stripe is placed on the opposite side under `.fs-sched[dir=rtl]`. Time tick text is `unicode-bidi: plaintext`, so LTR text such as `7:00 AM` keeps its order in RTL. The "+K" list attaches to the button's inline start side (the right end in RTL). The column under the pointer is determined by the distance from the inline start edge of the first visible column (one function), so mirrored moves, end and start resizes, creation, moves to another column (day, resource), all-day moves and resizes, and touch long-press creation write the same diff as LTR. Left and right arrows follow the visual direction. In RTL, ArrowLeft goes to the next day or next resource column (left on screen), also in move mode. Direction is decided in one place, and the keyboard hint text uses screen-side names, so it stays correct. Time grid column views have no horizontal scroll and do not handle `scrollLeft`. Time runs vertically in these views, so they do not use the horizontal coordinate conversion of `flowact/timeline` (`ScaleOptions.direction`). Day cell views (month, week agenda, year) and agenda follow the same rules. Weekday cells and year month boxes are laid out from the right, and multi-day bars extend left from the first day cell and continue at the right end of the next week row. "+N more" sits at the bottom of the cell's inline start side (bottom right in RTL), and that list and the year day list attach to the button's inline start side. The time cell of agenda rows is on the right. Drag in month and week agenda (move, move to the next week, end and start resize of bars spanning weeks, create) determines the cell with the same function and writes the same diff as LTR. Left and right arrows in year also follow the visual direction, and in month and week agenda Home goes to the first day of the week (the right end in RTL) and End to the last day. Editor checkboxes get `margin-inline` again because the UA default margin differs between left and right. Timeline row views (day timeline, resource day, resource week) pin the row header column on the right (sticky `inset-inline-start`), and the time axis flows right to left. Ticks, slot lines, non-working shading, event parts, "+K", time slots and the drag preview place the LTR time axis x as `inset-inline-start` and let CSS flip them. Only the slot line background gradient is `to left` under `.fs-sched[dir=rtl]`. These views also do not use `ScaleOptions.direction`. x from time is computed on one LTR axis, and overlap lane layout and keyboard order use that x. The dashed marks on parts continued from the previous day and parts continuing to the next day are `border-inline-start` and `border-inline-end`. The time under the pointer is determined by the distance from the inline start edge of the header time axis (the same function as the column check above). So regardless of horizontal scroll position, mirrored moves, moves to another row, end and start resizes, creation, touch long-press creation and drops onto another scheduler write the same diff as LTR. `scrollLeft` only restores the value read across redraws and navigation and does not compute a sign (in the CSSOM definition, RTL has 0 at the start side and goes negative toward the left). The grid's `scroll-padding-inline-start` is the row header column width, so time slots and events moved by keyboard do not hide under the pinned row header in either direction. Virtualization covers vertical rows only, so it does not depend on direction. Left and right arrows follow the visual direction, so in RTL ArrowLeft goes to a later time (time slots, focus within a row, move mode, and the end when combined with Shift). For the grid view, see the known limitations section. Overflowing event text and resource row names keep the start of their own direction and end in the ellipsis. The default event text box and the row name box are `dir="auto"`, so an English title in RTL shows from the left (`Event 17…`) and an Arabic or Hebrew title in LTR from the right, with the recurrence mark (↻) at the text's start. Text that fits keeps the scheduler's start-side alignment. The padding of a time grid event's text box (5 px on the start line side, 2 px on the other) is a physical padding picked by the root `dir`, so it clears the start line whatever the text's direction. The output scene (`schedulerScene`) puts default event text cut on one line by the scene font (in the time grid, an event too short for two lines) and row names at the inner edge on the start side of the direction `textDirection` (`flowact/export`) gives them. The direction of content drawn by `eventContent` is the consumer's. |
| Year view | View button Year. The range runs from the first day of the year to before the first day of the next year (half-open interval, the calendar follows the date format and calendar row), and the title is the year. One `role="grid"` is drawn per month of that year (accessible name = month name). Gregorian has 12 months, a hebrew leap year 13. A day cell is marked (`data-count`) when a visible record overlaps that day's `[00:00, next day 00:00)`. A multi-day record marks every day it spans, and a day is not marked if the end is exactly 00:00 there (same day split as `agenda`). Records of hidden groups are not marked, and hidden weekday cells are not drawn. Day cells are gridcells, and the accessible name is the date and record count (`messages.yearDay`). One Tab stop. Left and right arrows move one day (skipping hidden weekdays), up and down one week, Page Up/Page Down one month. Enter, Space and click open that day's record list. Enter and Space on a list item open the editor (year has no cell to drag to). A day with no records does not open a list |
| Week agenda | View button Week agenda (before Agenda). Always shown (no option). Range, title and previous/next are the same as week (7 days from the week start, 7 days at a time). The 7 days are drawn in one row as day boxes in date order (`role=gridcell`, accessible name is the date), and each box lists the visible events overlapping that day's `[00:00, next day 00:00)` in start order (same day split as `agenda`). A multi-day event is one item in every day box it spans, and from the second day on it shows as "Until end time". Each box's item list is a `flowact/dom` virtual list (20px items), so each box scrolls its own list and draws only the items in the visible window and 400px above and below. The stop item stays the same element even when scrolled out of the window, so focus and the stop are not lost. When the keyboard moves to an item not yet drawn, the box scrolls to that item. A redraw from a store change keeps each box's scroll position if the week is the same. A box's list is `role=list`, item rows are `listitem`, and `aria-posinset`/`aria-setsize` give the order within that box's list and the total count (including undrawn items). There is one Tab stop for the whole grid (APG grid pattern, https://www.w3.org/WAI/ARIA/apg/patterns/grid/), so the box list scroll elements are not Tab stops. All items of a box with many events are reachable from that stop with E/Shift+E, up/down and Home/End. No item for a day if the end is exactly 00:00 there. Hidden weekday boxes are not drawn, and events of hidden groups have no items. Items are event buttons (`surface` `'days'`), so they use the same pointer and keyboard paths as the other views. Dragging an item to another box moves the whole record by the number of days from the grabbed item's day to the drop box's day, keeping time and length (one transaction). No resize handle. Keyboard is the same as month. A box is the single stop. Left and right arrows go to visible days (skipping hidden weekdays), Home/End to the first and last day of the week, and up/down do not move because they would leave the week. On an item, up/down go to that box's items, Home/End to the first and last item of that box (same for events in month day cells), left/right to the nearest item in another day box (skipping the same event), Escape to that box, Enter/Space to move mode (left/right one day, Shift+left/right the end), F2 to the editor, Delete deletes. A new event opens the editor before saving. Double click on an empty box, Enter/Space on a box, and drag between boxes create a record with `create` (box day, all-day) and open the editor (title `editEvent`, no Delete) without writing to the store. Save adds it with the editor values in one transaction and notifies `created`. Cancel and Escape make 0 writes, and focus returns to the box. If `create` returns null, the editor does not open and a cancel notification is announced |
| Day timeline | View button Day timeline (after Week agenda, before Agenda). Always shown (no option). Range, title and previous/next are the same as week (7 days from the week start, 7 days at a time). One row per visible day (no rows for hidden weekdays), the row header is the date, and the horizontal axis is the same 24-hour wall clock day for every row (24 slots on DST days too). An event has one part in the row of each day it spans, clipped to that day's `[00:00, next day 00:00)`. No part for a day if the end is exactly 00:00 there. A part continued from the previous day has a dashed border on the inline start side (left in LTR), a part continuing to the next day on the inline end side, and the accessible name ends with that date and the continuation (`continues`). Resize handles exist only on parts that hold the event's actual start and end. Pressing a clipped end moves. Dragging any part moves the whole record, and the move amount is the sum of the day difference between the drop row and the grabbed row and the horizontal time difference (snap units, wall clock length kept, one transaction). Dropping beyond the row end goes to 24:00 of that row. Dragging the end handle to another row also sets the end date to that row's date. If the result spans more than a day, a continuing part appears in the next day row. Empty-area drag create writes immediately as in other views. Keyboard is the same as the resource timeline, with up/down going to the adjacent visible day instead of the adjacent resource: in move mode, left/right move by snap (only the end with Shift), up/down by one day (skipping hidden weekdays). For focus movement, left/right go to events and "+K" in the row, up/down to the next day row with the nearest event, Escape to the time slot at that spot. A time slot's accessible name is the row date and slot time, left/right move by snap within that day, and up/down go to the same time in the adjacent day row. E and Shift+E go day first, then by position within the row, into the next day row. Enter/Space on a time slot calls `create` with that slot's interval and opens the editor without writing to the store (same as week agenda; Save is one transaction, Cancel and Escape make 0 writes). If `create` returns null, a cancel notification without the editor. Events of hidden groups have no parts, and read-only groups refuse drag and move mode. No options for blocked time or overlap limits |
| Grid view | With `gridView` (this package's `schedulerGridView(columns)`), a Grid view button appears after Agenda. Without it there is no button and the `'grid'` view throws TypeError (same as `'period'` without `period`). It is a separate export, so `flowact/grid` does not enter the bundle unless passed (same rule as `dateGrid`). The range runs from the first day of the month to before the first day of the next month (half-open interval, the calendar follows the date format and calendar row), with one row (`flowact/grid`) per record that has an occurrence overlapping that range. A record ending exactly at 00:00 on the 1st of the next month has no row in the next month. The title and grid accessible name are the month and year, and previous/next move one month (the day is clamped to that month's length). A series is one row at its own start time, and an exception record is its own row. Records of hidden groups have no row. Weekday hiding does not apply. Columns are Title, Start, End, then the columns passed to `schedulerGridView` (the ids `title`, `start`, `end` are taken by the default columns). When Start and End are `TimeField`s, the field is used as is, so cell edits write in the notation read (date-only, offset, TZID, UTC, floating). A date-only end with `endInclusive: false` shows as the last day and is written as the next day (same as the default editor). Function times are written through `writer` (same path as drag). Unsorted row order is start, end, id. Header activation cycles ascending, descending, off (Grid sort rule), and off returns to this default order, which equals ascending start. Sort, filter and column settings persist across month moves and visits to other views. When the store changes, the same grid re-derives rows and places them per the sort, and the focused cell stays. A new start keeps the length and moves the end too (same as drag). Changing only the end changes the length, and an end before the start is refused with `timeEditorMessages.endBeforeStart`. Time changes on a recurring series are refused with `messages.repeating` (the title and other columns are written). Rows of read-only groups refuse every write with `messages.readOnly`. A refusal makes no transaction, and the message appears in the Grid editor error and the live region. No time drag. Keyboard is Grid's APG grid (arrow keys, Home/End, Ctrl+Home/End, PageUp/PageDown, Enter/F2 edit, Enter/Space sort on headers). `schedulerGridView` passes the scheduler's `locale`, `hourCycle`, `calendarSystem`, `dateGrid` and `weekStart` to Grid. So the Start and End cells of a scheduler given any one of the three show Grid's `Intl` date text (that locale, hour cycle and calendar), and with none of the three they show ISO text as is. With `dateGrid`, a date grid button attaches to the cell editor and opens with Alt+ArrowDown, and rows start at the scheduler `weekStart` (0 Sunday to 6 Saturday, default 1). The stored value of a chosen day is the same regardless of locale, `hourCycle` and `calendarSystem` |
| Record groups | With `groups`, the header draws a group list (`role=group`, name from the `groups` message) with a native checkbox per group (name = group name, checked = shown). A read-only group gets the `readOnlyGroup` message after its name. A record's group is the first group in `list` among the keys `field.read` returns. With no key or an unknown key, the record has no group. A record without a group cannot be hidden and is not put into the first group. Records of groups removed from `list` also show as having no group. Hiding is view state, so it does not write records. It removes that group's occurrences from every view and notifies only through `onHiddenChange`. Color is applied to the event left line (`--fs-sched-ev-line`) in the order `groups.color` (record color), group `color`, default color. Events of read-only groups start none of pointer drag, resize, keyboard move, editor or delete, make 0 writes, and announce the `readOnly` message in the live region. A new record's group is set by `create`. The default editor has no group selector. `groups` is read at creation (same as `resources`). So wrappers recreate the scheduler, losing scroll and focus, when any of `field`, `list`, `hidden`, `color` of `groups` changes. Returning the `hidden` received in `onHiddenChange` to `groups` as a new array also recreates it. The scheduler already holds the checkbox state, so there is no need to return it. When only `onHiddenChange` changes, the React and Vue wrappers do not recreate and call the `onHiddenChange` of the latest prop (same as `onViewChange`) |
| Event filter | `filter(record)` picks the records to show, and `setFilter` changes it later (`setFilter(undefined)` shows every record). A record it answers false for is drawn in no view, "+N more" list, `schedulerScene` or `schedulerSheet`. It stays in the store, so it still books its resources: the load, free time, `refuseOverlap` and `blocked` count it, as they count the events of a hidden group. A repeating series goes and comes back whole, and an occurrence edited into its own record is judged alone. The selection does not change. A drag or keyboard move goes on while the new filter keeps its event, and otherwise ends with no write and says `messages.moveCancelled`. In a wrapper, a new inline function is a new filter and draws again, so keep it stable (`useCallback`). The same shape as the Timeline view's `filter` |
| Drag between schedulers | With `member`, only records for which `field.read` returns `key` show in every view (applied together with `groups` hiding). Dragging an event over another scheduler with `member` on the same store draws a dashed box for the drop range there during the drag and clears the box on this side. On drop, the receiving side's `field.move(record, sender key, receiver key)` and the time fields are written in one transaction (one write, one undo). Time follows the receiving view's rules. Dropped on a time grid column, the event moves so the grabbed point is at the pointer and then snaps to `snapMinutes` (if the sender was a day cell, it starts at the pointer time). Dropped on the all-day row or a month or week agenda day cell, or for an all-day event, only the date changes and the time is kept. The end keeps the length. If `field.move` returns undefined, the `notMoved` message and 0 writes. Dropping on the receiving scheduler outside a time column or day cell (header, agenda, year, grid, units, resource and day timeline views) or pressing Escape gives `moveCancelled` and 0 writes. A recurring event instance goes through the same scope dialog and gets the same write for the chosen scope. The notification is the `moved` message in the sender's live region, and the receiver name is the receiver's `label`. If either side lacks `member` or the stores differ, it is a move within the sender. The way without a drag is the editor's scheduler field (editor row). Cut and paste keys make 0 writes. After the drop write, focus goes to the moved event drawn on the receiving side (for a recurring event, the dropped occurrence of the chosen scope). If the receiver does not draw that event (hidden group), the receiver's Tab stop. |
| Initial scroll | Opening the day or week view scrolls to `scrollHour` (default 7:00, the nearer edge when outside `hours`). Moving the date within the same view keeps the scroll position. Returning from another view scrolls to 7:00 again |
| Time grid | Time rows, an all-day row (including events of a day or longer), and the current time line. Layout is `timeGrid` as is (top = start time, height = minimum 22px, width = divided by the cluster column count). Events lower than two lines (33px) write the title and time on one line and truncate with an ellipsis on overflow. The full text is in the accessible name. Time labels sit just below their time line, so the label of the initially scrolled time is not hidden by the pinned header |
| Hours shown | With `hours: { from, to }` (whole hours, `0 <= from < to <= 24`, else `RangeError`), the day, week, period and units time grids draw only those hours (gutter times, hour rows, height `to - from` hours). Events outside the range are not hidden. One partly outside is cut at the edge, with the cut side drawn dashed (`data-above`, `data-below`); one wholly outside is drawn at the nearer edge with the minimum height. Its visible time text and accessible name give the real time. The cut side has no resize handle. Pointer drags (create, move, resize) read only times inside the grid. Keyboard time slots run from `from` to the last snap slot before `to`. An up or down step of a held event stops when its start (the end with Shift) would go further out of the range or into another day, and announces it with the same text as the range edge. A step that brings an event from outside toward the range works. The current time line is drawn only inside the range. `hours` of `timeGrid` cuts the same way. The default time of the New event button is unchanged (drawn at the edge when outside). The resource timeline and day timeline keep 24 hours a day |
| All-day lane limit | With `maxAllDayLanes`, the all-day row of the day, week, period and units time grids draws lanes up to that number, and puts a "+N" button in the row below for each day (column in units) that has events in the overflowing lanes (N is the number hidden that day). The all-day row height is the lanes plus the "+N" row. Pressing it shows all all-day events of that day as a popover list, like the month "+N more", and Enter or Space on a list item picks that event up in keyboard move mode (focus stays on "+N"). After the drop, focus goes to the drawn event, or to the "+N" that holds it when it is still hidden. Up and down arrows go through the day's visible lanes, then "+N", then the timed events. The accessible name is the same `moreOnDay` as month (in units followed by the resource name). Without it, there is no limit and the row grows by the lane count |
| Work calendar | With `calendar` (`flowact/scheduling` `WorkCalendar`), places with no working minutes get the non-working shade (`fs-sched-shade`, `aria-hidden`). Day, week and period time grid columns are shaded per `snapMinutes` slot (`flowact/timeline` `nonWorkingRuns`; with a 15 minute snap a 12:30 to 13:00 lunch is shaded too. A slot with any working minute is not shaded, so a break shorter than the snap does not show), month and week agenda day cells whole when the day has 0 working minutes. Units columns and resource timeline rows use this calendar for resources without their own `calendar` and for "Unassigned" (the same rule as Timeline view `calendar`; the slots are units column hours, resource timeline cells). Drag, keyboard move and create still drop onto non-working slots (snap is `snapMinutes`). Free time of `resources.slots`, `refuseOverlap`, and the non-working day marks of the default editor read the resource calendar, and resources without their own calendar and unassigned events read this calendar, as the shading does (the same rule as Timeline view lanes). In forced colors the shade is drawn as `GrayText` diagonal lines (-45 degrees, 8px apart) instead of a background, apart from the `CanvasText` 45 degree hatch of blocked spans. The shade of the high-contrast preset and `contrast: 'high'` is gray 6. The day timeline and year view are not shaded. The output scene shades the same places with the same color and lines. After creation they are changed with `setCalendars({ calendar, calendars })` (`SchedulerCalendars`; both are optional and an absent one is no calendar). The shades, the free time of `resources.slots`, the load the units view draws, `refuseOverlap`, the default editor and the output scene all read the new calendars. A `WorkCalendar` is a class instance, so an app that builds one from the same spec on every render passes a new object; when the working time it holds is the same that is not a change and nothing is drawn again (the scroll, the focus, an open editor and an open "+N more" list stay). On a change a drag or keyboard move in progress is cancelled and `messages.moveCancelled` is announced. The year, agenda and grid views draw no calendar, so there nothing is drawn again and the change takes effect on the next draw (an open grid cell editor survives). No transaction is written to the store, so undo belongs to the records beside it |
| Editing several events | When the held event is one of several selected, a move or a delete takes the others along: the same shift for each, one transaction, one undo step. A read-only event stays where it is and the rest go. When `canDrop`, `blocked` or `refuseOverlap` refuses one of them, none moves, and the message names it. An all-day event moves by whole days. For repeating events the scope is asked once. Resizing, and the lane or resource, change the held event alone |
| Copy and paste | Ctrl/Cmd+C, X and V take the focused event and the other selected ones, and paste them at the focused event or the keyboard's time slot, each at its distance from the first. On a day cell or an all-day event a timed event keeps its time of day, and in a lane view it lands in the lane the keyboard holds. `copyEvents()` and `pasteEvents()` do the same for a menu of your own. Needs `create`, which gives the new record and its id: `create(range, copied)` gets the source record when the copy was made on this page from the same store, so return `{ ...copied, id: newId() }` to keep its other fields. A pasted occurrence does not repeat. One transaction, one undo step, and nothing is written when one event is refused. The clipboard holds one line per event: title, start and end, with tabs between |
| Blocked spans | `blocked(range)` returns the blocked spans (`WallRange`, display zone wall clock) inside `range`. The function expands recurring blocks itself. When the span of creating, moving, resizing (either end) or saving a timed event in the editor overlaps a blocked span (ends that only touch do not overlap), the pointer drag preview box gets `data-refused` (a `--fs-danger` border), the drop writes nothing, and `messages.blocked(span)` is announced (default `Not available: Monday, March 16, 2:00 PM to 4:00 PM is blocked`, the span is the first blocked span). All-day events are not checked (for an all-day rule, use the store `beforeCommit` hook). A minute-unit keyboard step of a move or create (up and down in the time grid, left and right in timeline hours) that enters a blocked span the current span did not overlap jumps past that span (forward puts the start at the span end, backward puts the end at the span start). When the place jumped to is blocked too, the step is not taken. A day-unit step (month, day timeline, left and right in the time grid) goes to the next shown day where the same time is free, keeping the time. When no shown day is free, the step is not taken and this is announced. After a jump, the new place is announced after the `messages.blocked` text. A minute-unit keyboard resize step stops at the span edge, and when it cannot go on it is not taken and this is announced. A day-unit resize that enters a blocked span is not taken and this is announced. Pointer move and resize, like the keyboard, ignore a blocked span the event already overlapped before the drag. The refusal is checked first, at the same place as `resources.refuseOverlap` (just before the drop). The "This and following" and "All events" moves and editor saves of a recurring event check, besides the moved occurrence, every occurrence of that series in the visible range, and when any newly enters a blocked span, the scope dialog shows the same text and nothing is written (another scope can be chosen). An editor save of a new recurring event, or one that adds a rule to a non-recurring event, also checks every occurrence in the visible range, and when one is blocked puts the text below the time fields, as in the editor refusal below. Occurrences outside the visible range are not checked (the function answers for one range only). When an editor save is refused, the editor stays open, the default editor's time fields get `aria-invalid`, an alert right below them holds the same text, and the start field gets focus (changing the time clears the text). A custom editor (`editor`) gets the text in the alert place below the dialog. A save that does not change the time is not checked. A drop on another scheduler (`member`) checks only the dropped occurrence against the receiving side's `blocked` (on overlap the receiving preview gets `data-refused`, and the drop says "Move cancelled"). Other store writes are not blocked (store-wide refusal is the `beforeCommit` hook). Blocked spans are hatched (`fs-sched-blocked`, `aria-hidden`, 45 degree 1px lines, color `--fs-muted-fg`) in day, week, period and units time grid columns, resource timeline rows, and day timeline rows. They differ in direction and form from the non-working shade (flat color, 135 degree lines in `print`), so they stay apart when they overlap, and in forced colors they are drawn as `CanvasText` lines. Month and year give a day cell with a blocked span `data-blocked` and draw a solid `--fs-muted-fg` triangle in its inline-end top corner (`fs-sched-blocked fs-sched-corner`, `aria-hidden`, 12px in month and 8px in year so it does not touch the day number, `CanvasText` in forced colors). Its contrast with the day cell background is 3:1 or more in the light, dark, high-contrast, soft and terminal presets. When a preview over a month or week agenda day cell is refused, the preview box text becomes the `messages.blocked` text and wraps to show in full. The output scene draws the same hatching and corner triangles in the same places. The function is called once per visible range and its result is kept. It is called again only when the span being changed is outside the kept range (for the range joining the visible range and the days of that span), so it is not called per drag frame. It must be a pure function that returns the same value for the same range. To show changed blocked spans, pass a new function (the scheduler is recreated; a wrapper recreates it when `blocked` changes) or change the view or date (`setView`, `setDate`, the same date works too). A redraw on a store change does not ask again |
| Overlap cap | To keep event width from going below `minEventWidth` (default 40px), the number of columns that fit is computed from the drawn day column width and passed to `timeGrid` as `maxColumns`. An overflowing cluster draws only the leading columns and puts a "+K" button in the last column. Pressing it opens a popover listing the hidden events. When the container width changes and the count that fits changes, it redraws. During the redraw, an ongoing keyboard move or create and pointer drag continue, and the preview is redrawn too. Focus goes to the same target. If the grabbed event went into "+K", focus goes to that "+K", and if it came out, to the event. Only when the grabbed event disappeared through a store change is the move cancelled with "Move cancelled", and focus goes to the grid's Tab stop |
| Month | Weeks x 7 cells, bars up to `maxLanes` rows, a "+N more" button on overflow. Pressing it shows all events of that day as a popover list. Pressing Enter or Space on a list item closes the popover and picks up that event in keyboard move mode (focus stays on "+N more"). If another press, long press or drag is in progress, it only closes the popover and does not pick up. Enter/Space with focus on an event is the same. Click or F2 closes the popover and opens that event's editor, and Delete deletes that event. The resource timeline "+K" popover is the same. On drop, focus goes to the drawn event, or, if it is still hidden, to the "+N more" that contains it. The same applies when redrawn with the popover open. Closing with Escape returns focus to the button |
| Agenda | Date header rows and event rows. Multi-day all-day events show "Ends date". Rows are virtualized. Event rows are one Tab stop (roving tabindex), initially the first event. Up and down arrows go to the previous and next event row (skipping date header rows), Enter/F2/click open the editor, Delete deletes. The stop row stays in the DOM as the same element even when scrolled out of the window (`flowact/dom` `pin`) and keeps its event, key and focus. Tab returns to that row, and redraws keep focus and scroll. If there are no events, or focus is on the list itself after a date header row click, arrows or Enter go to the first visible event. After a delete, focus goes to the next event in that spot |
| Event content | `eventContent` draws the visible content inside events (title and time) in every view (time grid, all-day row, month, agenda, resource timeline). The shape is a view factory like Kanban `card` and Grid `mount`: `(el, { record, occurrence, surface }) => { update(ctx); destroy() }`. `record` is the event's record (the series record for a series instance), the time is in `occurrence`, and `surface` is `'time'`, `'days'` (month, all-day row, week agenda items), `'agenda'` or `'timeline'` (resource timeline and day timeline rows). The time grid, all-day row and month create new elements on every redraw, so the previous view is `destroy`ed then, and agenda calls `update` on reused rows. Each view is `destroy`ed exactly once, when its element stops showing the event (redraw, row reuse, `destroy`). The content is hidden from the accessibility tree, and the name stays the scheduler's description. The time cell of agenda rows and the "+N more" popover list stay plain text |
| Navigation notifications | When the user presses a view button, `onViewChange(view)`. When Today, previous or next change the date, `onDateChange(date)`. Called only for what changed. The `setView`, `setDate`, `today`, `next` and `previous` methods do not call them (as in Kanban, methods do not announce the changes they were asked to make) |
| Selecting and opening | Without `selection` the scheduler holds and draws the picked records itself. Every time the user picks on an event box or an agenda row it reports `onSelectionChange({ ids })`. Given `selection`, it is controlled: it draws that list only and gestures are reported, not applied. They are applied when the app calls `setSelection(ids)`. `setSelection` does not call `onSelectionChange`, because the app already knows the value; the same set of ids again does nothing, and ids the store does not hold and repeated ids are dropped. `getSelection()` returns the ids picked now. One record has a box per occurrence, per day it spans, and per resource row it is assigned to, so the mark goes on every one of them and on its agenda row. The mark is a 2px ring inside the box (`--fs-selection-line`), so it is not colour alone and it shows beside the focus ring. In forced colours it is a `Highlight` border. The accessible name ends with `messages.selected` (default `selected`). A pointer press picks that one record and Ctrl/Cmd with it adds or drops it (a read-only group still selects). A touch settles on the tap, so a swipe does not change the selection. On the keyboard Space adds or drops. Given `onOpen`, a double click and Ctrl/Cmd+Enter each report `{ id, record, part, start, event }` once. `part` is `'item'` for a box and an agenda row and `'more'` for an entry of a "+N more" list, and `start` is the wall-clock minute that occurrence starts at. Calling `event.preventDefault()` in the handler stops the editor the same gesture would open. Without `onOpen` the editor opens. The `SelectionChange` and `OpenInfo` types live in [`flowact/dom`](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#what-a-view-reports-about-selecting-and-opening) and every view uses the same ones |
| A menu the app draws | Given `onMenu`, a right click, a long press lifted in place, and Shift+F10 or the menu key each report the event: `{ id, record, part, start, x, y, event }`, with the `part` and `start` of `onOpen` and `x` and `y` in client pixels. `event.preventDefault()` keeps the browser's menu shut. A long press that moves is a drag and reports nothing. The rules are in the [shared part](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#a-menu-the-app-draws) |
| Drag create | Pressing and dragging on an empty spot in the time grid creates an event. Dragging down spans from the start of the pressed snap slot to the snap nearest the pointer, and dragging up spans from the snap nearest the pointer to the end of the pressed slot. At least one snap (`snapMinutes`, default 15). In month, pressing and dragging on day cells creates an all-day event (`allDay: true`) from the pressed day to the day under the pointer. Dragging across week rows or into the adjacent month's cells continues to that day. Start and end are written back to the record `create` returned through `fields`, so date-only fields store dates and time fields store values in their notation |
| Drag move, resize | The time grid moves time and date together. Month and the all-day row move in day units and keep the time. Resizing is at the top and bottom ends in the time grid, and at the left end of the first day bar and the right end of the last day bar in month and the all-day row. The time grid uses snap units and keeps at least one snap between start and end. Resizing in date rows moves that end in day units and keeps the time, and the gap between start and end shrinks only down to within one day. A one-day event can also be extended to several days. An all-day row with only one visible day (day, units view, week with six weekdays hidden) has no other day for the pointer to reach, so all-day events get no resize handles there (pressing and dragging an end moves). Keyboard Shift+arrow resizing in the day view stays. Only the moved end is written to its field. When a dragging pointer comes within 32px of the edge of a pane that scrolls, that pane scrolls that way by up to 20px per frame and the drag follows (the same values as Gantt and Kanban). It stops on release, `pointercancel`, Escape, pointer capture loss and `destroy` |
| Touch input | Touch drag takes the same path as pointer drag and saves the same result. `touch-action` is set nowhere, so a finger scrolls the view even on an event. Moving and resizing an event (handles included), and creation on empty time grid columns, month and week agenda day cells and timeline rows with `create`, all start after a 500ms long press (`LONG_PRESS_MS` in `flowact/dom/internal`) (the time and distance are the same values as Kanban). Mouse and pen start at once. If the touch moves more than 15px (`LONG_PRESS_TOLERANCE_PX`) from the pressed point while pressing, or the browser starts scrolling, the press is dropped, it only scrolls, and nothing is saved. Releasing before 500ms is a normal tap. A long press shows a dashed preview of what the drag will take: the slot where creation will start (one snap slot in the time grid, the day in day cells), or the event where it is now. Dragging more than 15px after that creates the same interval as a pointer drag create starting from the pressed point (week agenda opens the editor as with pointer). Releasing within 15px after a long press creates nothing and clears the preview (same as a mouse press and release). The drag threshold is also 15px, so a finger that presses the lower part of a slot and wobbles slightly does not round up to the next snap and create one slot. The `touchend` of that touch has its default prevented, so the browser sends no click or double click, and a long press after a tap does not become a week agenda empty-cell double click create. After a long press and during drag, the touchmove default is prevented (this non-passive listener is attached only from the moment a pen or mouse press starts, or a touch's 500ms long press completes, until that pointer is released, so Chrome does not hold a touch that turned into scroll before the long press until page main thread handling), and `contextmenu` is prevented while pressing and dragging. This listener is attached per pointer. A press, long press or drag belongs to the pointer that started it, so it receives only that pointer's movement, release, `pointercancel` and pointer capture loss, and ignores other fingers. Keyboard move and create without a pointer do not end on any pointer's `pointercancel`. So after finger A's press or drag is cancelled with Escape, if finger B long-presses and A is released first, B's drag does not turn into scroll. If a dragged A is released or another finger taps while B drags an event, nothing is saved at that spot. Either way the save equals B dragging alone (for an A that never moved and stays down through B's first move, see the known limitations section). If the interval to create is at a time that occurs twice in the original zone, the reason is announced in the live region and nothing is written, as with pointer create. The resize handle length (height in the time grid, width in month, the all-day row and timeline) is 6px for fine pointers such as a mouse. Under `(pointer: coarse)` it is the smaller of 25% of the event length and `--fs-sched-rs-coarse` (default 24px), and not below 6px. 24px is the 24 CSS px of WCAG 2.5.8 Target Size (Minimum), so an event of 96px or more has handles of at least 24×24. The 25% cap leaves half the event length between the two handles as move area. At the default hour height of 48px, a 1-hour event gets 12px, 2 hours or more 24px, and short events drawn at the 22px minimum height (15 minutes, etc.) get 6px as with fine pointers, with about 8px in the middle as move area. |
| Keyboard focus | The time grid is one Tab stop (roving tabindex). Only one of the last focused event, "+K" or time slot has `tabindex=0`. Initially the `scrollHour` time slot of today (or of the first day if today is not shown). From events and "+K", up and down arrows follow that day's list (all-day bars, then events and "+K" in start order), and left/right go to the target with the nearest vertical position on the adjacent day. If the adjacent day is empty, focus moves on to the day after, and multi-day all-day bars skip themselves. Escape goes to the time slot at that event's start. On a time slot, arrows move by snap and by one day, and E and Shift+E go to the next and previous event. The order is day first, then position within the day (time in the time grid, lane in month cells, list order in week agenda cells), so it never overflows into the next day regardless of how many events a cell has. The grid's `aria-describedby` describes these keys. Month is also one Tab stop (WAI-ARIA APG grid pattern, https://www.w3.org/WAI/ARIA/apg/patterns/grid/). Day cells (gridcell) act as time slots, so left/right move one day, up/down one week, and Home and End go to the first and last cell of that week. Events and "+N more" move as in the time grid: up/down in that day's lane order, left/right to the nearest lane on the adjacent day, Home and End to the first and last target of that day. Escape goes to the day cell the event touches. Clicking a cell makes it the stop |
| Keyboard create | Pressing Enter or Space on a time slot draws and reads out a new event preview one snap long, and on a month day cell a preview all day on that day. Move and extend it with the same arrows as move mode. Enter calls `create`, saves in one transaction and moves focus to the new event. Escape cancels ("Create cancelled"). Without `create`, Enter does nothing |
| Create refusal | If `create` returns null, neither pointer nor keyboard create saves a record (no transaction). The preview is cleared and `messages.createCancelled` ("Create cancelled") is announced, the same as an Escape cancel. For keyboard create, focus stays on the day cell or time slot. Explaining the refusal reason is the app's job |
| Keyboard move | With focus on an event, Enter enters move mode (Space selects it, selecting and opening row). In the time grid, up and down arrows move by snap, only the end with Shift, and left/right by one day. In month, left/right move one day, up/down one week, and with Shift only the end by the same amount (Shift+left/right on the all-day row). Enter drops, and Escape or focus loss cancels. Each step reads the new time through the live region. A step that would move the start outside the visible range and further than the event's original start is not taken and is read as, for example, "Start of the day view." (pointer drag also moves only within the visible range, so the rule is the same). Keyboard create is the same. NVDA hands the keys to a focused event, time slot or agenda row without a switch of its mode: the area the view is drawn in is a `toolbar`, said as `messages.scheduler`. NVDA takes the first Escape to go back to its browse mode, so under NVDA a move is cancelled with a second Escape. |
| Resource timeline | `resource-day` (one day in hour units), `resource-week` (one week in day units), and the longer ones of the Longer resource timelines section. Rows are "Unassigned" followed by the resources in `resources.records` order. If `records` has `subscribe` (like `Store`), merely adding or editing a resource redraws the resource timeline. An event is drawn in each assigned resource row, and placed in the "Unassigned" row if it has no assignment or points only to unknown resources. Overlap within a row uses `resourceRows` lanes. Without resource groups all rows have the same height, the lane count of the most overlapping row (up to `maxLanes`). Overflowing lanes become a "+K" button per overlapping group, and pressing it opens a popover list. With `resources.fillDays`, a resource timeline whose cells are days or longer draws an event over the whole of every day it touches, so a short shift has room for its text. An event over midnight fills two days, and one that ends at 00:00 does not fill the next. Two events that touch one day take two lanes. The times stay as they are: the text and the accessible name give them, a move keeps the time of day, and a resize moves that end by whole days. Buffer strips are not drawn. The output scene is the same. The time axis width is the pane width, at least 40px per hour and 100px per day of a week. Rows are virtualized (with 500 rows, only the visible rows and 400px above and below are in the DOM). If a resource has `calendar`, time slots or day slots with no working minutes are shaded (`nonWorkingRuns`). Resources without one and "Unassigned" use the scheduler `calendar` (work calendar row) |
| Resource groups | `resources.parent(resource)` names the resource above one, such as the team of a person, by its id in `records`. The timeline then draws a parent before its children, indented, with a button that folds them away, and each row is as high as its own events need. A parent's row shows a total per hour or day: the number of events assigned to it or to any resource under it, or what `resources.total(records, range)` returns. A folded parent keeps its total. `getCollapsed()` answers `{ ids }`, every folded parent as plain data: save it as JSON and give it back as the option `collapsed` or to `setCollapsed(rows)`, and the same rows show. A parent it leaves out is open, and ids that `records` does not hold yet are kept. `onCollapsedChange(collapsed)` reports what the user folds or opens, with the whole state; the methods do not call it. `setCollapsed(id, collapsed)` and `isCollapsed(id)` are for one parent. In a row, Minus folds the group it is in and Plus opens the group of a parent's row. A parent is a resource like any other, so an event can be dropped on it; `canDrop` is where an app refuses that. A parent that is not in `records`, or that would close a loop, counts as none. The grid is a `role=treegrid` with `aria-level` and `aria-expanded`. The units view draws the same order with nothing folded, and `schedulerScene` draws the rows as they are folded on screen |
| Resource timeline editing | Dragging moves time and row together. Dropped on another row, time fields are written through `fields` and the assignment through `assignmentLanes` in the same transaction (the drop row's resource replaces the resource of the row the drag started from, keeping units. Dragging from "Unassigned" adds, and dragging to "Unassigned" removes). A row of an already assigned resource or a row that would exceed `max` writes nothing and reads "Not moved". Resize at both ends, empty-area drag create (assigned to the drop row's resource). Hour units use snap, and day units use day steps and keep the time. Keyboard is the time grid turned sideways: in move mode, left/right move one step, only the end with Shift, and up/down go to the adjacent resource. For focus movement, left/right go to events and "+K" in the row, up/down to the next row with the nearest event, Escape to the time slot. On a time slot, left/right move one step, up/down one row, E and Shift+E, Enter create. An occurrence of a recurring event asks which events to move ([one occurrence on another resource](#one-occurrence-on-another-resource)) |
| Units view | The Units view button shows only with `resources` (same as the resource views. The columns are resources, so without `resources` there would be only one column, the same as the day view). Range, title and previous/next are the same as the day view (one day). The day's time grid is split into resource columns: "Unassigned" followed by the resources in `resources.records` order. Column and event placement use the same assignment accessor (`assignments`) as the resource timeline rows. An event is drawn in each assigned resource column, so an event assigned to two resources shows in two columns, and an event with no assignment or pointing only to unknown resources goes to the "Unassigned" column. Each column has a one-day `timeGrid` layout (overlap columns and "+K", all-day row). The column header is the resource name, or what `resourceContent` draws, and the accessible names of events, "+K" and time slots end with the resource name. Weekday hiding does not apply (same as the day view). Dragging to another column keeps the time and writes only the assignment through `assignmentLanes` (same replace, add and remove rules and "Not moved" as resource timeline editing). Within the same column it moves and resizes as in the time grid. Empty-area drag create and time slot Enter create assign to that column's resource. Keyboard is the same as the time grid, with left/right going to the adjacent resource column instead of a day: in move mode, up/down move by snap (only the end with Shift), and left/right go to the adjacent resource. Left/right on time slots also go to the adjacent column. An occurrence of a recurring event asks which events to move ([one occurrence on another resource](#one-occurrence-on-another-resource)). Each column shades the time slots with no working minutes in that resource's `calendar` across the full column width. These are the same `nonWorkingRuns` time slots as the `resource-day` rows of the resource timeline, so a resource's row and column have the same non-working intervals. Resources without `calendar` or with a key not in `calendars`, and "Unassigned", use the scheduler `calendar`, and without it they work 24 hours a day and have no shading (same as resource timeline rows; see the work calendar row). Column virtualization: if columns would have to shrink below 120px to fit, the column width is fixed at 120px and the view scrolls horizontally. Then only the columns visible in the scroll window and within a 150px margin on each side are drawn (about 15 of 1,001 columns on a 1,280px screen). Column headers, all-day cells and time columns are drawn and removed together. The time gutter is pinned to the inline start side. Undrawn columns are still in the keyboard target list, so when arrows, `E` or left/right in move mode go to such a column, it scrolls into view, is drawn, and receives the focus or preview. Horizontal scroll is kept across redraws after a save. If the focused column scrolls away, focus goes to the grid and the grid becomes the Tab stop. Pressing arrows, Enter or Space there draws the Tab stop's column and returns focus (same method as resource timeline rows). The grid's `aria-colcount` is the total column count including the gutter, and each drawn cell has `aria-colindex`. When all columns fit, all columns are drawn and share the width |
| Free slots and overlap refusal | With `resources.slots` on, each resource timeline row and units view column paints the maximal intervals where the resource calendar (the scheduler `calendar` when it has none) is working and `capacity - units booked at that moment >= need` (`need` default 1) as light boxes under the events (`fs-sched-free`, `aria-hidden`, color `--fs-sched-free`). The computation is `flowact/scheduling` `freeRuns`, the same as Timeline view Workload mode `TimelineLoad.slots`. Bookings count every occurrence in the store per assignment through `loadItems` (the event's whole time, all-day calendar). Events of hidden groups and of other `member`s also count because they use the same person. With `resources.refuseOverlap` on, a pointer or keyboard move or resize that would book one of the event's assigned resources beyond `capacity` at some moment is not written, and `messages.overlap(title, resource, interval)` is announced (default `Not moved: Ev b would overlap on Person 0, Monday, March 16, 9:00 AM to 10:00 AM`, the interval is the first overlap). The check is `overlapOf`, and it excludes the moved occurrence itself. It applies to moves in every view. For a recurring event only the moved occurrence is checked. Create, editor save and other store writes are not blocked. Store-wide refusal is enabled by attaching `flowact/scheduling` `refuseOverlap` to the store. **That hook does not expand recurring events and books only the stored intervals, so a booking over a later occurrence of a series is saved.** If that hook throws `OverlapRefusal`, the refusal message for move, resize, create, editor save and delete is the same `messages.overlap(title, resource name, first overlap)` instead of `messages.refused`, and the editor stays open and keeps the input. All-day events book 24 hours of that day under both options (with a resource calendar, they overlap only within its working hours). The preview box before drop does not show the refusal |
| Recurring events | On drop, a "Only this event / This and following events / All events / Cancel" dialog. If `editOccurrence` refuses, the dialog shows the reason and nothing is written |
| Editor | With focus on an event, F2 or double click opens it as a modal dialog (a `preventDefault()` in `onOpen` stops the double click from opening it). A second press on an event that already has focus (the second touch, the click a screen reader sends) opens the same editor without a drag. A mouse still needs a double click. A screen reader's click has no pointer behind it, so its `detail` is 0, which tells it from a mouse click. Agenda rows and "+N more"/"+K" popover items open the same editor. The default editor has the title (read with `title` and written to the writer as `title`), time, an all-day switch and the recurrence rule. Time is the interval editor of `flowact/time-editor` (group name `dateField` or `timeField`, input names `startField`, `endField`), and a single-value record gets a single-value editor. Fields pass values read in `zone`, so date-only values get date inputs, and time values get the display zone and offset text (if the time field has an original zone different from the display zone, also that zone and offset. The start input gets the start field's zone, the end input the end field's, and the single-value editor that value field's, passed as time-editor `recordZone`). Values with the same wall clock whatever zone they are read in (notation without a zone) and function times get floating text. The floating check is also done per end with that end's field and passed to time-editor `floating` as `{ start, end }`. A date-only end shows as the last day, and an `endInclusive: false` field shows one day earlier and is written one day later. Empty inputs, partially entered values and an end before the start block saving and show the reason. A time equal to the read value is not written (`changedValue`). Changing the start also passes the shown end, so the end does not follow the start. The all-day switch exists only when the start is a function and `allDay` is read. Turning it on covers the days, and turning it off gives 9:00 to 10:00 on the first day. For time fields, whether the value is date-only decides all-day. With `fields.rrule`, a recurrence rule editor (legend `recurrenceField`) shows the series RRULE and EXDATE in the series zone. With `resources` the editor shows a resource field (`resourceField`), and with another scheduler holding a `member` on the same store a scheduler field (`memberField`). They are the way to move an event with presses and typing only, no drag (WCAG 2.5.7, 2.1.1). The resource field holds the row the event is first assigned to ("Unassigned" is the first option), and a move to the chosen row is judged by `laneField.move`, `canDrop`, and `resources.refuseOverlap` in the order a drag is. The scheduler field is judged by the receiving scheduler's own `readOnly`, `blocked`, and `canDrop`, which writes the key through its own `member.field.move`. A refusal writes nothing and keeps the editor open with the reason in its alert. The save writes the times and the place in one transaction, which one undo restores. An editor replaced through `editor` has neither field, so the app adds its own. A non-recurring event starts at no recurrence, and entering a rule makes it a series without a scope. An event assigned to resources passes the resource's `WorkCalendar` (merged with `mergeCalendars` when there are several) to mark non-working days. Time and rule input messages are changed through `timeEditorMessages`. With `dateGrid` (imported from `flowact/time-editor`), a date grid button attaches after the time inputs and also opens with Alt+ArrowDown. Grid rows start at the scheduler `weekStart` (default `'MO'`, passed converted to a number 0 to 6), and text and months follow `locale` and `calendarSystem`. The stored value of a chosen day is the same regardless of locale, `hourCycle` and `calendarSystem`. Without it, the grid code does not enter the bundle. The end date (UNTIL) input of the recurrence rule editor also gets a date grid with the same `dateGrid`, `locale`, `calendarSystem` and `weekStart` (the stored RRULE of a chosen day is the same regardless of locale and `calendarSystem`). For the date grid of the grid view cell editor, see the grid view row. Save writes only the keys whose value changed in the record the editor returned (compared with `sameValue`: Date by time, arrays and plain objects by entries, others by `Object.is`) in one transaction. Times are written through `fields`, so the original notation is kept. Delete deletes the event. For a recurring event, both Save and Delete show a scope dialog over the editor, and "Only this event" delete adds the original start to the series `exdate`. A Save that changed the rule shows only "This and following events" and "All events". The rule belongs to the series and cannot be written to one instance only. Cancel in the scope dialog returns to the editor with the edited values kept. Escape or Cancel closes without writing, and focus returns to the event (to "+N more" or "+K" if opened from a popover). Pressing Delete with focus on an event, without the editor, deletes through the same path (scope dialog for recurring events). Delete during a keyboard move does nothing. `editor` replaces the editor. The shape is the same as the Kanban card editor: `(el, { record, occurrence }) => { read(): Partial<R>; destroy?() }`. `record` is the record the event shows (for a series instance, the series record with that instance's times written) |
| Date sections | Passing `segmentedInput` (imported from `flowact/time-editor`) shows the date and time inputs of the default editor, its recurrence rule and the grid view as sections: the same text and keys in every browser, in the order, digits and clock of `locale`, `hourCycle` and `calendarSystem`. Without it the browser's own inputs show and the section code is not in the bundle. A calendar `Intl` writes with words or restarted years (`chinese`, `dangi`, `hebrew`, `japanese`) keeps the browser's input. Not passed to a replaced `editor` |
| Delete | Focus an event and press Delete. The time grid, month, agenda and popover items work the same. A recurring event asks for the scope (one, following, all) |
| Repeated wall time refusal | Writing the second occurrence of a time that occurs twice in the original zone (DST end) to a time field with wall clock notation (`isoLocalDateTime`, `minutes`, iCalendar `TZID`) makes the field write throw `AmbiguousTimeError`, and nothing is written. The message is `timeEditorMessages.ambiguousTime(zone)`. Editor save shows it in the error spot with the dialog left open, move, resize and create show it in the live region, and a recurring event's scope dialog shows it in that dialog's alert. A recurring event with a TZID defined only by VTIMEZONE is expanded in the display zone, so an instance can land on that second instant. That instance does not open the editor and announces the same message in the live region, and "Only this event" delete shows `timeEditorMessages.ambiguousDelete(zone)` in the scope dialog alert. Offset notation and epoch fields write the second occurrence |
| Save | Create, move, resize and recurrence edits are each one store transaction. One undo reverts it. An editor save with an end before the start is refused with `timeEditorMessages.endBeforeStart`, whichever editor is used; a record that was already so still takes edits of its other fields. A move reads the record's length at commit to set the end, so a length and other fields changed elsewhere during the move or scope dialog are kept. The preview also follows the changed length. An end set by resizing is written as is. If the start changes elsewhere, the move is cancelled. If the store refuses a write (a throw from the `beforeCommit` hook. By the `flowact/data` contract every hook throw is a refusal and the store stays unchanged), move, resize, create, drop between schedulers and delete write nothing, clear the preview, and announce `messages.refused` ("Not saved: the change to <title> was refused") through the live region. Focus stays on the event or time slot where the gesture left it. Editor Save writes first and closes after writing, so on refusal the editor stays open with the entered values, shows the same message in the editor alert, and focus is on Save. A throw from `write` itself (a duplicate id returned by `create`, etc.) is a defect, not a refusal, and goes out as a page error |
| ARIA | The time grid and month are `role=grid` (weekday columnheaders, cell gridcells, today `aria-current=date`). Events are buttons, named with title, date and time, and recurrence description (for example "Standup, Monday, March 16, 9:00 AM to 9:30 AM, repeats weekly on Monday"). All visible text is included in the name (WCAG 2.5.3). "+K" has `aria-haspopup=dialog` and is named "+3 more events, Monday, March 16, 9:00 AM to 11:00 AM". Time slots are buttons named "Time slot, Monday, March 16, 9:00 AM to 9:15 AM". Agenda is `role=list` with `aria-setsize`/`aria-posinset`. The resource timeline is `role=grid` with `aria-rowcount` (all rows + header row), `aria-rowindex` per row, resource name rowheaders and gridcells holding events. The row's resource name is appended to event names. If the Tab stop row leaves the DOM through scroll, the grid itself becomes the stop, and arrows or Enter return to the stop |

After the first draw, each store change re-expands and redraws only the visible range. `editOccurrence` moving a calendar rule to another day (about 55 to 65ms) is called once on drop, not on every pointermove.

## Description box

`tooltip` draws the description box of the event the pointer rests on, or of the one the keyboard holds. Without it there is no box, and the event's `title` attribute and accessible name are the ones they were. The shape is `eventContent`'s, `(box, ctx) => { update, destroy }`, and `ctx` is a `SchedulerTooltipContext` (the record, the `occurrence`, the `surface`, and the `anchor`).

- `box` is the Scheduler's own `popover="manual"` element. The top layer draws it over a scrolling container and over a modal `<dialog>`, and it does not close the "+K" list the view uses.
- It goes after the event in the reading direction, before it where it would not fit, and then inside the viewport. Right to left turns that around.
- A pointer that rests 0.3 s opens it, and it closes 0.15 s after the pointer has left both the event and the box. In between the pointer can cross to the box (WCAG 1.4.13).
- The keyboard opens it as soon as the focus arrives `:focus-visible`. While it is open the event's `aria-describedby` names the box, and the box is a `role="tooltip"`.
- Escape closes the box, moves no focus, and stops there. The next Escape is the view's.
- A press, a drag, a keyboard move, the event scrolling out of view, a reuse for another event, a delete, and destroying the view all close it. A changed record calls `update` with the box still open.
- Touch opens none. A 0.5 s press is already the gesture that picks an event up.
- To open its own kit's box instead (Radix, Floating UI and others), an app leaves `box` empty. An empty box is hidden, `ctx.anchor` is what to attach to, the factory call is the open, and `destroy` is the close.
- The wrappers take it as they take other content. A React `renderTooltip` prop, a Vue `tooltip` slot, a Svelte `tooltip` snippet, an Angular `<ng-template fsSchedulerTooltip>`.

## A list inside the edit dialog

The event editor opens in a modal `dialog` (`showModal()`). A modal dialog paints in the browser's top layer and makes the rest of the page inert. So when another UI kit's select or popover draws its list under `body`, as most do by default, that list sits behind the dialog and takes neither pointer nor focus. Draw the list inside the dialog instead.

```ts
createScheduler(container, {
  ...options,
  editor: (el, { record }) => {
    // el is inside the dialog, so that dialog is the container to hand the kit.
    const select = mySelect({ value: record.title, container: el.closest('dialog') });
    return { read: () => ({ title: select.value }), destroy: () => select.destroy() };
  },
});
```

| Item | Behaviour |
|---|---|
| Where to draw | The `el` the factory is given is inside the dialog, so pass `el.closest('dialog')` as the kit's container option (`container` of Radix `Select.Portal`, `root` of Floating UI `FloatingPortal`). `el` itself works too. Outside the dialog, or `body`, does not. A kit with no option for choosing that container cannot follow this recipe |
| Escape | The dialog ends the edit on Escape, unless a `keydown` listener prevents the default (`event.preventDefault()`). With a kit that does so while its list is open, the first Escape closes only the list and the second closes the dialog. Stopping propagation alone (`stopPropagation()`) does not help: the browser closes the dialog itself, so the list and the edit close together |
| focus | Use a kit that returns focus to the control that opened the list when it closes. The scheduler does not read focus moves, so a kit that drops focus on `body` neither saves nor closes, but it loses the keyboard |
| Value | The editor holds the chosen value and returns it from `read()`. The write happens once, on Save |
| Native validity | Save refuses with the browser's own message when the dialog holds an `input`, `select`, or `textarea` that is `:invalid`. A hidden native control a kit draws inside the list counts too |
| Wrappers | React, Vue, Angular, and Svelte editor components render inside the same element, so the rule is the same. In React, hold the container in state (`useState<HTMLElement \| null>`) rather than a ref, so the first render after mount sees it |

## Period mode

```ts
const connection = connect(store, provider, { getId: (r) => r.id });   // provider has loadPeriod
createScheduler(container, { store, fields, writer, title, zone: 'Asia/Seoul', connection });
```

- With `connection.period` (when the provider has `loadPeriod`), the scheduler is in period mode. A full-load connection or no connection is local mode.
- On the first draw and on each move (Today, previous, next, view switch, `setView`, `setDate`), the visible range is requested with `period(range, zone, overlaps)`. When that range arrives, one view length before and after (the ranges the previous and next buttons would show) are requested next, so a one-step move does not wait. The data layer does not request received intervals or intervals in progress again.
- `overlaps` is the scheduler's own rule for choosing events to draw (`eventOccurrences` yields at least one occurrence in that range), and it reads time fields with the scheduler `zone`. A recurring series overlaps only when it has an instance in that range. An exception record that removes an occurrence (`instanceRemoved`) draws nothing, so it overlaps by its own `start` and `end`. So when the response for a range holding that time lacks it, it leaves the store and the occurrence is drawn again. When its own time lies in another range than the original occurrence, a response for the original occurrence's range alone does not drop it. The zone is fixed at creation, so a zone change recreates the scheduler, and the data layer aborts the previous zone's requests.
- While the visible range loads, the view area is `aria-busy="true"` and the header shows `Loading events…`. On failure, the header shows `Events did not load: <error>` and a `Retry` button, and the live region reads the error. Retry requests the same range again. Moving to another range clears the error, and a failed interval is requested again when shown again. Failures of the adjacent ranges are not shown, and those ranges are requested again when shown. If a state change removes the focused Retry, focus goes to the view's Tab stop.
- Requests of previous moves are not aborted. Their responses enter the store, so going back draws at once without a new request, but late responses or failures do not change the busy and error display of the current range.
- Layout is the same as local mode. Events of the visible range among the records in the store are drawn.

## Longer resource timelines

The resource timeline also goes over two weeks (`'resource-two-weeks'`), a calendar month (`'resource-month'`), and a range and cells of your own (`'resource-period'`). Here three people are planned over four weeks in cells of a week. The page holds `<div id="app" style="height: 360px"></div>`.

```ts
import { createStore } from 'flowact/data';
import { wallTime, type WallTime } from 'flowact/recurrence';
import { assignmentField, type Assignment } from 'flowact/scheduling';
import { createScheduler, startOfWeek } from 'flowact/scheduler';
import { isoLocalDateTime, keyField } from 'flowact/time';

interface Visit { id: string; title: string; start: string; end: string; who: Assignment[] }
const WEEK = 7 * 86_400_000;

createScheduler(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<Visit>({
    getId: (visit) => visit.id,
    records: [{ id: '1', title: 'Site visit', start: '2027-03-02T09:00', end: '2027-03-05T17:00', who: [{ resource: 'ann' }] }],
  }),
  fields: { start: keyField<Visit>('start', isoLocalDateTime), end: keyField<Visit>('end', isoLocalDateTime) },
  title: (visit) => visit.title,
  writer: { write: (visit, { title = visit.title }) => ({ ...visit, title }), newId: () => crypto.randomUUID() },
  date: wallTime(2027, 3, 2),
  resources: {
    records: createStore({ getId: (person) => person.id, records: [{ id: 'ann', name: 'Ann' }, { id: 'bo', name: 'Bo' }, { id: 'eve', name: 'Eve' }] }),
    assignments: assignmentField<Visit>('who'),
    name: (person) => person.name,
  },
  view: 'resource-period',
  views: ['resource-week', 'resource-two-weeks', 'resource-month', 'resource-period'],
  resourcePeriod: {
    range: (date, weekStart) => {
      const from = startOfWeek(date, weekStart);
      return { from, to: (from + 4 * WEEK) as WallTime };
    },
    step: { unit: 'week' },
  },
});
```

| `resourcePeriod` | What it does |
|---|---|
| `range` | The days to show, as `period` gives them: `[from, to)` at midnight, holding the date. Previous and next go to the range beside this one |
| `step` | One cell: `{ unit, step? }` with `minute`, `hour`, `day`, `week`, `month`, `quarter` or `year`, as in `flowact/timeline` |
| `minCellWidth` | The least width of a cell in px. The cells fill the pane, and past this width the pane scrolls across. Default 40 for hours, else 48 |

- Two weeks start on `weekStart`, and a month is the month alone without the days around it. Their cells are days of 48px or more.
- A row over the cells names what their own labels leave out: the day over hours, the month over weeks or over the days of more than a month, the year over months. The PDF, the picture and the SVG have it too.
- In cells shorter than a day, a drag and the arrow keys go by `snapMinutes`. In cells of a day or longer they go by whole days and keep the time of day.
- `resources.fillDays` draws an event over whole days in every one of these views whose cells are days or longer. Totals of a resource group count the events of each cell.
- Without `views`, a button for two weeks or a month shows only if `view` or `narrow` names that view, and one for your own range shows if `resourcePeriod` is given.
- A new `range` function in `resourcePeriod` makes a new scheduler in React, Vue, Svelte and Angular. Keep the function outside the render.

## Months of any length, and a month for a phone

Each is an option of its own. A scheduler without them looks and works as before.

### A number of weeks

`monthWeeks: 2` makes the month view two weeks, starting with the week of the date, in place of a calendar month. Any whole number from 1 works; another value throws RangeError.

- Previous and next go as many weeks as are shown. The title names the range, such as "Mar 23 to Apr 5, 2026" in the locale's own form, and the view button says "2 weeks" (`messages.weeks`).
- The name of the month stands on the first day and on each first of a month, and no day is outside the month.
- Without `maxLanes`, a week shows as many events as fit in it. With `maxLanes`, it shows that many at most.
- Keys, drags, locked events, and `hiddenWeekdays` are those of the month view. `connection` is asked for the weeks shown, and `schedulerScene`, `schedulerSheet`, and `schedulerFirstView` have the same weeks.
- The date is the only state to save: pass it back as `date` with the same `monthWeeks`.

`viewRange` and `stepDate` take `monthWeeks` too, and `monthGrid` takes `weeks` next to `date`.

### A drag over the edge

With `turnAtEdge: true`, an event dragged in the month view and held at the bottom edge goes on to the next range, and held at the top edge or over the weekday names to the previous one. A line marks the edge meanwhile. Held on, the drag goes over one range after the other. Resizing an event and dragging out a new one do the same, with a mouse or with a finger.

- `turnAtEdge: { delay: 1000 }` sets how long the drag is held first, in ms. The default is 700.
- Weeks that do not fit and scroll are scrolled to their end first.
- A move, resize, or new event by keys goes over the edge with the step that leaves the range, and the live region says the new range.
- Escape brings back the range from before, its scroll, and the focus. So does a drop that is refused, and the Cancel of the dialog for a repeating event.
- `onDateChange` is called once, after the drop, and not after a cancel. Ranges on the way are loaded with `connection` as if they were navigated to.
- An event dragged in from outside the scheduler does not turn the range.

### A month that goes on

`monthScroll: schedulerMonthScroll()` makes the month view one calendar that scrolls: the weeks follow each other up and down without an end, and an event is dragged from one month into another by scrolling on.

```ts
import { createScheduler, schedulerMonthScroll } from 'flowact/scheduler';

createScheduler(container, {
  ...options,
  view: 'month',
  monthScroll: schedulerMonthScroll(),
});
```

- `schedulerMonthScroll({ weeks: 4 })` sets how many weeks fill the height, a whole number from 1. The default is 6. A week stays high enough for one event, or for `maxLanes` of them when that is given; without it, as many as fit are shown.
- In a wrapper, call `schedulerMonthScroll()` once outside the component, as its result is a function.
- The title and `getDate()` follow the month in the middle of the view. Once the scroll comes to rest, the live region says the month and `onDateChange` is called with its first day. Previous, next, Today, and `setDate` scroll to the month they name, and a date that is set stays the date until another month is in the middle.
- The date is the only state to save: pass it back as `date`, and the view opens on that month from its first week.
- A line stands over the first days of each month, and its first day shown has the month's name. A screen reader hears the month and the year with that day.
- Keys are those of the month view, and go on past every week. Page Up and Page Down go to the same day of another month. E, and Left and Right on an event, look up to a year ahead for the next event. When the week with the focus is scrolled out of the page, the calendar itself keeps the focus, and an arrow key goes back to where it was.
- A drag, a resize, or a new event held near the top or bottom edge scrolls on, and a step by keys takes the view along. It is one undo step, and Escape brings back the view, its scroll, and the focus. `onDateChange` is called after the drop. `turnAtEdge` is not needed and does nothing here.
- Several selected events move or are deleted together when their weeks are in view or within about four weeks of it. As in the month view, one that is not drawn is left out.
- `connection` is asked for the months in view and one on each side, once for each such range. Months that only fly by are left out.
- `getRange()`, print, `schedulerScene`, `schedulerSheet`, and `schedulerFirstView` have one month: the one in the title, in whole weeks, as in a month view that does not scroll. For a longer picture, draw the months one after the other with `setDate`.
- `monthWeeks` cannot be given with it and throws TypeError.

Only the weeks in view and about four on each side are in the page, so its size does not grow with the scroll. With 10,000 events in the store, five years were scrolled at 60 px a frame:

| | Chrome | Firefox | WebKit |
|---|---|---|---|
| Longest draw, script and layout | 6 ms | 18 ms | 14 ms |
| Longest frame | 17 ms | 50 ms | 34 ms |
| Frames at or under | 17 ms in 95 of 100 | 17 ms in 95 of 100 | 19 ms in 95 of 100 |
| DOM elements before, and after five years | 1,538 and 1,644 | 1,644 and 1,644 | 2,169 and 2,169 |

How it was measured: `10,000 events: the frames and the DOM of five years` in `apps/demo/test/scheduler-month-scroll.test.mjs`, on an Apple M1 Pro that ran other work at the same time, with a headless browser, a view of 1,000 by 700 px, and about 32 events a week. A frame is the time between two animation frames, and a draw is the scroll handler with the layout it leads to. Firefox without the other work had no frame over 18 ms.

### A month for a phone

`monthList: schedulerMonthList()` adds the `'month-list'` view: a small month whose days are marked where they have events, and under it the events of the chosen day. Use it as `view`, or only where there is little room:

```ts
import { createScheduler, schedulerMonthList } from 'flowact/scheduler';

createScheduler(container, {
  ...options,
  view: 'month',
  monthList: schedulerMonthList({ marks: 'count' }),
  narrow: { width: 600, view: 'month-list' },
});
```

| Option | What it does |
|---|---|
| `marks: 'dots'` | Up to three dots in the colors of the day's first events, and "+" when there are more. The default |
| `marks: 'count'` | The number of events |
| `marks: 'shade'` | A shade of the event color, darker with more events. With forced colors the number shows in its place |
| `steps` | For `'shade'`, the number of events each shade begins at. Default `[1, 3, 6, 10]` |

- In a wrapper, call `schedulerMonthList()` once outside the component, as its result is a function.
- The chosen day is the scheduler's date. Choosing one calls `onDateChange`, and the date and the view are all there is to save.
- Each day is named with its number of events, such as "Monday, March 16, 2 events". The arrow keys choose a day, Home and End the ends of its week, and Page Up and Page Down the same day of another month. A step past the month goes on to the next. Enter goes into the list, where the keys are those of the agenda, and Escape goes back to the day.
- The New event button starts on the chosen day. When an event is written to another day of the month, the list goes there.
- It always shows a calendar month, whatever `monthWeeks` is. Events are not dragged in it.
- `schedulerScene` draws the events of the whole month as the agenda does, and with `visible: true` those of the chosen day. The small month itself is not drawn. `schedulerSheet` has the month.

## Days and resources as columns

The `'units-period'` view is a time grid with a column for each resource on each day, under two header rows. Each day stands over its resources, or each resource over its days. Here two rooms are booked over a fair of two days. The page holds `<div id="app" style="height: 480px"></div>`.

```ts
import { createStore } from 'flowact/data';
import { wallTime } from 'flowact/recurrence';
import { assignmentField, type Assignment } from 'flowact/scheduling';
import { createScheduler } from 'flowact/scheduler';
import { isoLocalDateTime, keyField } from 'flowact/time';

interface Talk { id: string; title: string; start: string; end: string; room: Assignment[] }
const fair = [wallTime(2027, 3, 3), wallTime(2027, 3, 5)];

createScheduler(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<Talk>({
    getId: (talk) => talk.id,
    records: [{ id: '1', title: 'Opening', start: '2027-03-03T09:00', end: '2027-03-03T10:00', room: [{ resource: 'hall' }] }],
  }),
  fields: { start: keyField<Talk>('start', isoLocalDateTime), end: keyField<Talk>('end', isoLocalDateTime) },
  title: (talk) => talk.title,
  writer: { write: (talk, { title = talk.title }) => ({ ...talk, title }), newId: () => crypto.randomUUID() },
  date: fair[0]!,
  resources: {
    records: createStore({ getId: (room) => room.id, records: [{ id: 'hall', name: 'Hall' }, { id: 'lab', name: 'Lab' }] }),
    assignments: assignmentField<Talk>('room'),
    name: (room) => room.name,
  },
  view: 'units-period',
  unitsPeriod: { order: 'date', showDay: (day) => fair.includes(day) },
});
```

| `unitsPeriod` | What it does |
|---|---|
| `range` | The days to show, as `period` gives them. Default the week |
| `showDay` | Keeps the days of the range it answers true for, given each one's midnight. `hiddenWeekdays` takes days out as well. Default all |
| `order` | `'date'` puts each day over its resources, `'resource'` puts each resource over its days. Default `'date'` |
| `hideEmpty` | Leaves out the resources with no event on the shown days. "Unassigned" goes too while another column is drawn. Default false |
| `minColumnWidth` | The least width of a column in px. The columns fill the pane, and past this width the pane scrolls across. Default 120 |

- `{}` turns the view on with every default. Without `unitsPeriod` there is no view and no button.
- A drag goes to another day, another resource and another time at once, in one transaction, so one undo takes it back. An event with several resources changes only the one of the column it was taken from.
- Left and Right step through the columns, and with Control or Command they go to the same column of the next day, or of the next resource in resource order. This holds for the time slot and, after Enter, for the event being moved. Up and Down change the time and stop at the ends of the day. To reach another day, go to another column.
- A column header is read with both of its parts, as in "Hana Seo, Tuesday, March 17, 2026". The header over several columns is a `columnheader` with `aria-colspan`.
- With `resources.parent` a row of headers names the group over its resources. Groups are not folded here.
- An all-day event or an event past midnight has a box in the column of each day it reaches. The length of an all-day event is changed in the editor.
- Only the columns in sight are drawn. The PDF, the picture and the SVG have all of them, with the header rows.
- A new `range` or `showDay` function makes a new scheduler in React, Vue, Svelte and Angular. Keep the functions outside the render.

## Resource headers

A resource is shown by its name. `resourceContent` draws more in its place, such as a picture and a role, and `resources.columns` puts text columns beside the names. The page holds `<div id="app" style="height: 360px"></div>`.

```ts
import { createStore } from 'flowact/data';
import { wallTime } from 'flowact/recurrence';
import { assignmentField, type Assignment } from 'flowact/scheduling';
import { createScheduler } from 'flowact/scheduler';
import { isoLocalDateTime, keyField } from 'flowact/time';

interface Shift { id: string; title: string; start: string; end: string; who: Assignment[] }
interface Person { id: string; name: string; role: string; rate: number }

createScheduler<Shift, Person>(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<Shift>({
    getId: (shift) => shift.id,
    records: [{ id: '1', title: 'Front desk', start: '2027-03-02T09:00', end: '2027-03-02T17:00', who: [{ resource: 'ann' }] }],
  }),
  fields: { start: keyField<Shift>('start', isoLocalDateTime), end: keyField<Shift>('end', isoLocalDateTime) },
  title: (shift) => shift.title,
  writer: { write: (shift, { title = shift.title }) => ({ ...shift, title }), newId: () => crypto.randomUUID() },
  date: wallTime(2027, 3, 2),
  view: 'resource-week',
  resources: {
    records: createStore<Person>({ getId: (person) => person.id, records: [{ id: 'ann', name: 'Ann Lee', role: 'Nurse', rate: 52 }, { id: 'bo', name: 'Bo Park', role: 'Doctor', rate: 95 }] }),
    assignments: assignmentField<Shift>('who'),
    name: (person) => person.name,
    columns: [{ header: 'Rate', width: 64, text: (person) => `$${person.rate}` }],
    minRowHeight: 44,
  },
  resourceContent: (el, first) => {
    const name = el.appendChild(document.createElement('strong'));
    const role = el.appendChild(document.createElement('div'));
    const update = ({ resource }: typeof first) => {
      name.textContent = resource.name;
      role.textContent = resource.role;
    };
    update(first);
    return { update, destroy() {} };
  },
});
```

`resourceContent` gets the element and `{ resource, id, surface }`, and returns `update` and `destroy`, as `eventContent` does. `surface` is `'timeline'` for a row header and `'units'` for a column header. In the framework packages it is a template:

| Package | Template |
|---|---|
| React | `renderResource={({ resource }) => <Person person={resource} />}` |
| Vue | `<template #resource="{ resource }">` |
| Svelte | `{#snippet resource({ resource })}` |
| Angular | `<ng-template fsSchedulerResource let-resource>` |

- What is drawn is hidden from a screen reader, which hears `resources.name`. Put no button or link in it. In a group it sits in the button that folds the group.
- Columns are in the resource timelines only: the units and units-period views have one head per column and no place beside it. Each cell is a `gridcell` after the name, and `aria-colcount` counts them. `width` is 80 by default.
- The name cell is 160px wide, and it and the columns stay in place while the time axis scrolls. On a narrow screen they cover that much of the axis, so use fewer columns there.
- `minRowHeight` is the least height of a resource timeline row. Without it a row is as high as its events need, and taller content is cut. A head of the units view grows with its content.
- "Unassigned" keeps its text and has empty column cells.
- The box has the direction of the page, so a picture stands at its start. In a right-to-left page a long name in Latin letters would lose its beginning: give the element of the name `dir="auto"`, `display: block`, `overflow: hidden` and `text-overflow: ellipsis`, and it loses its end.
- In the output, the columns are drawn as on screen. A scene holds no HTML, so a resource is its name there, or what the `resource` option of `schedulerScene` draws: it gets `{ resource, id, surface, box }` and returns scene items, as `event` does.

## Links between events

An event can wait for another one. `schedulerLinks` draws a line for each such link in the resource timelines and in `day-timeline`, and lets the user make and delete them. It is an import of its own, so a scheduler without it stays as small as it was. The page holds `<div id="app" style="height: 360px"></div>`.

```ts
import { createStore } from 'flowact/data';
import { wallTime } from 'flowact/recurrence';
import { assignmentField, type Assignment, type Predecessor } from 'flowact/scheduling';
import { createScheduler, schedulerLinks } from 'flowact/scheduler';
import { isoLocalDateTime, keyField } from 'flowact/time';

interface Visit { id: string; title: string; start: string; end: string; who: Assignment[]; after?: Predecessor[] }

createScheduler(document.querySelector<HTMLElement>('#app')!, {
  store: createStore<Visit>({
    getId: (visit) => visit.id,
    records: [
      { id: '1', title: 'Survey', start: '2027-03-02T09:00', end: '2027-03-02T11:00', who: [{ resource: 'ann' }] },
      { id: '2', title: 'Install', start: '2027-03-02T13:00', end: '2027-03-02T16:00', who: [{ resource: 'bo' }], after: [{ source: '1' }] },
    ],
  }),
  fields: { start: keyField<Visit>('start', isoLocalDateTime), end: keyField<Visit>('end', isoLocalDateTime), predecessors: 'after' },
  title: (visit) => visit.title,
  writer: { write: (visit, { title = visit.title }) => ({ ...visit, title }), newId: () => crypto.randomUUID() },
  date: wallTime(2027, 3, 2),
  resources: {
    records: createStore({ getId: (person) => person.id, records: [{ id: 'ann', name: 'Ann' }, { id: 'bo', name: 'Bo' }] }),
    assignments: assignmentField<Visit>('who'),
    name: (person) => person.name,
  },
  view: 'resource-day',
  links: schedulerLinks,
  canLink: ({ source, target }) => source.id !== '2' || target.id !== '1',
  onLinkSelectionChange: ({ ids }) => console.log(ids),
});
```

**A link moves no event.** The scheduler draws and edits links. To place tasks by their links, use the [Gantt](https://github.com/flowaction/flowact/blob/main/packages/gantt/README.md) or the scheduling functions of [`flowact/scheduling`](https://github.com/flowaction/flowact/blob/main/packages/scheduling/README.md).

| Part | What it does |
|---|---|
| `fields.predecessors` | The events this one waits for, in the shape the Gantt has: `{ source, type?, lag?, lagUnit? }[]` with `type` `FS` (the default), `SS`, `FF` or `SF`. A key or a `RecordField` lets the user make and delete links. A function only draws them |
| Make one by pointer | Two round handles show at the ends of the event under the pointer. Drag one to another event; the end of it nearer to the pointer gives the type. By touch, tap an event to select it, then hold a handle until it lifts and drag |
| Make one by keys | L on an event starts a link. Up and Down go to the next event, Page Up and Page Down to one in another row, Left and Right change the type, Enter saves, Escape cancels |
| Choose and delete | Click a line, or press K and Shift+K on an event for its next and previous link. Ctrl/Cmd+click adds one. Delete or the button on the line deletes the chosen links, Escape lets them go |
| `canLink` | Returns false to refuse a link from `source` to `target` of `type`. The dragged line then turns to the danger color with the reason beside it, and nothing is written |
| Refused without asking | A link of an event to itself, a second one of the same type between the same two, one that closes a loop, and one into an event that is read only. `readOnly: true` takes the handles and the keys away |
| `onLinkSelectionChange({ ids })` | The links the user chose, `linkSelectionChange` in Vue and Angular. An id is `<target id>:<index in its predecessors>`. `getLinkSelection()` and `setLinkSelection(ids)` read and set them |
| Undo | A new link is one store transaction, and so is a delete of several |
| Screen reader | The name of an event says what it depends on and what follows it. Each step, save, refusal and delete is read out |
| Output | `schedulerScene` draws the same lines, so the PDF, the picture and the SVG have them |
| Texts, color | `messages` also takes the entries of `DEFAULT_LINK_MESSAGES`. The line is `--fs-sched-link`, else `--fs-time-dependency` |

Which events a line joins:

- A link belongs to the record. One to or from a repeating event is for the whole series, and is drawn at the earliest occurrence on the screen. An occurrence edited on its own is a record of its own, which starts with the links of the series and can then have others.
- An event outside the shown range, under a folded group, behind a "+K", or left out by `filter` has no box, so its line is not drawn. The link stays in the data.
- An event assigned to several resources is joined in the first row it is drawn in. In `day-timeline`, an event over several days is entered on its first day and left on its last.
- The day, week, month, year, units, agenda and grid views have no time axis across, so they draw no links.

## Recurring event exceptions

Follows the RFC 5545 RECURRENCE-ID method (https://www.rfc-editor.org/rfc/rfc5545#section-3.8.4.4).

| Target | Representation |
|---|---|
| Series | A record with `rrule` or `rdate`. `start` is DTSTART, `end - start` is the instance length. An occurrence whose end `instanceEnd` gives uses that end |
| Delete one instance | Add the original start to the series `exdate`. If that instance has an exception record, delete it |
| Cancelled instance | When `instanceRemoved` of an exception record is true, that occurrence is taken out and the exception record is not drawn either (an iCalendar `STATUS:CANCELLED` override, https://www.rfc-editor.org/rfc/rfc5546#section-3.2.5). An all-instances edit or a this-and-following edit keeps that record as any other exception, so the occurrence stays out. Period mode treats this record as overlapping a range by its own time (Period mode section) |
| Edit one instance | A new exception record. `recurrenceId: { series, start: original start }`, no `rrule`. If it is already an exception record, update that record |
| Edit this and following instances | Cut the series just before that instance (`UNTIL` = 1 second before the original start; if it was COUNT, the remaining count becomes the COUNT of the new series). A new series starts at the edited instance. Exception records from the cut point on go to the new series |
| Edit all instances | Move all instances by (start after edit - original start). The date and time parts of DTSTART, EXDATE, RDATE, UNTIL and RRULE move together, and length and other fields take the edit result. If the wall clock length of the edited occurrence is unchanged, each occurrence keeps its own length (series length, `instanceEnd`). Exception records stay (see Exceptions under a series edit) |
| Delete following, delete all | Only cut, or delete the series and all exception records. On the first instance, "following" equals "all" |

### Exceptions under a series edit

An all-instances edit, and a this-and-following edit for the instances it covers, keep the exception records of the series. Each still stands for the same instance: its `recurrenceId` start moves as far as the series does.

- An exception still at its original start moves with the series. It takes the new length unless it has a length of its own.
- An exception at a time of its own stays at that time.
- Of the other fields, one the edit changed is written to each exception that still had the series' value. An exception whose title was changed on its own keeps its title. Fields are compared as the top-level keys of the record, so an iCalendar record, which holds its lines under one key, keeps all of its own.
- A new repeat rule or skipped date removes the exceptions whose instance it leaves out, as it removes those instances. "Does not repeat" leaves out all of them. The scope dialog first says how many (`messages.exceptionsLost`) and writes only when the same choice is pressed again. `editOccurrence` returns them as `remove` ops.
- An edit made from an exception gives the series only the fields it changed. The series moves only when the edit changed the start of the exception.

The whole edit is one transaction, so one undo takes it back. An exception whose `recurrenceId` changes is written as a remove and an add in that transaction, because the id of an iCalendar record holds its `RECURRENCE-ID`.

### One occurrence on another resource

A drag to another row or column, Up and Down (Left and Right in the units view) after Enter, and the resource field of the editor move an occurrence of a series to another resource. The dialog asks which events to move, as for a change of time. "Only this event" writes one exception record, so one undo takes it back.

What the app has to store:

- The exception as a record of its own, beside the series. It is a copy of the series record with its own id, times and assignments.
- Its `recurrenceId` (`{ series, start }`, with the original start), which is what takes the occurrence out of the series. `writer.write` gets it together with `id`, and `rrule: null` and `exdate: null`, which it has to clear in the copy. `fields.recurrenceId` reads it back.
- Its assignments. A backend that keeps assignments in a table of their own needs rows for the exception's id, not only for the series.

A later "All events" or "This and following events" edit of the series keeps the exception and its own resource.

An iCalendar file has no field for a resource id, so `flowact/icalendar` reads and writes none by itself. Every line of an event goes through an edit and an export, so an assignment field over a line of your choice is enough. Here it is the standard `RESOURCES` line, one for each resource:

```ts
import type { IcsRecord } from 'flowact/icalendar';
import type { AssignmentField } from 'flowact/scheduling';

const isResource = (line: string) => /^RESOURCES[;:]/i.test(line);
export const assignments: AssignmentField<IcsRecord> = {
  read: (r) => r.properties.filter(isResource).map((line) => ({ resource: line.slice(line.indexOf(':') + 1) })),
  write: (r, list) => ({ ...r, properties: [...r.properties.filter((line) => !isResource(line)), ...list.map((a) => `RESOURCES:${a.resource}`)] }),
};
```

The ids must hold no comma, semicolon, backslash or line break, which that format gives a meaning. The file then holds the series and a second `VEVENT` with the same `UID`, a `RECURRENCE-ID` and its own `RESOURCES`. Other calendar apps show the occurrence, and may not show the resource.

### RRULE handling when moving a series

Contract: `all` must equal exactly the result of moving every original instance by delta, and `following` must equal exactly the result of keeping the earlier part as is and moving from that instance onward by delta. If this cannot be expressed as an RRULE, `{ kind: 'unshiftable-rule' }` is returned and no patch is made. For a series where `fields.rdate` returns values, `following` edits (including rule changes) and deletes after the first instance are refused with `{ kind: 'rdate' }`. A cut rewrites only RRULE and EXDATE, so RDATEs would stay in the old series (RDATE occurrences after the cut point are not removed) or be duplicated into the new series. An `all` edit (including rule changes) moves RDATEs by the same difference as RRULE occurrences (series zone wall clock) and writes them as `rdate`. An `all` that removes the rule also removes RDATEs. `following` on the first instance equals `all`. `this` edits and deletes work on RDATE occurrences too (RECURRENCE-ID, EXDATE). The DOM view shows `messages.rdateRefused` in the scope dialog for this refusal.

| Part | How it moves |
|---|---|
| BYDAY weekdays | Rotate the weekdays by the number of days DTSTART moved (MO,WE + 1 day = TU,TH) |
| BYDAY ordinal (2TU) | Change the ordinal only for multiples of 7 days (2TU + 7 days = 3TU). Otherwise check the candidate with only the weekday rotated (2TU + 1 day is refused) |
| BYMONTHDAY, BYYEARDAY | Add the number of days. Refused if the sign changes or the value leaves the range (BYMONTHDAY=31 + 1 day) |
| BYMONTH, BYWEEKNO, BYSETPOS | Keep as is and check |
| BYHOUR, BYMINUTE | Shift the list of times within the day by delta. If it crosses midnight, check that it matches the date parts |

Check: the candidate rule and the original rule (moved by delta) are expanded together and accepted only if equal. The expansion length is the first period plus one recurrence cycle. If the rule reads only weekdays and times, the cycle is the length where INTERVAL units align with weeks (INTERVAL weeks for WEEKLY, lcm(INTERVAL, 7) days for DAILY). If FREQ is MONTHLY or YEARLY, or BYMONTH, BYMONTHDAY, BYYEARDAY or BYWEEKNO is present, it is the Gregorian calendar cycle (400 years = 146097 days, also aligned to weeks) aligned with INTERVAL. After the first period both rules repeat the same shape on this cycle, so if that span is equal, the rest is equal too. An example missed with less than 400 years: moving Feb 28 every 4 years from 2028 by one day equals Feb 29 up to 2096 and first diverges in 2100 (a common year). A series ending by COUNT or UNTIL is expanded only to its end. A UTC UNTIL adds delta in UTC, so the last instance can change with DST, and the comparison runs to the end.

An `all` edit that moves only the time within the same day is accepted without a check when there is no BYHOUR, BYMINUTE, sub-daily FREQ or UTC UNTIL, because the date set then depends only on the DTSTART date.

Series-level edits keep the exceptions of the instances the series still has. Deletes and a new rule discard those of the instances that go. Exceptions are kept as separate records linked by the original start. Deletes are kept as EXDATE.

## Layout rules

| Item | Rule |
|---|---|
| View kinds | day, week, week agenda, day timeline, month, year, agenda, grid, units, units-period, period, resource-day, resource-week, resource-two-weeks, resource-month, resource-period |
| Time grid targets | Events that are not all-day and shorter than a day. The rest (all-day, a day or longer) stack as lanes in the all-day row at the top |
| Events crossing midnight | Split by date in the time grid and placed on each day |
| Overlap layout | Items that overlap directly or through a chain form a cluster. In start order, each item goes into the first free column, and the cluster's column count is the maximum number of simultaneous overlaps |
| Overlap cap | A cluster with more columns than `maxColumns` hides the items from column `maxColumns - 1` on and gathers them into `more`, one per cluster (from the first start of the hidden items to the last drawn end, column `maxColumns - 1`). Visible items have `columns` = `maxColumns`. An item placed in column k found all k columns before it occupied when it started, so at each hidden item at least `maxColumns` items overlap at once |
| Minimum height | Items shorter than `minDuration` are treated as that length for the overlap computation |
| Month cell limit | Segments in lanes at `maxLanes` or above are hidden, and each cell counts its hidden ones (`more`) |
| All-day lane limit | Segments in lanes at `maxAllDayLanes` of `timeGrid` or above stay in `allDay` with their lanes, and each shown day counts them in `allDayMore`. `allDayLanes` is the lane count before the limit |
| Hidden weekdays | With `hiddenWeekdays`, all-day and month segments are clipped to the visible days and span from the first visible day to the last visible day. `day` is the first visible day, `span` the day count including hidden days in between. No visible day means no segment. `continuesBefore` and `continuesAfter` mark the clipped side. Hidden day `columns` and `more` in the time grid are empty lists, and `more` of hidden month cells is 0 |
| Month range | From the week containing the first day of the month (in the calendar of the date format and calendar row) to the week containing its last day. The week start weekday is configurable |
| Agenda | For each date in the range, the occurrences covering that day in start order. Multi-day events appear every day |
| Resource rows | The same occurrence goes in every row `rowsOf` returns. `packLanes` assigns lanes by the drawn width (clipped to the axis and at least `minWidth`), so drawn events never overlap. Events in lanes at `maxLanes` or above are gathered into one "+K" per group that overlaps in px |

All times are wall time. Times that do not exist or occur twice due to DST stay on the 24-hour axis in the grid.

## Locking edits

`readOnly` locks the whole view when `true`, or one record at a time when a function. A locked event draws no resize
handle and takes no move, resize, delete or editor, by pointer, touch or keyboard, and the live region reads why.
Selecting, opening and reading out are unchanged, and it is not announced as `disabled` to a screen reader. With
`readOnly: true` no new event is made either, and the New event button is left out: a function answers about a record, and a new event has none yet. A record group's `readOnly` still works, and both apply.

`canDrop({ record, to })` asks whether the record may go there. It is asked while a drag runs and at each keyboard
step, and only when the place changes. A refused place turns the preview box dashed and writes its reason, and a
drop there writes nothing. `to.start` and `to.end` are wall-clock minutes, `to.lane` the row of a resource timeline
or units view; a time grid has no lanes and leaves it out.

`dropIn` takes an element of the app dragged in from outside, as the [shared part](https://github.com/flowaction/flowact/blob/main/packages/dom/README.md#dragging-in-from-outside) describes: a time grid takes
it at the pointer, a day cell as whole days, a resource row or column with that resource, for its `duration` or an
hour. `blocked` and `resources.refuseOverlap` are asked too. `scheduler.dropIn(item)` opens the editor on it instead,
from the time the New event button starts at.

A drop on another scheduler is judged by the one it lands on, through its own `readOnly` and `canDrop`: the two
schedulers share a store, so the receiving one can read that record. The sending one does not ask about it twice.

## Icons

Buttons and toggles draw `currentColor` inline SVG icons instead of text symbols (`aria-hidden`; the button carries the name). The names drawn are `chevron-left` and `chevron-right` (previous and next buttons), `repeat` (after the title of a recurring event, in the default event content only), `plus` (New event), `check` (the chosen view button, shown only in interface styles such as `tonal` that show the choice with a check), and `x`. The `icons` option (`Partial<Record<IconName, string>>`, SVG path data or an SVG fragment) overrides some names. A missing name takes the preset icon set that `applyPreset` put on an ancestor root, and without one the default `line`. Size is `--fs-icon-size` and stroke width `--fs-icon-stroke`. Changing the preset redraws the attached icons. The option is read at creation, so changing it in a wrapper recreates the scheduler. An event drawn with `eventContent` gets no recurrence icon.

## Rows in the first HTML

`schedulerFirstView(options)` gives the rows as an HTML table for a page a server sends, and the framework components do it with `firstView`. See [`flowact/first-view`](https://github.com/flowaction/flowact/blob/main/packages/first-view/README.md).

## Strict CSP

Strict CSP support: works under `style-src 'self'`. No inline styles. The default CSS is not a `<style>` element but a `CSSStyleSheet` added once per root and text to `adoptedStyleSheets` of the container's root node (the document or a shadow root), and positions and sizes are written through CSSOM (`el.style`). So the rules also reach a container inside a shadow root. Destroying one instance keeps the rules another instance on the same root uses. The Svelte wrapper sets the host height through CSSOM, not a `style` attribute in its markup.

## Theme tokens

Component variables (`--fs-sched-*`) and the other colors in the CSS read the shared theme tokens, and fall back to built-in values on a page with no tokens. Tokens set on the root or an ancestor carry through the whole scheduler.

| Screen part | Token read |
|---|---|
| Background, text (when `--fs-sched-bg`, `--fs-sched-fg` are not given) | `--fs-bg`, `--fs-fg` |
| Cell lines `--fs-sched-line` | `--fs-border` |
| Event background base, text, line `--fs-sched-ev`, `--fs-sched-ev-fg`, `--fs-sched-ev-line` | background (`--fs-sched-bg`, `--fs-bg`), `--fs-event-fg` (`--fs-surface-fg` when absent), `--fs-primary` |
| Line between two events `--fs-sched-link` | `--fs-time-dependency` |
| Secondary text (time gutter, agenda times, loading, disabled buttons), days outside the month | `--fs-muted-fg`, `--fs-muted` |
| Agenda day rows, year marked days | `--fs-surface-1`, `--fs-surface-2` |
| Toolbar and editor buttons, view segmented control, editor dialog and field groups | The `.fs-btn`, `.fs-group`, `.fs-seg`, `.fs-dialog`, `.fs-field` rules of `flowact/ui-css` and their tokens. The scheduler attaches the default token set (`TOKENS_CSS`) to the document, so a page with no theme also gets the `clean` values of the `default` preset |
| Event surface | The background is the event color (`--fs-sched-ev-line`) mixed with `--fs-sched-ev` by `--fs-event-mix` (default 16%) (`color-mix(in srgb)`, the scene uses the same value), leading bar `--fs-event-bar` (the text's leading padding grows by the bar width), border `--fs-event-outline`, dot `--fs-event-dot`, shadow `--fs-event-shadow`, corners `--fs-radius-event`. Time slot events are separated from their neighbors by a 1px line of the background color. Titles are bold, and the recurrence icon comes before the title |
| "+N more" list, "+N more" button | `--fs-pop-bg`, `--fs-radius-popover`, `--fs-elev-popover`; the button is a `--fs-muted` pill chip |
| Focus outline | `--fs-focus-width`, `--fs-ring`, `--fs-focus-offset` |
| Now line, today band | `--fs-time-today`, `--fs-time-today-width`, `--fs-time-today-band`. The band tints the day of now in the time grid, the month and the week agenda, over the shading and under the events. It shows with a theme whose `time.today` is `band`. The units and resource rows draw no band |
| Non-working shading (`calendar`, resource calendars) | `--fs-time-nonworking`, `--fs-time-nonworking-pattern` |
| Blocked span hatching (`blocked`), month and year corner triangles, refused preview | Hatch lines and triangles `--fs-muted-fg`, preview border `--fs-danger` and background `--fs-muted` |
| Drag preview, keyboard time slot | `--fs-time-drop` (backgrounds are 12% and 8% of that color) |
| Corners, font | `--fs-radius-sm` (year day cells), `--fs-font`, titles `--fs-font-heading` |

- Item color names. When `groups.color` or a group `color` is an item color name such as `blue` (one of the 16 item colors of the theme), it is used as `var(--fs-item-blue, blue)` for the event color and the group swatch. The event background is that color mixed lightly into `--fs-sched-ev`, and the text is `--fs-sched-ev-fg`.
- Density. Without `hourHeight`, the hour height is `48 x --fs-density` (rounded). A given value wins. Multi-day bars (month, all-day row) and resource timeline rows are `22 x --fs-density` high (rounded, at least 18px so one line of text fits). A month without `maxLanes` draws as many of the default 3 lanes as fit in the week row (at least 1) and sends the rest to "+N more". "+N more" sits right below the last lane; it draws 16px and is pressed in 24px, taking the lane gap over it and the bottom of the cell under it (WCAG 2.5.8). On `fs-themechange` (`flowact/dom` `onThemeChange`) the scheduler reads the density and hour tick width again and redraws when they changed. The scroll position stays in px.
- Text without cut letters. Time grid event text shows only the whole lines that fit in the box, with an ellipsis at the end of the last line (`-webkit-line-clamp`, the same line count as the scene). Hour tick text is one line, and the gutter width fits the widest tick text made from the locale and font (56px or more). In the resource timeline, bars narrower than 48px hide their text and show only color; the text stays in the tooltip (`title`) and the accessible name. "+K" is painted with the same background and text color as events. Title text size is `16px x --fs-text-scale`, and group checkboxes use `accent-color: --fs-primary`.
- Scene. `theme: 'screen'` of `schedulerScene` reads the computed values of the tokens above, so preset colors go into SVG and PDF. When `--fs-time-nonworking-pattern` is the diagonal form the theme writes, the scene draws the same diagonal lines as the screen over the non-working shading (time grid columns, month and week agenda day cells, resource rows, units columns) (`print` output and the `print` preset, `flowact/export` `cssStripes`). Any other form uses the shading color only. `blocked` hatching is always the same 45 degree lines as the screen, and the month and year corner marks are filled triangles; their color is `--fs-muted-fg` with `'screen'` (for the hatching, the code default when it is not hex), otherwise the code default. A `theme` function and `'default'` use the built-in values and draw no diagonal lines.
- Not read from tokens. The available slot color `--fs-sched-free` is a translucent value with no matching hex token. The text scale `--fs-text-scale` is not read outside titles, because event line heights and scene text sizes are fixed px. The agenda row height (40px) has no option and is a constant shared with the scene, so it does not follow density. Input fields get no background token, because Chrome drops the native look when it takes an author background.

## Known limitations

- When the first move of a touch sequence arrives with two fingers down and nothing prevented a touch before it, Chrome reads the sequence as a pan and sends `pointercancel` for both pointers. So a long-press drag by one finger while another rests on the screen saves nothing. Kanban and empty-grid creation behave the same.
- Recurrence expansion walks periods in order from DTSTART (an `flowact/recurrence` limitation). 400 series whose DTSTART is half a year before the range take about 10ms for week.
- Moves that cannot be expressed as one RRULE of the same form are only refused. They are not split into several rules or RDATEs.
- `following` (after the first instance) on a series with RDATE is only refused. RDATEs are not split before and after the cut point.
- In an `all` move, if the length of the edited occurrence changes, the whole series takes that occurrence's elapsed time as its length. Extending an occurrence on a DST transition day can make it differ by an hour from occurrences on other days, and the RDATE `PERIOD` length does not change.
- A sub-daily FREQ (HOURLY, MINUTELY) with BYMONTH, BYMONTHDAY or BYYEARDAY makes the check span millions of periods, so all series moves are refused.
- Moving a rule that reads the calendar to another day expands and compares 400 years, about 65ms per call. A time move within the same day is under 0.1ms.
- A UTC UNTIL adds the same difference to the UTC instant. If DST changes the last instance, the move is refused.
- Without resource groups, all resource timeline rows have the same height: if one row overlaps heavily, every row grows to that lane count (up to `maxLanes`). With `resources.parent`, each row has the height of its own lanes.
- `hiddenWeekdays` does not take days out of the resource timelines.
- The resource timeline time axis width is the pane width minus 16px for the vertical scrollbar. In environments where scrollbars are drawn as overlays, 16px on the inline end side (left in RTL) is empty.
- In the grid view, the time of a recurring series cannot be changed. One row is the whole series, so there is no scope choice. Choose a scope and move it in another view.
- The editor floating check is `isFloating` from `flowact/time` (the same check as Grid). Function times are always floating.
- The DOM view built-in text is English only. Date and time formats follow `locale`, `hourCycle` and `calendarSystem`.
- "+K" is one per cluster, so in a long cluster whose hidden items are spread over morning and evening, "+K" covers everything in between.
- If a hidden event picked up from a popover and moved is still hidden, focus goes to the "+K" or "+N more" that contains it.
- On an RTL host, the grid view follows the RTL of `flowact/grid`.
- The dashed continuation marks of timeline row views start from the opposite end of the edge in RTL. Chrome lays out the dashes of a border edge clockwise from the corner. Position and thickness equal mirrored LTR.
- The current time line moves every minute only within that day's column, and after midnight it moves on the next redraw.

## Export

```ts
import { toXlsx } from 'flowact/export';
import { createScheduler, schedulerSheet } from 'flowact/scheduler';

const scheduler = createScheduler(container, options);
const xlsx = await toXlsx({ sheets: [schedulerSheet(scheduler)] });  // Uint8Array
```

- `schedulerSheet(scheduler, options?)` returns the occurrences in the range that an instance created by `createScheduler` currently shows (`scheduler.getRange()`) as a `Sheet` of `flowact/export`. It is a separately exported function, not a component option, so bundles that use only `createScheduler` do not include the table function and writer. Passing another instance throws `TypeError`.
- Rows. A bold header row, then one row per occurrence in ascending start order. Occurrences come from the same `eventOccurrences` expansion as the screen minus what the screen excludes (hidden groups, other `member` keys, occurrences only on weekdays the current view hides), so the row count equals the screen's occurrence count. Occurrences folded into "+K" and "+N more" on screen also become rows. The grid view (`view: 'grid'`) shows one row per record on screen and applies column filters and sort, but the table, as for other views, has one row per occurrence and does not follow the grid view filter and sort.
- Columns. Title, start, end, zone, recurrence rule. Headers are `titleField`, `startField`, `endField`, `zoneField` (default `Time zone`, used only in this table) and `recurrenceField` from `messages`.
- Output text rules. Name cells (header, recurrence rule) are screen text, and start and end are values. The recurrence rule is the text the screen appends to event names (`messages.repeats`, reflects `locale`), and non-recurring events have an empty cell. The title is `title(record)`.
- Start and end. Timed events are date-time cells (`yyyy-mm-dd hh:mm`) in the display zone (`zone` option) wall clock, with that IANA name in the zone column. Occurrences on DST transition days also have the same wall clock time as the screen (not recomputed from elapsed time). All-day events are date cells of the first and last day (the end is the day before the exclusive end), and the zone cell is empty. Outside 1900 to 9999 the value is ISO 8601 text, and years after 9999 use all their digits (`10000-03-05T15:00:00`).
- The sheet name is the screen toolbar title (`March 2026`, etc.), and the header row is frozen.
- Advanced settings. The second argument is `SheetOptions` from `flowact/grid`, with the same rules as those of `gridSheet`, less `format` (advanced settings in the export section of the `flowact/grid` README). Absent or `{}`, the result equals the sheet without options.
  - `columns`. The columns to write, in that order. Column ids are `title`, `start`, `end`, `zone`, `rrule` (default order), and an unknown id throws `RangeError`. `header` is the header text (the `messages` text above if absent). `format` (`NumberFormat`) changes the format of that column's occurrence cells (for example, `date` on start shows only the date). The columns of this table have no `format` function text, so cell values stay as is. Column widths are the default width set per column.
  - `style(cell)`. Called per occurrence row cell with `{ record, column, value }`, and the returned `CellStyle` is layered over that cell's style (date-time format, `format` above). Not called for the header row. `record` is the occurrence's record (the series or exception record for recurring events), and `value` is the value before formatting. Start and end are ISO 8601 text in the display zone wall clock (date only for all-day, the end as the last day), zone is the IANA name (`null` for all-day), and the recurrence rule is the series RRULE text, not screen text. This is the same rule as the `value` of Grid time columns being grid zone wall clock text. The type argument `R` is the record type given to `createScheduler`. `Scheduler` has no record type, so the caller sets it.

```ts
const sheet = schedulerSheet<Ev>(scheduler, {
  columns: [{ id: 'start', header: 'When' }, { id: 'title' }, { id: 'rrule' }],
  style: ({ record, column }) => (column === 'title' && record.important ? { bold: true, color: '#9c0006' } : undefined),
});
```

### Scene (SVG, PDF)

```ts
import { paginate, readFont, toPdf, toSvg } from 'flowact/export';
import { schedulerScene } from 'flowact/scheduler';

const scene = schedulerScene(scheduler, { fonts: [readFont(fontBytes)] });
const svg = toSvg(scene);
const pdf = await toPdf(paginate(scene, { orientation: 'landscape' }));
```

- `schedulerScene(scheduler, options)` returns the view, date and range the instance currently shows as a `Scene` of `flowact/export` (including the `fonts` the text uses and `missing`, the characters in no font). Options are `SceneOptions` (`fonts`, `theme`, `title`, `visible`) plus `event`. The view and date drawn are the instance's current values and are not taken as options (it uses the widths and layout the screen measured, so a view not on screen cannot be drawn). It is not included in bundles that use only `createScheduler`. Passing another instance throws `TypeError`, and missing fonts throw `RangeError`.
- Hidden instance (`display: none` or a host detached from the document). Views that can draw the same scene as the screen from stored state draw it. Views that read the view element width at draw time throw `RangeError` when it is 0, instead of producing a wrong scene (width 0, negative rectangles). Time slots, day cells, year and agenda throw `RangeError`. Timelines (the resource timelines, day timeline) draw with the lane width of the last draw, and the grid view draws per the inner Grid's `gridScene`. With `visible: true` the pane size is 0, so every view throws `RangeError`.
- Views drawn. Every view: time slot views (day, week, period, units, units-period), timelines (the resource timelines, day timeline), day cell views (month, week agenda, year), list views (agenda, grid, and the month list as an agenda of its month). The grid view is the `gridScene` scene of `flowact/grid` that `schedulerGridView` drew in the grid view box, as is (columns, sort, filter and column widths equal the screen grid), and only the scene `title` is the toolbar title. A grid view given a different factory in `gridView` throws `RangeError` (the scene function cannot find that grid instance).
- Range. The whole, without screen scroll. Time slots span `hours` (default 0:00 to 24:00), units include all columns, even those beyond the pane that only the window draws, timelines include all rows, even those the virtual list did not draw, and agenda includes all date rows and event rows, even those the virtual list did not draw. Hidden groups, other `member` keys and hidden weekdays are excluded as on screen. "+K" in time slots and lanes and "+N" in the all-day row (`maxAllDayLanes`) are drawn as the hidden occurrence count text, as on screen. Month draws all events of the day as lanes instead of "+K" (printing hides nothing), and if that week row grows taller than the screen row height, the weeks below shift down by that much, and the page count can grow. Week agenda boxes include all items, even those the virtual list did not draw.
- `visible: true`. Keeps only the window the view's scroll pane currently shows. Time slots (`.fs-sched-tg`), timelines and agenda (virtual list) and year (month box pane) are cut to the pane size at the scrolled position, and sticky headers (day headers and all-day row, tick header) and start-side columns (time gutter, name column) stay. Events that span the window boundary are clipped there. Axes that do not scroll are whole, so month and week agenda (the view itself does not scroll) give the whole scene even with `visible`. The grid view uses `gridScene` `visible` (visible rows and unpinned columns).
- Position. Using the same layout functions as the screen (`timeGrid`, units column layout) and the widths the screen last measured (time slot grid `clientWidth`, side-by-side slot count per column, resource timeline lane width, row height and lane layout, month and week agenda pane width and week row height, year pane width and month header height, agenda list width and 40px rows, day timeline day rows and lane layout), event boxes, agenda rows and marked year day cells are within 1px of the screen. In month, only the weeks below a grown week shift down by the growth. Month and week agenda week row heights are screen values, so the same data can give different page counts depending on window height (a tall window adds empty space and can add pages). The scene coordinate origin is the top left of the view, and the toolbar is outside the scene (the toolbar title is the scene `title`). Only the time slot day header height is set as a line of 1.25 times the font size, so it can differ from the screen (the font's `line-height: normal`). From the all-day row and the 0:00 row down, distances below it equal the screen.
- Text. The same text functions and `messages` as the screen (day headers, time gutter, all-day, resource names and day names, ticks, event titles and times, recurrence mark `↻`, "+K", agenda date rows and time text). Time slot events write the start time after the bold title as on screen, on the last title line when it fits. The accessible name of an event figure is the description text of the on-screen event button and agenda row. The `event` option (`(ctx) => SceneItem[]`) draws inside the event box (`ctx.box`, scene coordinates) instead of the on-screen `eventContent`.
- Color. `theme: 'screen'` (default) uses the computed `--fs-sched-*` CSS variables of the scheduler root, and `'default'` the screen defaults. Group colors and record colors are the event line color. Colors hard-coded in the screen CSS (gutter and agenda time text `#57606a`, now line `#d1242f`, non-working shading, days outside the month, marked year days, agenda date rows `#f6f8fa`) read the same tokens with `'screen'`, and use the same values without them.
- RTL. The scene uses the direction the instance read at creation, so the scene on an RTL host is `direction: 'rtl'` and mirrored like the screen. `toPdf` draws RTL scenes in bidirectional order.
- Page break points. Time slots break at hour and column boundaries, timelines at row and tick boundaries, month and week agenda at week and day boundaries, year between month box rows and columns, agenda at row boundaries, and the grid view at `gridScene` row and column boundaries. Repeated headers are the day headers and all-day row (time slots), weekday headers (month) and tick headers (lanes), and start-side repeats are the time gutter and resource name column.
