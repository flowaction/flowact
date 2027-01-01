# flowact/mspdi

Adapter that reads Microsoft Project XML (MSPDI) text, and [Primavera XER](#primavera-xer) text, into store records. It accepts only text or bytes that the consumer passes in. It does not take URLs or send requests. It has no DOM. Its only dependencies are `flowact/time`, `flowact/scheduling`, and `flowact/export` (XML tokenizer and `ImportError`).

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/mspdi`.

## API

```ts
import { createStore } from 'flowact/data';
import { createGantt } from 'flowact/gantt';
import { mspdiCalendars, mspdiFields, mspdiTasks, mspdiText, newMspdiTask, readMspdi, writeMspdi } from 'flowact/mspdi';

const file = readMspdi(new Uint8Array(await input.files[0].arrayBuffer())); // { project, tasks, resources, calendars, trailing }
const tasks = createStore({ getId: (r) => r.id, records: file.tasks });
const fields = mspdiFields(file, { zone: 'America/New_York' }); // TaskFieldMap shape. Use it as Gantt fields as is. Without zone, times are floating
const { calendar, calendars, resources } = mspdiCalendars(file); // working calendars of the file
createGantt(el, { store: tasks, fields, calendar, calendars, zone: 'America/New_York', summaryDates: 'stored', columns: [{ id: 'start', header: 'Start', time: fields.start }] });
// autoSchedule(..., { calendar, calendars, resources: { records: resourceStore, ...resources } })
const name = (r) => mspdiText(r, 'Name') ?? '';
tasks.transact((d) => d.add({ ...newMspdiTask(file, tasks.ids().map((id) => tasks.get(id)), { name: 'New' }), parent: '1' })); // add one at a time
const text = writeMspdi(file, { tasks: tasks.ids().map((id) => tasks.get(id)) }); // elements not edited keep the bytes as read
const saved = writeMspdi(file, { calendars: new Map([['1', edited]]) }); // an edited working calendar. Other elements and other calendars stay
const exported = writeMspdi(mspdiTasks(ganttStore.ids().map((id) => ganttStore.get(id)), ganttFields, { id: (r) => r.id, zone, calendar })); // a Gantt store that is not MSPDI, as a new file
```

| Name | What it does |
|---|---|
| `readMspdi(input)` | Reads a string or UTF-8 bytes into an element tree and records |
| `mspdiText(element, name)` | Text of the first child element whose name is `name` |
| `mspdiFields(file, { zone?, actuals?, effort? })`, `MspdiFields`, `MspdiActuals`, `MspdiEffort`, `MspdiField`, `MspdiBaseline` | Set of field accessors for task records (field accessor section below). Reads the project `DurationFormat` and resource `Type` from `file`. `zone` is the project zone (project zone section below). With `actuals: true` it also carries `actualStart`, `actualEnd` and `remaining`, and with `effort: true` it carries `work` and `fixed` |
| `mspdiStatusDate(file)` | The project `StatusDate` as a wall-clock `Minute`. `undefined` when the element is missing or unreadable |
| `mspdiCalendars(file)`, `MspdiCalendars` | The file's working calendars as `WorkCalendar` (working calendar section below). `calendar`, `calendars`, `resources` |
| `writeMspdi(file, { tasks?, resources?, statusDate?, calendars? })`, `MspdiEdits` | Writes MSPDI text from the current records of the store (write section below). Kinds not passed stay as in `file`. A `Minute` `statusDate` writes `StatusDate`, `null` takes the element away. `calendars` holds an edited `CalendarSpec` per `Calendar` UID (calendar edit section below) |
| `MspdiTask.durationUnit` | `'elapsed'` where the task's `DurationFormat`, or the project's where it has none, is an elapsed one, and absent otherwise. It is the field `mspdiFields` reads as `durationUnit`, and it is never written. The `DurationFormat` element stays in the source, so a reread gives the same value |
| `newMspdiTask(file, tasks, { name? })` | New task record to add to the store. `UID` is the largest task `UID` in `file` (blank rows included) and `tasks` plus 1 (structure edits section below) |
| `mspdiTasks(tasks, fields, { id, zone?, calendar?, calendars?, inheritCalendar?, resources?, baselines?, dates? })`, `MspdiTaskFields`, `MspdiTaskOptions` | Reads the tasks of a non-MSPDI store through a Gantt field map and makes a new `MspdiFile`. The text comes from `writeMspdi(file)` (Gantt task export section below) |
| `MspdiError`, `MspdiErrorCode` | MSPDI structure errors (`not-mspdi`, `bad-uid`, `duplicate-uid`) |

## Recipe: importing and exporting a file

The package does not open or save files. Passing bytes in and taking text out is the job of consumer code.

```ts
input.addEventListener('change', async () => { // <input type="file" accept=".xml">
  const picked = input.files?.[0];
  if (!picked) return;
  try {
    // bytes as is. readMspdi decides BOM and UTF-8. show removes the previous view only after it builds the new store and all views
    show(readMspdi(new Uint8Array(await picked.arrayBuffer())), picked.name);
  } catch (e) {
    status.textContent = `${picked.name} is not read: ${e.message}`; // ImportError, MspdiError, view errors. The previous document stays
    return;
  }
  status.textContent = `${picked.name} imported`;
});
button.addEventListener('click', () => {
  const text = writeMspdi(file, { tasks: store.ids().map((id) => store.get(id)) });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/xml' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
```

| Item | Behavior |
|---|---|
| Read | Passes the bytes of `File.arrayBuffer()` to `readMspdi`. It does not decode them to text, so BOM and encoding detection follow the package rules (input row of the read rules section) |
| view | Gantt (`fields` is `mspdiFields` as is), Grid (the same accessors in `time` columns), and Timeline view (resource lanes from `assignmentLanes(fields.assignments)`) share one store. An edit in one view shows in the other views and in the exported file |
| Write | Puts the string from `writeMspdi` into a `Blob`. `Blob` encodes it as UTF-8, so an unedited file comes out as the bytes read (BOM and CRLF included) |
| Errors | Read errors and view creation errors are reported in the status text. The displayed document, its views, and export stay as they were. A file with no tasks (`<Project/>`) is not an error. It gives three empty views |

## Field accessor

`mspdiFields(file)` is the `flowact/scheduling` `TaskFieldMap<MspdiTask>` plus the Gantt `name` and `progress`. `durationUnit` points at `MspdiTask.durationUnit`, so the engine places a task with an elapsed format in clock time (its length is clock time rather than working time: the clock-time lengths section of the `flowact/scheduling` README). An app that picks the fields out one by one has to take `durationUnit` along with `duration`: without it a clock-time length is counted as working time. It is usable as Gantt `fields` as is. `start` and `end` serve Grid `time` columns, and `duration` serves the Grid duration column. A write returns a copy of the record in which only the child elements whose text changed are new objects (the source fragment `raw` stays). If the text is unchanged, it returns the record itself.

| field | Element | Read | Write |
|---|---|---|---|
| `start`, `end` | `Start`, `Finish` | Only `YYYY-MM-DDTHH:MM:SS`. Without the `zone` option, the value is floating (the written wall clock in any display zone). With it, the value is the wall clock in that zone (project zone section). `null` if the element is missing or its text is empty. `undefined` if the shape differs or the value is outside 0001-01-01 to 9999-12-31 | `YYYY-MM-DDTHH:MM:SS`. `null` removes the element. Out of bounds is `RangeError` |
| `duration` | `Duration`, `DurationFormat` | `basis: 'work'`. For work formats (3, 5, 7, 9, 11, 21, odd numbers 35 to 43, 53) and elapsed formats (4, 6, 8, 10, 12, 20, even numbers 36 to 44) alike, the sum of the hour, minute, and second components after `PT`, rounded to minutes (the engine takes only whole ones; the element keeps its seconds until the length is edited). The `PT` text is absolute hours, minutes and seconds either way, so both give the same number, and the format only says whether those minutes count as work or as clock time (`MspdiTask.durationUnit`). Percent formats and unknown numbers give `undefined`. If the task has no format, the project `DurationFormat` applies. If that is also missing, a work format applies | For work formats, `PT{h}H{m}M0S`. If the value equals the read value (seconds component included), the record is unchanged. A task with an elapsed format returns the record unchanged (`writeMspdi` writes it from the start and finish). Any other format cannot hold the value, so it is `RangeError` rather than a silent drop. A new value that is negative or not a whole number of minutes is `RangeError` |
| `kind` | `Summary`, `Milestone` | `summary` if `Summary` is 1. Otherwise `milestone` if `Milestone` is 1. Otherwise `task` | Only the elements whose read meaning changes. `summary` sets `Summary` 1. `milestone` sets `Milestone` 1 and `Summary` 0. `task` sets both to 0 |
| `parent`, `predecessors` | key | Record field (read rules section) | Record field. `writeMspdi` aligns the elements (structure edits section) |
| `constraint` | `ConstraintType`, `ConstraintDate` | Maps 0 to 7 to `ASAP`, `ALAP`, `MSO`, `MFO`, `SNET`, `SNLT`, `FNET`, `FNLT`. The date is the `Minute` of the written wall clock. `undefined` if a number that needs a date has no readable date, or the number is out of range | Number and date. `ASAP` and `ALAP` remove `ConstraintDate` |
| `calendar` | `CalendarUID` | Calendar id. `-1` or a missing element is `undefined` (project calendar) | Writes the id. `undefined` removes the element |
| `assignments` | `Assignment` | Only assignments whose resource `Type` is missing or 1 (work), as `{ resource, units }`. Without `Units`, there is no `units` | Pairs the list with the original work assignments by resource id. A paired entry changes only `Units`. An unpaired entry becomes a new `Assignment` (`TaskUID`, `ResourceUID`, the task's `Finish` and `Start`, `Units`. It has no `UID` yet and its id is `''`. `writeMspdi` assigns it). Work assignments not in the list are removed. Material and cost assignments stay |
| `segments` | `Start`, `Stop`, `Resume`, `Finish` | Two segments if all four read and `Start` < `Stop` < `Resume` < `Finish`. Otherwise no segments (a normal bar). Zero-value periods in assignment `TimephasedData` are not read | One segment writes `Start` and `Finish` and removes `Stop` and `Resume`. Two segments write all four. Three or more is `RangeError` |
| `name` | `Name` | Text | The text tidied (the name bullet below). If the tidied text equals the text read, the record is unchanged |
| `progress` | `PercentComplete` | An integer from 0 to 100, as 0 to 1 | A value from 0 to 1, as a rounded integer percent. If it equals the percent read, the record is unchanged. A percent that moves carries what the task did with it (the progress bullet below). A value that is not a number or is outside 0 to 1 is `RangeError` |
| `actualStart`, `actualEnd` (`actuals: true`) | `ActualStart`, `ActualFinish` | The rules of `start` and `end` | The same rules. No schedule writes them; they change only when the app writes them |
| `remaining` (`actuals: true`) | `RemainingDuration`, `DurationFormat` | The rules of `duration` | The same rules. An elapsed format is written as `PT{h}H{m}M0S` too. `writeMspdi` works only `Duration` out again from the dates, so this value stays only where it is written directly |
| `work` (`effort: true`) | `Work`, assignment `Work` and `RemainingWork` | `basis: 'work'`. The hour, minute and second parts of `PT` added up and rounded to work minutes. `DurationFormat` is the form a `Duration` value is paired with, so it does not apply to `Work`, which reads even where the format is elapsed. No element is `null` | `PT{h}H{m}M0S`. The value as read returns the record. `null` removes the element. A negative or fractional count of minutes throws `RangeError`. The work left (`Work` less `ActualWork`) is shared out over the work assignments by their units, rounded as it goes so that the shares add up, and each assignment's `Work` is its own `ActualWork` plus its share. Where the task has a `RemainingWork`, the task and every assignment carry their share as one |
| `fixed` (`effort: true`) | `Type`, `EffortDriven` | `Type` 2 is `work`. Otherwise `EffortDriven` is read only where it is there: `Type` 0 with 1 is `units`, `Type` 1 with 0 is `duration`. Every other pair, and a missing `EffortDriven`, is `undefined` | Never written |
| `manual` | `Manual` | `true` for 1, a manually scheduled task. `autoSchedule` pins it at its start, so a predecessor that grows does not move it. `false` when missing. Every leaf task of a file `mspdiTasks` makes by default (`dates: 'manual'`) is `true`; make the file with `dates: 'scheduled'` to read it back and go on scheduling | Never written |
| `active` | `Active` | `false` for 0, an inactive task. `autoSchedule` leaves it out, so it pushes no successor and keeps its own dates. Every task under an inactive summary is inactive too. `true` when missing | Never written |
| `baselines` | `Number`, `Start` and `Finish` of each `Baseline` | The list of saved plans (`MspdiBaseline`: `key`, `start`, `end`). Only elements whose `Number` is an integer and whose two dates both read, in file order. The dates are wall-clock `Minute`s, as `constraint` reads its own, so the project zone does not move them | An element with the same `key` has only the `Start` or `Finish` that moved changed. A `key` that was read and is not in the list loses its element. An element left out of the reading for a missing date stays as written, with its work and cost. A `key` with no element gets a new one holding `Number`, `Start` and `Finish` alone, at its schema place. A `key` that is not a whole number from 0 throws `RangeError`. Of two entries with the same `key` the first is written |

- A name is tidied before it is written. A run of tabs and line breaks becomes one space (a tab in a name can stop a Project import), every character XML 1.0 cannot hold goes (control characters, lone surrogates, U+FFFE, U+FFFF), the ends are trimmed, and the text is cut at 512 characters, the longest `Name` the 2007 schema holds, without splitting a surrogate pair. So no single character can stop the whole export. The task `Name`, the `name` of `newMspdiTask`, calendar exception and period names, and the names `mspdiTasks` writes all follow this rule. The text of an element that is not a name is untouched, and `writeMspdi` throws `RangeError` when it holds a character XML cannot carry.
- A progress write carries the actual elements. Above 0 it fills an absent `ActualStart` from `Start`; at 1 it fills an absent `ActualFinish` from `Finish`. Where `Duration` reads as work minutes, `ActualDuration` becomes that percent of them (rounded) and `RemainingDuration` the rest; with no `Duration`, or a format that is not a work one, neither length is written. An actual date the percent still agrees with is never written over, because it is a record of what happened (`autoSchedule` does not write those two either). A date the percent now contradicts is removed: below 1 the `ActualFinish`, and at 0 the `ActualStart` as well, so that one file cannot say "half done and finished on the 7th" at once. The app's undo brings a removed date back, so nothing is lost for good, and a date written after the percent stands (the last write wins) through `actualStart` and `actualEnd` with `actuals: true`.
- A manually scheduled task (`Manual` 1) writes `ManualStart`, `ManualFinish` and `ManualDuration` with the same value whenever `Start`, `Finish` or `Duration` is written. Microsoft Project puts a manual task where `Manual*` says, so leaving those elements behind makes the edit look lost. A missing element is added at its schema place. A task whose `Manual` is not 1 keeps the `Manual*` elements it has untouched. A write that changes nothing returns the record, so no twin is written either.
- `baselines` is the shape the Gantt's `fields.baselines` takes as is (the `key`, `start` and `end` of `TaskBaseline`). Pick the same `key` in the Gantt's `baselines` option and that plan is drawn under the bar. `mspdiTasks` writes the plans its own `baselines` names (the `baselines` row of the Gantt task export section).
- The set read with `actuals: true` fills the actual date fields of `TaskFieldMap`, so `autoSchedule` keeps a finished task on its actual dates and places only the work a started task has left (the `flowact/scheduling` README, actual dates). The default is off. For the status date, pass `mspdiStatusDate(file)` as `autoSchedule`'s `statusDate`.
- The set read with `effort: true` fills `work` and `fixed` of `TaskFieldMap`, so `autoSchedule` solves and writes the third of the three values when an assignment, a length or a work value is edited (the `flowact/scheduling` README, effort-driven scheduling). The default is off.
- Writing the assignment list shares the work out by the same rule, but only for a task whose `fixed` gives a value. A task that says nothing, such as `Type` 0 with `EffortDriven` 0, has neither its length nor its work touched by the solver, so its assignment work is left alone too.
- `Work` is kept equal to `ActualWork` plus `RemainingWork`. Adding a person of the same units to a 16 hour task that has done 8 gives the first 12 hours (the 8 done plus 4 left) and the new one 4. Two edits break it. Writing a `Work` below `ActualWork` leaves `RemainingWork` at 0 and `ActualWork` as it was, so the two no longer add up. Removing a person who has done work leaves that work on the task alone, so the assignments add up to that much less than the task.
- The `delay` and `phases` of an assignment are not written. An MSPDI assignment has no element for a start offset or for units that change within it, so `assignments` reads and writes `{ resource, units }` only, and an assignment the engine gave either of those is written as one `Units`. A plan that needs them is lost on the way through MSPDI.
- `segments` times follow the same zone rule as `start` and `end`.
- A write that adds a missing element places it at its schema order position. That is after the last existing child that precedes the element in the schema order, or first if there is none. Children not in the schema order (elements from later versions, unknown names) are skipped when deciding the order, and a new element whose name is not in it goes last.
- The `constraint` date has no zone argument, so it is read and written as the written wall clock. This is correct when Gantt `zone` shows floating values as is, or when Gantt `zone` is the same project zone as the `zone` option.
- With `summaryDates: 'stored'`, summary tasks draw with the file's dates even without `autoSchedule` (`summaryDates` in the `flowact/gantt` README).

## Project zone

MSPDI times have no offset and no zone. The `zone` (IANA name) of `mspdiFields(file, { zone })` is the project zone. Time text is read and written as the wall clock in that zone.

| Item | Behavior |
|---|---|
| No option | Floating. `floating(r)` is true and there is no `zone` |
| With option | `zone(r)` is that name (the runtime canonical name) and `floating(r)` is false. If the display zone differs, the time goes through the instant and shows as the wall clock of the display zone. Reads and writes pass it as `recordZone` to `flowact/time` `isoLocalDateTime` |
| Time that does not exist due to DST | Shown as the later time, per the time package rule. Europe/Berlin 2026-03-29 02:30 is 03:30 |
| Time that occurs twice | Read as the earlier instant. Writing the later instant is `AmbiguousTimeError` |
| Unknown zone | `mspdiFields` throws `RangeError` |
| Element not rewritten | Its text stays as is. Writing back a read value gives the same text, so the record itself is returned |

With Gantt `zone` set to the same project zone, the displayed wall clock equals the written text.

## Working calendar

`mspdiCalendars(file)` reads `Calendars` into `flowact/scheduling` `WorkCalendar`. Calendars are in wall clock minutes, so they do not depend on `zone`. Writes leave `Calendars` as written unless they are given a `calendars` edit (calendar edit section below).

| Result | Content |
|---|---|
| `calendars` | One `WorkCalendar` per `Calendar`, keyed by id. Values inherit from the base calendar |
| `calendar` | The calendar of `Project` `CalendarUID`. If missing, the first calendar with `IsBaseCalendar` true. If that is also missing, the first calendar. With no `Calendar` at all, a calendar of 24 hours every day |
| `resources.calendar(r)` | The resource `CalendarUID` if it is in `calendars`. Otherwise (`-1`, missing, unknown id) `undefined` |
| `resources.capacity(r)` | The intervals of `AvailabilityPeriods` when they have a start or an end: `AvailableUnits` from `AvailableFrom` to `AvailableTo`, where 1984-01-01 and 2049-12-31 are open sides and 23:59 is the end of its day. Otherwise `MaxUnits` as is (1 is 100%). `undefined` if missing, not a number, or negative (scheduling default 1) |
| `setMspdiCapacity(r, capacity)` | A copy of the resource record with that capacity, for a store edit: a number goes to `MaxUnits`, intervals to `AvailabilityPeriods` with their most units in `MaxUnits`. `RangeError` for intervals that overlap |

| Element | Read |
|---|---|
| `WeekDay` `DayType` 1 to 7 | `week` starting from Sunday. If `DayWorking` is not true, the day is off. If true, each `WorkingTime` gives `FromTime` to `ToTime` in minutes. `ToTime` 00:00:00 is 1440. Unreadable or empty ranges are dropped. Out-of-order or overlapping ranges are sorted and merged |
| Weekday in no calendar | Day off |
| `BaseCalendarUID` | Inherits the weekdays and exception days of the base calendar. The calendar's own `WeekDay` weekdays and its own exception days override them. An unknown id or a calendar in a cycle has no base calendar |
| `WeekDay` `DayType` 0 | A working time exception from the `TimePeriod` `FromDate` day to the `ToDate` day (inclusive) |
| `Exception` | From the `FromDate` day to the `ToDate` day (inclusive). If `EnteredByOccurrences` is true, up to `Occurrences` times. `Type` 1 is every `Period` days, 2 is yearly on `Month` (0 is January) `MonthDay`, 3 is yearly on the `MonthPosition` (0 to 3 first to fourth, 4 last) `MonthItem` (0 day, 1 weekday, 2 weekend day, 3 to 9 Sunday to Saturday) of `Month`, 4 is `MonthDay` every `Period` months, 5 is the position every `Period` months, 6 is `DaysOfWeek` every `Period` weeks (bit 1 Sunday to 64 Saturday). Weeks count from the project `WeekStartDay` (Sunday if missing). Any other `Type` (7, 8, 9, missing) covers every day in the range |
| `Occurrences` of `Type` 6 | A count of days, not weeks. `DaysOfWeek` 10 (Monday, Wednesday) with `Occurrences` 3 is three days |
| `MonthDay` that a month lacks (`Type` 2, 4) | That month is skipped. February 30 does not exist, and the same holds for months without day 31. The date is not pulled back to the last day of the month |
| Expansion limit | No exception expands beyond 100 years from `FromDate` (up to the day before the same date 100 years after `FromDate`) or past 9999-12-31. This holds even if `ToDate` is later |
| Time of day in `ToDate` | `DayType` 0, `Exception`, and `WorkWeek` all read the date only. The whole day is included even when the time is not 23:59:00 (00:00:00, 12:00:00, and so on). |
| Exception defined by count with no `ToDate` | Counts occurrences up to the expansion limit. If both are missing, the exception is the single day of `FromDate` |
| Two exceptions on the same day | The later exception in file order wins. `Exceptions` override `DayType` 0 |
| `WorkWeeks` `WorkWeek` | A `CalendarSpec.weeks` range from the `TimePeriod` `FromDate` day to the `ToDate` day (inclusive, same expansion limit). Inside it, a weekday takes the hours of the `WeekDay` the `WorkWeek` lists (directly below it or inside `WeekDays`, `DayType` 1 to 7), and a weekday it does not list keeps the calendar `week`. A weekday with `DayWorking` true but no `WorkingTimes` also keeps `week` (Project shows a file that Project 2007 saved without the working times with the default hours). Not read when either date is missing or `ToDate` is before `FromDate` |
| Overlapping `WorkWeek` elements | On an overlapping day the later `WorkWeek` in file order wins. Reading does not stop with an error (the same rule as two exceptions on the same day. `WorkCalendar` refuses overlapping `weeks` with `CalendarError`, so reading gives the overlapping days to the later range) |
| Exceptions, `WorkWeek`, and the base calendar | Precedence is exceptions (own and base calendar) > `WorkWeek` > `WeekDay` weekdays. A derived calendar inherits the `WorkWeek` ranges of the base calendar, and its own `WorkWeek` covers the days where they overlap |
| `Name` of an `Exception` | `spec.exceptionNames` for each day the exception expands to. With two exceptions on one day it is the name of the one that wins, and the day has no name when that one has no `Name`. `WeekDay` `DayType` 0 has no `Name` in the schema, so it has no name |
| `Name` of a `WorkWeek` | The `spec.weeks[].name` of that range. When an overlap cuts a range into pieces, every piece keeps the name |

Recurring exceptions expand by computing the next day in year, month, or week steps for each kind. Because of the expansion limit, one exception expands to at most 36525 days, and a derived calendar without its own exceptions reuses the exception day table of the base calendar as is. `WorkCalendar` also expands a `WorkWeek` range into the exception table day by day, so memory grows with the number of days in the range (365 days for a one-year range, for each calendar).

### Calendar edit

`calendars` of `writeMspdi(file, { calendars })` holds a `CalendarSpec` per `Calendar` UID. A value is an edited `mspdiCalendars(file).calendars.get(id).spec`, which is what the editor hands back. Writing settles the base calendar first, then changes only what the calendar would then read and the `spec` given differ about.

| Item | Behavior |
|---|---|
| Elements changed | Only what differs, inside `WeekDays`, `Exceptions` and `WorkWeeks` of that `Calendar`. Other elements of the calendar (`Name`, `BaseCalendarUID`, unknown elements) and every calendar the map leaves out keep the bytes as read. No calendar is added or taken away |
| The spec as read | Giving back the `spec` as it was read changes no byte. That holds with a repeating exception, an exception whose date does not read, inheritance, two exceptions on one day, hours running to midnight, seconds in a time, and unknown elements |
| Inheritance | A calendar of the map reads back as the `spec` given, whichever other calendars are in the map, in whatever order and at whatever depth. When the base calendar changes in the same call, a calendar that inherits it writes down what it would otherwise lose. A calendar the map leaves out writes nothing of its own and goes on following its base. Leave a child out of the map to have it follow the base |
| Weekday | Only a weekday whose hours differ is written, into the calendar's own `WeekDay`. Without one, a new element goes at its `DayType` place (`DayType` 0 last). A weekday that was inherited from the base calendar becomes an own `WeekDay` |
| A changed day | When an own element holds that one day, it is edited in place. Otherwise a single-day `Exception` (`Type` 1) is added |
| A dropped day | When an own element holds that one day and nothing else gives it, the element is taken away. When the day comes from the base calendar or from an element that holds several days, a single-day `Exception` with this calendar's hours for that day is added. The base calendar is left alone, so the holiday stays for the other calendars that use it |
| Repeating exception | The rule element stays. Only the changed day gets an exception over it, and the other days keep the rule. The rule is never unrolled into a list of dates |
| Range | `WorkWeeks` is written again when `spec.weeks` differs, or when a weekday changes in a calendar that has ranges. Each range writes all seven `WeekDay` elements, so a weekday change does not reach into a range. When a range the base calendar still has was dropped, a range with this calendar's weekdays is written over those dates |
| Order | The `Exceptions` of a calendar being edited are written in `FromDate` order, because Project ignores exceptions that are not in date order. Elements whose date does not read, and comments, keep their slot, and two that start on one day keep their file order. An exception that overrides a day starts no earlier than the rule holding that day, so it goes on winning after the sort. A calendar not being edited is not touched |
| Seconds and midnight | A day written again has `HH:MM:00` times, so seconds are lost (a day not written again keeps them). A 24:00 end is `00:00:00` |
| Emptied group | `WeekDays`, `Exceptions` and `WorkWeeks` left with no element stay as empty elements, so the comments and unknown elements inside them are not taken away as well |
| Refusal | A `Calendar` UID the file does not have, a day outside 0001-01-01 to 9999-12-31, and a day of six or more ranges are `RangeError`. A spec `WorkCalendar` refuses is `CalendarError`. No text comes out |
| Limit | Because of "a dropped day" above, the `spec` read back can hold more exception days than the spec given. The working hours of every day, the exception names, and the ranges with their names are the same. When the exceptions of the file read are not in date order and overlap one another, the write that puts them in order can change which one wins a day; the one that then wins is the one Project reads |

## Write

`writeMspdi(file, { tasks?, resources?, calendars? })` replaces the element tree of `file` with the current records of the store and writes it as text. `tasks` and `resources` are records in store order. Kinds not passed stay as in `file`. The result is a string. When encoded as UTF-8, it equals the input bytes, BOM included.

| Item | Behavior |
|---|---|
| Element with no child elements | If re-reading the source content (`raw.inner`) gives text equal to `text`, the source fragment stays as is. Otherwise the new text is escaped and placed between the original start and end tags. Changing the text of `<X/>` expands it to `<X>text</X>` with the same name |
| Element with child elements | The original start tag, the children in order, the source before the original end, and the end tag |
| Unedited file | The same bytes as the source. Quotes, attribute order, entity forms, CDATA, comments, prefixes, CRLF, and BOM stay |
| Equality check | Done by value. A `file` and records that were copied or revived from JSON also rewrite only the changed text |
| New element | Placed at its schema order position (field accessor section). It is preceded by the source text from the end of the last line of `before` of the previous sibling (or of the next sibling if there is no previous one), that is, the line ending and indentation. With no siblings, it takes the parent's equivalent plus one indentation step (the indentation difference between parent and grandparent, or two spaces if unknown) |
| escape | `&`, `<`, `>`, CR (`&#13;`). Characters that XML 1.0 forbids (C0 other than HTAB, LF, CR; U+FFFE; U+FFFF; unpaired surrogates) are `RangeError` |
| locale | Does not use `Intl` or locale. The same input gives the same bytes in any locale and runtime zone |
| Errors | Two records with the same id, a task whose `UID` text differs from its id, unwritable characters, rejections in the structure edits section, and adding, removing, or reordering resources are `RangeError`, and no text is produced |

The table below lists the elements that `writeMspdi` rewrites to follow edits. Other elements change only where the store wrote them. Summary task and successor task dates are values that the store (`autoSchedule`) wrote. The writer does not compute them.

| Element | Condition and value |
|---|---|
| task `Duration` (elapsed formats 4, 6, 8, 10, 12, even numbers 36 to 44) | If the `Start` or `Finish` text differs from the read text, the difference between the two wall clocks as `PT{h}H{m}M{s}S` |
| task `RemainingDuration` | If the `Duration` text changed and the read `RemainingDuration` text equals the read `Duration` text (not started), the new `Duration` text. Otherwise (in progress), unchanged. When the same edit wrote `RemainingDuration` itself, that value wins |
| task `RemainingDuration`, `PercentComplete` | When an `ActualFinish` that was not read appears, `RemainingDuration` becomes `PT0H0M0S`. If the same edit did not change `PercentComplete`, it becomes 100 |
| task `ActualDuration` | On a task that had the element, when `ActualStart`, `ActualFinish` or `RemainingDuration` changed: `Duration` minus `RemainingDuration` (never below 0). An edit of the dates alone does not touch it |
| `Project` `StatusDate` | Only when `writeMspdi` is given `statusDate`: a `Minute` writes that wall clock, `null` takes the element away |
| `WeekDays`, `Exceptions` and `WorkWeeks` of a `Calendar` | Only when `writeMspdi` is given that calendar in `calendars`: only what the spec given and the calendar as read differ about (calendar edit section above) |
| `Assignment` `Start`, `Finish` | If task `Start` or `Finish` changed and the read `Start` and `Finish` text of the assignment equals the read text of the task (an assignment that spans the whole task), the new text of the task. Other assignments stay |
| `Project` `FinishDate` | If the element exists, at least one task `Finish` text changed, and the read `FinishDate` is the latest of the read task `Finish` times, the latest written task `Finish` text |
| `Project` `StartDate` | Only in files with `ScheduleFromStart` 0, the earliest task `Start`, by the same rule as `FinishDate` |

Actual work (`ActualWork`), baseline (`Baseline`), `TimephasedData`, and calculated value elements stay as written after date edits. `Work` and `RemainingWork` stay too without `effort`, and change only where the `work` accessor of `effort: true` writes them.

### Structure edits

Structure edits are new tasks, deleted tasks, hierarchy moves, and adding or removing links and assignments. Elements the edit does not touch keep the bytes as read.

| Item | Behavior |
|---|---|
| Order | Pre-order traversal of the tree built from `parent` (it walks without recursion, so a parent chain 10,000 deep also writes). Roots are in store order. Children are in store order within the same parent. Elements are placed so that re-reading gives this order. The largest set of `Task` elements that keeps the read order stays in place (in its own group when there are several group elements). Only new tasks and reordered tasks move, to just after the preceding task in this order (to the position of the first read `Task` if at the front). Other elements between `Task` elements also stay in place. `Resources` and `Assignments` follow the same rule |
| Numbering | If the read order and every `parent` are the same, `ID`, `OutlineNumber`, and `OutlineLevel` are not examined. Otherwise all three are recomputed. `ID` is the order number (from 0 if there is a level 0 task). `OutlineLevel` is the depth (children of the level 0 task are 1). `OutlineNumber` joins sibling numbers with `.` (the level 0 task is `0`). Only elements whose values differ change, and missing elements are added only to new tasks. However, if `OutlineLevel` is missing and the level read from `OutlineNumber` differs from the depth, `OutlineLevel` is added. For a task whose read `WBS` text equals its read `OutlineNumber` text, `WBS` also takes the new number |
| Blank row | A row with `IsNull` 1 follows the task it was read right below. If that task is deleted, it goes after the nearest one above that is left. `ID` is the row number, so blank rows count in it. While the sequence and `parent` stay the same, so do the bytes. A task whose id is the `UID` of a blank row throws `RangeError` |
| New task | `newMspdiTask(file, tasks, { name? })` makes a record with only `UID` and `Name`. After adding it to the store, write dates through the accessors. UIDs of deleted tasks remain in `file`, so the same `file` does not reuse them. MSPDI has no next-UID counter, so this guarantee holds only while you use a `file` read once. Re-reading the written text can bring back the largest UID among the deleted tasks. Creating two tasks in a row before adding them to the store gives the same UID, so add them one at a time |
| Deleted task | Removes the `Task` element, the `Assignment` elements of that task, and the `PredecessorLink` elements in other tasks that point to that task (except `CrossProject` 1). It removes those links even if the store keeps them |
| link | Pairs `predecessors` with the read links in sequence, per matching `source`. If a pair is equal, the element stays. If it differs, only `Type` and `LinkLag` change. A change of lag unit also changes `LagFormat`: an elapsed lag keeps an elapsed format as it found it, and otherwise takes 8 where its minutes divide into days, 6 where they divide into hours, and 4 where they do not; elapsed to work takes 7. A lag of 0 has no unit and leaves the format alone. A percent lag keeps a percent format (19, 20, 51 or 52) as it found it, and otherwise takes 19; its `LinkLag` is the percentage rounded to an integer. Unpaired read links are removed. `CrossProject` 1 links and unreadable links stay. A new link is an element with `PredecessorUID`, `Type`, and, if there is a lag, `LinkLag` (lag × 10, or the percentage itself) and `LagFormat` (7 for work, 19 for percent, the rule above for elapsed). It goes after the last `PredecessorLink` (at the schema position if there is none) |
| Assignments | In the original order of `Assignments`, remaining assignments stay in place, assignments of deleted tasks and removed assignments drop out, and assignments that pointed to no task stay. New assignments (id `''`) go after the last assignment, and their `UID` values run in sequence from the largest read assignment UID plus 1 |
| Missing group | If a file has no `Tasks` or `Assignments` element, or the file is empty, the element is created at its schema position |
| `Project` dates | A write that deletes tasks counts as a write in which the `Finish` (`Start`) text changed, and follows the rules of the table above |
| Rejections | A task whose `parent` is a missing task, a parent cycle, another root task beside a level 0 task (the file outline reads every task after the level 0 task as under it), and a task added under a root that was read as text with no child elements are `RangeError` |

### Gantt task export

`mspdiTasks` turns the tasks of a store not read from MSPDI (another service adapter, the consumer's own records) into a new `MspdiFile`, and `writeMspdi(file)` produces the text. `writeMspdi(file)` gives the same text until an edit.

| Item | Behavior |
|---|---|
| Document | `SaveVersion` 14 (12 with `dates: 'scheduled'`), `CurrencyCode` USD, `CalendarUID` 1, one base calendar (UID 1, `Name` Standard). If there are tasks, the first task in `Tasks` is the level 0 project summary task (UID 0, `Summary` 1). With no tasks, there is no `Tasks` |
| Project settings | `ScheduleFromStart` 1, the earliest task start as `StartDate` and the latest end as `FinishDate` (neither with no tasks), and `MinutesPerDay` (the commonest working weekday length, the longer of two equally common, 480 with no working weekday) and `MinutesPerWeek` (the week's working minutes, 2400 if zero) counted from the `calendar` week. Microsoft Project puts a file with no `StartDate` at today's date, which moves every task that nothing holds in place, and a one-day task in a 24-hour calendar reads as three without `MinutesPerDay` 1440 |
| `dates` | How Microsoft Project holds the dates. The default `'manual'` writes `Manual` 1 with `ManualStart`, `ManualFinish` and `ManualDuration` on every leaf task so that Project does not schedule them again (a summary task is `Manual` 0 and rolls up from its children, as the files Project writes do). `'scheduled'` writes no `Manual`, and puts an SNET (`ConstraintType` 4) on the start of every leaf task that has a start and no `constraint` of its own. Project goes on scheduling, so a link or a calendar can still put a task later. `Manual` is a Project 2010 element the 2007 schema has no place for. A `'scheduled'` file passes the 2007 schema and a `'manual'` file does not |
| `calendar` | The `WorkCalendar` passed to Gantt. One `WeekDay` per weekday (`DayType` 1 Sunday to 7), one single-day `Exception` (`Type` 1) with its name per day of `spec.exceptions`, and one `WorkWeek` with all seven `WeekDay` elements and its name per range of `spec.weeks`. A 24:00 end is `00:00:00`. Re-reading with `mspdiCalendars` gives the same `week`, the same exception days and names, the same ranges and names, and the same hours for every day. Writing a read file with no edit, or with task edits only, leaves `Calendars` as the bytes read. More than five ranges in a day is `RangeError` (MSPDI holds at most five `WorkingTime` elements a day. The count is taken after `WorkCalendar` merges adjacent ranges). Without it, seven working `WeekDay` elements for every day (`WorkingTime` 00:00:00 to 00:00:00), so `mspdiCalendars` reads 24 hours every day, as for a file with no `Calendar` |
| `fields` | Gantt `fields` (`TaskFieldMap` plus `name` and `progress`) as is. `start`, `end`, `duration`, `kind`, `parent`, `constraint`, and `predecessors` are read the way Gantt reads them. `name` and `progress` (0 to 1) are a key or `read`. `calendar`, `assignments`, `segments` and the baselines are read as the rows below say |
| `calendars` | The Gantt's `calendars`. Each is a base calendar of the file, UID 2, 3, ... in their order, its key the `Name` (a number is added where two names would differ only in case). A task whose `fields.calendar` is one of the keys gets its `CalendarUID`. One that is the `calendar` object itself is not written twice. With `inheritCalendar: true` a task with none of its own gets that of the nearest parent that has one, as the Gantt does |
| `resources` | The Gantt's `resources`: `records`, `name`, `calendar` and `capacity`. Each record is a work `Resource` (`Type` 1), UID 1, 2, ... in their order, with `MaxUnits` where `capacity` gives a number, and `AvailabilityPeriods` where it changes over time. One with a calendar gets a calendar of its own over that base calendar, as Project writes resources. Without the option the file has no resources and no assignments |
| Assignments | With `resources`, each entry of `fields.assignments` for one of them is an `Assignment`: its `Units` (1 without), the `Start` and `Finish` it works and its `Work`, as the load panel counts it, and the `Work` of the task is their sum. An entry for a resource not in `resources` is dropped. A `delay`, a length and `phases` are in the dates and the work alone, so they read back as plain `units` |
| Split parts | The first gap of `fields.segments` is `Stop` and `Resume`. Those two elements hold one gap, so a task in three or more parts reads back as two, from its start to the first gap and from there to its end |
| `baselines` | The Gantt's `baselines`, in order: the first is `Baseline` `Number` 0, the next 1, up to 10. An entry with a `key` is that saved plan of `fields.baselines`, and one without is the `baselineStart` and `baselineEnd` pair. Without the option the pair is written where the fields name one. Read back, a plan's `key` is its number, `'0'` for the first. A plan whose dates are missing or run backwards is left out. More than 11 is `RangeError` |
| `id` | Store id. It is the value that `parent` and link `source` point to. Two tasks with the same id are `RangeError` |
| `zone` | The zone in which Gantt reads times. The default is the runtime zone (same as Gantt) |
| `UID` | From 1 in `tasks` order. 0 is the project summary task. Root tasks and tasks whose `parent` is an outside task go under it (on re-read, `parent` is `'0'`) |
| Order and numbering | The order from the structure edits section (pre-order traversal of the `parent` tree) and `ID`, `OutlineNumber`, `OutlineLevel` |
| `Start`, `Finish` | The minutes Gantt draws (`taskTimes`) as the `zone` wall clock as is. A wall clock skipped by DST is not shifted either. A date-only start is 00:00 that day. A date-only end (inclusive of that day) is 00:00 the next day. With no value, there is no element |
| `Duration` | If `duration` reads, the rounded work minutes as `PT{h}H{m}M0S`, with `DurationFormat` 7 (work minutes). Otherwise there is no element (Microsoft Project computes it from the calendar) |
| `Summary`, `Milestone` | 1 only when `kind` is `summary` or `milestone` |
| link | Only `predecessors` that point to tasks in `tasks` become `PredecessorLink` (type and lag). Links that point to outside tasks are dropped |
| Re-read | Reading with `mspdiFields(file, { zone })` gives the same start and end minutes, `duration`, `kind`, `parent`, and links for each task, its calendar and assignments by the new UIDs, its parts and its saved plans. MSPDI times have no offset, so a wall clock that occurs twice due to DST reads as the earlier instant. A skipped wall clock (the spring gap, and in zones such as America/Santiago where DST changes at midnight, also 00:00 of a date-only value) reads as the wall clock of that instant (usually one hour later) (project zone section). The file text is the wall clock Gantt drew |
| Errors | Duplicate ids, parent cycles, calendar days with more than five ranges, and values that the field accessors or `writeMspdi` reject are `RangeError` |

The whole plan of a Gantt, from the options the Gantt already has:

```ts
import { createStore } from 'flowact/data';
import { mspdiTasks, writeMspdi } from 'flowact/mspdi';
import { asMinute, WorkCalendar } from 'flowact/scheduling';

const at = (text) => asMinute(Date.parse(`${text}Z`) / 60_000);
const day = [[480, 1020]];
const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
const calendars = new Map([['Four days', new WorkCalendar({ week: [[], day, day, day, day, [], []] })]]);
const people = createStore({ getId: (r) => r.id, records: [{ id: 'kim', name: 'Kim' }, { id: 'lee', name: 'Lee' }] });
const tasks = [
  {
    id: 'a',
    name: 'Framing',
    start: at('2027-03-01T08:00'),
    end: at('2027-03-09T17:00'),
    calendar: 'Four days',
    assignments: [{ resource: 'kim' }, { resource: 'lee', units: 0.5 }],
    segments: [{ start: at('2027-03-01T08:00'), end: at('2027-03-02T17:00') }, { start: at('2027-03-08T08:00'), end: at('2027-03-09T17:00') }],
    saved: [{ key: 'approved', start: at('2027-03-01T08:00'), end: at('2027-03-04T17:00') }],
  },
];
const fields = { name: 'name', start: 'start', end: 'end', calendar: 'calendar', assignments: 'assignments', segments: 'segments', baselines: 'saved' };
const resources = { records: people, name: (r) => r.name };
const xml = writeMspdi(mspdiTasks(tasks, fields, { id: (t) => t.id, zone: 'UTC', calendar, calendars, resources, baselines: [{ key: 'approved' }] }));
```

## Primavera XER

`readXer` reads an XER file into the plan shape `readMspdi` gives, one for each project in the file. The field accessors, the calendars, and the writer of this page then work on it, so an XER plan opens in a Gantt like a project XML file and can be saved as one.

```ts
import { createStore } from 'flowact/data';
import { createGantt } from 'flowact/gantt';
import { mspdiCalendars, mspdiFields, readXer, XerError } from 'flowact/mspdi';

try {
  const xer = readXer(new Uint8Array(await input.files[0].arrayBuffer()));
  for (const { code, name, file } of xer.projects) {
    const tasks = createStore({ getId: (r) => r.id, records: file.tasks });
    const fields = mspdiFields(file, { actuals: true });
    const { calendar, calendars } = mspdiCalendars(file);
    createGantt(el, { store: tasks, fields, calendar, calendars, summaryDates: 'stored', columns: [{ id: 'start', header: 'Start', time: fields.start }] });
  }
  for (const { line, message } of xer.problems) console.warn(line, message); // rows and cells read in part or left out
  for (const { table, rows, fields } of xer.unread) console.warn(table, rows, fields); // tables and columns not read
} catch (error) {
  if (error instanceof XerError) console.error(error.line, error.message); // the line that is broken
}
```

The dates are those the file holds, and nothing is scheduled while it is read. A schedule worked out by `autoSchedule` can have other dates than the program that wrote the file, because the two do not follow the same rules for progress, float, and the calendar of a lag.

| In the file | In the plan |
|---|---|
| `PROJECT` | One entry of `projects` with `id`, `code` (its short name), `name`, and `file`. The data date is `StatusDate`, which `mspdiStatusDate` reads |
| `PROJWBS` | Summary tasks in `seq_num` order, each with its activities first and then the WBS rows under it. `WBS` holds the WBS code. The dates are the span of what is under the row. The id is the `wbs_id`, or a new number where an activity has that number too |
| `TASK` | Tasks with the `task_id` as their id. `mspdiText(task, 'WBS')` is the activity ID. `Start` and `Finish` are the actual dates, else the early dates, else the planned dates. A start or finish milestone is a milestone |
| Durations | `duration` is the time worked from `Start` to `Finish` for a started activity, and the remaining length for one that has not started. `remaining` is the remaining length |
| Progress | The percent complete of the type the activity has: by duration, by units, or physical. An activity that has not started has 0 |
| Suspend and resume dates | A gap in the bar, where both dates lie within the activity |
| Level of effort, WBS summary activities | Tasks with `manual` true, so `autoSchedule` leaves them at the dates of the file |
| Constraints | The first constraint. "Start on" and "mandatory start" are both `MSO`, and "finish on" and "mandatory finish" both `MFO`. A second constraint is left out and reported |
| `TASKPRED` | Links with type and lag in work minutes, or in clock minutes where the project counts lags on a 24-hour calendar. A link to another project is left out and reported |
| `CALENDAR` | Work hours of each week day and the exception days, with the base calendar |
| `RSRC`, `RSRCRATE` | Resources with their calendar and their units, which can change over time. Labor and equipment are work resources |
| `TASKRSRC` | Assignments with units, work, and dates. One with a role and no resource is left out and reported |
| Baselines | Only where the file holds a saved project of another one. That project has `baselineOf`, and its dates are `baselines` of the tasks with the same activity ID. Planned dates alone are not read as a baseline |

`autoSchedule` counts a task by the calendars of its resources as well when it gets `resources`. An activity that is not resource dependent works by its own calendar, so leave `resources` out to schedule it that way.

Bytes are read as UTF-8 or UTF-16, and as Windows-1252 where they are neither. The file does not name its encoding, so pass `{ encoding: 'windows-1251' }` or another [encoding name](https://encoding.spec.whatwg.org/#names-and-labels) where names come out wrong. `encoding` in the result says which one was used. Numbers can have a point or a comma as their decimal sign, and dates are `YYYY-MM-DD` with or without a time.

One fault does not cost the plan. What the plan can do without is left out and reported in `problems`, with its line, and the rest is read:

| In the file | What is read |
|---|---|
| A `clndr_id` of a project or an activity that the file does not hold | The default calendar. A resource gets no calendar, and a calendar whose base is missing, or leads back to it, has no base |
| A `parent_wbs_id` or a `wbs_id` outside the project | The row or the activity at the top level. The parent of the project's own WBS row is always outside, and is not reported |
| A link, an assignment, a rate, a WBS row, or a schedule option that names a project, an activity, or a resource that the file does not hold | Nothing of that row |
| A baseline project that the file does not hold | The plan without that baseline |
| A quantity, a rate, a percentage, a lag, hours per day or week, or a date beside those of the activity, that cannot be read or is out of range, such as a percentage over 100 or a quantity below 0 | The row as if the cell were empty |
| A code that is not known, such as a new activity type | The row as if the cell were empty. A link with such a type is left out |
| A broken calendar that nothing uses | Nothing of that calendar |
| A row with fewer cells than columns | The row, with the rest empty. Empty cells past the last column are dropped without a report |
| A name over 512 characters, or with a character XML cannot hold | The name cut, or without the character |
| Lines after `%E` | Nothing of them |

`readXer` throws only where the plan would be wrong without what is broken:

| Case | Error |
|---|---|
| The text does not start with `ERMHDR` | `XerError('not-xer')` |
| The bytes are not in the encoding given, or `encoding` is no encoding name | `XerError('bad-encoding')` |
| A row with a value past the last column, a line with an unknown mark, a start, a finish, or a length of an activity that cannot be read, a broken calendar that is in use, the number of a project, calendar, WBS row, activity, or resource missing or used twice, an activity without its project, a WBS row above itself, or no `%E` line at the end | `XerError('bad-line')` |

Each has `line`, from 1, and the message names the line, the table, and the column. Broken lines in tables that are not read do not stop the reader.

Names come out as the file has them, also one that begins with `=`, `+`, `-`, or `@`, which a spreadsheet can take for a formula. The sheet of a Grid carries them on unchanged, and the writers of `flowact/export` make them safe: `toCsv` puts a `'` before such a text unless `escapeFormulas` is `false`, and `toXlsx` writes every text as text. An app that writes its own CSV has to do the same.

## P6 path

Primavera P6 imports and exports MSPDI files written by Microsoft Project. This section is about that way out of this package, which reads [XER files](#primavera-xer) but writes neither XER nor P6 XML. The exchange has not been tried with P6 itself.

The elements below are read or kept as written, but the result in P6 can differ from the behavior of this package.

| Element | Behavior of this package | What can differ on the P6 side |
|---|---|---|
| `ID` | Recomputed only on structure edits. The record id is `UID` | If P6 is set to take Activity ID from `ID`, the ID of the same activity changes after tasks are added or deleted. `UID` stays |
| `IgnoreResourceCalendar` | Left as is. scheduling has no input to turn off resource calendars per task | `autoSchedule` computes with the intersection of the assigned resource calendars, and P6 may compute with the task calendar alone |
| Actual values | Left as is. Moving the `Start` of a started task leaves `ActualStart` unchanged | P6 may use either of the mismatched `Start` and `ActualStart` |
| `LinkLag`, `LagFormat` | Reads `LinkLag` as 1/10 minutes. A work `LagFormat` is work minutes; an elapsed format (4, 6, 8, 10, 12 and 36 to 44) is the clock minutes of `lagUnit: 'elapsed'`. A percent format (19, 20, 51 and 52) is `lagUnit: 'percent'` | P6 may convert an elapsed or a percent lag differently |
| Calculated values | Leaves `EarlyStart`, `EarlyFinish`, `LateStart`, `LateFinish` as is (stale after edits) | P6 may recompute them or use the stale values |
| `Work` | Does not recompute task and assignment `Work` when only a duration changes | The work of a task whose duration changed goes out stale |
| `PercentComplete` | `progress` is `PercentComplete`. `PhysicalPercentComplete` stays as is | `progress` edits may not reach P6 |
| Assignment `Delay` | Not read. A delayed assignment has a `Start` that differs from the task, so its dates do not follow edits | The delayed assignment keeps its dates when the task moves |
| `StartDate`, `StatusDate` | Left as is in files scheduled from the start (`ScheduleFromStart` 1). Moving a task before it does not change it | P6 Data Date can land after the start of the first task |

## Read rules

| Item | Behavior | Reference |
|---|---|---|
| Element | `MspdiElement` has the local name. With no child elements it has `text` (references and CDATA resolved, line endings as LF). With child elements it has `children`. An empty element tag gives `text: ''` | |
| Source fragments | Each element has `raw` (`before`, `open`, `inner` or `after`, `close`). All are slices of the source, so CRLF, quotes, attribute order, entity forms, and comments stay. Joining the fragments in order gives the source | |
| Record | `Task` under `Tasks`, `Resource` under `Resources`, `Calendar` under `Calendars`, `Assignment` under `Assignments`. They are the same objects as the elements in the tree | |
| id | The decimal string from reading the `UID` text as an integer. `007` and `7` give `'7'`. The element text stays as is | https://learn.microsoft.com/en-us/office-project/xml-data-interchange/uid-element |
| Blank row | A `Task` with `IsNull` 1 is no task. It is not in `tasks` and is no task's parent. Its element stays in the `project` tree alone, and writing puts it back as it was | https://learn.microsoft.com/en-us/office-project/xml-data-interchange/isnull-element |
| `parent` | The nearest preceding task in file order with a smaller level. The level is `OutlineLevel`. If that is missing, it is the number of parts in `OutlineNumber` (`0` is 0). If both are missing, it is 1 | https://learn.microsoft.com/en-us/office-project/xml-data-interchange/outlinelevel-element |
| `predecessors` | `PredecessorLink` elements whose `CrossProject` is not 1. `Type` 0 is FF, 1 FS, 2 SF, 3 SS, and FS if missing. Other numbers are dropped. `LinkLag` (1/10 minutes) divided by 10 and rounded to a whole minute gives `lag` (the element stays as written until the lag is edited): work minutes with a work `LagFormat`, and the clock minutes of `lagUnit: 'elapsed'` with an elapsed format. With a percent format (19, 20, 51 and 52) `LinkLag` is the percentage itself, with `lagUnit: 'percent'`: a share of the length of the predecessor. The engine counts an elapsed percent (20 and 52) in work time too, so its dates can differ from Project's | https://learn.microsoft.com/en-us/office-project/xml-data-interchange/predecessorlink-element , format numbers https://learn.microsoft.com/en-us/office-project/xml-data-interchange/xml-schema-for-the-tasks-element |
| `assignments` | `Assignment` records whose `TaskUID` is that task, in file order | https://learn.microsoft.com/en-us/office-project/xml-data-interchange/assignment-element |
| Dates | `readMspdi` does not parse dates, so out-of-bounds dates do not make the file read fail. Date reads (accessors) accept only `YYYY-MM-DDTHH:MM:SS`. A value outside 0001-01-01 to 9999-12-31, or, with `zone`, a value whose instant is outside that range, cannot be read. Writing it is `RangeError` | |
| Input | Bytes are UTF-8 only. A BOM stays as the first character of the root `before`. If the `encoding` of the XML declaration is not UTF-8, the input is rejected | https://www.w3.org/TR/xml/#charencoding |

## Errors

| Case | Error |
|---|---|
| Broken XML, no root element or two root elements, non-UTF-8 bytes or `encoding` | `ImportError('bad-xml')` |
| DOCTYPE | `ImportError('doctype')` |
| The root element is not `Project` | `MspdiError('not-mspdi')` |
| A record has no integer `UID` | `MspdiError('bad-uid')` |
| Two records of the same kind with the same id | `MspdiError('duplicate-uid')` |

The message includes the source offset and the element name.
