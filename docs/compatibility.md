# Compatibility and versioning

## Supported environments

- Browsers. The latest two major versions of Chrome, Edge, Firefox, and Safari. A fault in one of them is a bug to report. The browser tests run in Chrome stable and in the Firefox 146 and WebKit 26 builds that `playwright-core` 1.58.2 pins. So not every supported version is run for each release: Edge shares Chrome's engine but is not run, and neither is the version before the current one. Firefox ESR and older versions are not supported. No polyfills ship. Time zone and calendar data come from the browser's own `Intl`.
- Frameworks. React 18.2 and 19, Vue 3.5.2, Svelte 5.59, and Angular 22.1. Both ends of every peer range are built and opened before a release, in a fresh app per framework: `react >=18.2.0 <20`, `react-dom >=18.2.0 <20`, `vue >=3.5.2 <4`, `svelte >=5.59 <6`, `@angular/core >=22.1.0 <23`, `@angular/common >=22.1.0 <23`. A later major is not promised before a release has run against it. The two lowest versions that are not round numbers are where the build stops working: Vue 3.5.0 and 3.5.1 read the component types as too many type arguments for `DefineComponent`, and the ahead-of-time compiler of Angular 22.0.x cannot run in a Babel 8 build. Each framework is an optional peer dependency, so an app installs only the one it uses. Without a framework, the plain functions work alone.
- React 18. Every component and block works as on React 19, with the same props and types. Three things to know:
  - The types need `@types/react` 18.2.8 or later. They are checked with 18.3.
  - On React 18 a component that takes a `ref` is a `forwardRef` object, not a function. Draw it with JSX, and do not call it or test it with `typeof`.
  - A component of your own that you pass in, such as a router's link in `as` or `linkAs`, gets a `ref` only through `forwardRef`, as anywhere in React 18.
- JavaScript. ES modules compiled to ES2022, with type declarations. There is no CommonJS build. Some modules use the ES2023 array methods (`findLast`, `toSorted`) and `Intl.Segmenter`.
- Server. Every module imports in Node without a DOM. Schedule views, grids, and charts are created in the browser. In a server render their wrappers write only the empty host element, or with [`firstView`](../packages/first-view/README.md) the rows of a grid or schedule as a table. A server render of the finished package is run with React, Vue, and Next.js before a release. With Svelte and Angular it is run on the sources.

## Versioning

- The library installs as one package with one version, `flowact`. The `@flowact/*` packages in this repository are its parts and share that version.
- The public API is stable from `1.0.0` on. A major release (1 to 2) may break something, a minor release (1.0 to 1.1) only adds, and a patch release (1.0.0 to 1.0.1) only fixes. `^1.0.0` takes the last two.
- The public API is every entry of the package except the [internal ones](#internal-entries). It is recorded in `api/*.api.md` and checked by `node tools/check-api.mjs`. The [changelog](../CHANGELOG.md) lists what each version changes. [Migrating to 0.5](migration-0.5.md) lists the names 0.5.0 replaced.
- The lowest framework version rises only in a major release. The highest rises only in a release that was built and run against that major, and a published range is never narrowed: that breaks installs it already allowed.

## Internal entries

`flowact/ui/internal`, `flowact/dom/internal`, `flowact/timeline/internal`, and `flowact/locales/internal` are for the parts of this library, not for apps. They hold what the
framework packages and the views share: the parts a component is made of, its class names and rules, and its state.

- The version promises nothing about them. Any release, a patch too, may rename, change, or remove a name there, and
  neither `api/` nor the changelog says so.
- They are in the exports map only because the package is checked and built in parts. A name is in one entry, so what
  `flowact/ui`, `flowact/dom`, and `flowact/timeline` export is public and what the internal entries export is not.
- The same goes for a path below a framework, such as `flowact/react/options`: of a name there, only what
  `flowact/react` exports too is public. Vue, Svelte, and Angular follow the same rule.
- If an app needs something that is only there, open an issue and say what for.

## Growing unions

A minor release may add a member to a union this library hands your code, and that is not treated as a breaking
change. Write every `switch` and every exhaustive map over one with a `default` branch.

- Which unions. Refusal and cause reasons (`Refusal`, `Cause`, `GanttRefusal`, `SchedulerRefusal`, `MoveRefusal`, `LevelRefusal`,
  `GraphRefusal`), row and filter shapes (`Row`, `ColumnFilter`, `AggregateFn`, `PivotMember`, `GridPivotLevel`), and the named
  scales and views a screen reports back (`TaskKind`, `SchedulerView`, `TimelinePreset`, `TimeUnit`).
- What a `default` branch should do. Refuse the value or skip it, and say so where your user can see it. An
  adapter with a refusal of its own answers with that: a `loadComputed` that does not know an aggregate function
  answers `null`, so the caller computes locally. Never let an unknown member fall through to a crash.
- A member is never removed or renamed in a minor release, and no member changes what it means. Only the set
  grows, so a branch you already wrote keeps working.
- Unions you pass in, such as a preset name or a view name, grow the same way and need nothing from you.

## One version per page

Load one version of flowact in a document. Nothing detects or reports a second one.

- Two versions share the class names `fs-*`, which carry no version. Both style sheets apply to every component on the
  page, and where they disagree the one added later wins, for the components of both versions. A sheet stays after its
  component is destroyed.
- They also share the theme tokens on `:root` and the icon set.
- A shadow root keeps the class rules of two versions apart. It does not keep the tokens and the icons apart, because
  the page passes both down into it. A separate document, such as an `iframe`, separates everything.
- Two copies of the same version are tested with the Select of the React package, no more:
  `ui-basics.test.mjs` "one page of its own > two kits: two copies on one page work on their own".

When several bundles on one page use the library, let them share one copy.

## Roles and names your tests may use

Find the parts of a view by role and accessible name, as a screen reader does. Each line below is held by the tests it
names, and `tools/check-conformance.test.mjs` fails when one of them is gone. A role or a name in this table changes only
in a release that may break something, which is a minor release while the version is 0.x and a major one from `1.0.0`,
and the changelog says so. Words in quotes are the English defaults. An app that replaces them through `messages` or a language pack finds
its own words instead.

| View | Role | Accessible name | Test |
|---|---|---|---|
| Grid | `grid`, or `treegrid` when rows nest or are grouped | Your `label` | `ui-screens.test.mjs` "example screens, react > staffing", `grid-kanban-wrappers.test.mjs` "grid > the vanilla page renders rows, cells, and ARIA through scroll and prop changes, without a new grid" |
| Grid | `row` with `aria-rowindex`, `gridcell` with `aria-colindex` | The text of the cell | `grid.test.mjs` "after scrolling both axes, aria indexes, cell texts, and column positions match the row model" |
| Grid | `columnheader` | The header text | `grid-touch.test.mjs` "column headers: the name a screen reader reads is the header, without the menu button" |
| Grid | `checkbox` over the checkbox column | "Select all rows" | `grid-selection.test.mjs` "a filter that hides every selected row leaves the header mixed, and clearing from checked drops the hidden rows too" |
| Gantt, table | `treegrid`, with the rows and cells of Grid | As Grid | `gantt-scheduler-wrappers.test.mjs` "gantt > the vanilla page renders the same Gantt, writes the same records for a drag and a keyboard move, and applies a zoom prop without a new Gantt" |
| Gantt, bar | `button` | Starts with the task name, then its start and end | `gantt.test.mjs` "keyboard moves from a task row into its bar and back; the bar names the task with its dates and links" |
| Gantt, split task | `group` with a `button` per segment | The task name | `gantt-split.test.mjs` "a split task is a group of its whole bar across its span and one named bar per segment at the engine segments" |
| Gantt, constraint question | `alertdialog` with `button` choices | Buttons "Move the constraint to the new date", "Remove the constraint", "Cancel" | `gantt-keyboard.test.mjs` "keyboard: a move that breaks an SNLT asks on Cancel; Escape writes nothing; a choice still refused is off; Remove saves in one undo" |
| Scheduler, header | `toolbar` with `button` elements. The shown view has `aria-pressed` | "Previous week", "Today", "Next week", and "New event". The unit follows the view | `kanban-scheduler-anatomy.test.mjs` "the scheduler toolbar groups navigation, switches views with a segmented control, and holds one primary action" |
| Scheduler, body | `grid` | The shown range, the same text as `getRangeTitle()` | `hide-toolbar.test.mjs` "scheduler: toolbar false draws no control, keeps the grid name, takes no height and gives the space to the grid" |
| Scheduler, event | `button` | Starts with the event title | `scheduler.test.mjs` "week: an event shorter than two lines shows its title from the first letter on one line, cut with an ellipsis; its name holds the full text" |
| Scheduler, free time | `button` | Starts with "Time slot" | `scheduler.test.mjs` "keyboard: the time grid is one Tab stop; on a time slot arrows step it, Enter starts a one-snap event, Escape cancels, Enter creates" |
| Kanban, header | `heading` and a toggle `button` with `aria-expanded` | The heading starts with the column label and its count. Buttons "Collapse column" and "Expand column" with the label, and the same with "lane" | `kanban.test.mjs` "columns and lanes collapse and expand; headers expose counts and WIP state" |
| Kanban, cell | `list`, or `listbox` while it has no card | Starts with the column label, then the lane label | `kanban.test.mjs` "cell names count the cards the cell shows, with the total when the filter hides some" |
| Kanban, card | `listitem` with `aria-posinset` and `aria-setsize` | Holds the card title | `kanban.test.mjs` "relations: a marker names how many cards a card relates to in either direction; relations to itself or to a missing record do not count" |
| Timeline view | `button` for the steps | "Previous month" and "Next month". The unit follows the preset | `messages.test.mjs` "timeline view > vanilla: custom Next button name and load error announcement; the rest stays default" |
| Timeline view, lane | `rowheader` | The lane name | `timeline-view.test.mjs` "resource, plain field, and parent lanes place every item as the layout does; axe 0 for each" |
| Timeline view, item | `button` | The title, the dates, and the lane, in that order | `timeline-view.test.mjs` "next and previous move by a month; an item crossing the month keeps its row; lane height follows the rows the month uses", "a record with two assignments draws in both lanes, named with each lane, stacked with each lane's items; a date change moves both" |
| Timeline view, undated | `list` of `listitem`, each with a `button` | The title | `timeline-view.test.mjs` "records with no dates are listed at the start side, not drawn, whatever month shows; a one-value record is drawn; axe 0" |
| Chart | `img` | Starts with your `label` | `chart-plot-a11y.test.mjs` "every kind page has a summary name" |
| Chart, tools | `toolbar` with `button` elements | Your `label` and "tools" | `chart-plot-reference.test.mjs` "arrow keys move between toolbar buttons" |
| Graph, node | `button`, or `group` for an open container | The label of the node | `graph-groups.test.mjs` "a container is a group named by its label; its collapse button is a named button at least 24 px square; Enter or Space on it collapses" |
| Graph, edge | `button`, while it has focus | Starts with the source label, "to", and the target label | `graph.test.mjs` "graph.html: APG keyboard scenario moves between nodes by arrow keys, follows edges, and mounts a far node" |
| Basic UI | The role of the native control or of the ARIA pattern, such as `combobox`, `checkbox`, `radio`, `switch`, `slider`, `tab`, and `dialog` | The name you give the component | `ui-kit-suite.mjs` "every control has a name" |

A bare file name is in `apps/demo/test/`. Rows, cards, events, and nodes far out of view are not in the page. Scroll to one
first, or call the method of the view that does, such as `scrollToCard` or `focusBar`.

Everything else may change in any release without notice:

- Class names, `fs-*` included, element ids, and `data-*` attributes.
- Which element is inside which, how many elements a part has, and which rows are drawn ahead of a scroll.
- What a name says after the part the table gives, such as counts, durations, and "selected".
- The texts of announcements, tooltips, and descriptions.
- Colors, sizes, and pixels. Compare screenshots only between runs of one version.

How the library meets WCAG 2.2, Section 508, and EN 301 549 is in the
[accessibility conformance report](accessibility-conformance.md).
