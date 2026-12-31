# flowact/first-view

The rows of a Grid, Gantt, Scheduler, Timeline view, or Kanban in the first HTML of a page, before any script runs. A server does not know the size of the screen, so it writes a table, not the view's own drawing. The view takes the table out in the same step that puts itself in.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`. The React, Vue, Svelte, and Angular components take the option `firstView`; an app without a framework calls the functions below. It is off by default.

## In a framework

```tsx
<div style={{ height: 480 }}>
  <Grid source={store} columns={columns} locale="en-US" zone="Europe/Berlin" firstView />
</div>
```

| Framework | Grid, Gantt, Scheduler, Timeline view | Kanban |
|---|---|---|
| React | `<Grid firstView />` | `<Kanban firstView={{ card: (task) => task.title }} />` |
| Vue | `<Grid first-view />` | `<Kanban :first-view="{ card }" />` |
| Svelte | `<Grid firstView />` | `<Kanban firstView={{ card: cardText }} />` |
| Angular | `<fs-grid [firstView]="true" />` | `<fs-kanban [firstView]="first" />` |

The option is `true` or an object:

- `rows`: the most rows written, default 50. The rest is a count in a last row, such as `+120`. In a Timeline view it holds for the lanes and for the items of each lane, in a Kanban for the cards of each cell.
- `nonce`: the CSP nonce of the `<style>` element that comes with the table.
- `card`, Kanban only and required: the text of a card. The app draws the cards, so only it knows what one says. A line break starts a new line.

The option is read on the server alone. A hydration gives no warning, and in the browser it changes nothing.

## Without a framework

Write the string into the element that the view is made in.

```ts
import { gridFirstView } from 'flowact/first-view';

const html = `<div id="tasks" style="height: 480px">${gridFirstView({ source: store, columns, locale: 'en-US', zone: 'Europe/Berlin' }, { rows: 30 })}</div>`;
```

In the browser, `createGrid(document.getElementById('tasks'), options)` takes the table out. The others are `ganttFirstView`, `schedulerFirstView`, `timelineViewFirstView`, and `kanbanFirstView`. Each takes the options of its view and the same second argument. Every text in the string is escaped. The package of each view exports its function too. A bundle for a browser gets empty functions from `flowact/first-view` and the whole ones from the view's package.

## What is written

- Grid: the header and its bands, and the rows as the grid shows them first: the columns with their order, widths, and pins, the texts of `format`, the sort, filters, search, groups, tree, pinned rows, page, and totals. A pivot shows its lines.
- Gantt: the task table the same way, and one more column with the start and the end of each task.
- Scheduler: the events of the shown range by day with the texts of the agenda, in every view. The resource views have a column of resource names.
- Timeline view: a row for each lane with its columns and its items by start, with their dates, then the records with no dates.
- Kanban: the columns side by side with their counts and limits, and a row for each lane.

A cell, bar, or event that the app draws itself, by a slot, a template, or `mount`, shows its value as text.

## What to give it

- A height on the element the view is in, as the view itself needs. The table fills it and scrolls, so nothing on the page moves when the view comes up.
- `locale` and `zone`, and for a Scheduler or a Timeline view `date`. Without them the server uses its own language, time zone, and clock, and the texts can change when the view comes up.
- The records in the store before the render. With a `connection` the table holds what the store has at that time, and the server is not asked. When the server pages the rows, they stay in the order they came, with no totals of their own. While only a part of the records is there, no sum is written.
- `nonce` on a page whose policy blocks inline styles. Without the styles the table still shows, but it has its full height until the view comes up.

`value`, `format`, `title`, and the other functions of the options run on the server too, so they cannot read `window`.
