# flowact/icalendar

An adapter that imports iCalendar (RFC 5545) `.ics` text into store records and writes an edited store back to `.ics` text. It takes only text or bytes the consumer passes and returns only text. It takes no URL and sends no request. No DOM. The only dependencies are `flowact/time` and `flowact/recurrence`.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/icalendar`.

## API

```ts
import { createStore } from 'flowact/data';
import { createGrid } from 'flowact/grid';
import { createScheduler } from 'flowact/scheduler';
import { icsFields, icsTasks, icsText, icsWriter, readIcs, writeIcs } from 'flowact/icalendar';

const file = readIcs(new Uint8Array(await input.files[0].arrayBuffer())); // { calendars, records }
const store = createStore({ getId: (r) => r.id, records: file.records });
const title = (r) => icsText(r, 'SUMMARY') ?? '';

createGrid(gridEl, { source: store, zone, columns: [
  { id: 'title', header: 'Title', value: title },
  { id: 'start', header: 'Start', time: icsFields.start },
  { id: 'end', header: 'End', time: icsFields.end },
] });
createScheduler(schedulerEl, { store, fields: icsFields, writer: icsWriter, title, zone });

const text = writeIcs(file, store.ids().map((id) => store.get(id))); // CRLF, 75 octet fold

// Gantt tasks. pass the fields and zone given to createGantt as is
const tasks = taskStore.ids().map((id) => taskStore.get(id));
const ics = writeIcs({ calendars: [] }, icsTasks(tasks, ganttFields, { uid: (t) => `${t.id}@example.com`, zone }));
```

- `readIcs(input)`. A string or `Uint8Array`. A fold can fall in the middle of a UTF-8 character, so pass the file as bytes (a string is already broken at decode). Broken structure (a `BEGIN` or `END` without its pair, content outside `VCALENDAR`, a record without `UID`, two records with one id) throws `SyntaxError` with a line number.
- A line that cannot be read does not cost the file. A line no property can be split out of (Apple's `X-APPLE-STRUCTURED-LOCATION` with an unescaped `;` in a parameter, say) stays in its component's `properties` as written and is listed in `file.unreadable` as an `IcsUnreadable` (`{ line, text, name, component }`). An unedited file still writes back unchanged. Nothing is read from such a line, so a value the component needs, `DTSTART` say, reads as absent, and only the `component` and `name` of the `unreadable` entry say so. `name` is the name the line starts with, upper case, or `undefined` when it starts with none.
- `IcsComponent` is `{ name, properties, components }`. `properties` holds the unfolded content lines as written, in file order. `VTIMEZONE`, `VALARM`, and `X-` properties also stay as lines.
- `IcsRecord` is a `VEVENT` or `VTODO` directly under `VCALENDAR` with an added `id`. `id` is the `UID`. For an occurrence override it is the `UID`, a space, and the `RECURRENCE-ID` value. It is the same object as the component inside `calendars`. If the calendar has a `VTIMEZONE`, `timezones` is the list of those components (see the `TZID` rows in value rules below). A copied record (`{ ...record }`) has it too.
- `icsText(component, name)`. The TEXT property value as a string with escapes (`\\`, `\;`, `\,`, `\n`) resolved.
- `icsRelations`. Reads and writes `RELATED-TO` lines (RFC 5545 3.8.4.5) in the shape of `flowact/data` `RelationField`. Each line is `{ source, kind }`, where `source` is the unescaped `UID` and `kind` is the uppercase `RELTYPE` (`PARENT` when missing, 3.2.15). Writing keeps the lines of remaining relations as written (other params included) in place, removes the lines of dropped relations, and appends new relations as `RELATED-TO;RELTYPE=<kind>:<UID>` lines. A new relation without `kind` is `SIBLING`, because a line without `RELTYPE` is `PARENT` and would change the hierarchy. A `kind` that is not a token throws `RangeError`. A line that points to a `UID` not in the store also stays. A write that only reorders relations does not reorder lines.
- `icsFields.start` (`DTSTART`) and `icsFields.end` (`DTEND`, `DUE`, or `DTSTART` with `DURATION`) are `IcsTimeField` (a `TimeField` that always has `zone(record)`). `rrule`, `exdate(record, zone)`, `rdate(record, zone)`, and `recurrenceId(record, zone)` have the shape of the recurrence accessors in Scheduler `EventFields`. `rdate` reads a `VALUE=PERIOD` value as its start. `instanceEnd(record, start, zone)` is the end of an RDATE `PERIOD` occurrence and of a `DURATION` series occurrence (see value rules below). `instanceRemoved(record)` is true for an override that has both `RECURRENCE-ID` and `STATUS:CANCELLED` (the value in any case, RFC 5545 section 2), so Scheduler does not draw that occurrence (occurrence cancellation, RFC 5546 3.2.5). A series with `STATUS:CANCELLED` and no `RECURRENCE-ID` is not covered. There is no write side; the line goes out as read. When a Scheduler "All events" or "This and following events" edit removes such an override, `icsWriter` writes its original start as `EXDATE`.
- `icsWriter` is a Scheduler `writer`. `icsFields` writes the times, and this writes the `RRULE`, `EXDATE`, `RDATE`, `RECURRENCE-ID`, `UID`, and `SUMMARY` lines of series edits. `RDATE` pairs the received starts by position with the values in `icsFields.rdate` order and changes those lines keeping their form. A `PERIOD` in duration form keeps the duration. In end form, the end moves by the same elapsed time as the start. If the counts differ, it writes one `RDATE` line in the `DTSTART` form. If the received values equal the values in the record, the line is not changed. `newId()` is a random 128-bit hex `UID`.
- `writeIcs(file, records)`. Writes `file.calendars` in order and puts the record with the same id in each VEVENT and VTODO slot. A record not in the store is dropped. A record that was not in the file goes to the end of the calendar with the same `UID`. Otherwise it goes to the end of the first calendar that has a `VTIMEZONE` for every `TZID` the record uses (a record without `TZID` goes to the first calendar). If no such calendar exists, it throws `RangeError` with the `TZID` name (RFC 5545 3.2.19: a `TZID` must point to a `VTIMEZONE` in that calendar). If passed without calendars, the new `VCALENDAR` has no `VTIMEZONE`, so a new record with `TZID` is rejected. If several files went into one store, pass `{ calendars: files.flatMap((f) => f.calendars) }`. Only components that are the same object as in `file` count as unedited records. A copied object is checked like an edited record even if its lines are the same. A checked record whose end is before its start (RFC 5545 3.8.2.2), or whose lines contain a control character other than HTAB (CR, LF, and others) (3.1), throws `RangeError`. Two records with the same id also throw `RangeError`. If even one record fails, no text is produced. A move writes the start first, so `icsFields.start.write` does not block the end order.
- `icsTasks(tasks, fields, { uid, zone?, stamp?, calendar? })`. Converts Gantt tasks into new records to pass to `writeIcs`. See the Gantt tasks section below.
- Resources. No property is read as the resources of an event. An app keeps them in a line of its own, which every edit and export leaves in place, also for one occurrence of a series ([the field to copy](https://github.com/flowaction/flowact/blob/main/packages/scheduler/README.md#one-occurrence-on-another-resource)).

## Gantt tasks

`fields` is `IcsTaskFields` (`start`, `end`, `duration`, `name`). It takes Gantt `GanttFields` as is. `start` and `end` are `Minute` keys (wall-clock minutes in `zone`) or `TimeField`. `duration` is a working-minutes key or `WorkDuration`. `name` is a key or an accessor. `kind` and `parent` are not read. `zone` defaults to the runtime zone, as in Gantt. `calendar` is the `WorkCalendar` passed to Gantt, or a function that gives the calendar for a task if it differs per task.

| task | component | Time properties |
|---|---|---|
| Start and end | `VEVENT` | `DTSTART`, `DTEND` |
| Timed start with an end at the same time (milestones and similar) | `VEVENT` | `DTSTART`, `DURATION:PT0S`. `DTEND` must be after `DTSTART` |
| Start and duration (end field empty), with `calendar` | `VEVENT` | `DTSTART`, `DTEND`. The end is `calendar.add(start, duration)`, the end Gantt draws. For a date-only start, the day of one minute before that end is the last day |
| Start only (includes duration-only tasks without `calendar`) | `VEVENT` | A timed start gets `DTSTART` and `DURATION:PT0S`. A date-only start is `DTSTART` alone, that one day |
| End only (a task with only a due date) | `VEVENT` | The due date is the `DTSTART`. A timed one gets `DURATION:PT0S`, a date-only one the next day as `DTEND`. Outlook and Google show no `VTODO` |
| No dates | Dropped | |

- Times are in UTC form, and date-only values use `VALUE=DATE`. No `TZID` is written, so no `VTIMEZONE` is needed. A date-only end (inclusive) is written as the next day's `DTEND` or `DUE` (exclusive).
- A summary task is exported with its stored start and end. A summary drawn only from its descendants with no dates of its own is dropped like a task without dates. Kind (`kind`) is not written.
- A task whose start and end have different value kinds throws `RangeError`. Sub-second parts are dropped (iCalendar times are in seconds).
- `UID` is `uid(task)`. Giving the same value for the same task lets a calendar app take a re-exported file as an update. `DTSTAMP` is `stamp` (epoch ms, default now).
- Every record `icsTasks` makes is new, so `writeIcs` checks it. A task whose end is before its start, two tasks with the same `uid`, or a `uid` containing CR or LF makes the whole export throw `RangeError`.
- CR, LF, and CRLF in the name (`SUMMARY`) are each written as one TEXT line break `\n` (RFC 5545 3.3.11). Reading it back gives LF. Every other control character but HTAB is dropped: no content line may hold one. The same goes for an `icsWriter` title and an `icsRelations` `UID`.
- Reading back with `readIcs` and reading `icsFields` in the same `zone` gives each task's start and end to the second. A task with only a due date reads back with that due date as its start too, and a task with only a timed start reads back with that start as its end.

## Value rules

| Form | Read | Original zone (`zone(record)`) | Write |
|---|---|---|---|
| `VALUE=DATE` | Date only | None | Date. `VALUE=DATE` kept |
| floating | The same wall clock in every display zone | None | Wall clock |
| UTC (`Z`) | The instant as the display zone's wall clock | `UTC` | UTC form |
| `TZID` (IANA name) | The `TZID` zone's wall clock converted to the display zone. Computed with tzdb, `VTIMEZONE` is not read | Canonical IANA name | `TZID` wall clock. Params unchanged |
| `TZID` (other, with `VTIMEZONE`) | The instant computed with the `VTIMEZONE` of the same `TZID` in the record's `timezones`, as the display zone's wall clock | None. Core gets a time with an offset | Original `TZID` wall clock. Params unchanged |

- A date-only `DTEND` or `DUE` is an exclusive end, so `end` reads it as the previous day and writes it one day later. A date-only end in the suite is an inclusive end.
- `DURATION` adds days and weeks to the `DTSTART` zone's wall clock and adds hours, minutes, and seconds to the instant. Writing `end` recomputes and writes `DURATION`.
- `VTIMEZONE` computation (RFC 5545 3.6.5). For each `STANDARD` and `DAYLIGHT`, `DTSTART`, `RRULE` (expanded with `flowact/recurrence`), and `RDATE` are the transition times, and `TZOFFSETTO` applies from that time. Before the first transition, that transition's `TZOFFSETFROM` applies. An overlapping time takes the earlier one, and a gap time takes the offset before the gap (3.3.5, same as IANA zones). A `VTIMEZONE` without subcomponents or that cannot be read counts as absent. A definition with two transitions within one day may be read incorrectly.
- `instanceEnd(record, start, zone)`. The exclusive end of the occurrence that starts at `start` in the series zone's wall clock. If `start` is the start of an RDATE `PERIOD`, it is that end. In duration form, it is the start plus that duration (days and weeks in that value's zone wall clock). The `DTSTART` occurrence follows the rules below even if a `PERIOD` has the same start. Otherwise a `DURATION` series has the same nominal length per occurrence, so a `P1D` occurrence is 23 or 25 hours on a DST transition day (3.8.5.3). A duration without days or weeks counts from the instant of `start`. So if an occurrence expanded in the display zone lands on the second instant of an overlapping time in the `TZID` zone, it ends after that occurrence's start, not after the first instant with the same wall clock. A `DTEND` or `DUE` series gives `undefined` (each occurrence uses the elapsed time of the first occurrence).
- Writing changes only that one property line. If an unpaired value switches between date only and time, `VALUE=DATE` is added or removed, and `TZID` is removed when going to a date. A property that did not exist is appended and follows the form of its pair (`DTSTART` and `DTEND` or `DUE`). Without a pair, a time is in UTC form. `null` removes the property.
- A write that mixes value kinds (date only, time) between start and end, a date-only `DTSTART` with a `DURATION` that has hours, minutes, or seconds, changing the `DTSTART` value kind of a recurring record, and removing `DTSTART` from a VEVENT or `DURATION` record throw `RangeError` (RFC 5545 3.8.2.2, 3.6.1).
- `EXDATE` and `RECURRENCE-ID` are written in the `DTSTART` form. `RRULE` is written in the canonical order Scheduler gives, but the original line stays if the rule is the same. An `EXDATE` value that falls after year 9999 in the `DTSTART` form (9999-12-31 moved by a whole-series move, a late time on 9999-12-31 in a zone west of UTC in a UTC-form series) is not written. That value would not read back, and the occurrence at that position is also outside the range the suite reads, so there is no occurrence to exclude.
- `SEQUENCE` and `DTSTAMP` are not changed. `VTIMEZONE` is not created. Writing does not change a value's `TZID`, so editing imported records needs no new `VTIMEZONE`. A new record with a non-IANA `TZID` also goes into the calendar that has that `VTIMEZONE` through `writeIcs`, and throws `RangeError` if there is none.
- A `TZID` that is neither an IANA name nor defined in the record's `timezones` gives `undefined` on read and `RangeError` on write (Grid shows it with `messages.writeFailed`).
- The second instant of a time that occurs twice in the `TZID` zone (DST end) cannot be written in `TZID` form. Per RFC 5545 section 3.3.5 that wall clock reads as the first instant, so write throws `AmbiguousTimeError` from `flowact/time` (with the IANA name or `TZID` value in `zone`) and does not write the record. This is the same for IANA names and `VTIMEZONE` definitions. `EXDATE`, `RECURRENCE-ID`, and `RDATE` go through the same write. The UTC form and an end written as `DURATION` (elapsed time) write the second instant as is.

## Serialization

- Every line ends with CRLF, and a line over 75 octets is folded at a UTF-8 character boundary. Unedited lines keep the unfolded characters as is, and fold positions may differ from the input.
- In each component, properties come before subcomponents (RFC 5545 3.6 order). Input that mixes properties and subcomponents comes out in this order.

## What still differs in a calendar app

Outlook and Google take the files this package writes, but the following remains. The ground is Microsoft's published [iCalendar behaviour of Outlook](https://learn.microsoft.com/en-us/openspecs/exchange_standards/ms-stanoical/2637212b-2ddc-4706-8202-c796fb3f748b) (Outlook 2007 through the new Outlook) and Google's help pages.

- Outlook opens a file with two or more events as a new calendar. It does not merge them into the calendar on screen.
- Google Calendar takes [up to 1 MB](https://support.google.com/calendar/answer/45654?hl=en). A larger export has to be split.
- `UID` has to stay [within 202 bytes](https://learn.microsoft.com/en-us/openspecs/exchange_standards/ms-stanoical/a2bf198d-2110-487e-b1f4-4794210f4cb0) for Outlook to take it. `uid` comes from the app, so the app keeps to it.
- Neither Outlook nor Google shows a `VTODO`, which is why `icsTasks` writes only `VEVENT`.
- No `METHOD` is written. Without one Outlook [reads it as `PUBLISH`](https://learn.microsoft.com/en-us/openspecs/exchange_standards/ms-stanoical/5a9faf28-cab6-476b-9697-163c4fc65aa7). Times are written in UTC, so no `VTIMEZONE` is needed either.
- The new Outlook drops a property that comes after `VALARM`, so properties are written before sub-components.

## Out of scope

- There is no helper that adds `UID` and `DTSTAMP` to events newly created in Scheduler or elsewhere. `icsTasks` takes only the Gantt task shape.
- An end set only by a Gantt duration (`duration`) passed without `calendar`. It cannot be determined without a working calendar, so the task goes out as a start with no length. The milestone kind (`kind`) is not read, so a milestone with a nonzero duration is exported with the duration end.
- Editing a series master's `DTSTART` in Grid or the Timeline view (`icsFields.start.write`) changes only the `DTSTART` line. `EXDATE`, `RDATE`, and overrides (`RECURRENCE-ID` components) are not moved, so they stay at the old occurrence times. A whole-series move uses the Scheduler "All events" path (`editOccurrence`). This path moves `DTSTART`, `EXDATE`, `RDATE`, `UNTIL`, and `RRULE` together and removes overrides.
- Scheduler rejects "This and following events" edits and deletes (after the first occurrence) on a series with RDATE through `rdate`, because truncating would require splitting `RDATE` across two series.
- A `VALUE=DATE` `RDATE` in a timed series is drawn as a 00:00 occurrence on that day, and an "All events" move that is not in whole days writes only the date.
- A `RANGE=THISANDFUTURE` override is read as a single-occurrence override. Two `RECURRENCE-ID` values that write the same moment in different forms are different ids.
- A `RANGE=THISANDFUTURE` cancellation removes only that one occurrence.
- In range mode, Scheduler drops a `STATUS:CANCELLED` override that the server removed from the store through the response for the range that holds the override's `DTSTART` and `DTEND`. When the override moved the occurrence to another day, a response for the original occurrence's range alone does not drop it, and that occurrence is not drawn either.
- A series with a non-IANA `TZID` has no `zone()`, so Scheduler expands it in the display zone's wall clock. If the DST transition days of the display zone and that `VTIMEZONE` differ, occurrences between them are one hour off from the original zone's wall clock.
