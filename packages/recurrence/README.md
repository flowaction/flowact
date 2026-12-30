# flowact/recurrence

Recurrence rules. Parses RFC 5545 RRULE into a typed rule and expands recurring instances in wall-clock time. No DOM and no external dependencies. The base for recurring events and exception dates in Scheduler.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/recurrence`.

## API

```ts
const rule = parseRule('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'); // an invalid combination throws RRuleError
serializeRule(rule); // 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'

const start = wallTime(2026, 1, 5, 9, 0);
for (const w of occurrences({ start, rule, exdate: [start] }, { from: start, to: wallTime(2027, 1, 1) }, 'America/New_York')) {
  toInstant(w, 'America/New_York'); // UTC instant for display or storage
}
toWall(instant, 'Asia/Seoul'); // the wall clock the instant shows in that zone
wallFields(start);             // { year, month, day, hour, minute, second }: WallFields
```

- `WallTime` is a date and time without a timezone (ms). `Instant` is UTC epoch ms. Both are branded numbers, so mixing them is a type error.
- `wallTime` throws RangeError for a date or time that is not on the calendar (2007-02-30).
- `WallRange` is `{ from, to }` (half-open range). `Recurrence` is the `{ start, rule?, rdate?, exdate? }` that `occurrences` takes.
- `Rule` is a union discriminated by `freq` (`YearlyRule`, `MonthlyRule`, `WeeklyRule`, `DailyRule`, and `SubDailyRule` for HOURLY and MINUTELY). `Frequency` is the type of the `freq` value. Every variant has `interval`, `wkst`, optional `end`, `byMonth`, `byHour`, `byMinute`, and `bySetPos`. A BYxxx that is N/A in the RFC table has no field in that variant. COUNT and UNTIL are expressed only through one `end` (`End`: `{ count }` or `{ until: Until }`). `Until` has `kind` `'date'`, `'local'` (both `WallTime`), or `'utc'` (`Instant`).
- A weekday is `Weekday` (`'MO'` to `'SU'`). A BYDAY with an ordinal is `NthWeekday` (`day`, `nth?`). Ordinals exist only in MONTHLY and YEARLY.
- `occurrences` is a generator. It stops at the end of the range `[from, to)`, so an endless rule does not loop forever. `zone` is needed only when UNTIL is UTC (`...Z`).

## Behavior rules

| Item | Rule | Source |
|---|---|---|
| Supported | FREQ YEARLY, MONTHLY, WEEKLY, DAILY, HOURLY, MINUTELY. INTERVAL, COUNT, UNTIL, BYMONTH, BYWEEKNO, BYYEARDAY, BYMONTHDAY, BYDAY (with ordinals), BYHOUR, BYMINUTE, BYSETPOS, WKST. RDATE, EXDATE | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10 |
| Not supported | SECONDLY and BYSECOND are rejected at parse. Seconds come from the DTSTART value | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10 |
| Parse rejects | An `X-` part (the x-name rule part of RFC 2445; RFC 5545 appendix A.3 item 5 removed it from the RECUR value. It is refused with `RRuleError`, not read and ignored), COUNT together with UNTIL, BYSETPOS without another BYxxx, N/A combinations in the RFC table, BYDAY ordinals outside MONTHLY and YEARLY, BYWEEKNO together with a BYDAY ordinal, out-of-range values, repeated parts | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10, https://www.rfc-editor.org/rfc/rfc5545#appendix-A.3 |
| DTSTART | Always the first instance and counted in COUNT. Included even when it does not match the rule. To drop it, add it to EXDATE | https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.3 |
| Nonexistent dates | Dates such as February 30 are not generated and not counted in COUNT | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10 |
| UNTIL | Inclusive bound. A DATE covers the whole day, a local DATE-TIME is that time, and a UTC value is compared as an instant through `zone` | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10 |
| UNTIL write ceiling | `serializeRule` writes an UNTIL after 9999-12-31 23:59:59 as the last value of the same form (DATE `99991231`, local `99991231T235959`, UTC `99991231T235959Z`). The UNTIL year has four digits, so `parseRule` cannot read back a year 10000 value. Year 10000 times are outside the range the library reads (single time values are also rejected), so the clamped value does not drop any visible instance. Moving or truncating a whole Scheduler series and the time editor's recurrence end date (9999-12-31 in a zone west of UTC) write through this path | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.4 |
| DST | A time that occurs twice resolves to the first (daylight saving side). A time that does not exist is read with the offset just before the gap and moves forward by the gap (02:30 in New York becomes 03:30 EDT) | https://www.rfc-editor.org/rfc/rfc5545#section-3.3.5 |
| Recurring event feature | Handles recurrence rules and exception dates as RRULE strings | https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.3, https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.1 |

## Known limitations

- `toInstant` looks only at offsets one day before and after the wall time. A zone with two transitions within two days can give a wrong result.
- `toWall` splits UTC dates into 6-day (144-hour) blocks per zone and measures the offset at 00:00Z on both ends of a block with Intl. If the two match, it uses that offset for every instant in the 6 days of the block. If they differ, it measures 00:00Z of that day and 00:00Z of the next day and uses the offset for that day if they match. If those also differ, it queries Intl per instant. A zone whose offset changes twice within 144 hours would give wrong results. In tzdata 2026e the minimum interval between offset changes is 167 hours (America/Boa_Vista 2000). Instants outside years 1000 to 9999 and instants not on whole ms are read through Intl every time. The cache is never cleared, so it grows with the number of dates read.
- A rule without COUNT expands from the period that touches the range, so cost follows the range length, not the distance from DTSTART. A rule with COUNT walks periods from DTSTART because the instance ordinal determines the result. Its cost is bounded by the number of periods up to the COUNT-th instance.
- UNTIL writing has only the year 9999 ceiling. An UNTIL before year 100 is written as is, because moving it later would add instances, and `parseRule` cannot read that value.
