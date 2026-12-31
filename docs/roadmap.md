# Roadmap

What comes next in `flowact`, by release. Releases come in this order. A feature may still move from one to another, and there are no dates. What has shipped is in the [changelog](../CHANGELOG.md).

Every feature below arrives the same way as the ones you have:

- the same name and behavior in React, Vue, Svelte, and Angular, and in plain JavaScript for the views
- pointer, touch, and keyboard, with one undo step for each edit
- off until you turn it on, so an update does not change a screen you already have
- free, with no license key and no new runtime dependency

## 0.5: lighter, and ready for 1.0

| Feature | What you can do with it |
|---|---|
| Smaller basic UI | Ship less code with `Select`, `Dialog`, and the other parts that open over the page |
| API review | Settle the names that 1.0 will keep. Each change comes with a note on how to move |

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

## 1.0: a stable API

1.0 comes when all of these hold:

- The Grid features of 0.3 work in every framework and in Chrome, Firefox, and Safari.
- No row of the [accessibility report](accessibility-conformance.md) that a test can settle is left as Not Evaluated.
- At least one minor release has gone out without a breaking change.

[Compatibility and versioning](compatibility.md) says what a version change means before and after 1.0.

## Have a say

Tell us what you need in an [issue](https://github.com/flowaction/flowact/issues), with the screen you are building. A clear use moves a feature up. To build one yourself, start with [CONTRIBUTING](../CONTRIBUTING.md) and say so in the issue first.
