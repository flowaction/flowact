---
name: flowact-setup
description: Sets up the flowact UI library (npm package "flowact") in a React, Vue, Svelte, Angular, or plain JavaScript app and draws the first screen with it. Use when adding flowact to an app, when a flowact Gantt, Scheduler, Grid, Kanban, or chart shows nothing or has no height, when an import from flowact/... fails, or when setting its theme, dark mode, or server rendering.
license: Apache-2.0
---

# Set up flowact and draw a first screen

## Install

Run `npm install flowact` with the package manager of the app. That is the whole setup: no key, no provider component, no init command, and no stylesheet to import. Look in `package.json` for the framework and its version before you write code.

Import from the subpath of the framework: `flowact/react`, `flowact/vue`, `flowact/svelte`, or `flowact/angular`. Each has the views and the basic components together. Plain functions come from the part they belong to, such as `createStore` from `flowact/data` and `createGantt` from `flowact/gantt`. There is no import from `flowact` alone.

## Write the data once, outside the component

Make the store, the calendar, the fields, and the columns in a module of their own. A new store on each render loses the edits and the undo history, and new functions in the fields or the columns can build the view again, which loses its scroll and focus.

```ts
// plan.ts
import { createStore } from 'flowact/data';
import type { ColumnDef } from 'flowact/grid';
import { WorkCalendar } from 'flowact/scheduling';
import { isoDate, keyField } from 'flowact/time';

export interface Task { id: string; name: string; start: string; end: string }

export const store = createStore<Task>({
  getId: (task) => task.id,
  records: [
    { id: 'survey', name: 'Site survey', start: '2027-01-11', end: '2027-01-14' },
    { id: 'wiring', name: 'Electrical work', start: '2027-01-15', end: '2027-01-22' },
  ],
});

// Where each part of a record is. The dates are text, so each needs a field that reads that text.
export const fields = { name: 'name', start: keyField<Task>('start', isoDate), end: keyField<Task>('end', isoDate) } as const;

const day = [[9 * 60, 17 * 60]] as const; // 9:00 to 17:00, in minutes
export const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] }); // Sunday first

export const columns: ColumnDef<Task>[] = [{ id: 'name', header: 'Task', value: (task) => task.name, width: 200 }];
```

## Draw it in an element with a height

A schedule view fills the element around it. If that element has no height, the view has none, and nothing shows. `Chart` and `Plot` are the exception: they have a height of their own, and a box of a fixed height cuts off the data table below them. Set `--fs-chart-height` to change it.

React:

```tsx
import { Gantt } from 'flowact/react';
import { calendar, columns, fields, store } from './plan';

export const Plan = () => (
  <div style={{ height: 400 }}>
    <Gantt store={store} fields={fields} calendar={calendar} columns={columns} label="Plan" />
  </div>
);
```

Vue:

```vue
<script setup lang="ts">
import { Gantt } from 'flowact/vue';
import { calendar, columns, fields, store } from './plan';
</script>

<template>
  <div style="height: 400px">
    <Gantt :store="store" :fields="fields" :calendar="calendar" :columns="columns" label="Plan" />
  </div>
</template>
```

Svelte:

```svelte
<script lang="ts">
  import { Gantt } from 'flowact/svelte';
  import { calendar, columns, fields, store } from './plan';
</script>

<div style="height: 400px">
  <Gantt {store} {fields} {calendar} {columns} label="Plan" />
</div>
```

Angular:

```ts
import { Component } from '@angular/core';
import { Gantt } from 'flowact/angular';
import { calendar, columns, fields, store } from './plan';

@Component({
  selector: 'app-plan',
  imports: [Gantt],
  template: `
    <div style="height: 400px">
      <fs-gantt [store]="store" [fields]="fields" [calendar]="calendar" [columns]="columns" label="Plan" />
    </div>
  `,
})
export class Plan {
  protected readonly store = store;
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
}
```

No framework:

```ts
import { createGantt } from 'flowact/gantt';
import { calendar, columns, fields, store } from './plan';

const gantt = createGantt(document.querySelector<HTMLElement>('#plan')!, { store, fields, calendar, columns, label: 'Plan' });
// gantt.destroy() when the element leaves the page
```

## Mistakes that are easy to make

- **A text date under a plain key.** `start: 'start'` reads a number of minutes, which `minuteFromCivil` makes. Text needs `keyField` with the format it is written in: `isoDate` for `2027-01-11`, `isoDateTime` for a time with an offset, `isoLocalDateTime` for a time without one. Numbers of milliseconds take `epochMs`. A `Date` object has no format, so keep text or a number in the record.
- **The wrong format.** `isoDate` does not read `2027-01-11T10:00:00Z`. Nothing throws: the record has no date, so it has no bar.
- **Changing a record in place.** The view does not hear of it. Write with `store.transact((draft) => draft.update(id, { name }))`.
- **The press of a button.** It is `onPress` in React and Svelte, `@press` in Vue, and `(press)` on `<button fsButton>` in Angular. `onChange` of a field gives the value, not an event.
- **Vue:** do not put the store or a `WorkCalendar` into `ref` or `reactive`. Keep them in plain constants. A reactive copy of the calendar throws.
- **Next.js and other server components:** draw a view from a file with `'use client'`, because a store and functions cannot pass from a server component.
- **Angular:** `ng build` can stop at the size budget of the first load. Raise `budgets` in `angular.json`, or load the view with `@defer`.

## Theme, and pages a server renders

Call `applyPreset` once where the app starts. It sets the look of every component below the element. Skip it to keep the default look.

```ts
import { applyPreset } from 'flowact/theme';
import { ocean } from 'flowact/theme/presets/ocean';

applyPreset(document.documentElement, ocean, { mode: 'system' }); // or 'light' or 'dark'
```

The page around the components keeps its own background and font, so give `body` the same ones: `background: var(--fs-bg); color: var(--fs-fg); font-family: system-ui, sans-serif`.

If a server renders the page, import `flowact/ui.css` once in the root layout, so the page is styled before any script runs. An app that runs only in the browser does not need it.

## Look up the rest

Do not write props from memory. With the flowact MCP server connected, call `get_example` and `get_props` with the name of the part and the framework before you use it, and `search_docs` for anything else. Without the server, read the same pages in `node_modules/flowact/docs`: `docs/react.md` for the views and `docs/ui-react.md` for the basic components (the same for `vue`, `svelte`, and `angular`), and the folder `docs/examples` for a whole example of each view.
