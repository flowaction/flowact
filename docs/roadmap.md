# Roadmap

What comes next in `flowact`, by release. Releases come in this order. A feature may still move from one to another, and there are no dates. What has shipped is in the [changelog](../CHANGELOG.md).

Every feature below arrives the same way as the ones you have:

- the same name and behavior in React, Vue, Svelte, and Angular, and in plain JavaScript for the views
- pointer, touch, and keyboard, with one undo step for each edit
- off until you turn it on, so an update does not change a screen you already have
- free, with no license key and no new runtime dependency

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
