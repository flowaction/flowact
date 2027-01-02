# flowact/ui

The framework-free part of the basic UI kit. It holds the prop types, the rules and the attribute and behaviour helpers the four framework packages share, and this page says what every component follows. The components you put on screen live in `flowact/react`, `flowact/vue`, `flowact/svelte` and `flowact/angular`.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/ui`.

```ts
import { buttonAttrs, mountSelect, pressButton } from 'flowact/ui';

const attrs = buttonAttrs({ variant: 'outline', loading: true });
const stop = mountSelect(root);
```

## Shared rules

The names of the components and of their props are the same in the four frameworks. Only the way a value leaves a component and the way content goes in follow the framework. The README of each framework package has an example and a table of props per component: [React](https://github.com/flowaction/flowact/blob/main/packages/ui-react/README.md), [Vue](https://github.com/flowaction/flowact/blob/main/packages/ui-vue/README.md), [Svelte](https://github.com/flowaction/flowact/blob/main/packages/ui-svelte/README.md), [Angular](https://github.com/flowaction/flowact/blob/main/packages/ui-angular/README.md).

### Values

With `value` the app owns the value: when it hears `onChange` and keeps the old value, the old one keeps showing. With `defaultValue` alone the component owns it. Do not give both.

| What | The app owns it | The component owns it | Change |
|---|---|---|---|
| Text, a chosen item, a date | `value` | `defaultValue` | `onChange` |
| Checkbox, Switch | `checked` | `defaultChecked` | `onChange` |
| Toggle | `pressed` | `defaultPressed` | `onChange` |
| An overlay, Collapsible | `open` | `defaultOpen` | `onOpenChange` |
| Pagination | `page` | `defaultPage` | `onPageChange` |

In Vue the first three rows are `v-model` and the others `v-model:open` and `v-model:page`. In Angular they are `[(value)]`, `[(checked)]`, `[(pressed)]`, `[(open)]` and `[(page)]`.

### Forms

A component that holds a value submits under its `name`. While it is empty it submits nothing. `onSubmit` of `Form` gets a list from a control that takes several values, also when it holds one, and an empty list when its `Field` has the `name`. A form reset brings back `defaultValue`. `required`, `disabled` and `readOnly` mean what they mean on a native input. A `Field` around a control ties the label, the description and the error to it, and a `Form` shows the errors of its `schema`, and those `onSubmit` returns, in the `Field` of the same name.

`useForm` says which fields were changed and visited, goes back to the start, and holds the rows of a repeated part, such as the lines of an order. The values stay in the fields, so typing draws only what shows the state.

With a form library you already use, leave out `Form`. The controls take a value and an `onChange`, and `error` of `Field` takes the text of an error, so no adapter is needed. With React Hook Form use `Controller`, not `register`: `onChange` of a control gives the value, not an event. Give Checkbox and Switch `checked` instead of `value`.

```tsx
import { Controller, useForm } from 'react-hook-form';
import { Button, DatePicker, Field, FieldGroup, Input } from 'flowact/react';

export function NewTask() {
  const { control, handleSubmit } = useForm({ defaultValues: { name: '', due: null as string | null } });
  return (
    <form noValidate onSubmit={handleSubmit((task) => console.log(task))}>
      <FieldGroup>
        <Controller control={control} name="name" rules={{ required: 'Give it a name.' }} render={({ field, fieldState }) => (
          <Field label="Name" error={fieldState.error?.message}><Input {...field} /></Field>
        )} />
        <Controller control={control} name="due" render={({ field, fieldState }) => (
          <Field label="Due" error={fieldState.error?.message}><DatePicker {...field} /></Field>
        )} />
        <Button type="submit" variant="primary">Add</Button>
      </FieldGroup>
    </form>
  );
}
```

### Controls of other libraries

`connectControl` makes a control the kit did not draw, such as a rich text editor, part of the `Field` around it. The `Field` names and describes it, `required` and `disabled` work, and the form sends, checks and resets its value.

```ts
import { connectControl } from 'flowact/react';

const field = connectControl({
  el: box, // in the Field; the element that takes the text has role="textbox"
  read: () => editor.getHTML(),
  write: (html) => editor.setContent(html),
  setDisabled: (disabled) => editor.setEditable(!disabled),
});
editor.on('update', field.changed);
// field.destroy() before the control leaves the page
```

An empty text from `read` is no value. `el`, `read`, `focus` and `destroy` mean what they mean on a `CellEditor` of the Grid. The Field takes the first control in it, so another input of the same control comes after the one that takes the text. The [demo](https://github.com/flowaction/flowact/tree/main/apps/demo/src/outside) has a whole rich text editor in each framework.

### Sizes and tones

Without a `size` it is `md`. Controls take `sm`, `md` and `lg`, and buttons take `xs` too. A `tone` is a meaning, not a colour: of `primary`, `success`, `warning`, `danger` and `info`, those the component takes. The `{ base, sm, md, lg }` of `Stack`, `Columns` and `Column` changes at 480, 640 and 960 px of the `Container` around them, not of the screen.

### Text

Every word a component puts on screen or into the accessibility tree by itself is English, and `messages` replaces it. Give only the ones to change.

### Icons

The `icon` of an item is SVG path data on a 24 x 24 box, or SVG markup. Markup goes in as it is, so it has to come from the app itself. The arrows and checks a component draws by itself follow the icon set of the preset.

### Server rendering

A component adds its rules itself when it mounts, so no CSS import is needed. An app rendered on a server can import `flowact/ui.css` once, and the page is styled before any script runs. It is about 32 kB gzipped.

- Next.js: `import 'flowact/ui.css';` in `app/layout.tsx`
- Nuxt: `css: ['flowact/ui.css']` in `nuxt.config.ts`
- SvelteKit: `import 'flowact/ui.css';` in the script of `src/routes/+layout.svelte`
- Angular: `@import 'flowact/ui.css';` as the first line of `src/styles.css`

A preset, and app CSS more specific than the rules of the kit, win just as they do without the file. A rule of the same weight loses to the kit once the script runs, so with the file after your own CSS the page looks the same before and after it.

### CSP

The rules of the kit go in through `adoptedStyleSheets`, so `style-src 'self'` does not block them. The behaviour library adds `<style>` elements unless the `<head>` of the page has `<meta property="csp-nonce">`. With that tag and no value, its rules go in through `adoptedStyleSheets` as well, so a page that is a plain file passes. To keep `<style>` elements with a nonce, write it in the `nonce` attribute: `<meta property="csp-nonce" nonce="...">`.

The kit also works on a page that enforces Trusted Types (`require-trusted-types-for 'script'`), with one exception: the `html` of `CodeBlock`. There, pass `tokens`, or let a `default` policy of the app allow that markup.

## API

| Name | What it does |
|---|---|
| `buttonAttrs(props)` | The HTML attributes one button carries. `loading` says so through `aria-busy` and `aria-disabled` rather than `disabled` |
| `pressButton(event, props, onPress)` | Handles a press. Does nothing while `disabled` or `loading`; otherwise puts focus on the button and calls `onPress` |
| `mountSelect(root)` | Everything a mounted select root needs. Returns the function that stops it |
| `tabPicks(root)` | Tab in an open list picks the option the list is on |
| `trackActiveOption(root)` | Marks the option ARIA points at, so the stylesheet can show it |
| `trackTriggerWidth(root)` | Keeps the open list at least as wide as the trigger that opened it |
| `ariaLabel(aria)` | The `aria-label` of an `aria` bag |
| `ownsKey(event)` | Whether an open list uses that key. A cell editor in a grid asks this |
| `SELECT_MESSAGES` | The English default text a select puts on screen by itself |
| `CLASS` | The `flowact/ui-css` class each part carries. The four frameworks read the same text |
| `adoptUiStyle(el)` | Puts the primitive rules in the root `el` lives in (a shadow root or the document) and the default tokens on the document |
| `mountChevron(el)`, `mountCheck(el)` | Draw the chevron and the check inside `el`, following the preset's icon set |
| `maskText(text, mask)`, `unmaskText(text, mask)` | Puts the fixed characters of a MaskedInput mask into a text, and takes them out |
| `formValues(form)` | What `onSubmit` of `Form` gets: the fields of a form as an object, by name |
| `connectControl(control)` | Makes a control of another library part of the Field around it. Gives `changed()`, to call after every change, and `destroy()` |
| `checkSchema(schema, value)` | Runs a Standard Schema. Gives `{ value }`, or `{ errors }` by field name, in a promise when the schema is asynchronous |
| `fileDetail(file)` | The kind and the size of a file in words, such as "PDF, 1.2 MB" |
| `createVirtualController()` | The `controller` of a VirtualScroller, with `scrollToIndex(index, { align })` |

The types are those of the props: `ButtonProps`, `DialogProps`, `SelectProps` and the others, with the types they are made of, such as `Item` and `SelectMessages`.

`flowact/ui/internal` is not for apps. It holds what the four framework packages share, and [any release may change it](https://github.com/flowaction/flowact/blob/main/docs/compatibility.md#internal-entries).

## Keyboard

| Where | Keys |
|---|---|
| Button | Enter, Space |
| Select trigger | Space and the down arrow open it. Typing letters jumps to the matching option |
| Select list | The arrows move, Enter picks, Escape closes, Tab picks the option the list is on and leaves |
| Dialog | Tab stays inside the dialog. Escape closes it and focus returns to the button that opened it |

## Look

The base classes and rules are the `flowact/ui-css` ones the schedule views and the grid use, with the rules of each component on top. The colors and sizes are the `--fs-*` tokens of `flowact/theme`. A component adopts the rules itself when it mounts, so an app needs no CSS import. A page without a theme gets the `TOKENS_CSS` defaults, and a preset wins over them.

## Source notice

The icon paths in `src/icons.ts` come from Lucide `lucide-static` 1.94.0 (ISC), a copy that `tools/icons.mjs` makes from the `line` set of `flowact/theme`. Icons derived from Feather (`chevron-down` and `check`) are MIT. The tarball `LICENSE` text follows.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
