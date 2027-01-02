# flowact/scheduling

Gantt scheduling engine. It is built from pure functions and classes with no dependency on the DOM or a framework. Gantt, Scheduler, and a user's Node server run the same code. It computes dependency scheduling, constraints, and the critical path on top of working calendars.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/scheduling`.

## Time representation

Time is wall-clock minutes counted from 1970-01-01T00:00 (`Minute`, a branded number). It has no timezone. Core calculations do not use `Date` or `Intl`.

```ts
const t = minuteFromCivil({ year: 2026, month: 11, day: 6, hour: 16 });
civilFromMinute(t); // { year: 2026, month: 11, day: 6, hour: 16, minute: 0 }
epochDayOf(t);      // day counted from 1970-01-01. Key for exception dates
weekdayOf(day);     // 0 is Sunday
startOfEpochDay(day); // 00:00 of that day (Minute)
asMinute(n);        // number to Minute. RangeError if not a safe integer
MINUTES_PER_DAY;    // 1440
```

`minuteFromCivil` takes a `CivilTime` (`year`, `month`, `day`, optional `hour`, `minute`).

## Working calendar

```ts
const hours: DayHours = [[480, 720], [780, 1020]]; // 8:00-12:00, 13:00-17:00
const cal = new WorkCalendar({
  week: [[], hours, hours, hours, hours, hours, []],          // 7 entries starting from Sunday
  exceptions: [[epochDayOf(christmas), []], [epochDayOf(sat), [[600, 660]]]],
  exceptionNames: [[epochDayOf(christmas), 'Christmas']],     // names of exception days. optional
  weeks: [{ from: epochDayOf(julyFirst), to: epochDayOf(septFirst), week: summerWeek, name: 'Summer hours' }], // weekly pattern for a period
});
cal.spec;                              // this calendar in plain arrays: what an app saves and reads back
cal.add(t, toWorkMinutes(1.5, 'day')); // end date
cal.add(end, -120);                    // start date
cal.workBetween(a, b);
cal.next(t); cal.previous(t);
cal.workingIntervals(viewStart, viewEnd); // working-interval shading
mergeCalendars([a, b]);                   // intersection
```

- Intervals are `[start, end)` minutes within one day. Construction checks for integers, sorted order, no overlap, and the 0..1440 range, and throws `CalendarError` (`code: 'invalid-calendar'`) on a violation. Adjacent intervals merge into one. A constructed `WorkCalendar` is always valid.
- Minute `t` is working when `[t, t + 1)` lies inside a working interval. An interval that ends at 24:00 and an interval that starts at 0:00 the next day are continuous working time.
- In `add(t, n)`, a positive n gives the earliest time such that `[t, result)` contains n working minutes (end date). A negative n gives the latest time such that `[result, t)` contains |n| working minutes (start date). `n` is an integer number of minutes.
- `next(t)` is the first working minute from t onward (start date alignment). `previous(t)` is the last time before t at which work ends (end date alignment). So with work ending Friday 17:00, `previous` of Monday 8:00 is Friday 17:00.
- `workBetween(a, b)` is the working minutes in `[a, b)`. Negative if `b < a`.
- For a working time t and non-negative a, b: `add(t, a + b) == add(add(t, a), b)`, and `workBetween(t, add(t, n)) == n`.
- If there is no working time in the required direction, it throws `CalendarError` (`code: 'no-working-time'`). It decides by computation, not by looping, so it does not hang.
- `weeks` gives seven `DayHours` for each half-open epoch day range `[from, to)` and replaces `week` within that period. Precedence is `exceptions` > `weeks` > `week`. Overlapping ranges, `from >= to`, or non-integers throw `CalendarError` (`invalid-calendar`). Adjacent ranges (`to` equal to the next `from`) do not overlap. Construction expands the days of each range into the exception table, so those days show in `exceptionDays` and `dayHours`, and `mergeCalendars`, shading, and MSPDI writing read them as they are. Memory grows with the number of days in the ranges (about 21 KB per one-year range in one calendar).
- `exceptionNames` and `weeks[].name` are what to call that exception or period (a holiday name and the like). A name for a day with no exception is dropped. The engine does not compute with them; the editor and MSPDI read them.
- `spec` is this calendar as a `CalendarSpec` of plain arrays. `exceptions` is in ascending day order and `weeks` stays a range rather than being expanded, so `new WorkCalendar(JSON.parse(JSON.stringify(cal.spec)))` is the same calendar. A calendar built from a `Map` or an iterator gives the same `spec`. An app saves this and passes it to the editor.
- Each operation is O(log n) in the number of exception dates. It converts a time to cumulative working minutes from a reference point, and inverts the weekly pattern by division into weeks and the exceptions by binary search over cumulative differences.

### Cycles and other time zones

`expandCalendar(rule, period)` writes working time a week cannot hold as a `CalendarSpec`. A rule is either a cycle of any number of days, or the calendar of people in another time zone.

```ts
// Four days on, two nights, two days off, from November 2.
const shift = expandCalendar({ cycle: [day, day, day, day, night, night, [], []], start: november2 }, period);
// London office hours on a New York plan.
const london = expandCalendar({ calendar: londonSpec, zone: 'Europe/London', to: 'America/New_York' }, period);
new WorkCalendar({ ...shift, exceptions: holidays });      // days off go on top
```

- `period` is `{ start, end }` in minutes of the schedule's zone. The first seven days become `week`, and each later week that differs becomes a range in `weeks`.
- A spec is finite. Outside `period` the calendar repeats that first week and no longer follows the cycle or the daylight saving change, so pass the whole time the plan can reach, and expand again when the plan grows past it.
- Each side's own daylight saving counts. London 9:00 is 4:00 in New York, and 5:00 in the week of October 26, 2026, when only London has changed its clocks. `exceptions` of the calendar go along, on the days they fall on in the target zone. The work follows real time. An hour that a clock skips is no work, and an hour that the source clock goes over twice is worked twice. Hours that the target zone's clock goes over twice count once.
- A shift that crosses midnight is two intervals, one on each day.

## Duration units

`toWorkMinutes(amount, unit, minutesPerDay = 480)` and `fromWorkMinutes`. The units (`DurationUnit`) are `minute`, `hour`, `day`. One day is `minutesPerDay` working minutes. Fractional durations round to whole minutes.

## Calendar rules

| Behavior | API |
|---|---|
| Weekday working hours, weekday 0 is Sunday | `week`, `weekdayOf` |
| Working hours per date, a holiday has no working hours | `exceptions`, an empty array is a holiday |
| Work weeks per period. Weekday working hours change only inside the period, and an exception wins | `weeks` |
| Intervals in ascending order, night shifts split at 24:00 and 0:00 | checked at construction, intervals joined across midnight |
| `mergeCalendars` keeps only the time when every resource works (9-15 and 12-17 give 12-15) | `mergeCalendars` |
| Adding working time, working time between two times, nearest working time, whether a time is working | `add`, `workBetween`, `next`/`previous`, `isWorking` |
| Duration units, fractional durations and conversion by working hours per day | `toWorkMinutes`, `fromWorkMinutes` |

A calendar with no working time at all can be constructed. Only operations that need to find working time throw. A merge of resources whose working hours do not overlap is such a case.

## Scheduling

```ts
const result = schedule({
  tasks: [
    { id: 'a', kind: 'task', duration: toWorkMinutes(2, 'day') },
    { id: 'p', kind: 'summary' },
    { id: 'b', kind: 'task', duration: 480, parent: 'p', calendar: 'night', constraint: { type: 'SNET', date } },
    { id: 'm', kind: 'milestone' },
    { id: 'c', kind: 'task', segments: [{ offset: 0, duration: 480 }, { offset: 960, duration: 480 }] }, // split task
  ],
  links: [
    { id: 'l1', source: 'a', target: 'p', type: 'FS', lag: 60 },
    { id: 'l2', source: 'p', target: 'm', type: 'FS' },
  ],
  project: { start },               // backward: { end }
  calendar: office,
  calendars: new Map([['night', night]]),
  conflicts: 'flexible',            // or 'strict'
  gaps: 'preserve',                 // default. Or 'compress'
});
if (result.ok) {
  result.tasks.get('b');  // { start, end, cause, totalSlack, freeSlack, critical, earlyStart, earlyEnd, lateStart, lateEnd }
  result.tasks.get('c');  // the values above plus segments (list of { start, end } of placed segments)
  result.changed;         // ids of tasks that differ from their current dates (start, end)
  result.conflicts;       // { task, violated, by }
  result.criticalLinks;
} else {
  result.cycles;          // { tasks, links }, in dependency order
}
```

### Data shape

- The input is a task array, a link array, and one project anchor. The anchor is a `{ start }` or `{ end }` union, so there is no state with an ambiguous direction. The id type is generic.
- Internally, tasks become a graph over dense indexes. A summary with children is a hub node: it rolls up its children and passes the links attached to it down to its descendant leaves. All other tasks are leaves, and the state of a leaf is one position `q` in working minutes of its own calendar. The start time and end time derive from `q` and the duration.
- Split task. A `kind: 'task'` gets `segments` instead of `duration` (in `WorkSegment`, `offset` is the working minutes from the task start to the segment start, and `duration` is the segment's working minutes). The type forbids both fields together, so the `duration` of a `ScheduleTask` narrowed to `kind: 'task'` is `number | undefined`, and a caller that reads `duration` must narrow once more on `segments`. The engine places a split task as one leaf with the length of its working span (last `offset` + last `duration`), and its state is still one `q`. Segment `i` runs from the start alignment of `q + offset[i]` to the end alignment of `q + offset[i] + duration[i]`. `ScheduledTask.segments` exists only on tasks given `segments`. Input with fewer than 2 segments, a first `offset` other than 0, non-integer values, a segment `duration` of 0 or less, a gap of 0 or fewer working minutes, or both `duration` and `segments` is a `ScheduleError`. `workSegments(calendar, list)` normalizes a record's segment list (pairs of times). It sorts by start, drops segments with 0 or fewer working minutes, and merges segments separated by a gap of 0 or fewer working minutes (overlapping, touching, or with only a weekend between them), keeping the later end. The result is `start` (first segment start), `end` (last segment end), `duration` (sum of segment working minutes, gaps excluded), the normalized `kept`, and `segments` only when there are 2 or more segments. If no segment remains, the result is undefined and the task is read by its start, end, and duration. `placeSegments(calendar, start, segments)` computes segment times with the same alignment as the engine.

Edit functions. The input is the task calendar and a normalized list (`kept`), and the output is a normalized list. Starts align to the next working time and ends to the previous working end. Functions that can change the element count return `SegmentWrite`, in which `from` is the source index in the input list (both pieces of a split keep the original index, and a merged element is `{ start: front, end: back }`).

```ts
shiftSegments(cal, list, work)                 // move all. Every segment by the same working minutes. Segment[]
moveSegment(cal, list, index, start)           // move one segment and keep its working length. Stops and merges when it touches a neighbor. Does not jump over
resizeSegment(cal, list, index, side, at)      // only one side, 'start' or 'end'. At least 1 working minute. Neighbor limits and merging as in a move
splitSegment(cal, list, at, rearStart)         // cut at at and push the rear piece and the segments after it as one block to rearStart. null if it cannot split
joinSegments(cal, list, gap)                   // remove the gap between segments gap and gap + 1 and pull the rear segment back by that amount. Inverse of split
```

- The snap unit is a timeline concept, and this package does not know it. A caller that sets the minimum length to one snap unit (Gantt) limits `at` with `clampSpan` first. The caller also sets the gap width of a split (`rearStart`) to one keyboard step (`nudge`).
- Splitting and then joining with the same gap gives the original list (when the list is aligned).
- One calculation is a few sweeps over the same graph. A forward sweep in topological order places by lower bounds (predecessor links, anchor start, constraint lower bounds), and a backward sweep places by upper bounds (successor links, anchor end, constraint upper bounds). The schedule, ALAP placement, early dates, late dates, and free slack all come from these two sweeps run with different placement rules.

### Rules

- Durations and lags are in working minutes. A link condition is measured in working time of the successor task's calendar. FS is `cal(successor).workBetween(predecessor end, successor start) >= lag`, and SS, FF, SF have the same form with start and end swapped. A negative lag is a lead.
- Lag units. `lagUnit` is one of `work` (the default, working minutes), `elapsed` (clock minutes), and `percent` (a percentage of the predecessor's duration). A `lag` of 0 or none is no lag, whatever the unit. The `lag` of `work` and `elapsed` must be a safe integer, and a `percent` lag must be a finite number (fractions and negatives allowed). Breaking that, or passing a unit the engine does not know, throws `ScheduleError`.
- The condition of an elapsed lag (`elapsed`) is `successor side time - predecessor side time >= lag`, and the successor side time then aligns to the successor calendar. FS and SS are the same as an SNET at "predecessor time + lag", and FF and SF the same as an FNET. A link bound to the end (FF, SF) that lands on a non-working time finishes on the next working minute. Saturday 17:00 becomes Monday 08:01.
- A percent lag (`percent`) multiplies the working minutes the predecessor shows in its duration column, rounds to minutes, and then adds them as working minutes of the successor calendar. A split task counts the sum of its segments (its gaps left out), and a milestone counts 0. When the predecessor's duration changes, the successor follows in the same pass, and the stored `lag` stays the percentage.
- Limits of elapsed and percent lags. An elapsed lag is in clock minutes, so 24 hours across a DST boundary is the same wall clock time the next day. The engine does not know the zone and does not correct for it. A percent lag out of a summary with children counts the working minutes between its earliest start and its latest end (on the summary calendar) once, in the first forward pass, and does not count them again when an ALAP child moves later and changes the span. Planning backward from the end places the summary after its successor, so the value is unknown and the lag counts as none.
- When a position converts to a time, starts align with `next` and ends with `previous`. `add(t, 0)` returns t unchanged, so lag 0 and milestones also align explicitly. A milestone is one working position that is present at every time from the previous working end to the next working start. So time bounds compare against this position. Lower bounds (SNET, FNET, project start, `fixedStart`) are measured to the next working start, and upper bounds (SNLT, FNLT, project end) to the previous working end.
- The time a milestone shows. It shows the previous working end of its position. It shows the next working start only when a bound that reads a start put it there. The bounds that read a start are incoming SS and SF links, SNET, SNLT, MSO, the project start, the status date and the floor from actual dates, `fixedStart`, and a stored start that holds the position past every other bound and is later than the previous working end (the midnight of a date with no time and a day off count too). So a milestone after a task that ends Friday 17:00 shows Friday 17:00, and an SS milestone that follows a predecessor's start shows that start. A backward plan always shows the previous working end. A milestone after a task that ends Tue 17:00 meets an FNLT of Tue 17:00 with no conflict and no negative slack. The total slack of a milestone after the last task is all working minutes up to the project end, and a forward ALAP milestone pushed to the project end (Thu 17:00) shows Thu 17:00. When a milestone stored at Mon 8:00 is placed again, it is rewritten at Fri 17:00 if that stored start is where its links and constraints put it, and it stays at Mon 8:00 if the user dragged it past them.
- Links that leave a milestone start from the next working start, not from the time it shows. So no successor date moves when the shown time changes, and a successor with a different working calendar never starts before the milestone. The successor of a milestone after a task that ends Fri 17:00 starts at Mon 8:00 even if it has a Saturday working calendar.
- A summary spans from the earliest start to the latest end of its children. A link on a summary applies to every descendant. An incoming link becomes a lower bound on each descendant leaf, and an outgoing link starts from the one side the summary shows. So FS and FF that leave a summary use the descendant that ends latest, and SS and SF the one that starts earliest. Slack follows the same rule, so a descendant that is not the departure point of an outgoing SS or SF is not bound by that link. Planning backward cannot tell which descendant starts earliest before placing them, so it holds every descendant to that limit: the link is met, but they can land before their forward late starts. A summary without children is a leaf, and like a milestone it is `unscheduled` when it has no start. So an undated empty summary is not placed after the project start or a predecessor, does not take date or duration values, and links that leave it do not bind successors. Once it gets a start or a scheduled child, it joins the schedule from that edit. With a start, it is placed like a task whose length is its stored range. The length is the working time from the start to `end`, the summary's `duration` when there is no `end`, and 0 (milestone) when there is neither. The bar is drawn by the end, so the end takes precedence over the duration. It does not compute a range from zero children, and it binds successors with that range. When a predecessor pushes it, it moves with its range intact like any other task, and with `gaps: 'preserve'` it otherwise stays at its stored start. When the first child appears, it becomes a rollup, and when the last child leaves, the start and end left in the record (the last rollup values) are the stored range again. A summary that has children, all `unscheduled`, is `unscheduled`. No calculation uses the stored start and end of such a summary, so they stay as they are. Constraints on a summary are ignored.
- A task without a constraint is ASAP in a forward plan and ALAP in a backward plan. An ALAP task in a forward plan goes to the latest position that the placement of its successors and the project end (latest finish) allow. With project keys that is the end of its own project. An ASAP task in a backward plan moves earlier, symmetrically.
- For a task with a duration, SNET, SNLT, FNET, and FNLT are met exactly as times. A milestone meets them by the working-position rule above. MSO and MFO align the date to working time. An MSO at a non-working time goes to the next working start, and an MFO to the previous working end.
- Two constraints. `secondConstraint` (`TaskFieldMap.secondConstraint`) is a dated constraint held together with `constraint`, such as start no earlier than October 8 and finish no later than October 9. The task takes the tighter bound on each side, and when both cannot hold it reports one conflict. ASAP and ALAP there do nothing. Refused edits, leveling, and the Gantt read both fields.
- Conflicts. When a constraint and a link (or the anchor) are incompatible, `flexible` (default) keeps the link and violates the constraint. `strict` keeps the constraint and violates the link. Both report `{ task, violated, by }`. A `fixedStart` task does not move and reports the violated condition with `by: fixed`. A manual task (`TaskFieldMap.manual`) is this input. An `unscheduled` task is left out and its links are ignored. Undated records and inactive tasks (`TaskFieldMap.active`) are this input.
- Gaps. Under `gaps: 'preserve'` (default), a task with a current `start` stays there. In a forward plan it is pushed later only when a link, a constraint lower bound, or the project start demands a later position, and if it has passed a constraint upper bound (SNLT, FNLT, MSO, MFO) it returns to that bound. A backward plan is symmetric. If the current start is at a non-working time, it aligns to working time by the start alignment rule. A task placed this way has the `cause` `current`. `gaps: 'compress'` ignores current dates and sends every task to its earliest position (backward: latest). ALAP tasks in a forward plan and ASAP tasks in a backward plan follow their own rule in both modes. For a task without current dates, both modes give the same result.
- Actual dates. `ScheduleTask.actual` with only a `start` is a task under way, and with an `end` a finished one. A finished task sits on its actual times and ignores links, constraints, the project anchor, the status date and the alignment to working time: work done on a Saturday from 10:00 to 15:00 stays there. A task under way holds its actual start, and with `remaining`, the work minutes left, only that part is placed again. Without `remaining` it reaches the end of its planned length, and where that falls before the status date, the last working minute before it. A `remaining` that is not a whole count, or negative, is a `ScheduleError`, and one longer than the task leaves nothing done and moves the end out that far. The `actual` of a summary with children is ignored.
- The work left goes to the latest of three: its base (the actual start plus the work done, or the actual start under `gaps: 'compress'` with a status date), the status date, and the links into it. Only the constraints on the end (FNET, FNLT, MFO) reach it, not the ones on the start nor ALAP. It is placed from the front even in a project planned from the end. Where the part done and the part left fall apart, `ScheduledTask.segments` holds the two.
- Status date. With `statusDate`, a task that has not started goes no earlier than it and its `cause` is `statusDate`. Without one, tasks still land in the past. What happened and the status date are facts, so a constraint does not win over them even under `conflicts: 'strict'` and is reported as broken. `statusDates` is a Map with the status date of each `projectKey`; a project it leaves out takes `statusDate`. Projects with dates of their own in one input get what each gets alone.
- Progress out of sequence. A task that started or finished before its predecessor was done reports that link as `{ violated: link, by: { kind: 'actual' } }`, one link per task, the one broken most, and since it is what happened even `onConflict: 'refuse'` accepts it. `outOfSequence: 'retain'` (the default) keeps the links on the work left and `override` ignores the links into it. A project planned from the end places predecessors after their targets, so it does not make this report.
- A finished task has NaN for `totalSlack` and `freeSlack` and false for `critical`, since it can slip no further, and it takes no slack from its predecessors. A view that computes with slack directly has to guard against NaN.
- Seen from outside, a split task is an ordinary task with a start (first segment start), an end (last segment end), and a working span. Link anchor points, constraints, `gaps`, slack, critical, summary rollup, and backward planning all see only these three. So when a predecessor moves, every segment moves by the same working minutes and the working minutes of each gap stay the same (the width in calendar time changes when a weekend falls inside), and `compress` does not shrink the gaps between segments either. A gap is not slack, and slack and critical are one value per task. There are no links with a segment as an endpoint and no per-segment constraints.
- `unscheduled` tasks and their links are left out of the calculation. The children of an unscheduled summary are treated as top-level tasks. In `Engine.update`, a change to a task that stays unscheduled under the same parent re-places nothing. A parent change can change whether a summary is outside the schedule, so it recalculates everything.
- `cause` is the bound that put the task in its position. It is one of link, constraint, project anchor, fixed, or the summary's children. `changed` is the tasks that differ from the input `start`, `end`, or that had no date.
- With a cycle, it builds no schedule and returns `ok: false` and the list of cycles. It reports one actual cycle per back edge of the depth-first search, so each cycle group yields one or more. A link that joins a summary to its own descendant is also a cycle.

### Clock-time lengths

- A task whose length is clock time rather than working time, 24 hours of concrete curing or a 3-day shipment over a weekend, takes `durationUnit: 'elapsed'`. The default is `'work'`. Only `kind: 'task'` accepts it; the type stops a milestone and a summary.
- The engine places such a task on one calendar that works 00:00-24:00 every day (`elapsedCalendar`) in place of its own. On that calendar a working-minute position is a wall-clock minute, so the rules for durations, lags, constraint bounds, slack, segments, actuals, CPM and leveling all hold as they are. The task's `calendar`, its resources' calendars and the inherited one are not used, and not refused either. It can never be refused for having no working time.
- So its start and its end may fall outside working time. An FS successor of a predecessor that ends Friday 17:00 starts at Friday 17:00 and ends Saturday 17:00. End minus start always equalling the length is the point of the option.
- An incoming lag is measured on the successor's calendar, so even `lagUnit: 'work'` becomes clock minutes. An outgoing percent lag is a percent of a clock-time length, so it is added as clock minutes (50% of 24 hours is 12 hours). A percent lag out of a summary with children stays in working minutes, because a summary's span is working time.
- The `offset`, the `duration` and the gaps of `segments`, and `actual.remaining`, are clock minutes too. A dated constraint (SNET, SNLT, FNET, FNLT, MSO, MFO) is taken as written rather than snapped to working time. ALAP and backward planning end exactly at the anchor.
- `totalSlack` and `freeSlack` are clock minutes. Slack is measured in each task's own calendar. The view has to label them. An app that picks fields out of a `TaskFieldMap` one by one to hand to another package has to hand `durationUnit` over with `duration`: without it that package counts the length as working time.
- A milestone that follows shows at the end of the work before its position when the predecessor ends where there is no work. It is the same rule as a milestone after a task on another calendar, and an SS or SF link, which reads a start, shows it at the next working start.
- Leveling books the resources around the clock. Unit conversion such as 1ed = 1440 is the caller's job (`toWorkMinutes(1, 'day', 1440)`).

### Critical path

- CPM is computed from the schedule result and the data only. Early dates are computed from the schedule start (forward: project start), and late dates from the schedule end (backward: project end). Constraint lower bounds go into the early dates, and upper bounds into the late dates.
- Total slack is the difference in working minutes between late start and early start (in the task's own calendar). A task that has already missed a constraint has negative slack. Free slack is the margin measured against the early dates of successor tasks and the project end, and it does not exceed total slack. The value of a summary is the minimum among its descendants.
- `ScheduledTask` returns those two dates as `earlyStart`, `earlyEnd`, `lateStart` and `lateEnd`. With `criticalPath: false` they are left out. An early date is the scheduled date unless `gaps: 'preserve'` holds the task at its current start or the task has started, which puts the scheduled date later. A late date is the early date plus the total slack, and before it when the slack is negative. A summary takes the earliest start and the latest end among its descendants. A milestone reads its late date on the side its early date reads (a working start, else the end of the work before it), so with no slack the two dates are the same instant.
- A critical task has total slack <= 0. A critical link has critical tasks at both ends and actually sets the successor's early start.
- What counts as critical. `critical: { slack: 480 }` counts the tasks with that many work minutes of total slack or less, and 0 is the default. `critical: 'longest-path'` counts the tasks that place the last unfinished work of the project, followed back over the links that set each early start. A branch with negative slack from a missed constraint is on the first and off the second, unless the end of the project waits for it. A finished task is on neither.
- Per project. With `ScheduleTask.projectKey` the tasks are grouped by that key, and each group uses the start and the end of its own schedule as the CPM bounds, so several projects in one input each keep the critical path and the slack they have alone. An ALAP task goes to the end of its own project, too. A task with no key takes its parent's, and with none above it either it joins the tasks that have no key. A summary with children uses no anchor of its own and takes the least value among its descendants, so a mixed group changes nothing for it. With no task naming a key the whole input is one group.
- A link across projects still bounds its source. When the successor's project ends first, the predecessor can be critical because of that link rather than because of its own project's end. The bounds of a group are read from the schedule result, so the input needs no anchor per project.

### Worked example

Office calendar (Mon-Fri 8:00-12:00, 13:00-17:00), 2026-11-11 (Wed) is a holiday, project start 2026-11-02 (Mon) 8:00. One day is 480 minutes.

| task | duration, predecessors | start | end | total, free slack |
|---|---|---|---|---|
| A | 1 day | 11-02 8:00 | 11-02 17:00 | 0, 0 |
| B | 3 days, FS A | 11-03 8:00 | 11-05 17:00 | 0, 0 |
| C | 1 day, FS A lag 1 day | 11-04 8:00 | 11-04 17:00 | 480, 480 |
| S | summary (D, E, F, G) | 11-06 8:00 | 11-16 17:00 | 0, 0 |
| D | 2 days, FS B, FS C, FS A | 11-06 8:00 | 11-09 17:00 | 0, 0 |
| E | 4 days, FS D, skips the holiday | 11-10 8:00 | 11-16 17:00 | 0, 0 |
| F | 1 day, SS E lag 2 days | 11-13 8:00 | 11-13 17:00 | 480, 480 |
| G | 1 day, SS E lag 1 day | 11-12 8:00 | 11-12 17:00 | 960, 960 |
| H | milestone, FS S | 11-16 17:00 | 11-16 17:00 | 0, 0 |
| I | 3 days, FS H, FNLT 11-19 17:00 | 11-17 8:00 | 11-19 17:00 | 0, 0 |
| J | 1 day, SS A | 11-02 8:00 | 11-02 17:00 | 5760, 5760 |

The critical path is A, B, D, E, H, I, and the critical links are AB, BD, DE, SH, HI. AD has critical tasks at both ends but does not set D, so it is excluded. H shows Mon 17:00, the end of S, and its successor I starts at the next working start, Tue 8:00. If B grows to 4 days, I ends at 11-20 17:00 and violates its FNLT. flexible reports `{ task: 'I', violated: constraint, by: HI }` and total slack -480, and strict puts I at 11-19 17:00 and reports `{ violated: HI, by: constraint }`.

## Schedule rules

| Behavior | API |
|---|---|
| 4 link types, lag and negative lead | `ScheduleLink.type`, `lag` |
| Work, elapsed and percent lag units | `ScheduleLink.lagUnit` |
| Forward is ASAP, backward is ALAP and the last task ends at the project end | `project: { start }`, `{ end }` |
| 8 constraints, not applied to summaries | `constraint` |
| A second dated constraint held together with the first | `secondConstraint` |
| A dependent ALAP task aligns to its successor's start. An independent ALAP task ends at the project end | ALAP sweep |
| The default `preserve` leaves a task in place when there is no conflict. `compress` moves it to the earliest date (backward: the latest date) | `gaps` |
| A fixed task does not move | `fixedStart` |
| Conflicts reported per task | `conflicts` |
| Cycle groups reported, cyclic links refused | `ok: false`, `cycles` |
| Critical if total slack <= 0, slack computed from the data only, independent of scheduling options | `totalSlack`, `critical` |
| Free slack is the margin usable without affecting the next task | `freeSlack` |
| Only links with critical tasks at both ends that set the successor are critical | `criticalLinks` |
| Grouped by project key, slack and critical are computed within each group's own schedule range | `ScheduleTask.projectKey` |
| A summary spans from the earliest child start to the latest child end | summary roll up |
| A finished task keeps its actual dates, and a task under way has only the work left placed again | `ScheduleTask.actual` |
| A task that has not started goes no earlier than the status date | `statusDate` |
| A link broken out of sequence is reported, not refused, and kept on or ignored by the work left | `outOfSequence` |
| A finished task has NaN slack and is not critical | `totalSlack` |
| A date edit that leaves the actual dates is refused | `Refusal` `actual` |
| A grown end or duration is added to the work left | `TaskFieldMap.remaining` |
| Leveling counts the load of a task with actual dates but never moves it | `level` |

## Store connection

It reads records of a `flowact/data` store as tasks, recalculates the schedule on each user transaction, and writes the dates into the same transaction.

```ts
const auto = autoSchedule(store, {
  start: 'start', end: 'end', duration: 'duration',   // at least one of end and duration
  kind: 'type', parent: 'parent', constraint: 'constraint', calendar: 'calendar',
  predecessors: 'preds',                               // [{ source, type?, lag?, lagUnit? }]
}, { project: { start }, calendar: office, gaps: 'preserve', onConflict: 'refuse' });

store.transact((d) => d.update('a', { start: later }));  // successor tasks also move in the same transaction
store.undo();                                             // undoes the edit and its propagation together
auto.preview((d) => d.update('a', { start: dragging })); // { ok: true, tasks: Map<id, { start, end }> }
```

- The mapping is data. Each entry is a record field name, and only fields of the matching value type are accepted. The task id is the store id. Dates are `Minute`, and durations are working minutes. Without `kind`, the kind is `task`.
- Service records. `start` and `end` can be a `TimeField` from `flowact/time` instead of a `Minute` field name, `duration` can be a `DurationField` with `basis: 'work'`, and `predecessors` can be a `RecordField` that reads and writes the list or a function that only reads it. Time fields are read and written as wall-clock time in the `zone` option (default: the runtime's zone). A project that several people edit fixes the zone to the project zone. A date-only field reads the start as 00:00 of that day and the end as the end that includes that day (00:00 the next day), and is written only when the date changed. A time field is written only when the minute changed, and the write follows the notation of the original value. Reading and writing happen in one place, `taskTimes(fields, zone)`, and Gantt uses the same helper.
- Edit scope. One edit rewrites only the edited record and the records whose dates that edit changed. A record this edit did not move stays as it is, even if its stored dates disagree with the schedule. The same holds for edits that recalculate everything, such as adding or deleting a record (only tasks whose dates differ from the previous schedule are written). This keeps one drag in a project loaded from a service from rewriting unrelated issues. Successor tasks joined by links follow the same rule. A successor whose loaded dates already violate a link is not written if moving the predecessor leaves its position in the schedule unchanged (for example, when another predecessor already binds it later), so it can remain before the moved predecessor. A successor whose position in the schedule changes is always written. This is independent of `onConflict`.
- Summary duration. When a summary's dates move and its duration field has a value, the working time between its new start and end (in that summary's calendar, or the inherited calendar with `inheritCalendar`) is also written in the same transaction (one undo). Without a value, no duration is created. This is the same rule as Gantt `recalculate()`. An edited summary also gets that value written when its duration value differs from the working time between its start and end. Editing the end of a childless summary makes the duration follow. Editing only the duration when an end exists lets the end win, so the duration returns to the working time. Editing only the start also lets the end win: the end stays and the duration becomes the working time between the new start and the end. This differs from a start edit on a task with a duration value, which is a move that keeps the duration and shifts the end. A start past the end is refused with `end-before-start`, as for a task. To move the whole range, drag the Gantt summary bar or write the start and end together.
- Nested fields. `kind`, `parent`, `constraint`, and `calendar` also accept a `RecordField` accessor from `flowact/data` (`{ read(record), write(record, value) }`, where `write` returns a copy) instead of a key. It is the same type as in kanban. It reads values a service nests, such as Jira `fields.parent.key`, as they are. Change detection compares the values read before and after the edit instead of keys. `readField` and `writeField` read and write keys and accessors the same way.
- Assignments. With `assignments` (a key or an `AssignmentField`) and the `resources` option, a task is scheduled on the intersection of its own `calendar` and the calendars of its assigned resources (`taskCalendars`). Change detection compares the resolved calendar key before and after the edit, not the assignment list. Swapping resources that use the same calendar, changing only units, or adding a resource without a calendar writes no dates. A reassignment that changes the key moves successor tasks in one transaction with one undo, through the same incremental path as a calendar edit. `calendars` is copied when `autoSchedule` is created, and composite calendars are added to that copy. The resource-to-calendar mapping is also read once at that time. Without an `assignments` mapping, calendars are not resolved. `resources` is not read, and the task `calendar` key goes to the engine as is. No composite calendar is created, so a key that starts with U+0000 is also an unknown key and gives a `ScheduleError`.
- Intersections without working time. If the weekly pattern of an intersection that includes assigned resource calendars has no working time, an edit that newly creates that state (reassignment, a task `calendar` change, an add) is refused with `no-working-time`. A record already loaded in that state is calculated with the task `calendar` (if none, the inherited calendar; if none, the default calendar) and is not rewritten. This keeps one piece of loaded data from blocking every later edit. So an edit that changes a loaded empty-intersection record to another empty intersection (for example, reassigning to another resource combination whose working hours do not overlap) is not refused either, and is calculated with the same fallback calendar. The refusal applies only to edits that put a task that had working time before the edit into that state. An unknown key goes to the engine before working time is checked and gives a `ScheduleError`.
- Calendar inheritance. With `inheritCalendar: true`, a task that has neither its own `calendar` nor an assigned resource with a calendar walks up `parent` and is scheduled on the calendar of the first ancestor summary that has its own `calendar` value. Intermediate summaries without a value are skipped, and a value an ancestor inherited does not count. If no ancestor has one, the default calendar applies. Off by default (no inheritance, default calendar). A task assigned only resources without calendars also inherits. The inherited key is not written to the `calendar` field. The engine receives the resolved key per task and does not resolve it again during date calculation. The store that ancestors are read from is the one being calculated (during edit planning, the draft or the preview copy). Edits to a summary's `calendar`, `parent`, or `kind` can change the calendar the tasks under it inherit, so they recalculate everything and write the descendant tasks whose dates changed in the same transaction (one undo). Moving a task's own `parent` takes the same incremental path as a calendar edit. A task whose calendar changed keeps its duration (working minutes). Its start becomes the next working time of the new calendar, and its end is recalculated with the new calendar. Summary dates remain a rollup of the children. `taskTimes` rereads the segments when the calendar changes, even if the record object is the same. `flowact/gantt` with `inheritCalendar` on also computes and drags bars with the same inherited calendar.
- Manual tasks. A task whose `manual` (a key or a function that reads the record; never written) is true and that has a start enters the engine as `fixedStart = start`. So its start stays when a predecessor moves or the project anchor or a constraint changes, its end follows from its duration, and its successors follow its place. An edit of the task itself (drag, cell) moves the given start to the earliest working time of the calendar, as for an ordinary task (Saturday 08:00 becomes Monday 08:00, 12:30 at lunch becomes 13:00). `level` can delay a manual task too, and after the delay it is fixed at the new start. Violated links, constraints, and anchors stay in the `conflicts` of the `schedule()` result with `by: fixed` (the same in Gantt `scheduleStore` and PERT), and `onConflict: 'refuse'` does not refuse an edit for that conflict (the calculation never changes the dates of a manual task; it only warns). Conflicts of other tasks are still refused. An edit that changes the value is recalculated too, so turning manual off returns the task to its bounds in that transaction. The three input builders (`autoSchedule`, Gantt `scheduleStore`, PERT) all read it with `TaskTimes.manual(r)`. A summary with children follows the span of its children, so its manual value has no effect on the schedule; a dated summary without children has its start fixed like a task. It is not the way to keep a finished task in place: the actual date fields do that, and unlike a manual start they do not snap to working time.
- Actual dates. With `actualStart`, `actualEnd` (a key, a `TimeField`, or a function that reads the record; none of the three is ever written) and `remaining` (the working minutes left) mapped, what happened stays where it happened. A task with an actual end is finished and holds its actual dates. They are not snapped to working time, so work finished on a Saturday stays on Saturday, and no link, constraint, project anchor or status date moves it. A field that reads a date alone gives that day's first working minute as a start, and its last as an end (the day's bounds when the day has no working time). With an actual start alone the task is under way and holds its start. With `remaining`, only that much is placed again; without it, the task keeps its length. A `remaining` of 0 is the same as finished (at the stored end). A finished task's `duration` is the working minutes between its actual dates, and stays as stored when there are none between them. A summary's own actual fields are not read (it rolls up from its children). Data that holds only progress turns this on with two accessors.

  ```ts
  actualStart: (r) => (r.progress ? (r.start as Minute) : undefined),   // when a started task began
  remaining: (r) => r.duration * (1 - (r.progress ?? 0)),               // 0 at progress 1, so it is finished
  ```

- The status date. With the `statusDate` option, or `setStatusDate(at | null)`, no task that has not started and no work left is placed before it (`cause: 'statusDate'`). With `projectKey` mapped, the option `statusDates` and `setStatusDate(at, projectKey)` give one project a date of its own. `setStatusDate` writes nothing and does not go into undo; it applies from the next edit, to the tasks that edit moves. Applying it to everything needs an edit that places every task again, as Gantt `recalculate()` does. `outOfSequence: 'override'` ignores the links into a task that started before its predecessors finished; the default `retain` holds the work left behind them. A link broken by what happened is reported in `conflicts` with `by: actual` and is never refused.
- Editing a task that has actual dates. An edit that puts the start or end of a finished task, or the start of a started one, anywhere but its actual date is refused with `{ kind: 'actual', tasks }`. Growing the end or duration of a started task adds the growth to `remaining` and writes it in the same transaction (with a key or a `WorkDuration` mapping; a function is only read, so the app has to change its progress itself). When the same transaction writes `remaining` too, the written value stays. An edit that puts the actual end before the actual start is refused with `end-before-start`. Leveling never moves a task that has actual dates; it only counts its load.
- Limit. The PERT graph of `flowact/graph` does not read the actual fields or the status date, so a finished task can still be critical there.

- Inactive tasks. A task whose `active` (a key or a function that reads the record; never written) is false is inactive. With no value it is active. Every record under an inactive summary is inactive too (read up through `parent`). An inactive record enters the engine as `unscheduled: true` even when it has dates. So links through that record are ignored on both sides (its successors are placed as if the link were absent), no calculation uses the record, and it is left out of summary spans, the `schedule()` result (critical path, slack, `conflicts`), leveling targets, and load. Its dates stay in the record. An edit of its own dates commits as written and moves no other task. Making it active again places it by its links and bounds in that transaction. The decision is kept apart from `isUnscheduled` (which decides by dates only), and the three input builders (`autoSchedule`, Gantt `scheduleStore`, PERT) all read it with `TaskTimes.active(r, get)` (with `get`, it also looks at ancestor summaries). `autoSchedule` runs a full calculation for an edit that changes an `active` value or a `parent` (the active state of descendants may change). There is no per-link inactive state.

- Links are the `predecessors` field of the successor task record (source, type with default FS, lag, lagUnit with default work). A link id is `${task}:${index}`. Sources not in the store are ignored, so deleting a task does not turn the remaining references into errors. A link edit and its propagation are one undo step.
- Duration. If `duration` is in the mapping, it is the duration. But when only `end` changes in one transaction (resize), the working minutes from start to end become the duration and are written to `duration`. If only `end` is mapped or the `duration` value is empty, the duration is always the working minutes from start to end, and no calculation writes `duration`. A `null` in a field mapped by key name reads as an empty value, the same as a missing key, for start, end, and duration.
- Segment fields. `segments` is a key for a list of `Segment` (`Minute` pairs) or a `SegmentField` accessor. `keySegments(key, format)` reads and writes each element's `{ start, end }` under the key with a `flowact/time` format and leaves the element's other keys. `SegmentField` is a per-element contract (`elements`, `read`, `write`, `set`), so core decides per element whether to keep it or rewrite it. `taskTimes` remembers read values per record object (WeakMap), so an adapter does not change elements or lists in place, and returns a changed record as a new object, as `set` does. Only records whose `kind` is `task` are read, and if any segment remains (`workSegments`), the start, end, and duration are segment values, not field values. Writing happens in one place, `TaskTimes.write(r, { segments: { segments, from? } })`. `from[i]` is the index in the normalized read (`kept`) that the new element's start and end came from, and without it, i. If both endpoints came from one element and `writeBound` considers both equal, that raw object stays as is (date-only elements compare by day). A changed element copies the start source element and writes the end in the notation of the end source element. An unreadable element (an empty endpoint, or the format cannot read it) is left out of reads and stays in place on writes. An element without a source (the first split of a task without segments) is created fresh by the format, without a previous value. A write that writes segments writes only those of the start, end, and duration fields that had a value. `autoSchedule` passes segment tasks as working-span leaves (with one segment, an ordinary task of that length), and writes the placed segments (`Engine.segments`) and the fields that had values for the edited task and the moved tasks. The edited task is always a candidate regardless of `touched`, so an edit that changes only segments within the span also writes the aligned values. With segments, `taskTimes` needs a per-task calendar (`calendar`). Change detection compares the times of the read elements, so an edit that changes only unreadable elements is not calculated.
- Start, end, and duration field edits on segment tasks. An edit to a segment task (grid cell, API) in which the read value of the segment field (the list before calendar normalization, `TaskTimes.segmentsChanged`) is unchanged and one or more of the start, end, and duration fields changed is converted into a segment edit before calculation. If a calendar change in the same edit merges segments, the list normalized with the new calendar is the one changed. The start moves all segments so that the first segment starts there (`shiftSegments`). Next, the end sets the end of the last segment, and if the end did not change, the duration sets the last segment's length to the new duration minus the sum of the other segments. If no work remains in the last segment, the edit is refused with `end-before-start`. Clearing the start or end writes the segment field as an empty list (unreadable elements remain), and that record follows the ordinary task rules. Clearing only the duration leaves the segments as they are. An edit that also changes the segment field is not converted, and the segments win. Segment tasks skip the `derivedOf` and `inverted` checks, so moving the start of a split task with only end mapped past its stored end is not refused. `preview` does the same conversion.
- Run conditions. Only transactions whose origin is `user` and in which a read value of a mapped field changed or a record was added or deleted are recalculated. `load` (server values are taken as is), undo, and redo are not calculated. Undo and redo revert recorded changes, so the propagation reverts with them.
- Refusal policy. Edits that create a cycle are always refused. Edits that put the end before the start of a task whose duration derives from its start and end (resize, or no `duration` mapping) are also always refused (`end-before-start`). It does not silently shrink the task to duration 0, and it does not extend it by one snap unit. A childless summary with an end also derives its length from start and end, so the same applies. Both an edit that puts the end before the start and an edit that puts the start after the end are refused with `end-before-start`, as for a task. The dates of a summary with children are rewritten by the rollup, so they are not refused. Whether an edit is a resize, and whether the end was already before the start before the edit, is judged by the start, end, and duration field values, not by times. A task left with no segment that has work after a segment edit falls back to its fields. That edit did not change the end field, so it is not a resize, and the length is the duration field value. The default `onConflict: 'refuse'` also refuses edits that create or grow a conflict. A conflict is a task's placed start passing its earliest start bound or its latest start bound, and its size is the actual minutes (difference of Minute times) between the bound's start time and the placed start time. The bound is the tightest value among the links, constraints, and project anchor on that side, so whether two conflicts are the same is decided only by the task and the side of the bound it passed, not by which link sets the bound. If any task's conflict is larger after the edit than before (a conflict that did not exist counts as growing from 0), the edit is refused. If all conflicts are equal or smaller, it commits regardless of which links changed. So reducing the lag of the link that sets the bound, deleting a predecessor, reordering, or adding a link with the same value commits, while increasing lag, adding a link that binds later, extending the duration of a conflicting task, or pulling its deadline earlier is refused. An existing conflict does not block other edits unless it grows. Only a fixed task can pass both bounds at once, and the only tasks `autoSchedule` fixes are manual tasks, whose conflicts are left out of the refusal decision, so each task has at most one conflict that is judged, on the side set by the planning direction and the `conflicts` mode. Because size is measured in actual minutes, not working minutes, an edit that changes a conflicting task's calendar also compares sizes before and after fairly. Moving to a calendar with wider working hours that actually finishes earlier commits, and moving to a narrower calendar that passes the deadline further is refused. Duplicate links are not refused. A refusal throws `ScheduleRefusal` from `transact` (`code: 'refused'`, `reason: { kind: 'cycle', cycles } | { kind: 'conflict', conflicts } | { kind: 'end-before-start', tasks } | { kind: 'no-working-time', tasks } | { kind: 'actual', tasks }`, where `conflicts` are the new or grown conflicts), and the store, version, and undo history stay as they are. `accept` commits with the conflicts left in place.
- Growing unions. The `refusal` of `ScheduleRefusal`, `Cause`, `TaskKind` and `LevelRefusal` may gain members in a minor release. Give a `switch` over one a `default` branch that refuses or skips what it does not know ([Compatibility and versioning](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md), growing unions).
- Records with only an end value. Tasks and milestones read with an end but no start (issues with only a due date, and so on) go to the engine as `unscheduled`. Links through such a record are ignored, edits commit with the written end as is, and no calculation writes a start to this record. Once it gets a start, it joins the schedule from that edit (full calculation path).
- Records without dates. Tasks and milestones with both start and end empty are also `unscheduled`, even when they have a duration value. The decision uses dates only, with no separate flag field. Links through such a record are ignored, and no calculation triggered by adds, deletes, or edits of other tasks writes dates to this record. From the edit that gives it a start, it joins the schedule and is pushed to its link bounds per `gaps: 'preserve'`, and that move and the successor moves revert with one undo. Clearing both start and end makes it `unscheduled` again, and the duration value stays. The decision is one function, `isUnscheduled(kind, start, end, duration)`, and Gantt `scheduleStore` uses the same function. A summary whose children are all `unscheduled` and a summary with neither children nor a start are decided by the engine from the tree.
- Records with only a start value. A task with a readable start and both end and duration empty is also `unscheduled` by the same rule. Links through such a record are ignored, edits commit with the written start as is, and no calculation writes an end or a duration. Once it gets an end or a duration, it joins the schedule from that edit. A milestone with only a start is a complete date by itself, so it joins the schedule. Inside the engine its end equals its start, but a move writes only the start and does not create an end field. A task with a start and a duration and an empty end also joins the schedule by its duration, and no calculation creates an end field.
- An edit that gives a record with one date a second date on the wrong side of it (a start later than the end, an end earlier than the start) is refused with `end-before-start`, with that record in `tasks`.
- `preview(write)` runs the same calculation without touching the store and returns the dates of the edited task and of the tasks that would move. It uses the same function as commit, so the results match. For an edit that would be refused, it returns `{ ok: false, refusal }`.
- `conflicts` holds the bounds the edit would newly break, in the shape of `ScheduleResult.conflicts` (`task`, `violated`, `by`). It is empty when the edit breaks none, and a bound that is already broken is not in it. It is the same list `onConflict: 'refuse'` refuses with, so an app can show what it is about to accept before committing with `'accept'`. The field is optional, so a previewer of your own need not fill it.
- `dispose()` detaches the hook and the subscriptions.

### Changing the calendars

`setCalendars(next, { origin })` puts other calendars in place of the ones the schedule runs on and moves every task the change moves. It is how an editing screen makes the schedule follow the calendar the user changed.

```ts
const auto = autoSchedule(store, fields, { project, calendar: office, onCalendarsChange: (now) => gantt.setCalendars(now) });
const result = auto.setCalendars({ calendar: new WorkCalendar(spec) });  // { ok: true, moved, conflicts }
store.undo();                                                            // the dates and the calendars come back together
```

- The order. Every task's length (working minutes) is read first, on the calendars in force. A split task: the working minutes of each segment and of the gaps between them. Then the calendars change, everything is scheduled again, and the new dates and the calendars are written as one transaction. So the amount of work stays and only the dates move. A task with no `duration` mapped, whose length lives in its dates, is no different. Recalculating everything on the new calendars reads such a task's length again on them, and the work shrinks: where a day of 480 minutes becomes 240, a two-day task becomes a one-day task.
- A calendar change is not a length edit. The edit pass in `beforeCommit` does not count this transaction again, so the work (`work`), the units, and the working minutes left (`remaining`) all stay. A finished task keeps its actual dates and does not move; a started one keeps what it has done and what it has left, and is placed again in the new working time. To leave past days alone, change `weeks` (hours for a range of days) rather than the weekday hours.
- The result is `{ ok: true, moved, conflicts }`. `moved` is the records that were written dates, `conflicts` the bounds the new calendars broke or broke worse. A broken bound is reported rather than refused, whatever `onConflict` says: a holiday is a fact, and refusing it would leave the user unable to enter one.
- There is one refusal. Where a scheduled task has no working time to sit in on the new calendars, the answer is `{ ok: false, refusal: { kind: 'no-working-time', tasks } }`, the store, its version, the undo history and the calendars are all as they were, and no callback runs. Where the whole store is a cycle and there is no schedule, only the calendars change and no date does.
- The transaction's `meta` is a `CalendarChange` (`{ from, to }`), and the transactions undo and redo make carry the same object. A subscriber tells its own change by it. A calendar change that moves no date at all commits because of that `meta`, so it is an undo step of its own. A set whose contents equal the calendars in force is not a change: no undo step and no callback.
- Undo and redo take back the dates they recorded, and the subscription puts the calendars of `from` (undo) or `to` (redo) back. One undo takes back the dates and the calendars together, and edits after it count on the calendars that came back. `onCalendarsChange` runs for `setCalendars` and for each undo and redo of one, with the calendars now in force. An app that compares them with `===` rebuilds its editor on every Set and loses focus, so it compares the contents.
- `origin: 'load'` is for calendars that come from elsewhere. It changes the calendars alone: no date is written and no undo step is taken. When a rejected save makes `connect` roll the dates back, passing that transaction's `meta.from` down this path brings the calendars back with them. An undo of a change older than calendars that came in writes the old ones over them; unlike a record, this is not rebased.
- A record whose segments all lost their working time reads as an ordinary task. Where the new calendars give them work back, it is read again on the spot and placed as a split task, since there is no old length to keep.
- The cost is one full calculation. This is not the incremental path; edits after it run incrementally as usual on the schedule it rebuilt.

### Incremental calculation

`autoSchedule` holds the schedule of the committed store and re-places only the tasks an edit can move. The result equals a recalculation of every task. On 10,000 tasks and 15,000 links, the preview of a drag that moves a few tasks takes about 0.19 ms.

- The engine places twice. The first pass goes from the project anchor side (forward: from the front, backward: from the back), puts every leaf at its bounds and current dates, and records conflicts. The second pass goes the other way and moves ALAP (forward) or ASAP (backward) tasks. Each pass re-places only the tasks marked dirty, in topological order, and newly marks only the tasks that read a task whose value changed. The read relations are link successors (for a summary target, every leaf under it), the parent summary's rollup, link predecessors for backward bounds, children that receive summary limits, and the second pass reading first-pass values. If the end (forward) or start (backward) of a project in the first pass changes, every task of it that the second pass moves is marked. `schedule()` is the same code with every task marked from the start.
- Split tasks. An edit that changes the segment list, and a change between ordinary task and split task, take the same incremental path as a duration edit. If the span is the same and only `offset` changes, no task needs re-placing and only the resulting segments change. `Engine.segments(i)` computes the resulting segments on demand from the placed start and the input `segments`. `touched` is the tasks whose start or end changed, so a task whose segments alone changed is not in it.
- Cases that fall back to a full calculation: adding, deleting, or reordering records, a `parent` change, a `kind` change between summary and another kind, an `unscheduled` change, a previous state that was a cycle, and `setCalendars`. The project anchor and the other options do not change during the life of an `autoSchedule`, so they do not apply.
- A link edit changes only that task's link list and recomputes the topological order from scratch (proportional to task and link counts, no calendar calculation). So cycle reports match the full calculation.
- Preview records changed values in a journal and reverts them at the end. Commit keeps the same calculation, then rereads the new dates of patched records in the subscription to match the store. Tasks already in place are not re-placed. The exception is a task placed at the opposite limit of a constraint whose bound reaches the same position: its cause can differ, so it is re-placed. Undo, redo, and load also apply only the changes.
- The critical path is not incremental. `autoSchedule` does not read it, and late dates are tied to the end date, so an edit that moves the end (moving a critical task) changes the slack of every task anyway.

### Store hook

`Store.beforeCommit(hook)`. It is called after the `transact` write and before applying, with the net changes so far. Values the hook writes to the draft join the same transaction and undo step, and if the hook throws, the whole transaction is cancelled. Undo and redo do not call the hook.

| Behavior | API |
|---|---|
| Automatic scheduling after an edit, preview of linked tasks while dragging a task | `autoSchedule`, `preview` |
| Cyclic links refused | `ScheduleRefusal` `cycle` |
| Schedule calculation on load | Not done. Load takes server values as is |
| The schedule follows an edited calendar, one undo takes back both | `setCalendars`, `onCalendarsChange` |

## Assignments and resource calendars

The assignments in a task record and the resource calendars determine the calendar the task uses.

```ts
const field = assignmentField<Task>('assignees');      // key or { read, write, max? }
field.read(task);                                       // [{ resource: 'ann', units: 0.5 }]
const cals = taskCalendars(office, calendars, {
  records: people,                                      // RowSource. A resource id is an id in records
  calendar: (p) => p.calendar,                          // key in calendars
});
const key = cals.key(task.calendar, field.read(task));  // passed as ScheduleTask.calendar
schedule({ ...input, calendars: cals.calendars });
cals.hasWork(key);                                      // whether it has weekly working time
```

- `Assignment` is a union of `{ resource, units? }` plus span fields (see the Assignment spans section below). units is the share of the resource's working time spent on this task. 1 is full time, and the default is 1. Value checks (negative, NaN) happen at the adapter boundary.
- `assignmentField(key)` turns a key into an accessor. A missing value reads as an empty list. Writing an empty list to a record that had no key returns the record unchanged (the same rule as a `null` write in `keyField`). Passing an accessor returns it as is. The accessor's `max` is the number of assignments a record can hold.
- The candidate keys are the task's `calendar` value and the keys of the assigned resources that have a calendar. With no candidate, the result is `undefined` (default calendar). With one, it is that key. With two or more, it is a composite key for their intersection (`mergeCalendars`). Units are not considered, so an assignment with units 0 also enters the calendar. A resource without a calendar does not restrict the schedule. Resource ids not in `resources` are ignored.
- A composite calendar is built once per key set and put into `cals.calendars` (a copy of the passed Map). The passed Map is not changed. Composite keys start with U+0000, and if the passed Map has a key that starts that way, it throws `RangeError`.
- If a task `calendar` value or a resource calendar starts with U+0000, it throws `RangeError`, because the value could point to a composite key.
- If the candidates include a key not in `calendars`, that key is returned as is. The engine then throws `ScheduleError`, as for an unknown key in a task `calendar`.
- The mapping from resources to calendar keys is read once when `taskCalendars` is created. Changing it later has no effect.
- `hasWork(key)` checks whether the weekly pattern of that calendar has working time. An intersection with work left only on exception dates also counts as having no working time, because with finite working minutes the engine throws `CalendarError` (`no-working-time`) when it places a task outside them.

## Effort-driven scheduling

Adding or removing people shortens or lengthens the task by that much. It is turned on per task, and a task with no `fixed` value has nothing worked out again.

```ts
const auto = autoSchedule(store, {
  start: 'start', end: 'end', duration: 'duration', assignments: 'assignments',
  work: 'work',     // The work of every assignment together, in working minutes: a key or a DurationField whose basis is 'work'
  fixed: 'fixed',   // 'duration' | 'units' | 'work'. No value turns it off. A key or a function reading the record
}, { project: { start }, calendar: office, resources });

store.transact((d) => d.update('a', { assignments: [{ resource: 'ann' }, { resource: 'bob' }] }));
store.get('a').duration;  // Half, on a task whose fixed value is 'units' or 'work'
```

- The three values. D is the duration in working minutes, U is the units over the assignment list, and W is the work (units times working minutes, over every assignment). What one task changed in one transaction decides which of the other two is worked out.

  | `fixed` | U changed | D changed | W changed |
  |---|---|---|---|
  | `duration` | W | W | U |
  | `units` | D | W | D |
  | `work` | D | U | D |

- Change two and the third is worked out whatever `fixed` says. Change all three and they stand as written. A new record with two of them gets the third filled in; with one, nothing.
- What counts as changed. U counts only a change of the shape of the assignment list (`units`, `phases`, `delay`, spans). Swapping people at the same units is not a change. D is compared in the working minutes of the calendar the task had, so a calendar change, a move, a rename and a `fixed` change work nothing out again.
- Working it out. D is the first minute, counted in working minutes from the task start, at which the accumulated units reach W (the same sense as "the earliest minute the work ends" in `WorkCalendar.add`). `delay`, `phases` and span assignments all count, and an assignment that does not run to the task end (one with a `duration`, or with `start` and `end`) is taken as a fixed amount of work and subtracted first. U multiplies every `units` and every phase's units by one ratio, so the ratios between people survive. W is the sum of `loadItems` for the task.
- Rounding. D is a whole minute, rounded up after 1e-6 minutes are taken off. W is the nearest whole minute, at least 1 where there is any work. U is not rounded, because rounding it would break the product of D and W; only the display shortens it, to `66.67%` and the like.
- With `fixed`, map `work` too. W is stored the first time it is worked out and counted from that value afterwards. Moving a 500 minute task between three people and one gives D of 167, 500, 167, 500. Counted from the previous assignments and duration each time, with no `work`, it gives 167, 501, 167, 501, a minute out.
- Units 0 and no assignment. With no assignment, or units summing to 0, neither D nor U can be solved, so the edit stands as written. W stays, so putting someone back solves it from that W. The first person on a task that only had a duration keeps D and fills W in; the second changes D. A `phases` stretch of units 0 is not worked, so 960 minutes of work with a 240 minute pause gives D 1200. Clearing W does not fill it in again in the same transaction. Negative units are not defined.
- Calendars. The minutes of `phases`, D and W all count on the calendar the task uses (its own and its resources' calendars intersected). Adding someone on a narrower calendar may not shorten the schedule as much as expected. Adding a person who works four morning hours to one who works eight hours a day takes D from 960 to 480, but both are counted as working mornings only, so those 480 minutes span two days on the calendar. The load counts on the same calendar, so its sum is W.
- Task kinds. A split task is counted segment by segment: shortened, it cuts or drops segments from the back; lengthened, it grows the last one; the gaps between them stay. A manual task is worked out again and keeps its start. An inactive task, a summary and a milestone are not.
- Tasks with actual dates. A finished task, one with an actual end, is not worked out again. A started task, one with an actual start and `remaining`, keeps the stretch it has done and solves only the stretch left, writing `remaining` in the same transaction by as much as the duration changed. Adding a person to 960 minutes of work with 480 left gives `remaining` 240 and duration 720. The work left is read off the record, not taken off the stored W: it is what the assignments booked before the edit, from where the task had got to to where it ended, plus whatever the edit added to W. So one change of people after another leaves it whole (one person then another gives `remaining` 240 and 160, and going back to one gives 480). Solving U divides that same work left by what the rest of the length books, so cutting a `fixed: 'work'` task of 960 minutes to 720 gives units 2. An assignment carries one units value, so the stretch it has done counts at that value too. The duration left is rounded up on every edit, so repeating one can stretch it by up to a minute each time. A task with no actual fields has no counting of the work left, so someone who joins partway is written with a `delay` (a person joining 960 minutes of work after 480 gives D 720).
- Order. In one transaction the cell edit of a split task is read, then the `remaining` of a started task, then the work, then propagation and the refusal decision, all in that transaction, so one undo puts it all back. So an edit that cuts a started task to what it has done or less finishes it first, and a finished task is not worked out again, so the work solver leaves it alone.
- The preview goes down the same path, so its dates match the commit. Loads, undo, redo and values from a server are not worked out again.
- An edit whose longer D breaks a bound is refused whole. Cutting the units of a task with a deadline is refused as a `conflict` and the store is unchanged. A shorter duration leaves the successors where they are under the default `gaps: 'preserve'`; `gaps: 'compress'` pulls them in.
- Register `refuseOverlap` after `autoSchedule`. Registered first, it sees the dates from before the work was worked out and lets the edit through.
- Leveling moves starts only, so it works nothing out again, and the load follows `phases`.

## Load calculation

Booked working minutes and available working minutes per period for one resource. It is a pure function and does not write dates, durations, or assignments.

```ts
const items: LoadItem[] = [{ units: 0.5, start, end, calendar: taskCalendar }]; // one per task on the resource
const load = resourceLoad(items, cells, resourceCalendar ?? office, capacity);  // [{ load, available }] per cell
load.map((p) => overAllocated(p.load, p.available));                             // overallocation
```

- A `LoadItem` is the span in which one resource is tied to one task. `calendar` is that task's calendar (resolved by `taskCalendars`), and only its working minutes count.
- Load. Per period, the sum over items of `units × max(0, calendar.workBetween(max(period start, start), min(period end, end)))`. An item that does not overlap the period and an item whose end is before its start contribute 0.
- Available. `capacity × calendar.workBetween(period start, period end)`. `capacity` defaults to 1. Without a resource calendar, the caller passes the default calendar. So attaching a resource without a calendar to a 24-hour task shows the night work as overallocation.
- Capacity over time. A `Capacity` is a number, or a list of `{ start?, end?, units }`: `[{ end: april, units: 1 }, { start: april, units: 2 }]` gives one until April and two from then on. A side left out is open. Time in no interval has no units, and where two overlap the first in the list holds. `resourceLoad`, `freeRuns`, `overlapOf`, `refuseOverlap`, leveling, and the Gantt load panel all read it, so two people assigned for two weeks overbook only the week that has one.
- Overallocation is based on period totals (`overAllocated(load, available)`). A 2-hour overlap on the same day is not caught in a day cell, so the decision changes with the zoom.
- `overAllocated` compares with 1e-6 minutes of slack, because a load is a sum of fractional units: units of 0.01, 0.2 and 0.79 fill a day with 480.00000000000006 minutes, not 480. The Gantt load panel, Timeline view Workload, and leveling all use it.
- `periods` is in start order and non-overlapping (as the timeline `cellsIn` results are). For each item, it finds the first period whose end is after the item start by binary search, and adds only while the period start is before the item end. The cost is O(item count × log period count + number of overlapping (item, period) pairs).

### Free spans and overlap

Instant-based free spans and the first overlap. Timeline view Workload mode (`TimelineLoad.slots`, `refuseOverlap`) and the Scheduler resource view (`SchedulerResources.slots`, `refuseOverlap`) use the same functions.

```ts
freeRuns(items, resourceCalendar, capacity, need, { start, end }); // [{ start, end }] maximal spans in start order where the resource calendar is working and capacity - booked units >= need
overlapOf(items, added, resourceCalendar, capacity);              // first span that added books and where the total exceeds capacity, undefined if none
```

- The booked units at time t are the sum of the units of the items that cover t and for which t is working in their own `calendar`. It sweeps over item starts and ends and the boundaries of calendar working intervals. Unlike the period totals of `resourceLoad`, two items from 9 to 11 on the same day overlap even when the day period is not overallocated.
- Units sums compare with a 1e-9 tolerance (for fractional sums such as sums of 0.5 units).

### Store-wide overlap refusal

`refuseOverlap(store, options)` attaches a `beforeCommit` hook to the store and refuses any user transaction that books a resource beyond `capacity` at some instant, whichever component or API writes it. It is off by default and on only for the caller that calls it. The returned function detaches the hook.

**It does not see the repeats of a recurring event.** A recurring record books only the span `span` returns, its first occurrence, so a booking over a later occurrence is saved. Do not rely on it alone where bookings repeat. `SchedulerResources.refuseOverlap` counts every occurrence, but it checks moves and resizes only, not a create or an editor save. To refuse those too, add a `beforeCommit` hook of your own that expands the records with `eventOccurrences` of `flowact/scheduler` over the dates you take bookings for, and throws `OverlapRefusal`.

```ts
const stop = refuseOverlap(store, {
  resources,                          // ResourceSource: capacity (default 1, a number or intervals), calendar key
  calendars,                          // resource calendars. Without a key, working all day
  assignments: 'who',                 // key or AssignmentField
  span: (r) => ({ start: r.start, end: r.end }), // Minute. undefined means no booking. Split tasks use segments
  calendar: (r) => taskCalendar(r),   // optional. Working minutes it books. Default all day
});
store.transact((d) => d.update('b', { start, end })); // on overlap throws OverlapRefusal and the store is unchanged
```

- The decision is `overlapOf`. For each record the transaction changed, it looks only at the resources whose bookings (`loadItems`) changed, adds all other record bookings of that resource (with the changed values for records the same transaction changed), and throws if there is an instant within the resource calendar's working time that exceeds `capacity`. Resources with unchanged bookings are not checked, so an overlap already in the store does not block other edits such as a rename. An edit that moves into that overlap is refused. Shrinking or moving an already overlapping record also changes that resource's bookings, so it is decided again and refused if it still overlaps. Only edits that leave the overlap completely are written. The booking comparison checks `LoadItem.calendar` by object identity. So `calendar` must return the same `WorkCalendar` instance every time it is called for the same record. If it builds a new calendar on each call, every edit reads as a booking change, so an existing overlap also blocks other edits such as a rename, and every commit pays the check cost.
- `OverlapRefusal` (`code: 'overlap'`, `record`, `resource`, `start` and `end` of the first overlap). The message is developer-facing English (`edit books resource p past its capacity at once from 2026-03-02T10:00 to 2026-03-02T11:00`). Gantt, Scheduler, and Timeline view recognize this error and notify with their own `messages.overlap`. Grid and Kanban notify with `messages.writeFailed(error)` (default: the error message), so user-facing wording replaces that message.
- Transactions whose `origin` is `load` (server loading) are not checked. Undo and redo do not go through `beforeCommit` (data README).
- All-day default. Without `calendar`, a record books its whole time. So an all-day event (00:00 to 00:00 the next day) books 24 hours of that day, and with a resource calendar it overlaps only within those working hours. This is the same as event booking in Scheduler `SchedulerResources.refuseOverlap`.
- Hook order. Attached after `autoSchedule`, it also sees the follow-on tasks the auto scheduler moved in the same transaction.
- Cost. Each commit with changed bookings to check reads the bookings of every record in the store once (O(record count)). Without changed bookings, it reads nothing.

### Assignment spans

The part of the task span in which one assignment works.

```ts
const a: Assignment = { resource: 'ann', units: 0.5, delay: 480 };            // L1. From task start + delay to task end
const b: Assignment = { resource: 'ann', delay: 0, duration: 960 };           // L2. From task start + delay for 960 working minutes
const c: Assignment = { resource: 'ann', start, end };                        // L3. Fixed dates (Minute)
const items = loadItems({ start, end, segments }, a, auto.calendarOf(task));  // resourceLoad input
assignmentSpan({ start, end }, a, auto.calendarOf(task));                     // { start, end }

const p: Assignment = { resource: 'ann', phases: [{ duration: 480, units: 0.5 }] };  // half time for the first 480 working minutes, then units
setPeriodWork({ start, end, segments }, p, auto.calendarOf(task), cell, 240);        // make the work in that cell 240 minutes
```

- `Assignment` is a union of `TaskAssignment` (`delay?`), `LengthAssignment` (`delay?`, `duration`), and `DatesAssignment` (`start`, `end`). The shape is decided by which fields exist, with no field that names the mode. Without span fields, it is the whole task span. Values are working minutes and `Minute`.
- `delay` and `duration` are working minutes of the task calendar. The start is `calendar.add(task start, delay)` and is not aligned, even at a non-working time. In L1, if the start is after the task end, the length is 0. The L2 end is independent of the task end. L3 uses the stored values as is, and if the end is before the start, the length is 0. A negative `delay` or `duration` is 0. Other value checks happen at the adapter boundary.
- `loadItems`. One item per phase, and for a split task one per overlap of a phase with a segment. Length 0 gives an empty list. Units default to 1. It is not called for milestones, summaries, or undated records (caller rule).
- `phases` is the list of stretches inside one assignment that have units of their own. `duration` is working minutes of the task calendar from the end of the phase before it, the first from the assignment start. After the last phase come the assignment's `units`, and a phase past the assignment end is cut there. It is counted like `delay`, so it runs through the gaps of a split task. A phase of 0 units does no work and leaves the resource free there for `freeRuns` and `overlapOf` too.
- `setPeriodWork(span, assignment, calendar, period, work)` returns the assignment with its `phases` rewritten so that the work it books in that period is `work` minutes. The units spread evenly over the minutes it can really book there, which leaves out non-working time and the gaps of a split task. The result is short: neighbours with the same units are joined, a last phase equal to `units` is dropped, and with none left there is no `phases` key. If there is nothing to book in that period, the assignment comes back as given. Nothing is rounded.
- If several elements have the same resource, collect `loadItems` per element and pass them together. Loads add up, so elements without span fields equal the sum of their units, and elements with span fields count only within their own span.
- `AutoScheduler.calendarOf(record)` is the calendar `autoSchedule` uses for that task's schedule (intersection, fallback for an intersection without working time, `inheritCalendar` inheritance, default calendar). Gantt, the Workload view, and leveling count load with the same calendar. Without `autoSchedule`, find it with `taskCalendars(...).key`.
- Editing. Write the record changed with `AssignmentField.write` in one `store.transact`. Span fields are not part of the calendar key, so `autoSchedule` writes no dates, and the stored diff is only the span keys of the assignment element. A task move carries the L1 and L2 spans along as derived values and does not write the assignment field.

## Resource leveling

Resolves overallocation by delaying tasks.

```ts
const cells = days.map((d) => ({ start: d.start, end: d.end }));            // cells for overallocation decisions. The range is from the first cell start to the last cell end
const plan = auto.planLevel({ periods: cells, resources: ['ann'] });       // store unchanged. { ok, tasks, unresolved }
const done = auto.level({ periods: cells, priority: (t) => t.rank, connection }); // one transaction. { ok, moved, unresolved }
if (!done.ok) done.refusal.kind;                                           // 'partial-data' | 'unsupported' | 'periods' | 'unknown-resources' | 'schedule'
```

- The command lives on `AutoScheduler`. It uses the same mapping, calendar resolution (`calendarOf`), resources, `gaps`, and refusal policy as `autoSchedule`.
- Writes. `level` writes only the start field of the delayed tasks, in one `store.transact` (if only `end` is mapped, also the end, keeping the length). The `autoSchedule` hook writes the ends and the successor moves in the same transaction. One undo reverts everything. It does not write constraint fields or duration fields. For successor summaries, the hook writes the rollup dates and duration, as for other edits. With no task to move, there is no transaction.
- Target tasks. `kind` is task, the task has dates, no segment field, an assignment of a target resource overlaps the range, the start is at or after the range start, and there is no constraint or the constraint is ASAP, SNET, or FNET. All other tasks are fixed tasks and only count toward load.
- Order. Tasks are placed in link order. Among the target tasks whose predecessors are all placed, the order is larger `priority`, smaller total slack, earlier start, then store order. Each task is checked from its current position (where placed predecessors pushed it), and if some cell overflows, it moves to the start of the cell after the first overflowing cell and is checked again. A position at which pushing successors makes `autoSchedule` refuse (a successor's upper-bound constraint violation) also does not fit. A task with successors is checked with `preview` (forward propagation), and a task without successors with its start aligned to working time. A position whose end passes the range end does not fit. If no fitting position exists in the range, the task stays at its current position and is `unresolved`. If a task whose end was in the range is pushed past the range end by the links of a moved task, and it has load on a target resource, it is appended to `unresolved` at the pushed position (cells outside the range are not checked).
- The decision uses the same period totals as `resourceLoad` and compares them with `overAllocated`. After the run, in the same cells, the target resources have 0 overallocated cells, or every remaining cell has an `unresolved` task on it.
- Refusals (nothing is written). `connection.complete === false` gives `partial-data` (server computed mode, in which the load and links of unloaded tasks are unknown). A missing `assignments` mapping or missing `resources` gives `unsupported`/`resources`, a `project` of `{ end }` gives `forward`, and `gaps: 'compress'` gives `gaps-preserve`. No cells, zero-length cells, or cells out of order or overlapping give `periods`. Unknown resource ids give `unknown-resources`. Cycles and writes refused by `autoSchedule` give `schedule` (`reason` is a `Refusal`).
- Cost. With 50 resources and 90 day cells, `planLevel` takes about 21 ms for 1,000 tasks and 0.72 to 0.81 s for 10,000 tasks.

### Why an overload is left

Give `explain: explainLevel`, and the result of `planLevel` and `level` also says what is still over-allocated and why. It is an export of its own, so an app that does not use it does not bundle it, and it changes no date.

```ts
import { explainLevel } from 'flowact/scheduling';

const done = auto.level({ periods: cells, withinSlack: true, explain: explainLevel });
if (done.ok) {
  done.overloads; // [{ resource: 'bo', start, end, load: 960, available: 480, tasks: ['frames', 'paint'] }]
  done.reasons;   // Map { 'paint' => 'slack' }
}
```

`overloads` has one entry for each resource and period. It holds overloads that leveling had nothing to move for, too, which `unresolved` does not name. At least one of its `tasks` has a reason. One without a reason fitted when it took its place.

| Reason | The task |
|---|---|
| `'started'` | Has an actual date. |
| `'pinned'` | Has a constraint to a date or to a latest one, or ALAP. |
| `'split'` | Is split into segments. |
| `'early'` | Starts before the first period. |
| `'capacity'` | Needs more than its resource has, by itself, at every place in the periods. |
| `'slack'` | Would have to move further than its slack allows (`withinSlack`). |
| `'schedule'` | Had a free place, and the schedule refused the move there, as when a successor must not start later. |
| `'range'` | Finds no free place before the last period ends. |
| `'pushed'` | Follows a delayed task and now ends after the last period, where no load is counted. |

- The first reason in the table that holds is the one given.
- `levelReason(reason, name)` in the `gantt` set of a language pack, and in `DEFAULT_PLAN_MESSAGES` of `flowact/gantt`, says it in words.
- `withinSlack: true` moves a task no further than its slack allows, so the finish of the project stays, and with `projectKey` the finish of each. What needs more is left as it is.
- Leveling goes through the tasks once, in the order above. It does not look for the shortest plan: another `priority` can leave less.

### Who could take a task over

`suggestAssignees` tries everyone who can do a task in the place of the one who has too much, each on the whole schedule, and writes nothing. Your functions say who can, and who comes first.

```ts
const list = suggestAssignees({
  store, fields, scheduler: auto, resources, calendar, calendars,
  task: 'paint', from: 'bo', periods: cells,
  eligible: (person, task) => person.skills.includes(task.skill), // default: everyone
  score: (one, person) => -person.rate,                           // the larger number first. Optional
});
list[0]; // { resource: 'di', start, end, over: 0, free: 1440, moved: [] }
```

- `start` and `end` are the dates of the task on the calendar of that resource, and `moved` the other tasks that move with it. `over` is the work minutes the resource then has too much in the periods, over all of its tasks, and `free` what it has left.
- Without `score`, and where two are equal, the order is the least `over`, then the earliest `end`, then the most `free`.
- A resource already on the task is not in the list, nor one the schedule refuses.
- To take one, write the task's assignments with that `resource`. It is an edit like any other, with its own undo step.

## Type list

Full signatures are in [`api/scheduling.api.md`](https://github.com/flowaction/flowact/blob/main/api/scheduling.api.md).

| Group | Exports |
|---|---|
| Calendar | `WorkCalendar` (`week`, `exceptionDays`, `spec`), `elapsedCalendar`, which clock-time lengths are measured on, constructor argument `CalendarSpec` (`week`, `exceptions`, `exceptionNames`, `weeks`), `expandCalendar` with its `CalendarRule`, `DayHours`, `CalendarError` and `CalendarErrorCode` (`'invalid-calendar'`, `'no-working-time'`) |
| `schedule` input | `ScheduleInput` (`tasks`, `links`, `project`, `calendar`, `calendars`, `conflicts`, `gaps`, `statusDate`, `statusDates`, `outOfSequence`, `criticalPath`, `critical`, a `CriticalMeasure`), `ScheduleTask` (`kind: 'task'` takes either `duration` or the `segments` of a split task, so `duration` is `number \| undefined`. The length unit `durationUnit` is a `TaskDurationUnit` (`'work'`, `'elapsed'`) and is on `kind: 'task'` only. `projectKey` for several projects in one input), `WorkSegment` (`offset`, `duration`), `TaskKind` (`'task'`, `'milestone'`, `'summary'`), `ScheduleLink`, `LinkType` (`'FS'`, `'SS'`, `'FF'`, `'SF'`), `Actual` (`start`, `end` for a finished task, `remaining` for one under way), `ProjectAnchor` (`{ start }` or `{ end }`), `Constraint` (`ASAP`, `ALAP`, or a dated `DatedConstraintType`: `'SNET'`, `'SNLT'`, `'FNET'`, `'FNLT'`, `'MSO'`, `'MFO'`) |
| `schedule` result | `ScheduleResult` (with `ok`: `tasks`, `changed`, `conflicts`, `criticalLinks`, `start`, `finish`, otherwise `cycles`), `ScheduledTask` (`start`, `end`, `cause`, `totalSlack`, `freeSlack`, `critical`, `earlyStart`, `earlyEnd`, `lateStart` and `lateEnd` only with the critical path on, `segments` for split tasks only), `Segment` (`start`, `end`), `Cause` (`kind` is `'link'`, `'constraint'`, `'project'`, `'fixed'`, `'children'`, `'actual'`, `'statusDate'`, `'current'`), `Conflict` (`task`, `violated`, `by`), `Cycle` (`tasks`, `links`). Invalid input is a `ScheduleError` (`code: 'invalid-input'`) |
| Segments | `workSegments(calendar, list)` (normalizes a segment list, result `SegmentSpan`: `start`, `end`, `duration`, `kept`, `segments?`), `placeSegments(calendar, start, segments)` (segment times with the same alignment as the engine), edit functions `shiftSegments`, `moveSegment`, `resizeSegment`, `splitSegment`, `joinSegments`, record segment fields `SegmentField`, `SegmentValue`, `keySegments`, write value `SegmentWrite` (`TaskDates.segments`), `TaskTimes.segments` |
| Store connection | `autoSchedule` mapping `TaskFieldMap` (at least one of `end` and `duration`, and `durationUnit` for a clock-time length), options `AutoScheduleOptions` (`project`, `calendar`, `calendars`, `resources`, `inheritCalendar`, `conflicts`, `gaps`, `statusDate`, `statusDates`, `outOfSequence`, `onConflict`, `zone`), result `AutoScheduler` (`preview`, `calendarOf`, `planLevel`, `level`, `setStatusDate`, `dispose`). Leveling request `LevelRequest` (`periods`, `resources?`, `priority?`, `connection?`, `withinSlack?`, `explain?`), results `LevelPlan`, `LevelResult`, refusal `LevelRefusal`. `explainLevel` adds `LevelLeft` (`overloads` of `LevelOverload`, `reasons` of `LevelReason`). `suggestAssignees` takes an `AssigneeRequest` and returns `Assignee` (`resource`, `start`, `end`, `over`, `free`, `moved`). `preview` result `Preview` (`{ ok: true, tasks, conflicts }` or `{ ok: false, refusal }`), refusal reason `Refusal` (`kind` is `'cycle'`, `'conflict'`, `'end-before-start'`, `'no-working-time'`, `'actual'`), `ScheduleRefusal` (`reason`) thrown by a refused commit |
| Fields | `DateField` (key with a `Minute` value), `WorkDuration` (`DurationField` with `basis: 'work'`), `Predecessor` (`source`, `type?`, `lag?`, `lagUnit?`), `FixedValue` (`'duration'`, `'units'`, `'work'`: the `TaskFieldMap.fixed` value) |
| Time field reading | `TaskTimes` returned by `taskTimes(fields, zone)` (`start`, `end`, `duration`, `minute`, `write`, `differs`, `changed`, `segmentsChanged`, `predecessors`, `manual`, `active`, `actual`), written date set `TaskDates` (`start?`, `end?`, `duration?`) |
| Assignments | `Assignment` (`TaskAssignment`, `LengthAssignment`, `DatesAssignment`, common `AssignmentBase`), `assignmentSpan`, `loadItems`, `AssignmentField`, `ResourceSource` (`records`, `calendar?`, `capacity?`), `Capacity` and `CapacityInterval` (`start?`, `end?`, `units`), `taskCalendars` result `TaskCalendars` (`calendars`, `key`, `hasWork`), load input `LoadItem`, store-wide overlap refusal `refuseOverlap` and options `OverlapOptions`, refusal error `OverlapRefusal` |
