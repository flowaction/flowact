# Roadmap

What comes next in `flowact`, by release. Releases come in this order. A feature may still move from one to another, and there are no dates. What has shipped is in the [changelog](../CHANGELOG.md).

Every feature below arrives the same way as the ones you have:

- the same name and behavior in React, Vue, Svelte, and Angular, and in plain JavaScript for the views
- pointer, touch, and keyboard, with one undo step for each edit
- off until you turn it on, so an update does not change a screen you already have
- free, with no license key and no new runtime dependency

## 1.0: a stable API

1.0 comes when all of these hold:

- The Grid features of 0.3 work in every framework and in Chrome, Firefox, and Safari.
- No row of the [accessibility report](accessibility-conformance.md) that a test can settle is left as Not Evaluated.
- At least one minor release has gone out without a breaking change.

[Compatibility and versioning](compatibility.md) says what a version change means before and after 1.0.

## After 1.0

In this order:

- **Your own content in a graph node.** Today a node shows text. A node will hold what your app draws in it.
- **Notes on a grid cell.** A reader leaves a note on a cell, and your app keeps it.
- **Calculated columns in the grid.** A user makes one column out of others. Formulas in single cells stay out of scope.
- **An example with a rich text editor.** It connects an editor you choose to a form and a grid. The kit brings no editor of its own.

## Have a say

Tell us what you need in an [issue](https://github.com/flowaction/flowact/issues), with the screen you are building. A clear use moves a feature up. To build one yourself, start with [CONTRIBUTING](../CONTRIBUTING.md) and say so in the issue first.
