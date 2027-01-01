# Roadmap

What comes next in `flowact`, in this order. There are no dates. What has shipped is in the [changelog](../CHANGELOG.md).

Every feature below arrives the same way as the ones you have:

- the same name and behavior in React, Vue, Svelte, and Angular, and in plain JavaScript for the views
- pointer, touch, and keyboard, with one undo step for each edit
- off until you turn it on, so an update does not change a screen you already have
- free, with no license key and no new runtime dependency

## After 1.0

- **Dates and people side by side.** A scheduler view whose columns are the days of a week and the people of each day, in either order.
- **More editing in a graph.** Copy, paste, and delete nodes, undo by key, and move one end of a link to another node.
- **Copy and paste in the Gantt.** Tasks come with the tasks under them and the links between them.
- **Notes on a grid cell.** A reader leaves a note on a cell, and your app keeps it.
- **Calculated columns in the grid.** A user makes one column out of others. Formulas in single cells stay out of scope.
- **Your own controls in a form field.** A documented way to connect an editor or another control, with its label, help, and error, and an example with a rich text editor. The kit brings no editor of its own.

## Have a say

Tell us what you need in an [issue](https://github.com/flowaction/flowact/issues), with the screen you are building. A clear use moves a feature up. To build one yourself, start with [CONTRIBUTING](../CONTRIBUTING.md) and say so in the issue first.
