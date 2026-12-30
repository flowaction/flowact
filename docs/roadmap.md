# Roadmap

What comes next in `flowact`, by release. Releases come in this order. A feature may still move from one to another, and there are no dates. What has shipped is in the [changelog](../CHANGELOG.md).

Every feature below arrives the same way as the ones you have:

- the same name and behavior in React, Vue, Svelte, and Angular, and in plain JavaScript for the views
- pointer, touch, and keyboard, with one undo step for each edit
- off until you turn it on, so an update does not change a screen you already have
- free, with no license key and no new runtime dependency

## 0.1.x: easier to start

No API changes.

| Feature | What you can do with it |
|---|---|
| Zoom and narrow page checks | Rely on tested pages at 200% and 400% zoom, at 320 pixels wide, and with wider text spacing. Faults found on the way are fixed |
| Documentation for coding agents | Give an agent the docs, the props, and the examples of the version you installed, through a local MCP server that sends nothing out |
| Starter examples | Start from an app that runs, one for each framework, and from one that places a Gantt and a Grid beside another UI kit |

## 0.2: a more complete Grid

| Feature | What you can do with it |
|---|---|
| Row dragging | Reorder rows by hand, one or several, and move them under another parent in a tree. `Alt` with the arrow keys does the same. The order is saved in a field you name |
| Row details | Open a row to show anything below it: a form, a chart, another Grid |
| Pinned rows | Keep totals or chosen records at the top or the bottom while the rest scrolls |
| Merged cells | Show neighboring equal values in a column as one cell |
| Group headers that stay | See which group you are in while you scroll through it |
| Pages | Split a long Grid into pages, with local or server data |

## 0.3: scheduling on every screen

| Feature | What you can do with it |
|---|---|
| Narrow Scheduler | Switch to a view you choose when the Scheduler gets little room, and create, edit, and move events there |
| Dragging in from outside | Drag an item from your own list onto the Scheduler, the Gantt, or the Timeline view. A way without dragging comes with it |
| Your own context menus | Learn which record and which part was pressed, by right click, long press, or `Shift+F10`, and open your own menu |
| Resource groups | Nest people under teams, fold a team, and see its totals |
| Progress line in the Gantt | See at a status date which tasks are ahead and which are behind |
| Week and quarter pickers | Pick a week or a quarter, by the week rules of the locale |
| Tree select | Pick one or several entries of a tree from a searchable list |
| Mentions | Type `@` in a text area and pick a name from a list |

## 0.4: lighter, and ready for 1.0

| Feature | What you can do with it |
|---|---|
| Smaller basic UI | Ship less code with `Select`, `Dialog`, and the other parts that open over the page |
| Primavera P6 import | Read the tasks, dependencies, calendars, and resources of an XER file in the browser |
| API review | Settle the names that 1.0 will keep. Each change comes with a note on how to move |

## 0.5: more building blocks

| Feature | What you can do with it |
|---|---|
| Form state | Know what was changed and visited, reset a form, and add, remove, and reorder repeated fields, with no separate form library |
| Masked input | Guide the typing of codes, card numbers, and phone numbers with a pattern |
| More charts | Draw bullet, waterfall, and sunburst charts |
| Guided tour | Walk a user through a screen step by step |
| Table of contents | Follow the headings of a long page |
| Floating panel | Keep a movable, resizable panel over the page |
| Shared helpers | Use the helpers behind the components in your own: shortcuts, clipboard, element size, open and closed state. Each framework gets them in its own form |
| First view from the server | Send the rows of a Grid or a schedule in the first HTML, before any script runs |

## 1.0: a stable API

1.0 comes when all of these hold:

- The Grid features of 0.2 work in every framework and in Chrome, Firefox, and Safari.
- No row of the [accessibility report](accessibility-conformance.md) that a test can settle is left as Not Evaluated.
- At least one minor release has gone out without a breaking change.

[Compatibility and versioning](compatibility.md) says what a version change means before and after 1.0.

## Have a say

Tell us what you need in an [issue](https://github.com/flowaction/flowact/issues), with the screen you are building. A clear use moves a feature up. To build one yourself, start with [CONTRIBUTING](../CONTRIBUTING.md) and say so in the issue first.
