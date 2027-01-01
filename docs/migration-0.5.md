# Moving to 0.5

0.5 is the last version before 1.0 that breaks an API. The old names are gone, without an alias. TypeScript finds almost every place: an old prop or field is an error. The exception is a prop in an `h()` call or an untyped template of Vue, where an old name passes in silence, so search for those.

## UI kit

The props have the same new names in React, Vue, Svelte, and Angular. The examples are in React. An event follows its framework: `onReachEnd` is `@reach-end` in Vue and `(reachEnd)` in Angular.

### Props

| Where | Old | New | Example |
|---|---|---|---|
| Badge, Tag, InputGroupAddon | `look` | `variant` | `<Badge variant="soft">New</Badge>` |
| FileUpload | `onRefuse` | `onReject` | `<FileUpload onReject={(files) => show(files)} />` |
| FileUpload | `statusOf` | `fileStatus` | `<FileUpload fileStatus={(file) => status[file.name]} />` |
| PromptInput | `fileState` | `fileStatus` | `<PromptInput fileStatus={(file) => status[file.name]} />` |
| PromptInput | `accept` takes a text | `accept` takes a list too | `<PromptInput accept={['image/*', '.pdf']} />` |
| FileUpload | `hint` | `description` | `<FileUpload description="Up to 5 MB each" />` |
| Resizable | `onSizesCommit` | `onSizesChangeEnd` | `<Resizable onSizesChangeEnd={save} />` |
| VirtualScroller | `onEndReached` | `onReachEnd` | `<VirtualScroller onReachEnd={loadMore} />` |
| ToggleGroup | `spacing` | `gap` | `<ToggleGroup gap={2} />` |
| Indicator | `placement` | `position` | `<Indicator position="bottom-end" />` |
| Toaster | `shortcut={null}` | `shortcut={false}` | `<Toaster shortcut={false} />` |

### Data and types

| Where | Old | New | Example |
|---|---|---|---|
| The file status, done | `{ done: true }` | `{ state: 'done' }` | `fileStatus={() => ({ state: 'done' })}` |
| The file status, failed | `{ error: 'No connection' }` | `{ state: 'error', detail: 'No connection' }` | `fileStatus={() => ({ state: 'error', detail: 'No connection' })}` |
| A checkbox row of a menu | `onCheckedChange` | `onChange` | `{ type: 'checkbox', label: 'Ruler', onChange: setRuler }` |
| A radio group of a menu | `options` | `items` | `{ type: 'radio', value, onChange, items: [{ value: 'fit', label: 'Fit' }] }` |
| Type | `RefusedFile` | `RejectedFile` | `import type { RejectedFile } from 'flowact/react'` |
| Type | `FileRefusal` | `FileRejectionReason` | `import type { FileRejectionReason } from 'flowact/react'` |

`FileStatus` is one type for FileUpload and PromptInput. A `progress` without a `state` still means that the file is on its way.

### Imports

`flowact/ui` and `flowact/dom` export only what their READMEs list. The rest was never documented. It is in [internal entries](compatibility.md#internal-entries) that no version promises anything about.

| Where | Old | New | Example |
|---|---|---|---|
| `flowact/ui`: the `*Part` definitions, `*_CSS`, `*_STYLE`, `*_CLASS`, `*_PROPS` and `*_MESSAGES` constants, except `SELECT_MESSAGES`, and the state helpers | `flowact/ui` | None. Use the components and `messages` | `import { Badge } from 'flowact/react'` |
| `flowact/dom`: `adoptStyle` | `flowact/dom` | `flowact/ui-css` | `import { adoptStyle } from 'flowact/ui-css'` |
| `flowact/dom`: what the views are built with, such as `announce`, `activeIn`, `rootOf`, `placeInOrder`, `edgeScroll`, `holdPan`, `createTooltip`, `dropZone`, `watchMenu`, `reportFault`, `paintedColor`, `sceneColor`, `LONG_PRESS_MS` | `flowact/dom` | `flowact/dom/internal`, for a view of your own. Pin the version | `import { announce } from 'flowact/dom/internal'` |
