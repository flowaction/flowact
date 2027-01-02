# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/flowact-dark.svg"><img src="docs/brand/flowact-light.svg" height="84" alt="myflowaction"></picture>

**One open source UI kit for the whole app, from a button to a Gantt.** 118 basic components, 200 blocks made of them, and a Gantt, grid, scheduler, board, timeline, charts, and diagrams that read the same records. One package, one design, four frameworks.

The parts of a plan that other kits often sell are free here too: automatic scheduling, the critical path, baselines, split tasks, and the load of each resource.

Free under Apache 2.0. No paid tier, no license key, no telemetry.

[![npm](https://img.shields.io/npm/v/flowact?color=1740C8)](https://www.npmjs.com/package/flowact) [![CI](https://github.com/flowaction/flowact/actions/workflows/ci.yml/badge.svg)](https://github.com/flowaction/flowact/actions/workflows/ci.yml) [![License: Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-1740C8)](LICENSE) [![PRs welcome](https://img.shields.io/badge/PRs-welcome-1740C8)](CONTRIBUTING.md)

**[Components](https://flowact.vercel.app/components) · [Blocks](https://flowact.vercel.app/blocks) · [Templates](https://flowact.vercel.app/screens) · [Charts](https://flowact.vercel.app/charts) · [Themes](https://flowact.vercel.app/themes) · [Docs](https://flowact-docs.vercel.app)**

[Screens](#start-from-a-whole-screen) · [Views](#views) · [Quick start](#quick-start) · [Gallery](docs/gallery.md) · [Presets](docs/presets.md) · [Status](#status) · [Help](#help-and-contributing) · [Contributing](CONTRIBUTING.md)

<a href="docs/video/flowact.mp4"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/video/flowact-still.png">
  <img src="docs/video/flowact.webp" width="100%" alt="A 35 second film without sound. Forms, dialogs, charts, and tables fill the screen. Then a date is picked, more than thirty basic components move side by side, blocks become a dashboard, a grid turns into a pivot table, a task is made longer in a Gantt and the tasks after it move, files open, one screen changes from light to dark, and a calendar is in Japanese and a Gantt runs from right to left.">
</picture></a>

[Watch it as a video](docs/video/flowact.mp4), 35 seconds, no sound.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/showcase-dark.png">
  <img src="docs/screenshots/showcase-light.png" width="100%" alt="A delivery plan with three projects, each in its own color. A Gantt shows their tasks, dependencies, and progress, with a red outline on the critical path. Below it, a timeline shows the workload of four teams and a chart shows the planned days per week, in the same colors.">
</picture>

Three projects, four teams, one list of records. The Gantt, the workload, and the chart on [this page](apps/demo/src/showcase.ts) read the same store.

| | |
| --- | --- |
| **7 data views** | Gantt, grid, scheduler, board, timeline, chart, and diagram, all reading the same records |
| **31 chart examples** | from a line to a Sankey, a treemap, and 100,000 points on a canvas |
| **118 basic components** | everything in the shadcn/ui registry (65 on 2026-12-29), and more than 40 others, such as `DateTimePicker`, `TreeView`, `ColorPicker`, and `FileUpload` |
| **[200 blocks](https://flowact.vercel.app/blocks)** | parts of a page to copy or to [add with one command](https://flowact-docs.vercel.app/guides/blocks/), such as a table with bulk actions, a sign-in, a pricing table, or a week plan, in React, Vue, Svelte, or Angular |
| **30 presets** | light and dark, or your own brand color with its contrast checked |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/frameworks-dark.svg"><img src="docs/brand/frameworks-light.svg" height="34" alt="React, Vue, Svelte, Angular, TypeScript"></picture> | the same names in each framework; the views also run without one, in TypeScript or JavaScript |
| **Files in and out** | Microsoft Project XML, iCalendar, Excel, and CSV, and PDF, SVG, and PNG out |

## Start from a whole screen

Sixteen screens run on local data, and each one is a file you can take. These six are drawn by the same components in six presets.

| Shop | Market | Plans |
| --- | --- | --- |
| ![A shop's week: sales by day, a donut of where buyers come from, best sellers, and a table of orders](apps/showcase/public/screens/shop.jpg) | ![Share prices as candlesticks with volume, a watch list, holdings, and a treemap, on black](apps/showcase/public/screens/market.jpg) | ![Three projects in a Gantt over the load of every team](apps/showcase/public/screens/plans.jpg) |
| **Solar park** | **Today** | **Help desk** |
| ![Live power in a gauge and a line, and every row of panels as a heatmap, in dark](apps/showcase/public/screens/plant.jpg) | ![Habits to tick, three rings, the hours of a day, and half a year of runs](apps/showcase/public/screens/today.jpg) | ![A list of questions, one talk with a customer, and what is known about them](apps/showcase/public/screens/help.jpg) |

To use them, run `pnpm install && pnpm --filter @flowact/showcase dev` in a clone and open the address it prints. The site also has every chart with its code, one plan in nine views, a page that opens your own files, and a theme maker.

## Why this kit

- **Many projects, one screen.** Put the records of several projects in one store, whichever service they came from. Each project keeps its own critical path and slack.
- **Moving one task moves the plan.** Dependencies, constraints, and working calendars are calculated in the browser. A drag shows what will move before you let go.
- **One store, every view.** An edit in the Gantt shows in the grid, the calendar, the board, and the timeline. One undo takes it back everywhere.
- **A whole kit, not views alone.** Everything the shadcn/ui registry has for React is here for React, Vue, Svelte, and Angular, with the same names and behavior in each, and with more than 40 components it does not have. They follow the same preset as the Gantt, in light and dark.
- **Fits the app you have.** React, Vue, Svelte, Angular, or no framework. Plain local data is enough, dates are saved in the format they came in, and no component calls the network.

This is a component library, not a project management tool. Your app keeps the data, the accounts, and the rules.

## Quick start

```sh
npm install flowact
```

Or `pnpm add flowact`, `yarn add flowact`, `bun add flowact`, or `deno add npm:flowact`.

That is the whole setup. There is no init command, no config file, no provider, and no stylesheet to import: a component brings its own styles. Installing asks nothing and runs no script.

A button and a date, in React:

```tsx
import { Button, DatePicker } from 'flowact/react';

export const Due = () => <><DatePicker aria-label="Due date" /><Button variant="primary">Save</Button></>;
```

The other frameworks use the same names from `flowact/vue`, `flowact/svelte`, and `flowact/angular`.

### A plan on a Gantt

Describe the plan once. Records are your own objects, and `fields` says where the dates are.

```ts
// plan.ts
import { createStore } from 'flowact/data';
import { autoSchedule, minuteFromCivil, WorkCalendar } from 'flowact/scheduling';
import { isoDate, keyField } from 'flowact/time';

type Task = {
  id: string; name: string; start: string; end: string;
  after?: { source: string; type: 'FS' }[];
};

const store = createStore<Task>({
  getId: (task) => task.id,
  records: [
    { id: 'survey', name: 'Site survey', start: '2027-01-11', end: '2027-01-14' },
    {
      id: 'wiring', name: 'Electrical work', start: '2027-01-15', end: '2027-01-22',
      after: [{ source: 'survey', type: 'FS' }], // starts when the survey finishes
    },
  ],
});
const fields = {
  name: 'name',
  start: keyField<Task>('start', isoDate),
  end: keyField<Task>('end', isoDate),
  predecessors: 'after',
} as const;
const day = [[9 * 60, 17 * 60]] as const; // work from 9:00 to 17:00, in minutes
const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] }); // Sunday first
const start = minuteFromCivil({ year: 2027, month: 1, day: 11 });

export const plan = {
  store, fields, calendar,
  scheduler: autoSchedule(store, fields, { calendar, project: { start } }),
  columns: [{ id: 'name', header: 'Task', value: (task: Task) => task.name, width: 240 }],
  gridWidth: 240,
};
```

Then draw it, with or without a framework. The element around it needs a height.

```ts
import { createGantt } from 'flowact/gantt';
import { plan } from './plan';

createGantt(document.querySelector<HTMLElement>('#gantt')!, plan);
```

```tsx
import { Gantt } from 'flowact/react';
import { plan } from './plan';

export const Plan = () => <Gantt {...plan} />;
```

Drag the end of the survey, and the wiring moves with it. The same drag on a larger plan:

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/screenshots/showcase-still-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/showcase-still-light.png">
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/showcase-drag-dark.png">
  <img src="docs/screenshots/showcase-drag-light.png" width="100%" alt="Moving picture. A pointer drags the end of the Order history bar three days later. Outlines show where four linked tasks will go, and on release the tasks and the launch date move there.">
</picture>

### With a coding agent

The package brings its own documentation: the guide to each part, every prop, an example of each component, and the code of the 200 blocks in the four frameworks, all of the version you installed. A small server hands them to a coding agent over the Model Context Protocol. It runs on your machine, reads only the package, and makes no network request.

```json
{ "mcpServers": { "flowact": { "command": "npx", "args": ["flowact", "mcp"] } } }
```

It has four tools: `search_docs`, `get_props`, `get_example`, and `get_block`, which finds a block by what it does. The same pages are Markdown files in `node_modules/flowact/docs`.

Four [skills](skills) tell an agent what is easy to get wrong: [setup and a first screen](skills/flowact-setup/SKILL.md), [choosing a component](skills/flowact-choose-component/SKILL.md), [several views over one store](skills/flowact-schedule-views/SKILL.md), and [moving from another library](skills/flowact-migrate/SKILL.md). In Claude Code, a plugin brings the skills and the server together:

```sh
claude plugin marketplace add flowaction/flowact --sparse .claude-plugin skills
claude plugin install flowact@flowact
```

For other agents, `npx skills add flowaction/flowact` copies the skills into the app. [More in the guide](https://flowact-docs.vercel.app/guides/coding-agents/).

### From a starter

[`examples`](examples) has a small app for [React](examples/react), [Vue](examples/vue), [Svelte](examples/svelte), and [Angular](examples/angular): a Gantt and a Grid over one store, a dialog that adds a task, undo, and dark mode. Copy the folder, then run `npm install` and `npm run dev`.

## Views

![A working week in the Scheduler, a mind map, a grouped grid with totals, and a Sankey chart, each in its own preset](docs/screenshots/showcase-views.png)

- [Gantt](packages/gantt/README.md): dependencies, critical path, baselines, resource load, split tasks.
- [Grid](packages/grid/README.md): tree rows, grouping, pivot, filters, range selection, Excel and CSV.
- [Scheduler](packages/scheduler/README.md): day to year, resources, recurring events, time zones.
- [Kanban](packages/kanban/README.md): swimlanes, work in progress limits, a card editor.
- [Timeline and workload](packages/timeline-view/README.md): several items in a lane, load against capacity.
- [Charts](packages/chart/README.md): burndown, cumulative flow, and general charts from bar to Sankey.
- [Diagrams](packages/graph/README.md): dependency network, flowchart, org chart, mind map.
- [Time editors](packages/time-editor/README.md): dates, intervals, durations, recurrence.
- Basic UI for [React](packages/ui-react/README.md), [Vue](packages/ui-vue/README.md), [Svelte](packages/ui-svelte/README.md), and [Angular](packages/ui-angular/README.md): forms, dates, dialogs, menus, navigation, notices, layout, and chat screens.

The views work together on one screen. A shift moved in the roster changes its hours and its chart, and an order moved in the factory changes the table and the diagram. [More example screens](docs/gallery.md#example-screens)

Plans come in and go out as [Microsoft Project XML](packages/mspdi/README.md) and [iCalendar](packages/icalendar/README.md) files. Views print and export to [PDF, SVG, and PNG](packages/export/README.md).

Every text the library writes is in English, or in the language of a [language pack](packages/locales/README.md). German, Spanish, French, Japanese, Korean, and Simplified Chinese come with it.

### Basic UI

```tsx
import { useState } from 'react';
import { Button, DatePicker, Dialog, Field, Form, Input } from 'flowact/react';

export function NewTask() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen} title="New task" trigger={<Button>New task</Button>}>
      <Form onSubmit={() => setOpen(false)}>
        <Field name="name" label="Name" required><Input /></Field>
        <Field name="due" label="Due date"><DatePicker /></Field>
        <Button type="submit" variant="primary">Add</Button>
      </Form>
    </Dialog>
  );
}
```

`Field` ties the label, the hint, and the error to its control. A component brings its own styles when it mounts, so a stylesheet is not needed. An app that renders on a server can import `flowact/ui.css` (about 32 kB gzip) to have the styles before the script runs.

[![Form fields, choices, and buttons of the basic UI in the ocean preset](docs/screenshots/components/forms-ocean-light.png)](docs/gallery.md#basic-ui)

## Presets

30 presets change color, shape, font, and density together, in light and dark. One call restyles every component on the page.

[![The same board in four presets: ocean, graphite dark, retro dark, and pastel](docs/screenshots/showcase-presets.png)](docs/presets.md)

```ts
import { applyPreset } from 'flowact/theme';
import { ocean } from 'flowact/theme/presets/ocean';

applyPreset(document.documentElement, ocean, { mode: 'dark' });
```

## Status

Version 1.6.1. The API is stable: only a major version breaks it. [Compatibility and versioning](docs/compatibility.md) lists the browsers and framework versions, and the [changelog](CHANGELOG.md) lists what is in each release. The [roadmap](docs/roadmap.md) lists what comes next.

To see every component on your machine, run `pnpm --filter @flowact/demo exec vite` in a clone and open `showcase.html` or `theme-gallery.html`. The showcase site is in [apps/showcase](apps/showcase).

## Help and contributing

| You have | Go to |
| --- | --- |
| a question, or something to show | [Discussions](https://github.com/flowaction/flowact/discussions) |
| an idea that is still open | [Discussions, Ideas](https://github.com/flowaction/flowact/discussions/categories/ideas) |
| a bug, or a feature you can describe | [Issues](https://github.com/flowaction/flowact/issues/new/choose) |
| a security problem | [SECURITY](SECURITY.md), never a public issue |
| to approve it for your company | [Security and legal review](https://flowact-docs.vercel.app/guides/approval/) |

Code, documentation, examples, and accessibility reports are all welcome. [CONTRIBUTING](CONTRIBUTING.md) goes from the first clone to a merged pull request, and everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).

[Apache License 2.0](LICENSE). Third-party notices are in [NOTICE](NOTICE).
