# flowact/time

The layer that reads date and time values in project data and writes them back in their original format. It reads the notations that differ per service (date only, offset time, epoch, floating time, duration) into one value that components use, and writes edit results back by the notation rules it read. No DOM. The only dependency is `flowact/recurrence`.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/time`.

## API

```ts
const due = keyField<Issue>(['fields', 'duedate'], isoDate);
const v = due.read(issue, 'Asia/Seoul');            // { wall, dateOnly: true } | null | undefined
const next = due.write(issue, { ...v, wall: v.wall + DAY }, 'Asia/Seoul'); // a copy, only that field changes

const created = keyField<Issue>(['fields', 'created'], isoDateTime);
created.write(issue, created.read(issue, zone), zone); // notation (+hhmm, fraction digits) follows the original value

const estimate = keyDuration<Issue>(['fields', 'timetracking', 'originalEstimateSeconds'], seconds, 'work');
```

- `TimeValue` is `{ wall, dateOnly }`. `wall` is wall-clock ms in the component zone (`WallTime`). A date-only value is not zone-converted.
- `TimeFormat` is the notation of one value. `parse` does not throw. An empty value is `null`, and an unreadable value is `undefined`.
- `TimeField` and `DurationField` are locations inside a record. Service-specific paths (a JSON string inside an array, a value and flag pair) are implemented by the user.
- `DurationFormat` is the notation of one duration value. `parse(raw)` returns minutes (a fraction if raw has seconds) and does not throw. `format(minutes, prev)` follows the notation of prev. `DurationField.basis` is `'work'` (working minutes, task length) or `'elapsed'` (clock time).
- `WallTime` is a re-export of the type from `flowact/recurrence`.
- `instantIn(wall, zone, before)` is the instant that the zone's wall clock points to. A time that occurs twice gives the first, or the second if `before` was the second. Use it when a custom format follows the same write rules as the built-in formats. A custom format that writes the original zone's wall clock without an offset also throws `AmbiguousTimeError` if reading back the wall clock it would write gives a different instant. Components show this error with the same text as for the built-in formats (see [Original zone](#original-zone)).

### Original zone

A record where each value has its own wall-clock zone. The `zone` in `KeyFieldOptions`, the third argument of `keyField`, points to the location of an IANA zone name inside the record.

```ts
const start = keyField<Meeting>('start', isoLocalDateTime, { zone: 'zone' });
// { start: '2026-03-10T09:00', zone: 'America/New_York' }
start.read(meeting, 'Europe/London');   // wall 2026-03-10T13:00
start.write(meeting, v14, 'Europe/London'); // start '2026-03-10T10:00', zone unchanged
start.zone?.(meeting);                  // 'America/New_York'
```

- Reading gives the display zone's wall clock. Writing writes the same instant as the original zone's wall clock in the original notation. The zone location is not written. If the zone is missing, `null`, or an empty string, there is no original zone.
- Wall-clock notations (`isoLocalDateTime`, `minutes`) are read and written in the original zone. Instant notations do not use the original zone for reading, and `isoDateTime` writes the original zone's wall clock and offset. Date-only values and `epochMs` ignore the original zone.
- The second instant of a time that occurs twice in the original zone (DST end) cannot be written in a wall-clock notation. That wall clock reads as the first instant (one hour earlier), so write throws `AmbiguousTimeError` (a subclass of `RangeError`, with the canonical name of the original zone in `zone`) and does not write the record. The first instant, offset notation (`isoDateTime`, where the offset distinguishes the second too), and `epochMs` are written as is. Components catch this error and show the `ambiguousTime(zone)` text from `flowact/time-editor`.
- If the runtime `Intl.DateTimeFormat` does not accept the zone name, a wall-clock notation read gives `undefined` and a value write throws `RangeError`. An instant notation read gives the value. `zone(record)` is the canonical name of an accepted name (`America/New_York` for `US/Eastern`) or `undefined`, and `zoneName(name)` gives that name. `zonesDiffer(a, b)` says whether two names are of two places. Which of several names for one place it returns follows the runtime (Chrome `Asia/Calcutta`, Firefox `Asia/Kolkata`). Where the runtime returns an alias as is (`US/Eastern` in WebKit), the alias is mapped to a name in the `Intl.supportedValuesOf('timeZone')` list with the link table of the IANA tz database 2026f (public domain): `US/Eastern` becomes `America/New_York`, `Iceland` becomes `Atlantic/Reykjavik`, and `Etc/UTC` becomes `UTC`. A few names still differ between browsers. WebKit keeps ten GMT names such as `GMT` and `Etc/GMT0`, for which Chrome and Firefox give `UTC`, and for a place that the tz database merged into another zone (`Africa/Timbuktu`, `America/Atikokan`, `Antarctica/South_Pole`, `Atlantic/Jan_Mayen`, `Pacific/Kanton`, `Pacific/Yap`) it gives the merged zone name or the received name, where Chrome gives the name of another place in the same zone.
- To give a custom format the `zone` option, the format handles `recordZone`, the last argument of `parse` and `format`, and declares `recordZone: true`. Without the declaration, creating the `keyField` throws `TypeError`.

### A format for a key that holds a date only or a time

Some services put both a date-only value and a timed value under one key (the `start` of a Notion page property). No built-in notation reads both, so write a `TimeFormat` that picks between two by the length of the text.

```ts
const dayOrTime: TimeFormat<string> = {
  parse: (raw, zone) => (typeof raw === 'string' && raw.length === 10 ? isoDate : isoDateTime).parse(raw, zone),
  format: (value, zone, prev) => (value.dateOnly ? isoDate : isoDateTime).format(value, zone, prev),
};
const start = keyField<Page>('start', dayOrTime);
start.read({ start: '2026-12-01' }, 'Asia/Seoul');            // { wall, dateOnly: true }
start.read({ start: '2026-12-01T09:30:00+09:00' }, 'UTC');    // { wall, dateOnly: false }
```

- It does not declare `dateOnly`, because either kind can arrive. So the day rule of an empty field comes from the component option.
- On write, the kind of the value picks the notation. A timed value follows the offset notation and fraction digits of `prev`; a date-only value does not look at `prev`.
- It does not declare `recordZone`, so it cannot be used with the `zone` option of `keyField`. A service that keeps the zone apart needs `recordZone: true` and must pass on the last argument of `parse` and `format`, as the two built-in notations do.

### Floating check

```ts
isFloating(start, meeting); // true for an isoLocalDateTime value without a zone. same for an empty value
```

- Whether a value is the same wall clock in every zone. Components use it to set the time editor's `floating` option.
- `TimeFormat.floating` is set by the wall-clock notations (`isoLocalDateTime`, `minutes`). A `keyField` with such a format implements `TimeField.floating(record)` and returns true when the record has no original zone. It also answers for an empty value.
- For a field without `floating` (a custom field, an `flowact/icalendar` field), the value is read in `UTC` and `Etc/GMT-14`, and it is true if both give the same wall clock and the value is not date only. An empty value has nothing to check, so it is false.

### Range end rules

Helpers shared by components that treat start and end as a range (Gantt, Scheduler). A date-only end is an inclusive end (through that day), so converting it to an exclusive end adds one day.

```ts
readBound(v, end);                       // WallTime. 00:00 of the next day if end and date only, otherwise v.wall
writeBound(now, t, end, fieldDateOnly);  // TimeValue to write for exclusive bound t. undefined if now is already t
toDateOnly(v);                           // date-only value of the day v falls on (00:00 of that day)
```

- `writeBound` returns a date-only value if `now` is date only, or if `now` is empty and `fieldDateOnly` is true. A date-only start is the date of `t`, and a date-only end is the date of the minute just before `t`. Date-only values compare by date.

### Date text

The `Intl.DateTimeFormat` that components share when they show dates and times as text. It loads no locale data and uses only the runtime `Intl`. Time value shapes (`TimeValue`, `WallTime`) stay the same.

```ts
const o = { locale: 'de-DE', hourCycle: 'h23', calendarSystem: 'persian' } as const;
dateText(o, { year: 'numeric', month: 'long' }).format(v.wall); // same o and fields reuse the same formatter
dateText(o, { hour: 'numeric', minute: '2-digit' }).formatRange(from, to);
```

- `DateTextOptions` is `locale`, `hourCycle` (`h11`, `h12`, `h23`, `h24`), `calendarSystem` (an `Intl` calendar id, for example `persian`, `japanese`), and `timeZone`. Missing keys other than `timeZone` use the `Intl` defaults (runtime locale, the locale's time notation, the locale's calendar).
- The calendar system option key is `calendarSystem`. `calendar` is not used because it is the working calendar (`WorkCalendar`) key in Grid, Gantt, Kanban, the time value editor, the Timeline view, and `flowact/timeline` `DragConfig`. Components take the same names `locale`, `hourCycle`, and `calendarSystem` as option keys and can pass that option object through as is.
- `timeZone` is the zone for showing instants (epoch ms). Without it the zone is `UTC`, and on the `WallTime` axis wall-clock values show as is. Do not pass the component's `zone` option. Component values are already wall clocks in that zone.
- `DateFields` is `Intl.DateTimeFormatOptions` without `timeZone`, `calendar`, `hourCycle`, and `hour12`. If these four reach fields despite the type, they are ignored and only the `DateTextOptions` values are used (`hourCycle` decides even if `hour12` is present).
- Formatters are cached by locale and the full set of options that have values (key order does not matter). A malformed locale or calendar id, or a zone the runtime does not accept, throws `RangeError` like `Intl`. A well-formed calendar id that the runtime lacks falls back to the locale's default calendar like `Intl`.

## Notations

| export | raw | Rule |
|---|---|---|
| `isoDate` | `YYYY-MM-DD` | Date only. A value with a time is written as the date of that wall clock |
| `isoDateTime` | ISO 8601 with offset | Offset notation (`Z`, `+hhmm`, `+hh:mm`), presence of seconds, and fraction digits follow prev. The offset number is the zone offset of that instant. If there is an original zone, that zone's offset |
| `epochMs` | ms number or numeric string | Follows the type of prev. A value in seconds is read as 1970 with no notice (below) |
| `isoLocalDateTime` | ISO 8601 without offset | Floating. Zone does not change it. If there is an original zone, that zone's wall clock |
| `minutes` | `Minute` integer | Compatible with `flowact/scheduling`. Floating. If there is an original zone, that zone's wall clock |
| `seconds`, `milliseconds` | number or numeric string | Duration. Follows the type of prev |
| `workUnits(o)` | `1w 2d 4h 30m` | Converted using daily working hours and working days per week. Written as integers from the largest unit down |

`epochMs` does not ask for the unit. Give it the 10-digit seconds value `1699110000` and it is a readable number, so it reads as 1970-01-20 rather than `undefined`, and nothing is reported. When a service sends seconds, multiply by 1,000 into milliseconds before building the field. There is no seconds notation: the same number cannot be told apart as seconds or milliseconds from the value alone, and guessing lets a wrong date in quietly.
