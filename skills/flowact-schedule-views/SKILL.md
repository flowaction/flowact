---
name: flowact-schedule-views
description: Connects several flowact views (Gantt, Scheduler, Grid, Kanban, TimelineView, Chart) to one store, with editing, automatic scheduling, undo, and loading from and saving to a server. Use when a screen built with the npm package "flowact" shows the same tasks or events in more than one view, when edits do not show in the other view or cannot be undone, when linked tasks do not move, or when connecting flowact data to an API.
license: Apache-2.0
---

# Several flowact views over one store

One `createStore` holds the records. Each view reads it and writes to it, so an edit in one shows in the others and is one undo step. Do not copy records into the state of the framework, and do not pass changes from view to view by hand.

## One module for the data

```ts
// work.ts
import { createStore } from 'flowact/data';
import type { ColumnDef } from 'flowact/grid';
import { autoSchedule, minuteFromCivil, WorkCalendar, type Predecessor } from 'flowact/scheduling';
import { isoDate, keyField } from 'flowact/time';

export interface Task {
  id: string;
  name: string;
  start: string;
  end: string; // the last day of the task, included
  status: string;
  order: string;
  after?: readonly Predecessor[];
}

export const store = createStore<Task>({
  getId: (task) => task.id,
  records: [
    { id: 'survey', name: 'Site survey', start: '2027-01-11', end: '2027-01-14', status: 'doing', order: 'a0' },
    { id: 'wiring', name: 'Electrical work', start: '2027-01-15', end: '2027-01-22', status: 'todo', order: 'a0', after: [{ source: 'survey', type: 'FS' }] },
  ],
});

const start = keyField<Task>('start', isoDate);
const end = keyField<Task>('end', isoDate);
export const ganttFields = { name: 'name', start, end, predecessors: 'after' } as const;
export const eventFields = { start, end };

const day = [[9 * 60, 17 * 60]] as const;
export const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] }); // Sunday first

// Once for the store. Moves the linked tasks inside the edit that moved the first.
export const scheduler = autoSchedule(store, ganttFields, { calendar, project: { start: minuteFromCivil({ year: 2027, month: 1, day: 11 }) } });

export const columns: ColumnDef<Task>[] = [
  { id: 'name', header: 'Task', value: (task) => task.name, set: (task, name) => ({ ...task, name: String(name ?? '') }) },
  { id: 'start', header: 'Start', time: start },
  { id: 'end', header: 'End', time: end },
];
export const statuses = [{ id: 'todo', label: 'To do' }, { id: 'doing', label: 'In progress' }, { id: 'done', label: 'Done' }];

export const title = (task: Task) => task.name;
/** How the Scheduler writes what is not a date. Dates are written through the fields. */
export const writer = {
  write: (task: Task, { title = task.name }: { title?: string }) => ({ ...task, name: title }),
  newId: () => crypto.randomUUID(),
};
```

## The views

```tsx
import { useSyncExternalStore } from 'react';
import { bar } from 'flowact/chart';
import { Button, Gantt, Grid, Kanban, Plot, Scheduler } from 'flowact/react';
import { wallTime } from 'flowact/recurrence';
import { calendar, columns, eventFields, ganttFields, scheduler, statuses, store, title, writer } from './work';

const box = { height: 360 };
const version = () => store.version;
const firstWeek = wallTime(2027, 1, 11);
const byStatus = [bar<{ status: string; tasks: number }>({ value: 'tasks', label: 'Tasks' })];

export function Work() {
  // Draws again after each edit, for what reads the store outside a view.
  useSyncExternalStore(store.subscribe, version, version);
  const tasks = store.ids().map((id) => store.get(id)!);
  const counts = statuses.map(({ id, label }) => ({ status: label, tasks: tasks.filter((task) => task.status === id).length }));
  return (
    <>
      <Button disabled={!store.canUndo} onPress={() => store.undo()}>Undo</Button>
      <Button disabled={!store.canRedo} onPress={() => store.redo()}>Redo</Button>
      <div style={box}><Gantt store={store} fields={ganttFields} calendar={calendar} columns={columns} scheduler={scheduler} label="Plan" /></div>
      <div style={box}><Grid source={store} columns={columns} label="Tasks" /></div>
      <div style={box}><Scheduler store={store} fields={eventFields} title={title} writer={writer} date={firstWeek} label="Calendar" /></div>
      <div style={box}><Kanban store={store} column="status" columns={statuses} rank="order" cardHeight={48} renderCard={title} label="Board" /></div>
      <Plot dataset={counts} x={[{ field: 'status' }]} series={byStatus} label="Tasks by status" />
    </>
  );
}
```

The other frameworks take the same props. Call `get_example` for how each passes them.

- `Grid` takes the store as `source`. The others take it as `store`.
- `Chart` and `Plot` take a list, not a store. Make a new list after each change, from `store.subscribe`. For counts of today, use `Plot`. `Chart` counts over time from `changes`, and with `kind: 'records'` it draws only the axis, or a calendar with `shape: 'calendar'`.
- `Scheduler` and `TimelineView` take date fields from `keyField`, not the name of a key. `Gantt` takes both.
- `Scheduler` and `TimelineView` open on today. Give `date` when the records are elsewhere, or the view looks empty.
- Give `calendar` to the `Scheduler` too, and it shades the days off.
- `Kanban` needs `rank`, a text that puts the cards in order. Make the texts with `evenKeys` or `keysBetween` from `flowact/kanban`.

## Editing

- A `Grid` or `Gantt` column can be edited when it has `set`, or `time` for a date. With `value` alone it is for reading.
- New events by dragging in the Scheduler need `create`, which returns the new record. Without it that drag does nothing.
- Write from your own forms with `store.transact`. All that one call changes is one undo step. Inside it, use `draft`, not the store.
- The id of a record cannot change, and ids `1` and `'1'` are two records.
- A date without a time is a whole day, and an end date is the last day, included.
- A task with others under it is a summary only if `kind` in the fields reads `summary` for it. `parent` alone makes the tree.
- `progress` is from 0 to 1.

## Automatic scheduling

- Call `autoSchedule` once for a store, next to it, not in a component. Each call adds a hook to the store, and the hook stays.
- It works on edits of the user. It does not move records when the store is made or loaded, nor on undo, so load dates that already fit.
- `transact` throws a `ScheduleRefusal`, and the store stays as it was, when an edit would tie tasks in a circle or break a constraint. Catch it around your own writes and show its message. The views do so for theirs.
- Give the Gantt the result as `scheduler`, so a drag shows where the other tasks will go.

## Undo

`store.undo()` and `store.redo()` work for all views at once. The Gantt, the Grid, and the Kanban also take Ctrl or Cmd with Z while the focus is in them. The Scheduler and the TimelineView do not, so give the screen Undo and Redo buttons. Records that come from a server are no undo step: `connect` sees to it, and by hand you pass `{ origin: 'load' }` to `transact`.

## Server data

No view calls the network. `connect` ties a store to a provider you write.

```ts
import { connect, createStore } from 'flowact/data';

interface Job { id: string; name: string }

export const jobs = createStore<Job>({ getId: (job) => job.id });

export const connection = connect(jobs, {
  load: async () => (await fetch('/api/jobs')).json() as Promise<Job[]>,
  save: async (changes) => {
    // One change for each record: `before` is missing for a new one, `after` for a removed one.
    const response = await fetch('/api/jobs', { method: 'POST', body: JSON.stringify(changes) });
    if (!response.ok) throw new Error('The server refused the change.');
    return {}; // or { records } with what the server made of them
  },
}, {
  getId: (job) => job.id,
  onReject: (error) => console.error(error), // the edit is already taken back; tell the user
});
```

- Edits show at once and are saved in order. When `save` rejects, the edit and those waiting behind it are taken back. Do not load again by hand.
- Call `connection.dispose()` when the screen goes, and wait for `connection.idle()` first, or waiting edits are lost.
- Use `load` when the plan has links, totals, or a critical path, because they need every record. For very many rows or a long calendar, write `loadRows` or `loadPeriod` instead, and give the view the `connection` too.
- For a screen with a Save button, pass `hold: true`, then call `connection.flush()` or `connection.discard()`.
- Two services in one store need `owns` in each connection.

## Look up the rest

Call `get_props` for a view before you add an option, and `search_docs` for a topic, such as "resource load" or "refused record". The blocks `plan-views`, `schedule-toolbar`, `task-detail`, and `unsaved-rows` are whole examples, from `get_block`. Without the MCP server, read `docs/data.md`, `docs/scheduling.md`, and the page of each view in `node_modules/flowact`.
