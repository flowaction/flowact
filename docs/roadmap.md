# Roadmap

What comes next in `flowact`, by release. Releases come in this order. A feature may still move from one to another, and there are no dates. What has shipped is in the [changelog](../CHANGELOG.md).

Every feature below arrives the same way as the ones you have:

- the same name and behavior in React, Vue, Svelte, and Angular, and in plain JavaScript for the views
- pointer, touch, and keyboard, with one undo step for each edit
- off until you turn it on, so an update does not change a screen you already have
- free, with no license key and no new runtime dependency

## 0.6: more building blocks

| Feature | What you can do with it |
|---|---|
| Form state | Know what was changed and visited, reset a form, and add, remove, and reorder repeated fields, with no separate form library |
| More charts | Draw bullet, waterfall, and sunburst charts |
| Guided tour | Walk a user through a screen step by step |
| Table of contents | Follow the headings of a long page |
| Floating panel | Keep a movable, resizable panel over the page |
| Shared helpers | Use the helpers behind the components in your own: shortcuts, clipboard, element size, open and closed state. Each framework gets them in its own form |
| First view from the server | Send the rows of a Grid or a schedule in the first HTML, before any script runs |

## 0.7: what large screens ask for

| Feature | What you can do with it |
|---|---|
| React 18 | Use the React components in an app that is still on React 18 |
| Cards as tall as their content | Let each Kanban card take the height it needs |
| Longer resource views | Plan people and rooms by two weeks, by month, or on a scale of your own in the Scheduler |
| Richer resource headers | Show a picture, a role, and columns beside each resource |
| One occurrence to someone else | Give a single date of a repeating event to another person |
| Group totals in their columns | Read each total under its column, in the group header or in a footer row |
| Grid on a narrow screen | Hide the columns that do not fit and still reach their values |
| Grid as tall as its rows | Let the page scroll, with the header staying in view |
| Zoom to fit and your own time header | Show a whole plan at once, with fiscal years or project weeks above it |
| Parent tasks that stay in view | Keep the parents of a long Gantt at the top while you scroll |
| Fuller project XML | Write assignments, calendars, split parts, and baselines from your own records |

## 0.8: more ways to work

| Feature | What you can do with it |
|---|---|
| Edit a whole row | Change several cells of a row and save them as one step |
| Links between events | Draw and edit dependencies in the Scheduler |
| More charts | Draw box plots, range areas, and error bars, and move one cursor over several charts |
| Graph tools | Use a minimap, resize a node by dragging, and connect lines to chosen points |
| Grid tools | Number the rows, copy with headers, cut, see the sum of the selected cells, and let a cell span columns |
| Pivot tools | Set column widths, show running totals, and use your own aggregate |
| Kanban columns by hand | Let users reorder and rename columns |
| Primavera files | Read an XER file |

## 1.0: a stable API

1.0 comes when all of these hold:

- The Grid features of 0.3 work in every framework and in Chrome, Firefox, and Safari.
- No row of the [accessibility report](accessibility-conformance.md) that a test can settle is left as Not Evaluated.
- At least one minor release has gone out without a breaking change.

[Compatibility and versioning](compatibility.md) says what a version change means before and after 1.0.

## Have a say

Tell us what you need in an [issue](https://github.com/flowaction/flowact/issues), with the screen you are building. A clear use moves a feature up. To build one yourself, start with [CONTRIBUTING](../CONTRIBUTING.md) and say so in the issue first.
