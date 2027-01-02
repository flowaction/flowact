---
name: flowact-migrate
description: Moves a screen from another UI library to flowact (npm package "flowact"), such as a Gantt chart, event calendar, data grid, kanban board, chart, or component kit, without changing the records or the server. Use when replacing a UI library with flowact, when mapping task, event, link, or column settings to flowact fields, or when dates come out one day off or durations wrong after such a move.
license: Apache-2.0
---

# Move a screen to flowact

Move one screen at a time. Both libraries can be in the app meanwhile. Keep the records, their keys, and the server as they are: flowact reads your objects through fields, so nothing has to be renamed.

## Steps

1. **List what the screen does**, from its code: the records, the options it sets, what the user can edit, the events the app listens to, and how it loads and saves. Agree on what may go.
2. **Choose the part** for each, as in the skill `flowact-choose-component`. Ask `get_block` too, since a block may hold most of the screen.
3. **Put the records into one store** with `createStore` and a `getId`.
4. **Write the fields**: first the name, the start, and the end or the length, then `parent`, then `predecessors`.
5. **Check the dates** of one record whose length you know, before you map the rest.
6. **Add editing**, then connect the server with `connect`. The skill `flowact-schedule-views` covers both.
7. **Move the look last**, with one preset in place of style overrides. Then remove the old package, its styles, its provider, and its license key.

## What takes the place of what

| Before | In flowact |
|---|---|
| A data array plus a change handler for each edit | `createStore`, which every view reads and writes |
| A model or data source class for records | Your own objects, and `fields` |
| A separate list of links between tasks | `predecessors`, a list on each task. A function can read it out of the other list, and then links are drawn and not edited |
| Nested children | Flat records with a `parent` key |
| A list of columns | `columns` with `id`, `header`, and `value`, and `set` where the user edits |
| HTML text from a cell or card template | A component of the framework. Each has its own way, in "API" of `docs/react.md`, `docs/vue.md`, `docs/svelte.md`, or `docs/angular.md` |
| A list of events for an event calendar | The same store, with `Scheduler` |
| A theme provider or a stylesheet | `applyPreset`, once. No stylesheet |
| An adapter that saves each event | One `connect` with a `save` |

## Mistakes that are easy to make

- **The end date.** Here a date without a time as the end is the last day, included. Many event calendars and Gantt charts keep the day after the last one. Look in the old library's documentation, or count one record. Do not change the records: read the day back and write it forward with the format below. An end with a time needs no shift.
- **The end of a milestone.** Other libraries often keep the same day as start and end, even where the end of a task is the day after. Read `type` in the field and shift tasks only.
- **A milestone that a link moves.** It lands at the end of the last working day of the task before, such as Friday at 17:00. If the old plan kept the next working day, write that day in the field.
- **The length.** Duration is in working minutes. A length in days needs a field that multiplies by the minutes of a work day, as below.
- **The calendar.** Give `WorkCalendar` the hours and days the old plan used, or dates and lengths will differ. Its week starts on Sunday, and its hours are in minutes.
- **Months.** In `minuteFromCivil` and `wallTime`, January is 1. In the `Date` object of JavaScript it is 0.
- **Progress** is from 0 to 1, not to 100.
- **Link types** are `FS`, `SS`, `FF`, and `SF`, and `source` is the id of the task before. Lag is in working minutes unless `lagUnit` says otherwise.
- **Ids.** Keep their type. `1` and `'1'` are two records, so `parent` and `source` need the type that `getId` gives.
- **Tasks that stay where they are.** `autoSchedule` moves tasks on an edit, not when it loads, so a plan looks the same on the first day.
- **Handlers.** `onChange` gives the value, not an event, and a button has `onPress`.

```ts
import type { GanttFields } from 'flowact/gantt';
import type { WorkDuration } from 'flowact/scheduling';
import { isoDate, keyField, type TimeField, type TimeFormat, type WallTime } from 'flowact/time';

/** A task as the old library and the server keep it. `end` is the day after the last. */
interface Task { id: number; text: string; start: string; end: string; days: number; percent: number; parent?: number; type?: string }

const DAY = 86_400_000;
/** A date as an end that is not included: one day back when read, one forward when written. */
const dayAfter: TimeFormat<string> = {
  dateOnly: true,
  parse: (raw, zone) => {
    const value = isoDate.parse(raw, zone);
    return value && { ...value, wall: (value.wall - DAY) as WallTime };
  },
  format: (value, zone, before) => isoDate.format({ ...value, wall: (value.wall + DAY) as WallTime }, zone, before),
};

/** Days in the record, working minutes in the view. Eight hours a day, as in the calendar. */
const days: WorkDuration<Task> = {
  basis: 'work',
  read: (task) => task.days * 480,
  write: (task, minutes) => ({ ...task, days: (minutes ?? 0) / 480 }),
};

/** A milestone keeps one day as start and end, so only the end of a task is shifted. */
const endOf = (task: Task) => keyField<Task>('end', task.type === 'milestone' ? isoDate : dayAfter);
const end: TimeField<Task> = {
  dateOnly: true,
  read: (task, zone) => endOf(task).read(task, zone),
  write: (task, value, zone) => endOf(task).write(task, value, zone),
};

export const fields: GanttFields<Task> = {
  name: 'text',
  start: keyField<Task>('start', isoDate),
  end, // leave out `end` or `duration` if the records have only one
  duration: days,
  parent: 'parent',
  progress: {
    read: (task) => task.percent / 100,
    write: (task, progress) => ({ ...task, percent: Math.round((progress ?? 0) * 100) }),
  },
  kind: {
    read: (task) => (task.type === 'group' ? 'summary' : task.type === 'milestone' ? 'milestone' : 'task'),
    write: (task, kind) => ({ ...task, type: kind === 'summary' ? 'group' : kind }),
  },
};
```

## Files and words

Plans come in and go out as files with `flowact/mspdi` and `flowact/icalendar`, and tables with `flowact/export`. Every word flowact writes is English until you give it a language pack from `flowact/locales` or your own `messages`.

## Check the move

Put the old and the new screen side by side with the same records. Compare the first and the last day of several records, a record with a time, a summary, a milestone, and a linked pair. Edit one of each, save, and compare what the server gets with what it got before. Then try the screen with the keyboard.

Look up every option with `get_props`, `get_example`, and `search_docs`, not by the name it had before. Without the MCP server, read `node_modules/flowact/docs`, above all `docs/time.md`, `docs/gantt.md`, and `docs/data.md`.
