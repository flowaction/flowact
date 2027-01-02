# flowact/svelte: basic components

The Svelte components of the basic UI kit. The list further down has an example and the props of each. The rules they all follow, on values, forms, sizes, `messages`, icons and CSP, are in [`flowact/ui`](https://github.com/flowaction/flowact/blob/main/packages/ui/README.md). They take the same preset and the same classes as `flowact/grid` and `flowact/gantt`.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/svelte`.

`npx flowact mcp` gives a coding agent these pages, the props, and the examples of the installed version ([setup](https://github.com/flowaction/flowact/blob/main/README.md#with-a-coding-agent)).

```svelte
<script lang="ts">
  import { Button, Dialog, Select } from 'flowact/svelte';
</script>

<Dialog open={open} onOpenChange={(next) => (open = next)} title="New task">
  <Select items={items} value={status} onChange={(next) => (status = next)} aria-label="Status" />
  <Button variant="primary" loading={saving} onPress={save}>Save</Button>
</Dialog>
```

## What differs in Svelte

| What you want | What you use |
|---|---|
| Hear a press | `onPress` |
| Hear a value | `onChange` |
| Hear open and close | `onOpenChange` |
| Put content in | The children snippet |
| The button that opens an overlay | `{...props}` on the button in `{#snippet trigger(props)}` |
| Close from inside | The `children(close)` and `footer(close)` snippets |
| Put a control of another library in a `Field` | `connectControl`, [described here](https://github.com/flowaction/flowact/blob/main/packages/ui/README.md#controls-of-other-libraries) |

## Limits

- Under a strict CSP the page needs `<meta property="csp-nonce">` in its `<head>`. It needs no value.
- Server rendering in SvelteKit: the build and the takeover in Chrome were checked by hand. Import `flowact/ui.css` for the look before any script runs.

<!-- ui-docs:start, generated from the types and their comments. Do not edit by hand. -->

Below is every Svelte component with an example and its props, generated from the types and their doc comments.

- Actions: [Button](#button), [IconButton](#iconbutton), [ButtonLink](#buttonlink), [ButtonGroup](#buttongroup), [Toggle](#toggle), [ToggleGroup](#togglegroup), [DropdownMenu](#dropdownmenu), [ContextMenu](#contextmenu), [SplitButton](#splitbutton), [CopyButton](#copybutton)
- Form controls: [Form](#form), [useForm](#useform), [Field](#field), [FieldSet](#fieldset), [Label](#label), [Input](#input), [Textarea](#textarea), [InputGroup](#inputgroup), [PasswordInput](#passwordinput), [NativeSelect](#nativeselect), [Select](#select), [Combobox](#combobox), [Checkbox](#checkbox), [CheckboxGroup](#checkboxgroup), [RadioGroup](#radiogroup), [Switch](#switch), [DatePicker](#datepicker), [Calendar](#calendar), [TimePicker](#timepicker), [DateTimePicker](#datetimepicker), [MonthPicker](#monthpicker), [NumberInput](#numberinput), [Slider](#slider), [Rating](#rating), [OtpInput](#otpinput), [TagsInput](#tagsinput), [MaskedInput](#maskedinput), [Mention](#mention), [TreeSelect](#treeselect), [ColorPicker](#colorpicker), [FileUpload](#fileupload), [SearchInput](#searchinput)
- Overlays: [Dialog](#dialog), [AlertDialog](#alertdialog), [Sheet](#sheet), [Popover](#popover), [Tooltip](#tooltip), [Drawer](#drawer), [HoverCard](#hovercard), [Tour](#tour), [FloatingPanel](#floatingpanel)
- Navigation: [Tabs](#tabs), [TabNav](#tabnav), [TableOfContents](#tableofcontents), [Breadcrumb](#breadcrumb), [Pagination](#pagination), [Link](#link), [Stepper](#stepper), [TreeView](#treeview), [SkipLink](#skiplink), [Sidebar](#sidebar), [NavigationMenu](#navigationmenu), [Menubar](#menubar), [Command](#command), [CommandDialog](#commanddialog), [Toolbar](#toolbar)
- Feedback: [Alert](#alert), [Banner](#banner), [Toaster](#toaster), [Progress](#progress), [Spinner](#spinner), [Skeleton](#skeleton), [Empty](#empty), [ProgressCircle](#progresscircle), [Indicator](#indicator)
- Content: [Card](#card), [Accordion](#accordion), [Collapsible](#collapsible), [Table](#table), [Avatar](#avatar), [AvatarGroup](#avatargroup), [Badge](#badge), [Icon](#icon), [Heading](#heading), [Text](#text), [Prose](#prose), [Code](#code), [Kbd](#kbd), [Item](#item), [SortableList](#sortablelist), [DataList](#datalist), [Stat](#stat), [EventTimeline](#eventtimeline), [Tag](#tag), [Image](#image), [Carousel](#carousel), [CodeBlock](#codeblock), [VirtualScroller](#virtualscroller)
- Chat and agents: [Message](#message), [Bubble](#bubble), [Marker](#marker), [MessageScroller](#messagescroller), [PromptInput](#promptinput), [Attachment](#attachment), [Trace](#trace), [Questionnaire](#questionnaire), [Shimmer](#shimmer), [TypingIndicator](#typingindicator)
- Layout: [Stack](#stack), [Columns](#columns), [Container](#container), [AspectRatio](#aspectratio), [Separator](#separator), [Resizable](#resizable), [TileLayout](#tilelayout), [ScrollArea](#scrollarea)
- Utilities: [ColorModeSwitch](#colormodeswitch), [Direction](#direction), [useShortcut](#useshortcut), [useClipboard](#useclipboard), [useElementSize](#useelementsize), [useOpen](#useopen), [VisuallyHidden](#visuallyhidden)

## Button

Runs an action when it is pressed, such as save or delete.

`onPress` runs only when the button can be pressed: never while disabled, `aria-disabled` or loading. Nor does `onClick`.

```svelte
<script lang="ts">
  import { Button } from 'flowact/svelte';

  const save = () => console.log('saved');
</script>

<Button variant="primary" onPress={save}>Save</Button>
<Button variant="ghost">Cancel</Button>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` | required | The content. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | `button` unless said, so a button in a form does not submit it by accident. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `onPress` | `() => void` |  | Runs on a click, a tap, Enter and Space. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## IconButton

An action shown as an icon alone, with a name that a screen reader reads.

```svelte
<script lang="ts">
  import { IconButton } from 'flowact/svelte';

  const add = () => console.log('added');
</script>

<IconButton label="Add a task" onPress={add}>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M12 5v14M5 12h14" />
  </svg>
</IconButton>
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name. An icon alone has none. |
| `children` | `Snippet` | required | The content. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | `button` unless said, so a button in a form does not submit it by accident. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `onPress` | `() => void` |  | Runs on a click, a tap, Enter and Space. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## ButtonLink

A link that looks like a button. Draws `a`, or the element `as` names.

```svelte
<script lang="ts">
  import { ButtonLink } from 'flowact/svelte';
</script>

<ButtonLink href="/tasks/new" variant="primary">New task</ButtonLink>
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | What the colour means. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## ButtonGroup

Joins buttons, inputs and selects into one row. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Button, ButtonGroup, ButtonGroupText } from 'flowact/svelte';
</script>

<ButtonGroup aria-label="Range">
  <ButtonGroupText>Show</ButtonGroupText>
  <Button>Day</Button>
  <Button>Week</Button>
  <Button>Month</Button>
</ButtonGroup>
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in. |
| `children` | `Snippet` |  | The content. |

### ButtonGroupText

A plain text between the members of a ButtonGroup. Draws `span`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Toggle

A button that stays pressed.

```svelte
<script lang="ts">
  import { Toggle } from 'flowact/svelte';

  let bold = $state(false);
</script>

<Toggle pressed={bold} onChange={(next) => (bold = next)}>Bold</Toggle>
```

| prop | type | default | what it does |
|---|---|---|---|
| `pressed` | `boolean` |  | Whether it is pressed, when the app holds it. |
| `defaultPressed` | `boolean` |  | Whether it starts pressed, when the component holds it. |
| `onChange` | `(pressed: boolean) => void` |  | Runs with the new value. |
| `variant` | `'ghost' \| 'outline'` | `'ghost'` | The look. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `label` | `string` |  | The accessible name of a toggle that holds only an icon. It stays the same while pressed. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## ToggleGroup

Buttons in a row of which one or several stay pressed.

```svelte
<script lang="ts">
  import { ToggleGroup } from 'flowact/svelte';

  const views = [
    { value: 'list', label: 'List' },
    { value: 'board', label: 'Board' },
  ];
  let view = $state<readonly string[]>(['list']);
</script>

<ToggleGroup
  label="View"
  items={views}
  value={view}
  onChange={(next) => (view = next)}
  variant="segmented"
  emptiable={false}
/>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ToggleItem<IconSource>[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the group. |
| `value` | `readonly string[]` |  | The pressed values, one at most unless `multiple`. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string[]) => void` |  | Runs with the new value. |
| `multiple` | `boolean` | `false` | Takes several values, as an array. |
| `emptiable` | `boolean` | `true` | False keeps one pressed once any is. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `gap` | `0 \| 1 \| 2 \| 3 \| 4` |  | Steps of 4 px between the toggles. 0 attaches them. |
| `variant` | `ToggleVariant \| 'segmented'` |  | `segmented` draws them as one control. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `iconOnly` | `boolean` | `false` | Shows the icons alone, and names each toggle with its label. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last toggle to the first. True unless said. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface ToggleItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
}

type IconSource = string | Component;

type ToggleVariant = 'ghost' | 'outline';
```

## DropdownMenu

Actions and settings from a button.

```svelte
<script lang="ts">
  import { Button, DropdownMenu, type MenuEntry } from 'flowact/svelte';

  const items: readonly MenuEntry[] = [
    { label: 'Rename', shortcut: 'F2' },
    { type: 'separator' },
    { label: 'Delete', tone: 'danger' },
  ];
  const choose = (value: string) => console.log(value);
</script>

<DropdownMenu items={items} onSelect={choose}>
  {#snippet trigger(props)}
    <Button {...props}>Actions</Button>
  {/snippet}
</DropdownMenu>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly MenuEntry[]` | required | The rows, as data. |
| `trigger` | `TriggerSnippet` | required | The app's own button, or for a ContextMenu the area. The menu puts its behaviour on it. |
| `onSelect` | `(value: string, item: MenuActionEntry) => void` |  | Every plain row, in submenus too, after its own `onSelect`. |
| `disabled` | `boolean` | `false` | Leaves the trigger as it is. In a ContextMenu, the browser's own menu shows. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'bottom'` | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` | `'start'` | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| `item` | `Snippet<[item: MenuItemContent]>` |  | Draws the label of a row in the app's own way. `label` stays what typing finds. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type MenuEntry = MenuActionEntry | MenuCheckboxEntry | MenuRadioEntry | MenuGroupEntry | MenuSubmenuEntry | MenuSeparatorEntry;

interface MenuActionEntry extends MenuItemContent {
  type?: 'item';
  /** What the menu's `onSelect` is told. The label unless said. */
  value?: string;
  tone?: 'danger';
  /** Makes the row a real link. */
  href?: string;
  target?: string;
  /** `false` keeps the menu open. */
  closeOnSelect?: boolean;
  /** `event.preventDefault()` keeps the menu open, and a link from being followed. While a returned promise runs the row is busy. */
  onSelect?: (event: Event) => unknown;
}

interface MenuItemContent {
  label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup, as in an icon set of flowact/theme. */
  icon?: string;
  /** Shown at the end of the row and told to screen readers, like `mod+s`. The app handles the keys. */
  shortcut?: string;
  disabled?: boolean;
}

interface MenuCheckboxEntry extends MenuItemContent {
  type: 'checkbox';
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  closeOnSelect?: boolean;
}

interface MenuRadioEntry {
  type: 'radio';
  /** The name of the group. */
  label?: string;
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  items: readonly MenuRadioOption[];
  closeOnSelect?: boolean;
}

interface MenuRadioOption extends MenuItemContent {
  value: string;
}

interface MenuGroupEntry {
  type: 'group';
  label?: string;
  items: readonly MenuEntry[];
}

interface MenuSubmenuEntry extends Omit<MenuItemContent, 'shortcut'> {
  type: 'submenu';
  items: readonly MenuEntry[];
}

interface MenuSeparatorEntry {
  type: 'separator';
}

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## ContextMenu

The same menu at the pointer, on a right click, a long press, or Shift+F10 on an area that takes focus.

```svelte
<script lang="ts">
  import { Card, CardContent, ContextMenu, type MenuEntry } from 'flowact/svelte';

  const items: readonly MenuEntry[] = [{ label: 'Copy' }, { label: 'Paste' }];
  const choose = (value: string) => console.log(value);
</script>

<ContextMenu items={items} onSelect={choose}>
  {#snippet trigger(props)}
    <Card tabindex={0} {...props}><CardContent>Right click here</CardContent></Card>
  {/snippet}
</ContextMenu>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly MenuEntry[]` | required | The rows, as data. |
| `trigger` | `TriggerSnippet` | required | The app's own button, or for a ContextMenu the area. The menu puts its behaviour on it. |
| `disabled` | `boolean` | `false` | Leaves the trigger as it is. In a ContextMenu, the browser's own menu shows. |
| `onSelect` | `(value: string, item: MenuActionEntry) => void` |  | Every plain row, in submenus too, after its own `onSelect`. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `item` | `Snippet<[item: MenuItemContent]>` |  | Draws the label of a row in the app's own way. `label` stays what typing finds. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type MenuEntry = MenuActionEntry | MenuCheckboxEntry | MenuRadioEntry | MenuGroupEntry | MenuSubmenuEntry | MenuSeparatorEntry;

interface MenuActionEntry extends MenuItemContent {
  type?: 'item';
  /** What the menu's `onSelect` is told. The label unless said. */
  value?: string;
  tone?: 'danger';
  /** Makes the row a real link. */
  href?: string;
  target?: string;
  /** `false` keeps the menu open. */
  closeOnSelect?: boolean;
  /** `event.preventDefault()` keeps the menu open, and a link from being followed. While a returned promise runs the row is busy. */
  onSelect?: (event: Event) => unknown;
}

interface MenuItemContent {
  label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup, as in an icon set of flowact/theme. */
  icon?: string;
  /** Shown at the end of the row and told to screen readers, like `mod+s`. The app handles the keys. */
  shortcut?: string;
  disabled?: boolean;
}

interface MenuCheckboxEntry extends MenuItemContent {
  type: 'checkbox';
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  closeOnSelect?: boolean;
}

interface MenuRadioEntry {
  type: 'radio';
  /** The name of the group. */
  label?: string;
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  items: readonly MenuRadioOption[];
  closeOnSelect?: boolean;
}

interface MenuRadioOption extends MenuItemContent {
  value: string;
}

interface MenuGroupEntry {
  type: 'group';
  label?: string;
  items: readonly MenuEntry[];
}

interface MenuSubmenuEntry extends Omit<MenuItemContent, 'shortcut'> {
  type: 'submenu';
  items: readonly MenuEntry[];
}

interface MenuSeparatorEntry {
  type: 'separator';
}

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## SplitButton

One action, and a menu of its other ways beside it. Attributes go to the action, `className` to the group.

```svelte
<script lang="ts">
  import { SplitButton, type MenuEntry } from 'flowact/svelte';

  const more: readonly MenuEntry[] = [{ value: 'draft', label: 'Save as a draft' }];
  const save = () => console.log('saved');
  const choose = (value: string) => console.log(value);
</script>

<SplitButton variant="primary" items={more} onPress={save} onSelect={choose}>Save</SplitButton>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly MenuEntry[]` | required | The menu, as a DropdownMenu takes it. |
| `children` | `Snippet` | required | The content. |
| `onSelect` | `(value: string, item: MenuActionEntry) => void` |  | Every plain row, after its own `onSelect`. |
| `menuDisabled` | `boolean` | `false` | Turns off the menu alone. `disabled` turns off both, and so does `loading`. |
| `messages` | `Partial<SplitButtonMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | `button` unless said, so a button in a form does not submit it by accident. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` |  | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` | `'end'` | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| `onPress` | `() => void` |  | Runs on a click, a tap, Enter and Space. |
| `item` | `Snippet<[item: MenuItemContent]>` |  |  |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type MenuEntry = MenuActionEntry | MenuCheckboxEntry | MenuRadioEntry | MenuGroupEntry | MenuSubmenuEntry | MenuSeparatorEntry;

interface MenuActionEntry extends MenuItemContent {
  type?: 'item';
  /** What the menu's `onSelect` is told. The label unless said. */
  value?: string;
  tone?: 'danger';
  /** Makes the row a real link. */
  href?: string;
  target?: string;
  /** `false` keeps the menu open. */
  closeOnSelect?: boolean;
  /** `event.preventDefault()` keeps the menu open, and a link from being followed. While a returned promise runs the row is busy. */
  onSelect?: (event: Event) => unknown;
}

interface MenuItemContent {
  label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup, as in an icon set of flowact/theme. */
  icon?: string;
  /** Shown at the end of the row and told to screen readers, like `mod+s`. The app handles the keys. */
  shortcut?: string;
  disabled?: boolean;
}

interface MenuCheckboxEntry extends MenuItemContent {
  type: 'checkbox';
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  closeOnSelect?: boolean;
}

interface MenuRadioEntry {
  type: 'radio';
  /** The name of the group. */
  label?: string;
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  items: readonly MenuRadioOption[];
  closeOnSelect?: boolean;
}

interface MenuRadioOption extends MenuItemContent {
  value: string;
}

interface MenuGroupEntry {
  type: 'group';
  label?: string;
  items: readonly MenuEntry[];
}

interface MenuSubmenuEntry extends Omit<MenuItemContent, 'shortcut'> {
  type: 'submenu';
  items: readonly MenuEntry[];
}

interface MenuSeparatorEntry {
  type: 'separator';
}

interface SplitButtonMessages {
  /** Names the button that opens the menu. */
  more: string;
}
```

## CopyButton

Copies a text, and says that it did.

`onCopy` gets false where the browser refused.

```svelte
<script lang="ts">
  import { CopyButton } from 'flowact/svelte';
</script>

<CopyButton value="npm install flowact" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string \| (() => string)` | required | The text to copy, or what gives it at the press. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | `ghost` unless said. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `showLabel` | `boolean` | `false` | Shows the word beside the icon. |
| `messages` | `Partial<CopyButtonMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onCopy` | `(done: boolean) => void` |  | Runs after a try, with `false` when the browser refused. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface CopyButtonMessages {
  copy: string;
  copied: string;
  failed: string;
}
```

## Form

Checks its fields, says what is wrong, and sends them once.

Typed by its schema: `onSubmit` gets what the schema gives out. The shape is the one Svelte writes for a component with generics.

```svelte
<script lang="ts">
  import { Button, Field, FieldGroup, Form, Input, type FormValues } from 'flowact/svelte';

  const save = async (values: FormValues) => {
    console.log(values);
  };
</script>

<Form onSubmit={save}>
  <FieldGroup>
    <Field label="Email" name="email" required><Input type="email" /></Field>
    <Button type="submit" variant="primary">Send</Button>
  </FieldGroup>
</Form>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` | required | The content. |
| `schema` | `StandardSchema<unknown, Output>` |  | Checks the values and turns them into what `onSubmit` gets. |
| `errors` | `FormErrors` |  | Errors from the server by field name. Each goes away once its field is edited. |
| `validateOn` | `'submit' \| 'blur' \| 'change'` |  | When a field is first checked. After that, and after a refused submit, it is checked on every change. |
| `form` | `FormLink` |  | What [`useForm`](#useform) gave: it then knows which fields were changed and visited, and the rows of a repeated part. |
| `onSubmit` | `(values: Output, submit: FormSubmit) => void \| Readonly<Record<string, string \| readonly string[] \| undefined>> \| Promise<void \| Readonly<Record<string, string \| readonly string[] \| undefined>>>` |  | Runs once every check passed. While the promise it returns is open the form is busy and refuses another submit. Errors it returns go to their fields, and one under a name no field has shows at the top of the form. Without it the browser sends the form as usual. When it throws or its promise fails, the form is no longer busy and says nothing: catch the failure and return an error. |
| `onBusyChange` | `(busy: boolean) => void` |  | Runs when `onSubmit` starts and ends. |

### FieldGroup

Stacks fields, and is what their `responsive` orientation measures. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface StandardSchema<Input = unknown, Output = Input> {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => StandardResult<Output> | Promise<StandardResult<Output>>;
    readonly types?: { readonly input: Input; readonly output: Output } | undefined;
  };
}

type StandardResult<Output> = { readonly value: Output; readonly issues?: undefined } | { readonly issues: readonly StandardIssue[] };

interface StandardIssue {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[] | undefined;
}

type FormErrors = Readonly<Record<string, string | readonly string[] | undefined>>;

interface FormSubmit {
  /** Everything the form holds, the pressed button's name and value with it. */
  readonly data: FormData;
  readonly form: HTMLFormElement;
}

type FormValues = Record<string, unknown>;
```

## useForm

Says which fields of a [Form](#form) were changed and visited, resets it, and holds the rows of a repeated part. No other form library is needed.

```svelte
<script lang="ts">
  import { Button, Field, FieldGroup, Form, Input, NumberInput, useForm } from 'flowact/svelte';

  const lines = [{ title: 'Oak frames', count: 4 }, { title: 'Glass', count: 8 }];
  const form = useForm({ rows: { lines } });
</script>

<Form {form} onSubmit={() => form.keep()}>
  <FieldGroup>
    {#each form.rows.lines as row, at (row.key)}
      <FieldGroup>
        <Field label="Title" name={`lines.${at}.title`} required><Input defaultValue={row.value.title} /></Field>
        <Field label="Count" name={`lines.${at}.count`}><NumberInput defaultValue={row.value.count} /></Field>
        <Button disabled={at === 0} onPress={() => form.move('lines', at, at - 1)}>Move up</Button>
        <Button onPress={() => form.remove('lines', at)}>Remove</Button>
      </FieldGroup>
    {/each}
    <Button onPress={() => form.add('lines', { title: '', count: 1 })}>Add a line</Button>
    <Button type="submit" variant="primary" disabled={!form.dirty}>Save</Button>
    <Button type="reset" disabled={!form.dirty}>Undo the changes</Button>
  </FieldGroup>
</Form>
```

| option | type | default | what it does |
|---|---|---|---|
| `rows` | `Record<string, readonly object[]>` |  | The repeated parts by name, with the rows each starts with. Read once. |

It gives back:

| name | type | what it does |
|---|---|---|
| `dirty` | `boolean` | Something differs from how the form started. |
| `changed` | `readonly string[]` | The names whose value differs from the first one. A repeated part is in it once its rows were added, removed or moved. |
| `visited` | `readonly string[]` | The names of the fields the focus has left. |
| `rows` | `Record<string, readonly FormRow[]>` | The rows of each repeated part in their order. `key` stays with a row wherever it moves, and `value` is what its fields start with. |
| `add(name, value, at?)` | `() => void` | Puts a row at the end, or at a place, and focus into its first field. |
| `remove(name, at)` | `() => void` | Takes a row out. Focus goes to the row in its place. |
| `move(name, from, to)` | `() => void` | Moves a row to another place. What was typed goes with it. |
| `reset()` | `() => void` | Every field and every row as they started, as a reset button does. |
| `keep()` | `() => void` | Takes what the form holds now as its start, for after a save. |

Name the fields of a row by place, `lines.0.title`: `onSubmit` and the `schema` then get a list of objects, and an error under that name shows in that field. A reset puts back the `defaultValue` of each field, so after `keep()` give the fields what was saved. The rows take it by themselves. Read `form.dirty` where it is used: a copy in a variable does not change.

Types in these tables:

```ts
interface FormRow<Value = object> {
  /** Stays with the row wherever it moves. The key of the element that draws it. */
  readonly key: string;
  /** What its fields start with. What a person typed is in the fields, not here. */
  readonly value: Value;
}
```

## Field

A label, a hint, and an error around one control.

`label` and `description` take a snippet for more than text.

```svelte
<script lang="ts">
  import { Field, Input } from 'flowact/svelte';
</script>

<Field label="Project name" description="Everyone in the team sees it." required>
  <Input name="project" />
</Field>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` | required | The content. |
| `disabled` | `boolean` |  | Disables the control inside. |
| `name` | `string` |  | The name the control submits under when it has none of its own, and the one a Form's errors are matched with. |
| `messages` | `Partial<FieldMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `required` | `boolean` | `false` | Marks the label and makes the control inside required. |
| `invalid` | `boolean` | `false` | Marks the control as wrong without a text. |
| `error` | `string \| readonly string[] \| undefined` |  | Shows at once and marks the control as wrong. Several are listed. Without it the Field shows what the Form or the browser found. |
| `orientation` | `'vertical' \| 'horizontal' \| 'responsive'` |  | `horizontal` puts the label beside the control. `responsive` does so once its FieldGroup is 480 px wide. |
| `count` | `boolean` | `false` | Shows how long the text is, and its `maxlength`. |
| `label` | `string \| Snippet` |  | The visible name. |
| `description` | `string \| Snippet` |  | A line of help under the name, read out with it. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface FieldMessages {
  valueMissing: FieldMessage;
  typeMismatch: FieldMessage;
  patternMismatch: FieldMessage;
  tooLong: FieldMessage;
  tooShort: FieldMessage;
  rangeUnderflow: FieldMessage;
  rangeOverflow: FieldMessage;
  stepMismatch: FieldMessage;
  badInput: FieldMessage;
  count: (length: number, max: number | undefined) => string;
}

type FieldMessage = string | ((control: Control) => string);
```

## FieldSet

Groups fields under one legend.

```svelte
<script lang="ts">
  import { Field, FieldSet, Input } from 'flowact/svelte';
</script>

<FieldSet legend="Address">
  <Field label="Street"><Input name="street" /></Field>
  <Field label="City"><Input name="city" /></Field>
</FieldSet>
```

| prop | type | default | what it does |
|---|---|---|---|
| `legend` | `string` | required | The name of the group. |
| `children` | `Snippet` | required | The content. |
| `disabled` | `boolean` |  | Disables every control inside. |
| `description` | `string` |  | A line of help under the name, read out with it. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Label

The label of a control outside a Field, by `htmlFor` or around it. Inside a Field, give the Field its `label`.

```svelte
<script lang="ts">
  import { Input, Label } from 'flowact/svelte';
</script>

<Label for="nickname">Nickname</Label>
<Input id="nickname" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` | required | The content. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Input

One line of text to type.

```svelte
<script lang="ts">
  import { Input } from 'flowact/svelte';

  let name = $state('');
</script>

<Input aria-label="Name" placeholder="Ada" value={name} onChange={(next) => (name = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | The height of the button of the same size. |
| `value` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. Inside one, the Field decides. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Textarea

A text of several lines.

```svelte
<script lang="ts">
  import { Textarea } from 'flowact/svelte';

  let note = $state('');
</script>

<Textarea aria-label="Note" autoResize value={note} onChange={(next) => (note = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `autoResize` | `boolean` | `false` | Grows and shrinks with its text, between `minRows` and `maxRows`. |
| `minRows` | `number` | `3` | 3 unless said. |
| `maxRows` | `number` | `12` | 12 unless said. A longer text scrolls inside. |
| `resize` | `'none' \| 'vertical'` | `'vertical'` | The drag handle. `vertical` unless said, and `none` with `autoResize`. |
| `value` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. Inside one, the Field decides. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## InputGroup

One box around an input and what stands beside it.

```svelte
<script lang="ts">
  import { Input, InputClear, InputGroup, InputGroupAddon } from 'flowact/svelte';
</script>

<InputGroup>
  <InputGroupAddon>https://</InputGroupAddon>
  <Input aria-label="Site" placeholder="example.com" />
  <InputClear />
</InputGroup>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` | required | The content. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |

### InputGroupAddon

Text, an icon or buttons beside the input of an InputGroup. `block` gives it a row of its own, above or below. Draws `span`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `block` | `boolean` |  | Gives it a row of its own, above or below the input. |
| `variant` | `'plain' \| 'solid'` |  | `solid` sets it off with a ground of its own. |
| `children` | `Snippet` |  | The content. |

### InputClear

The button that empties the input of an InputGroup.

| prop | type | default | what it does |
|---|---|---|---|
| `messages` | `Partial<InputClearMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface InputClearMessages {
  /** The name of the button. */
  clear: string;
}
```

## PasswordInput

A password field, with a button that shows what was typed.

```svelte
<script lang="ts">
  import { PasswordInput } from 'flowact/svelte';

  let password = $state('');
</script>

<PasswordInput aria-label="Password" name="password" value={password} onChange={(next) => (password = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `autoComplete` | `'current-password' \| 'new-password' \| 'off'` | `'current-password'` | What a password manager fills in. `current-password` unless said; a sign-up form wants `new-password`. |
| `visible` | `boolean` |  | Whether the password shows, when the app owns it. |
| `defaultVisible` | `boolean` |  | Starts with the password readable. |
| `messages` | `Partial<PasswordInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | The height of the button of the same size. |
| `value` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. Inside one, the Field decides. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |
| `onVisibleChange` | `(visible: boolean) => void` |  | Runs when the password is shown or hidden. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface PasswordInputMessages {
  /** The name of the button. It stays the same while the password shows: the pressed state says the rest. */
  show: string;
}
```

## NativeSelect

One choice from the list of the browser itself, which works best on a phone.

```svelte
<script lang="ts">
  import { NativeSelect } from 'flowact/svelte';

  const statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  let status = $state('todo');
</script>

<NativeSelect aria-label="Status" items={statuses} value={status} onChange={(next) => (status = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly (Item \| OptionGroup)[]` | required | The rows, as data. |
| `value` | `string` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `placeholder` | `string` |  | Shows while nothing is chosen. It cannot be chosen, and submits nothing. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the select as wrong. Inside one, the Field decides. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Select

One or several choices from a short list.

```svelte
<script lang="ts">
  import { Select } from 'flowact/svelte';

  const statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  let status = $state<string | null>(null);
</script>

<Select
  aria-label="Status"
  items={statuses}
  placeholder="Choose one"
  value={status}
  onChange={(next) => (status = next)}
/>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ListEntry[]` | required | The rows, as data. |
| `autoComplete` | `string` |  | A hint for the browser's autofill, such as `country`. |
| `alignItemWithTrigger` | `boolean` | `false` | Lays the open list over the control, with the chosen item on it. Off unless asked for. |
| `messages` | `Partial<SelectMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | Attributes for the control: its accessible name, plus what a host such as a data grid pushes (aria-invalid, aria-describedby). |
| `placeholder` | `string` |  | Shows while there is no value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Can be focused and is submitted, but does not open or change. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the value as wrong. A field around the control does the same by itself. |
| `clearable` | `boolean` |  | Shows a button that empties the value. |
| `name` | `string` |  | The name the value is submitted under. Nothing is submitted while nothing is chosen. |
| `form` | `string` |  | The id of the form it belongs to, when it is outside that form. |
| `labelFor` | `(value: string) => string \| undefined` |  | Names a value that is not among `items`, such as one the server has not listed yet. Without it the value itself shows. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Opens as soon as it is mounted: a cell editor that is only a list. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `multiple` | `boolean` |  | Takes several values, as an array. |
| `value` | `string \| readonly string[] \| null` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string \| readonly string[] \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `((value: string \| null) => void) \| ((value: string[]) => void)` |  | `null` once it is emptied. |
| `maxLabels` | `number` |  | How many labels the closed control shows before it counts the rest. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type ListEntry = Item | ItemGroup | ItemSeparator;

interface ItemGroup {
  readonly type: 'group';
  readonly label: string;
  readonly items: readonly Item[];
}

interface ItemSeparator {
  readonly type: 'separator';
}

interface SelectMessages {
  /** Stands in for the chosen label while nothing is chosen and no placeholder is given. */
  placeholder: string;
  /** The name of the button that empties the value. */
  clear: string;
  /** Stands for the labels past `maxLabels`. */
  more: (count: number) => string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Combobox

One or several choices from a long list, found by typing.

```svelte
<script lang="ts">
  import { Combobox } from 'flowact/svelte';

  const statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  let status = $state<string | null>(null);
</script>

<Combobox
  aria-label="Status"
  items={statuses}
  placeholder="Search"
  clearable
  value={status}
  onChange={(next) => (status = next)}
/>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ListEntry[]` | required | The rows, as data. |
| `query` | `string` |  | The text in the input, when the app owns it. |
| `onQueryChange` | `(query: string) => void` |  | Every change of the text: typing, choosing, closing. |
| `onSearch` | `(text: string) => void` |  | The text to look options up by, for a list that comes from a server. Empty the first time the list opens, and again once a choice was made or the list closed. It waits for a composed character (Japanese, Chinese) to be finished. |
| `filter` | `false \| 'contains' \| 'startsWith' \| ((item: Item, query: string) => boolean)` | `'contains'` | `contains` unless said. `false` shows `items` as they are, for an app or a server that already filtered them. |
| `status` | `'idle' \| 'loading' \| 'error'` |  | Whether `items` are still on their way, or failed to come. |
| `onLoadMore` | `() => void` |  | The end of the list was reached, so the app can add the next page. |
| `onCreate` | `(text: string) => unknown` |  | Offers to create the typed text when no option has that label. The app adds the item and the value. A promise keeps the row busy until it settles. |
| `freeText` | `boolean` |  | Text that matches no option becomes the value, as in a native `datalist`. |
| `messages` | `Partial<ComboboxMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | Attributes for the control: its accessible name, plus what a host such as a data grid pushes (aria-invalid, aria-describedby). |
| `placeholder` | `string` |  | Shows while there is no value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Can be focused and is submitted, but does not open or change. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the value as wrong. A field around the control does the same by itself. |
| `clearable` | `boolean` |  | Shows a button that empties the value. |
| `name` | `string` |  | The name the value is submitted under. Nothing is submitted while nothing is chosen. |
| `form` | `string` |  | The id of the form it belongs to, when it is outside that form. |
| `labelFor` | `(value: string) => string \| undefined` |  | Names a value that is not among `items`, such as one the server has not listed yet. Without it the value itself shows. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Opens as soon as it is mounted: a cell editor that is only a list. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `multiple` | `boolean` |  | Takes several values, as an array. |
| `value` | `string \| readonly string[] \| null` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string \| readonly string[] \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `((value: string \| null) => void) \| ((value: string[]) => void)` |  | `null` once it is emptied. |
| `maxSelected` | `number` |  | The other options are disabled once this many are chosen. |
| `keepQuery` | `boolean` |  | Keeps the typed text after a choice, to pick several of its matches. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type ListEntry = Item | ItemGroup | ItemSeparator;

interface ItemGroup {
  readonly type: 'group';
  readonly label: string;
  readonly items: readonly Item[];
}

interface ItemSeparator {
  readonly type: 'separator';
}

interface ComboboxMessages {
  /** The name of the button that empties the value and the text. */
  clear: string;
  /** The name of the button that opens and closes the list. */
  open: string;
  /** The name of a chip's button. */
  remove: (label: string) => string;
  /** Read out after a chip went. */
  removed: (label: string) => string;
  loading: string;
  empty: string;
  error: string;
  /** Read out after typing: how many options are left. */
  results: (count: number) => string;
  /** The row that creates what was typed. */
  create: (text: string) => string;
  /** The same row after `onCreate` failed. */
  createError: (text: string) => string;
  /** Read out while `onCreate` takes more than a second. */
  creating: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Checkbox

Turns one choice on or off, alone or in a group.

```svelte
<script lang="ts">
  import { Checkbox } from 'flowact/svelte';

  let agreed = $state(false);
</script>

<Checkbox label="Send me a copy" checked={agreed} onChange={(next) => (agreed = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `checked` | `boolean` |  | Whether it is on, when the app holds it. |
| `defaultChecked` | `boolean` |  | Checked at first, and again after a form reset. |
| `indeterminate` | `boolean` |  | Shows that only a part is chosen, whatever `checked` says. A press asks for checked; the app takes this off. |
| `value` | `string` | `on` | What it submits while checked, and its entry in a `CheckboxGroup`. `on` unless said. |
| `onChange` | `(checked: boolean) => void` |  | Runs with the new value. |
| `label` | `string` |  | Pressing it presses the control. |
| `description` | `string` |  | Read after the name, and outside it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | `card` draws a box whose whole area presses the control. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## CheckboxGroup

Several choices from a list, with an optional checkbox for all of them.

```svelte
<script lang="ts">
  import { CheckboxGroup } from 'flowact/svelte';

  const statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  let chosen = $state<readonly string[]>(['todo']);
</script>

<CheckboxGroup label="Show" items={statuses} value={chosen} onChange={(next) => (chosen = next)} selectAll />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ChoiceItem[]` | required | The rows, as data. |
| `value` | `readonly string[]` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `selectAll` | `boolean` | `false` | A first checkbox that follows the others and sets them all. |
| `messages` | `Partial<CheckboxGroupMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: string[]) => void` |  | Runs with the new value. |
| `label` | `string` |  | The visible name of the group. A group inside a field takes the field's label instead. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | The look. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface ChoiceItem {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

interface CheckboxGroupMessages {
  selectAll: string;
}
```

## RadioGroup

One choice from a list that is always in view.

```svelte
<script lang="ts">
  import { RadioGroup } from 'flowact/svelte';

  const statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  let status = $state<string | null>('todo');
</script>

<RadioGroup label="Status" items={statuses} value={status} onChange={(next) => (status = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ChoiceItem[]` | required | The rows, as data. |
| `orientation` | `'vertical' \| 'horizontal'` |  | The direction it runs in, and the arrow keys with it. |
| `value` | `string \| null` |  | Null chooses nothing. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |
| `label` | `string` |  | The visible name of the group. A group inside a field takes the field's label instead. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | The look. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface ChoiceItem {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}
```

## Switch

Turns a setting on and off at once.

```svelte
<script lang="ts">
  import { Switch } from 'flowact/svelte';

  let on = $state(true);
</script>

<Switch label="Notify me" checked={on} onChange={(next) => (on = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `checked` | `boolean` |  | Whether it is on, when the app holds it. |
| `defaultChecked` | `boolean` |  | Whether it starts on, when the component holds it. |
| `value` | `string` | `on` | What it submits while on. `on` unless said. |
| `icons` | `boolean \| SwitchIcons` | `false` | True draws a check and a cross. |
| `loading` | `boolean` | `false` | Shows that the change is being saved, and holds the switch until then. |
| `onChange` | `(checked: boolean) => void` |  | Runs with the new value. |
| `label` | `string` |  | Pressing it presses the control. |
| `description` | `string` |  | Read after the name, and outside it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | `card` draws a box whose whole area presses the control. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface SwitchIcons {
  readonly on: string;
  readonly off: string;
}
```

## DatePicker

One date typed or picked, or with `range` a start and an end. Values are `YYYY-MM-DD`.

```svelte
<script lang="ts">
  import { DatePicker } from 'flowact/svelte';

  let due = $state<string | null>('2027-01-15');
</script>

<DatePicker aria-label="Due date" value={due} onChange={(next) => (due = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `clearable` | `boolean` | `true` | The button that empties it. Default: shown while there is a value. |
| `min` | `string` |  | The first and the last day that can be picked, `YYYY-MM-DD`. |
| `max` | `string` |  | The largest value it takes. |
| `isDateDisabled` | `(date: string) => boolean` |  | Says for a `YYYY-MM-DD` day whether it cannot be picked. A range may still run over such a day, unless it is `unbroken`. |
| `unbroken` | `boolean` | `false` | With `range`: it may not run over a day that cannot be picked, as a stay in a room may not. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `name` | `string` |  | Name in a form. An empty value sends nothing. A range sends its start under it. |
| `endName` | `string` |  | The name a range sends its end under. Default: `name`, which then comes twice, the start first. |
| `locale` | `string` |  | BCP 47 locale of the texts, the order of the parts and the calendar. Default: the browser's. |
| `weekStart` | `number` | `1` | First day of a week, whatever the locale: 1 for Monday, 0 for Sunday, up to 6 for Saturday. Default: 1, and with `unit="week"` the locale's. |
| `weekNumbers` | `boolean` | `false` | Shows ISO week numbers. With `unit="week"` they are always there, and numbered as the locale does. |
| `months` | `number` |  | Months side by side, for a range only. Default: 2 in a DatePicker, 1 in a Calendar. |
| `messages` | `Partial<DateMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `range` | `boolean` | `false` | Takes a start and an end instead of one value. |
| `unit` | `'day' \| 'week'` | `'day'` | Without `range`: with `'week'` a pick takes the whole week, as `locale` starts and numbers it. The value is the first day of that week, and any other day of it is read as that one. `min` and `max` let in the weeks that hold them, and `isDateDisabled` is asked about the first day. |
| `value` | `string \| DateRange \| null` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string \| DateRange \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `((value: string \| null) => void) \| ((value: DateRange \| null) => void)` |  | Runs with the new value. |
| `presets` | `readonly PickerPreset<string \| null>[] \| readonly PickerPreset<DateRange \| null>[]` |  | Dates to pick with one press, beside the calendar. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type DateMessages = Pick<
  TimeEditorMessages,
  | 'incomplete' | 'emptySegment' | 'start' | 'end' | 'endBeforeStart' | 'rangeDays' | 'clear' | 'pickDate' | 'pickRange' | 'pickEnd' | 'picked' | 'pickedRange'
  | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week' | 'shortcuts'
> & {
  /** Names a picker nothing else names. */
  date: string;
  /** Shown in a DatePicker of weeks, after the first day of the week. */
  weekOf: (week: number, year: number) => string;
  /** Shown, and keeps the form from being sent, while the entered date is one that cannot be picked. */
  unavailable: string;
};

interface DateRange {
  readonly start: string | null;
  readonly end: string | null;
}

interface PickerPreset<V> {
  readonly label: string;
  readonly value: V | ((now: string) => V);
}
```

## Calendar

A month that stays on the page, to pick a day or, with `range`, a start and an end.

```svelte
<script lang="ts">
  import { Calendar } from 'flowact/svelte';

  let day = $state<string | null>('2027-01-15');
</script>

<Calendar aria-label="Start day" value={day} onChange={(next) => (day = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `min` | `string` |  | The first and the last day that can be picked, `YYYY-MM-DD`. |
| `max` | `string` |  | The largest value it takes. |
| `isDateDisabled` | `(date: string) => boolean` |  | Says for a `YYYY-MM-DD` day whether it cannot be picked. A range may still run over such a day, unless it is `unbroken`. |
| `unbroken` | `boolean` | `false` | With `range`: it may not run over a day that cannot be picked, as a stay in a room may not. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `name` | `string` |  | Name in a form. An empty value sends nothing. A range sends its start under it. |
| `endName` | `string` |  | The name a range sends its end under. Default: `name`, which then comes twice, the start first. |
| `locale` | `string` |  | BCP 47 locale of the texts, the order of the parts and the calendar. Default: the browser's. |
| `weekStart` | `number` | `1` | First day of a week, whatever the locale: 1 for Monday, 0 for Sunday, up to 6 for Saturday. Default: 1, and with `unit="week"` the locale's. |
| `weekNumbers` | `boolean` | `false` | Shows ISO week numbers. With `unit="week"` they are always there, and numbered as the locale does. |
| `months` | `number` |  | Months side by side, for a range only. Default: 2 in a DatePicker, 1 in a Calendar. |
| `messages` | `Partial<DateMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `range` | `boolean` | `false` | Takes a start and an end instead of one value. |
| `unit` | `'day' \| 'week'` | `'day'` | Without `range`: with `'week'` a pick takes the whole week, as `locale` starts and numbers it. The value is the first day of that week, and any other day of it is read as that one. `min` and `max` let in the weeks that hold them, and `isDateDisabled` is asked about the first day. |
| `value` | `string \| DateRange \| null` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string \| DateRange \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `((value: string \| null) => void) \| ((value: DateRange \| null) => void)` |  | Runs with the new value. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type DateMessages = Pick<
  TimeEditorMessages,
  | 'incomplete' | 'emptySegment' | 'start' | 'end' | 'endBeforeStart' | 'rangeDays' | 'clear' | 'pickDate' | 'pickRange' | 'pickEnd' | 'picked' | 'pickedRange'
  | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week' | 'shortcuts'
> & {
  /** Names a picker nothing else names. */
  date: string;
  /** Shown in a DatePicker of weeks, after the first day of the week. */
  weekOf: (week: number, year: number) => string;
  /** Shown, and keeps the form from being sent, while the entered date is one that cannot be picked. */
  unavailable: string;
};

interface DateRange {
  readonly start: string | null;
  readonly end: string | null;
}
```

## TimePicker

A time of day, typed or picked. Values are `HH:mm`.

```svelte
<script lang="ts">
  import { TimePicker } from 'flowact/svelte';

  let start = $state<string | null>('09:30');
</script>

<TimePicker
  aria-label="Start"
  min="08:00"
  max="18:00"
  step={30}
  value={start}
  onChange={(next) => (start = next)}
/>
```

| prop | type | default | what it does |
|---|---|---|---|
| `min` | `string` |  | The first and the last time that can be picked. A `max` before `min` runs past midnight. |
| `max` | `string` |  | The largest value it takes. |
| `isTimeDisabled` | `(time: string) => boolean` |  | Says for a time, written as the value is, whether it cannot be picked. |
| `messages` | `Partial<TimeMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `value` | `string \| null` |  | Leave it out to let the component keep the value. Null for none. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string \| null) => void` |  | Runs with the new value. |
| `step` | `number` |  | Minutes between the times of the list, and what the arrow keys move the minute by. The list takes 30 and the keys 1 unless said. Any minute can be typed. |
| `seconds` | `boolean` | `false` | Seconds too, in the control and in the value. |
| `hourCycle` | `12 \| 24` |  | 12 or 24 hours, on screen only. Default: the way of `locale`. |
| `picker` | `'list' \| 'clock' \| false` | `'list'` | What the button opens for the time: the `list` of times unless said, a `clock` face, or nothing. |
| `presets` | `readonly PickerPreset<string \| null>[]` |  | Listed beside the times. One that cannot be picked is off. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `clearable` | `boolean` | `true` | The button that empties it. Default: shown while there is a value. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `name` | `string` |  | Name in a form. An empty value sends nothing. |
| `locale` | `string` |  | BCP 47 locale of the text and the order of the parts. Default: the browser's. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type TimeMessages = Pick<TimeEditorMessages, 'incomplete' | 'emptySegment' | 'clear' | 'pickTime' | 'hours' | 'minutes' | 'dayPeriod' | 'setTime' | 'shortcuts'> & {
  /** Names a picker nothing else names. */
  time: string;
  /** Shown, and keeps the form from being sent, while the entered time is one that cannot be picked. */
  unavailable: string;
};

interface PickerPreset<V> {
  readonly label: string;
  readonly value: V | ((now: string) => V);
}
```

## DateTimePicker

A date and a time of day in one control. Values are `YYYY-MM-DDTHH:mm`, the wall clock without a time zone.

```svelte
<script lang="ts">
  import { DateTimePicker } from 'flowact/svelte';

  let due = $state<string | null>('2027-01-15T14:00');
</script>

<DateTimePicker aria-label="Due" value={due} onChange={(next) => (due = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `min` | `string` |  | The first and the last date and time that can be picked. A day alone is taken whole. |
| `max` | `string` |  | The largest value it takes. |
| `isDateDisabled` | `(date: string) => boolean` |  | Says for a `YYYY-MM-DD` day whether it cannot be picked. |
| `isTimeDisabled` | `(time: string, date: string) => boolean` |  | Says for a time on a day whether it cannot be picked. |
| `weekStart` | `number` | `1` | First day of a week, whatever the locale: 1 for Monday, 0 for Sunday, up to 6 for Saturday. Default: 1. |
| `weekNumbers` | `boolean` | `false` | Shows ISO week numbers. |
| `messages` | `Partial<DateTimeMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `value` | `string \| null` |  | Leave it out to let the component keep the value. Null for none. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string \| null) => void` |  | Runs with the new value. |
| `step` | `number` |  | Minutes between the times of the list, and what the arrow keys move the minute by. The list takes 30 and the keys 1 unless said. Any minute can be typed. |
| `seconds` | `boolean` | `false` | Seconds too, in the control and in the value. |
| `hourCycle` | `12 \| 24` |  | 12 or 24 hours, on screen only. Default: the way of `locale`. |
| `picker` | `'list' \| 'clock' \| false` | `'list'` | What the button opens for the time: the `list` of times unless said, a `clock` face, or nothing. |
| `presets` | `readonly PickerPreset<string \| null>[]` |  | Listed beside the times. One that cannot be picked is off. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `clearable` | `boolean` | `true` | The button that empties it. Default: shown while there is a value. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `name` | `string` |  | Name in a form. An empty value sends nothing. |
| `locale` | `string` |  | BCP 47 locale of the text and the order of the parts. Default: the browser's. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type DateTimeMessages = Omit<TimeMessages, 'time'> &
  Pick<DateMessages, 'pickDate' | 'picked' | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week'> & {
    /** Names a picker nothing else names. */
    dateTime: string;
  };

type TimeMessages = Pick<TimeEditorMessages, 'incomplete' | 'emptySegment' | 'clear' | 'pickTime' | 'hours' | 'minutes' | 'dayPeriod' | 'setTime' | 'shortcuts'> & {
  /** Names a picker nothing else names. */
  time: string;
  /** Shown, and keeps the form from being sent, while the entered time is one that cannot be picked. */
  unavailable: string;
};

type DateMessages = Pick<
  TimeEditorMessages,
  | 'incomplete' | 'emptySegment' | 'start' | 'end' | 'endBeforeStart' | 'rangeDays' | 'clear' | 'pickDate' | 'pickRange' | 'pickEnd' | 'picked' | 'pickedRange'
  | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week' | 'shortcuts'
> & {
  /** Names a picker nothing else names. */
  date: string;
  /** Shown, and keeps the form from being sent, while the entered date is one that cannot be picked. */
  unavailable: string;
};

interface PickerPreset<V> {
  readonly label: string;
  readonly value: V | ((now: string) => V);
}
```

## MonthPicker

A month of a year. Values are `YYYY-MM`.

```svelte
<script lang="ts">
  import { MonthPicker } from 'flowact/svelte';

  let month = $state<string | null>('2027-01');
</script>

<MonthPicker aria-label="Billing month" value={month} onChange={(next) => (month = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `unit` | `'month' \| 'quarter'` | `'month'` | With `'quarter'` it picks a quarter of the calendar year. The value is the first month of the quarter, and any other month of it is read as that one. `min` and `max` let in the quarters that hold them, and `isMonthDisabled` is asked about the first month. |
| `value` | `string \| null` |  | Leave it out to let the component keep the value. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string \| null) => void` |  | Runs with the new value. |
| `min` | `string` |  | The first and the last month that can be picked. |
| `max` | `string` |  | The largest value it takes. |
| `isMonthDisabled` | `(month: string) => boolean` |  | Says for a `YYYY-MM` month whether it cannot be picked. |
| `placeholder` | `string` |  | Shown while it is empty. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `clearable` | `boolean` | `true` | The button that empties it. Default: shown while there is a value. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `name` | `string` |  | Name in a form. An empty value sends nothing. |
| `locale` | `string` |  | BCP 47 locale of the text and of the count of years. A calendar with other months, as `fa-IR` has in a DatePicker, is not shown here: `YYYY-MM` could not name them. Default: the browser's. |
| `messages` | `Partial<MonthMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface MonthMessages {
  /** Names a picker nothing else names. */
  month: string;
  placeholder: string;
  /** The names of the button that empties it, of the list of months, of the two arrows and of the list of years. */
  clear: (label: string) => string;
  pickMonth: (label: string) => string;
  previousYear: string;
  nextYear: string;
  year: string;
  /** The name of a quarter in a picker of quarters. The year is written as the locale counts it. */
  quarter: (quarter: number, year: string) => string;
  /** Shown, and keeps the form from being sent, while the value is a month that cannot be picked. */
  unavailable: string;
}
```

## NumberInput

A number, typed or stepped, in the format of the reader.

A number outside `min` and `max` goes to the nearest one that fits when Enter is pressed or the focus leaves, and a text the locale does not write (`1,5` in `en-US`) is taken out. The press that did it does not send the form: the control is invalid, with the reason, until the next press.

`className` goes to the box, every other native attribute to the text input.

```svelte
<script lang="ts">
  import { NumberInput } from 'flowact/svelte';

  const euro: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR' };
  let price = $state<number | null>(20);
</script>

<NumberInput aria-label="Price" min={0} format={euro} value={price} onChange={(next) => (price = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `number \| null` |  | Null while it is empty. |
| `defaultValue` | `number \| null` |  | The number it starts with. A form reset comes back to it. |
| `min` | `number` |  | The smallest value it takes. |
| `max` | `number` |  | The largest value it takes. |
| `step` | `number` |  | What a press adds. With it a typed number goes to the nearest step from `min` when focus leaves. Without it a press adds 1 and a typed number stays as it is. |
| `largeStep` | `number` |  | What Page Up, Page Down and Shift with an arrow move by. Ten steps unless said. |
| `format` | `Intl.NumberFormatOptions` |  | How the number shows and is read, `{ style: 'currency', currency: 'USD' }` for one. A percent is a fraction: 50% is 0.5. |
| `locale` | `string` |  | BCP 47 locale of the digits. Default: the page's, or the browser's. |
| `prefix` | `string` |  | Text before and after the number, such as a unit. |
| `suffix` | `string` |  | A text after the number, inside the box. |
| `stepper` | `'stacked' \| 'sides' \| 'none'` | `'stacked'` | Where the step buttons are. `stacked` at the end unless said, `sides` puts one on each side. |
| `wheel` | `boolean` | `false` | Steps with the mouse wheel while focused. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. |
| `messages` | `Partial<NumberInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: number \| null) => void` |  | The number while it is typed or stepped. |
| `onChangeEnd` | `(value: number \| null) => void` |  | The number once the typing, the press or the key ends. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface NumberInputMessages {
  increase: string;
  decrease: string;
}
```

## Slider

A number, or a list of them for a range.

```svelte
<script lang="ts">
  import { Slider } from 'flowact/svelte';

  let volume = $state(40);
</script>

<Slider aria-label="Volume" valueLabel="text" value={volume} onChange={(next) => (volume = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `name` | `string` |  | A range sends its start and its end, both under this name. |
| `step` | `number` |  | What one press of an arrow key adds. |
| `messages` | `Partial<SliderMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `min` | `number` |  | 0 and 100 unless said. |
| `max` | `number` |  | The largest value it takes. |
| `locale` | `string` |  | The language the value is written in. |
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in, and the arrow keys with it. |
| `format` | `Intl.NumberFormatOptions \| ((value: number) => string)` |  | The value as text, on screen and in a screen reader: `Intl.NumberFormat` options or a function. |
| `largeStep` | `number` |  | What Page Up, Page Down and Shift with an arrow move by. Ten steps unless said. |
| `minStepsBetween` | `number` |  | How many steps the thumbs of a range stay apart. |
| `marks` | `readonly (number \| SliderMark)[]` |  | Points along the track, with or without a label. |
| `valueLabel` | `'none' \| 'text' \| 'thumb' \| 'always'` |  | `text` writes the value above the track, `thumb` over the thumb while it is used, `always` over the thumb all the time. |
| `thumbLabels` | `readonly string[]` |  | The names of the thumbs. Default: `messages` for a range, the name of the slider for one thumb. |
| `value` | `Value` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `Value` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: Value extends number ? number : number[]) => void` |  | The value while a thumb moves. |
| `onChangeEnd` | `(value: Value extends number ? number : number[]) => void` |  | The value once the drag or the key ends. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface SliderMessages {
  /** The names of the two ends of a range. */
  start: string;
  end: string;
}

interface SliderMark {
  readonly value: number;
  readonly label?: string;
}
```

## Rating

Stars, or icons of your own, to give a score.

```svelte
<script lang="ts">
  import { Rating } from 'flowact/svelte';

  let stars = $state<number | null>(3);
</script>

<Rating aria-label="Rating" value={stars} onChange={(next) => (stars = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `number \| null` |  | Null while nobody rated. |
| `defaultValue` | `number \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `max` | `number` | `5` | How many stars there are. 5 unless said. |
| `step` | `number` | `1` | 0.5 makes half stars. Any part of one works. |
| `clearable` | `boolean` | `false` | Pressing the chosen star again takes the score away. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Shows any score, 4.2 too, as one picture. |
| `messages` | `Partial<RatingMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: number \| null) => void` |  | Runs with the new value. |
| `icon` | `IconSource` |  | SVG path data, trusted markup, or an element, instead of the star. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface RatingMessages {
  /** The name of each score, and of the whole rating while it is read only. */
  score: (value: number, max: number, readOnly: boolean) => string;
}

type IconSource = string | Component;
```

## OtpInput

A code of a few digits, with a box for each.

`id` and `aria-*` go to the input over the boxes, the rest to the element around them.

```svelte
<script lang="ts">
  import { OtpInput } from 'flowact/svelte';

  const check = (code: string) => console.log(code);
</script>

<OtpInput aria-label="Login code" length={6} onComplete={check} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `length` | `number` | `6` | How many characters the code has. 6 unless said, or the sum of `groups`. |
| `groups` | `readonly number[]` |  | How many boxes stand together, `[3, 3]` for one. |
| `separator` | `string` |  | What is between two groups. A short line unless said. |
| `pattern` | `'digits' \| 'letters' \| 'alphanumeric' \| RegExp` |  | Which characters it takes: digits unless said. A regular expression is asked about each one. |
| `masked` | `boolean` | `false` | Shows a dot for each character. |
| `placeholder` | `string` |  | One character that stands in each empty box. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `autoComplete` | `string` | `'one-time-code'` | `one-time-code` unless said, so a phone offers the code it was sent. |
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |
| `onComplete` | `(value: string) => void` |  | Runs when the last box is filled, and again when a full code changes. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## TagsInput

Several short words in one field.

`className` goes to the box, every other native attribute to the text input.

```svelte
<script lang="ts">
  import { TagsInput } from 'flowact/svelte';

  let topics = $state<readonly string[]>(['news']);
</script>

<TagsInput aria-label="Topics" max={5} value={topics} onChange={(next) => (topics = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `readonly string[]` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `readonly string[]` |  | The tags it starts with. A form reset comes back to them. |
| `separators` | `readonly string[]` |  | Characters that end a tag, besides Enter. A comma unless said. Pasted text is split at them and at new lines. |
| `max` | `number` |  | The most tags. |
| `duplicates` | `boolean` | `false` | Takes the same tag twice. |
| `validate` | `(tag: string) => boolean \| string` |  | False refuses a tag, and a text takes its place. |
| `addOnBlur` | `boolean` | `true` | Makes a tag of what is typed when focus leaves. True unless said. |
| `clearable` | `boolean` | `false` | A button that takes all tags away. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `name` | `string` |  | Each tag is sent under it. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. |
| `messages` | `Partial<TagsInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: string[]) => void` |  | Runs with the new value. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface TagsInputMessages {
  /** The name of the list of tags. */
  tags: string;
  remove: (tag: string) => string;
  clear: string;
  /** Read out after a change, or after a tag was not taken. */
  added: (tag: string) => string;
  removed: (tag: string) => string;
  duplicate: (tag: string) => string;
  full: (max: number) => string;
  refused: (tag: string) => string;
}
```

## MaskedInput

A text field that writes the fixed characters of a format by itself, such as a phone number, a plate, or a date.

```svelte
<script lang="ts">
  import { MaskedInput } from 'flowact/svelte';

  let date = $state('2027-01-12');
</script>

<MaskedInput aria-label="Date" mask="0000-00-00" placeholder="YYYY-MM-DD" bind:value={date} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `mask` | `string` | required | `0` takes a digit, `a` a letter and `*` either. The field writes any other character, and one after a backslash. |
| `value` | `string` |  | The text as it shows, with the fixed characters, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. Inside one, the Field decides. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |

A value that does not fill the format is wrong in a form. `unmaskText(text, mask)` gives what was typed without the fixed characters, and `maskText(text, mask)` puts them back. Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Mention

A text area that offers names after an `@`, and puts the chosen one in the text.

```svelte
<script lang="ts">
  import { Mention } from 'flowact/svelte';

  const people = [
    { value: 'ana', label: 'Ana Silva' },
    { value: 'kenji', label: 'Kenji Arai' },
  ];
  let note = $state('');
</script>

<Mention aria-label="Note" items={people} placeholder="Type @ to name a person" bind:value={note} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly Item[]` | required | Who or what can be mentioned. The label is what goes into the text. |
| `trigger` | `string` | `'@'` | Opens the list, at the start of a word. `@` unless said. |
| `loading` | `boolean` | `false` | Shows that `items` are still on their way. |
| `onSearch` | `(query: string) => void` |  | Runs with what is typed after the trigger. With it the list shows `items` as they are: the app searches. |
| `onMention` | `(item: Item) => void` |  | Runs with the item that went into the text. |
| `value` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `autoResize` | `boolean` | `false` | Grows and shrinks with its text, between `minRows` and `maxRows`. |
| `minRows` | `number` | `3` | 3 unless said. |
| `maxRows` | `number` | `12` | 12 unless said. A longer text scrolls inside. |
| `resize` | `'none' \| 'vertical'` | `'vertical'` | The drag handle. `vertical` unless said, and `none` with `autoResize`. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. Inside one, the Field decides. |
| `messages` | `Partial<MentionMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |

The value is plain text. To know who was named, keep what `onMention` gives, and drop those whose name is no longer in the text. Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface Item {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
  /** SVG path data on a 24 x 24 box, or SVG markup. Markup goes in as it is, so it has to come from the app itself. */
  readonly icon?: string;
  /** A second line in the open list. The closed control shows the label alone. */
  readonly description?: string;
  /** More words a search finds the item by. */
  readonly keywords?: readonly string[];
}

interface MentionMessages {
  /** The name of the list. */
  list: string;
  none: string;
  loading: string;
  /** Read out as the list changes. */
  count: (count: number) => string;
}
```

## TreeSelect

A field that opens a tree to choose from, such as a place, a folder, or a category.

```svelte
<script lang="ts">
  import { TreeSelect } from 'flowact/svelte';

  const places = [
    { value: 'europe', label: 'Europe', children: [{ value: 'lisbon', label: 'Lisbon' }, { value: 'oslo', label: 'Oslo' }] },
    { value: 'asia', label: 'Asia', children: [{ value: 'osaka', label: 'Osaka' }] },
  ];
  let place = $state<readonly string[]>(['lisbon']);
</script>

<TreeSelect aria-label="Place" items={places} leavesOnly bind:value={place} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TreeViewItem<IconSource>[]` | required | The rows, as data. |
| `multiple` | `boolean` | `false` | Gives every item a checkbox. `checkStrategy` says what the value lists. |
| `value` | `readonly string[]` |  | The chosen values, one at most unless `multiple`. |
| `defaultValue` | `readonly string[]` |  | The values it starts with. A form reset comes back to them. |
| `searchable` | `boolean` | `false` | Puts a search box over the tree. Typing leaves the items whose label holds the text, with the branches above them open. An item it does not show keeps its state, and the checkbox of a branch then stands for the items shown. |
| `leavesOnly` | `boolean` | `false` | Without `multiple`, a branch only opens and cannot be chosen. |
| `checkStrategy` | `'leaf' \| 'trunk' \| 'branch' \| 'independent'` | `'leaf'` | What the value lists with `multiple`: the leaves, the outermost whole branches, every whole branch and leaf, or each item for itself. |
| `labelFor` | `(value: string) => string \| undefined` |  | Names a value that is not among `items`, such as one whose branch is not loaded yet. Without it the value itself shows. |
| `defaultExpanded` | `readonly string[]` |  | The branches that start open. Those around the value unless said. |
| `loadChildren` | `(value: string, options: { signal: AbortSignal }) => void \| Promise<unknown>` |  | Runs when a branch with an empty list opens. Put its children into `items`, then let the promise end. |
| `lines` | `boolean` | `false` | Draws a line down each open branch. |
| `clearable` | `boolean` | `false` | A button that empties it. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `name` | `string` |  | Each value is sent under it. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. Inside one, the Field decides. |
| `messages` | `Partial<TreeSelectMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: string[]) => void` |  | Runs with the new value. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

With `searchable`, the search box has the focus as the list opens. Down or Enter goes to the first item found, and Up goes from the first item back to the box. Escape empties the box, then closes. The number of items found is read out. With `loadChildren` the search covers the children that have come: a branch found by its own name brings its children when it opens.

Types in these tables:

```ts
interface TreeViewItem<Icon = string> {
  /** Unique in the whole tree. */
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
  /** Makes the item a link. */
  readonly href?: string;
  /** Left out for a leaf. An empty list is a branch, whose children `loadChildren` brings. */
  readonly children?: readonly TreeViewItem<Icon>[];
}

interface TreeSelectMessages extends TreeViewMessages {
  placeholder: string;
  /** Names the tree that opens. */
  options: string;
  clear: string;
  /** Names the search box. */
  search: string;
  /** Read out, not shown: how many items a search leaves. */
  results: (count: number) => string;
  /** Shown and read out when a search leaves none. */
  empty: string;
}

interface TreeViewMessages {
  /** Said only where the screen reader does not say it by itself. */
  expanded: string;
  collapsed: string;
  loading: (label: string) => string;
  /** Said when the children did not come. */
  loadFailed: (label: string) => string;
  /** Shown beside the label of such a branch. */
  failed: string;
}
```

## ColorPicker

A field that opens a panel to pick or type a color.

```svelte
<script lang="ts">
  import { ColorPicker } from 'flowact/svelte';

  let color = $state<string | null>('#0091ff');
</script>

<ColorPicker
  aria-label="Label color"
  swatches={['#0091ff', '#30a46c', '#e5484d']}
  value={color}
  onChange={(next) => (color = next)}
/>
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string \| null` |  | Any CSS color. Null for none. |
| `defaultValue` | `string \| null` | `null` | The value it starts with and a form reset goes back to, when the component holds it. |
| `format` | `'hex' \| 'rgb' \| 'hsl' \| 'oklch'` | `'hex'` | How the color is written. `hex` unless said. |
| `alpha` | `boolean` | `false` | Adds the opacity. |
| `swatches` | `readonly (string \| ColorSwatch)[]` |  | Colors to pick with one press. |
| `inline` | `boolean` | `false` | Stands open on the page instead of behind a button. |
| `clearable` | `boolean` | `false` | A button that takes the color away. |
| `eyeDropper` | `boolean` | `true` | Picks from the screen, in browsers that can. True unless said. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. |
| `messages` | `Partial<ColorPickerMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: string \| null) => void` |  | The color while it is dragged or typed. Null once it was taken away. |
| `onChangeEnd` | `(value: string \| null) => void` |  | The color once the drag, the key or the press ends. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface ColorSwatch {
  readonly value: string;
  /** The accessible name. The value unless said. */
  readonly label?: string;
}

interface ColorPickerMessages {
  /** Names a picker nothing else names, and its button. */
  color: string;
  /** Stands in the button while there is no color. */
  placeholder: string;
  area: string;
  hue: string;
  alpha: string;
  text: string;
  swatches: string;
  eyeDropper: string;
  clear: string;
}
```

## FileUpload

Takes files, dropped or chosen, within the limits you set.

`id` and `aria-*` go to the button, the rest to the element around it. Sending the files is the app's.

```svelte
<script lang="ts">
  import { FileUpload } from 'flowact/svelte';

  let files = $state<readonly File[]>([]);
</script>

<FileUpload
  aria-label="Attachments"
  accept="image/*"
  multiple
  maxSize={1000000}
  description="Pictures up to 1 MB"
  value={files}
  onChange={(next) => (files = next)}
/>
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `readonly File[]` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `readonly File[]` |  | A form reset comes back to these. |
| `accept` | `string \| readonly string[]` |  | Types and endings, `image/*` or `.pdf`, as a list or with commas between. |
| `multiple` | `boolean` | `false` | Without it a new file takes the place of the last one. |
| `maxFiles` | `number` |  | The most files in all. |
| `maxSize` | `number` |  | Bytes for each file. |
| `minSize` | `number` |  | In bytes. |
| `validate` | `(file: File) => string \| undefined` |  | A text says why the file is left out. |
| `directory` | `boolean` | `false` | Takes a whole folder. |
| `capture` | `'user' \| 'environment'` |  | Opens the camera of a phone. |
| `variant` | `'dropzone' \| 'button'` | `'dropzone'` | `button` leaves the drop zone out. |
| `list` | `boolean` | `true` | The files and their state below. True unless said. |
| `preview` | `boolean` | `true` | Small pictures of image files. True unless said. |
| `fileStatus` | `(file: File) => FileStatus \| undefined` |  | How far the app is with sending each file. Sending is the app's. |
| `description` | `string` |  | A line under the button, such as the limits. |
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `messages` | `Partial<FileUploadMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(value: File[]) => void` |  | Runs with the new value. |
| `onReject` | `(rejected: readonly RejectedFile[]) => void` |  | The files that were left out, and why. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface FileStatus {
  /** `uploading` unless said, once there is a `progress`. */
  readonly state?: AttachmentState;
  /** 0 to 100, or null while the end is unknown. */
  readonly progress?: number | null;
  /** What stands beside or under the name, such as why it failed. */
  readonly detail?: string;
}

type AttachmentState = 'idle' | 'uploading' | 'processing' | 'done' | 'error';

interface FileUploadMessages {
  /** In the drop zone, above the button. */
  drop: string;
  browse: string;
  /** The name of the list. */
  files: string;
  remove: (name: string) => string;
  progress: (name: string) => string;
  processing: string;
  done: string;
  /** Without a `detail` that says why. */
  error: string;
  size: (bytes: number) => string;
  /** The texts beside a file that was left out. */
  wrongType: (accept: string) => string;
  tooLarge: (max: string) => string;
  tooSmall: (min: string) => string;
  tooMany: (max: number) => string;
  duplicate: string;
  /** Read out after files were added. */
  added: (count: number) => string;
  removed: (name: string) => string;
}

interface RejectedFile {
  readonly file: File;
  readonly reasons: readonly FileRejectionReason[];
}

type FileRejectionReason = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files' | 'duplicate-file' | (string & {});
```

## SearchInput

A box to search with. Attributes go to the input, `className` to the box around it.

```svelte
<script lang="ts">
  import { SearchInput } from 'flowact/svelte';

  const search = (text: string) => console.log(text);
</script>

<SearchInput aria-label="Search tasks" placeholder="Search" onSearch={search} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `onSearch` | `(value: string) => void` |  | Enter, or the text emptied. With `delay` also once typing pauses. Enter still sends a form around it. |
| `delay` | `number` |  | Milliseconds typing has to pause before `onSearch` runs. |
| `loading` | `boolean` | `false` | Shows a spinner in place of the search icon. |
| `clearable` | `boolean` | `true` | The button that empties it. On unless `false`. Escape does the same. |
| `messages` | `Partial<SearchMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | The height of the button of the same size. |
| `value` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Outside a Field, marks the control as wrong. Inside one, the Field decides. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface SearchMessages extends InputClearMessages {
  /** Names the box when nothing else does. It is the `title`, the name that gives way to a label. */
  search: string;
  /** Names the spinner. */
  loading: string;
}

interface InputClearMessages {
  /** The name of the button. */
  clear: string;
}
```

## Dialog

A window over the page. `trigger` opens it without any state in the app.

```svelte
<script lang="ts">
  import { Button, Dialog, Input } from 'flowact/svelte';
</script>

<Dialog title="Rename the project">
  {#snippet trigger(props)}
    <Button {...props}>Rename</Button>
  {/snippet}
  {#snippet footer(close)}
    <Button variant="primary" onPress={close}>Done</Button>
  {/snippet}
  <Input aria-label="Name" />
</Dialog>
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | Names the dialog. `hideTitle` keeps the name and takes it off the screen. |
| `hideTitle` | `boolean` | `false` | Takes the title off the screen and keeps it as the name. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `size` | `'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Height and text size. Controls of one size line up. |
| `closeButton` | `boolean` | `true` | The button in the corner. On unless `false`. |
| `closeOnOutsidePress` | `boolean` | `true` | On unless `false`, so a press beside a half filled form can be kept from throwing it away. Off when not modal. |
| `modal` | `boolean` | `true` | `false` leaves the page behind usable. |
| `initialFocus` | `FocusTarget` |  | The first focusable element unless said. `'content'` is the dialog itself, for a long text. |
| `finalFocus` | `FocusTarget` |  | The trigger unless said, or what had focus before. |
| `messages` | `Partial<CloseMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onOpenChange` | `(open: boolean, details: OpenChangeDetails) => void` |  | Runs when it opens and closes. `details.reason` says what did it: `trigger`, `close`, `confirm`, `escape`, `outside`, `swipe`, `focus` or `code`. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `children` | `OverlaySnippet` |  | The content. |
| `footer` | `OverlaySnippet` |  | The row of buttons, which stays in place while the content scrolls. |
| `trigger` | `TriggerSnippet` |  | The button that opens it. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface CloseMessages {
  close: string;
}

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';

type OverlaySnippet = Snippet<[close: () => void]>;

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## AlertDialog

A question that has to be answered. A press outside does not close it, and Escape is the same as cancel.

```svelte
<script lang="ts">
  import { AlertDialog, Button } from 'flowact/svelte';

  const remove = async () => console.log('deleted');
</script>

<AlertDialog
  title="Delete this project?"
  description="It is deleted for everyone."
  tone="danger"
  onConfirm={remove}
>
  {#snippet trigger(props)}
    <Button tone="danger" {...props}>Delete</Button>
  {/snippet}
</AlertDialog>
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | The heading, which also names it. |
| `description` | `string` | required | What will happen. Read out with the title, so a question always says what it is about. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | A confirm button for something that is hard to undo. |
| `onConfirm` | `() => unknown` |  | Runs before the dialog closes. While a promise runs the button is busy; if it fails the dialog stays open. |
| `initialFocus` | `FocusTarget` |  | Cancel unless said. |
| `finalFocus` | `FocusTarget` |  | What gets focus on closing. The trigger unless said. |
| `messages` | `Partial<AlertDialogMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onOpenChange` | `(open: boolean, details: OpenChangeDetails) => void` |  | Runs when it opens and closes. `details.reason` says what did it: `trigger`, `close`, `confirm`, `escape`, `outside`, `swipe`, `focus` or `code`. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `trigger` | `TriggerSnippet` |  | The button that opens it. |
| `children` | `Snippet` |  | The content. |
| `media` | `Snippet` |  | A picture or an icon above the title. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface AlertDialogMessages {
  cancel: string;
  confirm: string;
}

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## Sheet

A window held against one side of the screen.

```svelte
<script lang="ts">
  import { Button, Sheet, Text } from 'flowact/svelte';

  let open = $state(false);
</script>

<Button onPress={() => (open = true)}>Filters</Button>
<Sheet title="Filters" side="end" open={open} onOpenChange={(next) => (open = next)}>
  <Text>Choose what the list shows.</Text>
</Sheet>
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | Names the dialog. `hideTitle` keeps the name and takes it off the screen. |
| `side` | `'start' \| 'end' \| 'top' \| 'bottom'` | `'end'` | `end` unless said. |
| `hideTitle` | `boolean` | `false` | Takes the title off the screen and keeps it as the name. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `size` | `'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Height and text size. Controls of one size line up. |
| `closeButton` | `boolean` | `true` | The button in the corner. On unless `false`. |
| `closeOnOutsidePress` | `boolean` | `true` | On unless `false`, so a press beside a half filled form can be kept from throwing it away. Off when not modal. |
| `modal` | `boolean` | `true` | `false` leaves the page behind usable. |
| `initialFocus` | `FocusTarget` |  | The first focusable element unless said. `'content'` is the dialog itself, for a long text. |
| `finalFocus` | `FocusTarget` |  | The trigger unless said, or what had focus before. |
| `messages` | `Partial<CloseMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onOpenChange` | `(open: boolean, details: OpenChangeDetails) => void` |  | Runs when it opens and closes. `details.reason` says what did it: `trigger`, `close`, `confirm`, `escape`, `outside`, `swipe`, `focus` or `code`. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `children` | `OverlaySnippet` |  | The content. |
| `footer` | `OverlaySnippet` |  | The row of buttons, which stays in place while the content scrolls. |
| `trigger` | `TriggerSnippet` |  | The button that opens it. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface CloseMessages {
  close: string;
}

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';

type OverlaySnippet = Snippet<[close: () => void]>;

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## Popover

A small task beside its trigger.

```svelte
<script lang="ts">
  import { Button, Popover, Text } from 'flowact/svelte';
</script>

<Popover title="Share" arrow>
  {#snippet trigger(props)}
    <Button {...props}>Share</Button>
  {/snippet}
  {#snippet children(close)}
    <Text>Anyone with the link can read it.</Text>
    <Button onPress={close}>Done</Button>
  {/snippet}
</Popover>
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` |  | Names the popover. Without one, give it an `aria-label`. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `arrow` | `boolean` | `false` | Draws a small arrow towards what it belongs to. |
| `anchor` | `OverlayAnchor` |  | Stands beside this instead of the trigger. |
| `width` | `'trigger'` |  | `'trigger'` makes it as wide as the trigger, or the anchor. The width is `--anchor-width` in CSS. |
| `modal` | `boolean` | `false` | Keeps focus inside and the page behind out of reach. |
| `closeButton` | `boolean` | `false` | The button in the corner. |
| `initialFocus` | `FocusTarget` |  | What gets focus on opening. The first focusable element unless said. |
| `finalFocus` | `FocusTarget` |  | What gets focus on closing. The trigger unless said. |
| `messages` | `Partial<CloseMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onOpenChange` | `(open: boolean, details: OpenChangeDetails) => void` |  | Runs when it opens and closes. `details.reason` says what did it: `trigger`, `close`, `confirm`, `escape`, `outside`, `swipe`, `focus` or `code`. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'bottom'` | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` |  | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| `trigger` | `TriggerSnippet` |  | The button that opens it. |
| `aria-label` | `string \| null` |  | Defines a string value that labels the current element. |
| `aria-labelledby` | `string \| null` |  | Identifies the element (or elements) that labels the current element. |
| `children` | `OverlaySnippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type OverlayAnchor = string | HTMLElement | { x: number; y: number } | { getBoundingClientRect: () => DOMRect };

type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface CloseMessages {
  close: string;
}

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;

type OverlaySnippet = Snippet<[close: () => void]>;
```

## Tooltip

A few words about its trigger, on hover and on keyboard focus. Attributes go to the trigger, so a tooltip can be the `trigger` of another overlay: `<Dialog trigger={<Tooltip text="Share" trigger={<IconButton …/>} />}>`.

```svelte
<script lang="ts">
  import { Button, Tooltip } from 'flowact/svelte';
</script>

<Tooltip text="Saves every change" shortcut="mod+s">
  {#snippet trigger(props)}
    <Button {...props}>Save</Button>
  {/snippet}
</Tooltip>
```

| prop | type | default | what it does |
|---|---|---|---|
| `text` | `string` | required | Plain words. A link or a button in a tooltip cannot be reached: use a Popover. |
| `trigger` | `TriggerSnippet` | required | The button that opens it. |
| `purpose` | `'name' \| 'description'` |  | `name` names the trigger, for a button that is only an icon. `description` adds to the name it has. Told from the trigger unless said. |
| `delay` | `number` | `600` | Milliseconds the pointer rests before it opens. 600 unless said, and none right after a neighbour's tooltip. |
| `closeDelay` | `number` |  | Milliseconds until it closes once the pointer has left. |
| `arrow` | `boolean` | `false` | Draws a small arrow towards what it belongs to. |
| `shortcut` | `string` |  | Shown beside the text and told to screen readers, like `mod+s`. The app handles the keys. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` |  | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## Drawer

A Sheet that is dragged: shut, or from one size to the next.

```svelte
<script lang="ts">
  import { Button, Drawer, Text } from 'flowact/svelte';
</script>

<Drawer title="Filters">
  {#snippet trigger(props)}
    <Button {...props}>Filters</Button>
  {/snippet}
  {#snippet footer(close)}
    <Button variant="primary" onPress={close}>Show results</Button>
  {/snippet}
  <Text>Drag it down to close it.</Text>
</Drawer>
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | Names the drawer. `hideTitle` keeps the name and takes it off the screen. |
| `hideTitle` | `boolean` | `false` | Takes the title off the screen and keeps it as the name. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `side` | `'start' \| 'end' \| 'top' \| 'bottom'` | `'bottom'` | `bottom` unless said. `start` and `end` follow the writing direction. |
| `size` | `'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Height and text size. Controls of one size line up. |
| `snapPoints` | `readonly DrawerSnapPoint[]` |  | Where it can rest. With more than one, dragging and the handle go from one to the next. |
| `snapPoint` | `DrawerSnapPoint` |  | The height it rests at, when the app holds it. |
| `defaultSnapPoint` | `DrawerSnapPoint` |  | The height it opens at. |
| `onSnapPointChange` | `(snapPoint: DrawerSnapPoint) => void` |  | Runs when it comes to rest at another height. |
| `modalAbove` | `DrawerSnapPoint` |  | At this snap point and below, the page behind stays usable. |
| `handle` | `boolean` | `true` | The bar at the edge. On unless `false`. |
| `closeButton` | `boolean` | `false` | Off unless said: a drawer is dragged shut. |
| `closeOnOutsidePress` | `boolean` |  | Whether a press beside it closes it. |
| `dismissible` | `boolean` | `true` | `false` keeps Escape, a drag and a press outside from closing it, and tells `onDismissAttempt`. |
| `onDismissAttempt` | `() => void` |  | Runs when someone tries to close a drawer that is not `dismissible`. |
| `modal` | `boolean` | `true` | `false` leaves the page behind usable. |
| `initialFocus` | `FocusTarget` |  | What gets focus on opening. The first focusable element unless said. |
| `finalFocus` | `FocusTarget` |  | What gets focus on closing. The trigger unless said. |
| `messages` | `Partial<DrawerMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onOpenChange` | `(open: boolean, details: OpenChangeDetails) => void` |  | Runs when it opens and closes. `details.reason` says what did it: `trigger`, `close`, `confirm`, `escape`, `outside`, `swipe`, `focus` or `code`. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `children` | `OverlaySnippet` |  | The content. |
| `footer` | `OverlaySnippet` |  | The row of buttons, which stays in place while the content scrolls. |
| `trigger` | `TriggerSnippet` |  | The button that opens it. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type DrawerSnapPoint = number | 'content' | `${number}px` | `${number}rem` | `${number}%`;

type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface DrawerMessages extends CloseMessages {
  /** The name of the handle, which is a button when there is more than one snap point. */
  resize: string;
}

interface CloseMessages {
  close: string;
}

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';

type OverlaySnippet = Snippet<[close: () => void]>;

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## HoverCard

A preview of what a link points to. `trigger` is that link.

```svelte
<script lang="ts">
  import { HoverCard, Link, Text } from 'flowact/svelte';
</script>

<HoverCard>
  {#snippet trigger(props)}
    <Link href="/people/ada" {...props}>Ada</Link>
  {/snippet}
  <Text>Draws calendars. Joined in March.</Text>
</HoverCard>
```

| prop | type | default | what it does |
|---|---|---|---|
| `trigger` | `TriggerSnippet` | required | The button that opens it. |
| `delay` | `number` |  | Milliseconds the pointer rests on the trigger before it opens. |
| `closeDelay` | `number` |  | Milliseconds until it closes once the pointer has left. |
| `arrow` | `boolean` | `false` | Draws a small arrow towards what it belongs to. |
| `disabled` | `boolean` | `false` | Keeps it shut. The trigger stays a link. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` |  | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` |  | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## Tour

Leads through a screen one part at a time, for a first visit or a new feature. Each step stands beside its part, which stays lit while the rest of the page is dimmed.

```svelte
<script lang="ts">
  import { Button, ButtonGroup, Tour } from 'flowact/svelte';

  const steps = [
    { target: '#tour-new', title: 'Start here', description: 'Every order begins with this button.' },
    { target: '#tour-export', title: 'Take it with you', description: 'A file with the orders you see.' },
    { title: 'That is all' },
  ];
  let open = $state(false);
</script>

<ButtonGroup aria-label="Orders">
  <Button id="tour-new">New order</Button>
  <Button id="tour-export">Export</Button>
</ButtonGroup>
<Button variant="ghost" onPress={() => (open = true)}>Show me around</Button>
<Tour {steps} bind:open />
```

| prop | type | default | what it does |
|---|---|---|---|
| `steps` | `readonly TourStep[]` | required | The parts to show, in order. One without a target, or whose target is not on the page, stands in the middle of the screen. |
| `step` | `number` |  | The step on screen, from 0, when the app holds it. |
| `defaultStep` | `number` | `0` | Where it starts, when the component holds it. Opened again, it starts there again. |
| `onStepChange` | `(step: number) => void` |  | Runs when it goes to another step. |
| `onFinish` | `() => void` |  | Runs when the last step is done, before it closes. Leaving early only closes it. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `messages` | `Partial<TourMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

The page goes to a target that is out of sight. Tab stays in the step, Escape or the button in the corner ends the tour, and a press beside it does nothing. Each next step is read out.

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface TourStep {
  /** What the step is about: a selector, an element, or a function that finds one. */
  readonly target?: FocusTarget;
  readonly title: string;
  readonly description?: string;
  readonly side?: 'top' | 'bottom' | 'start' | 'end';
  readonly align?: 'start' | 'center' | 'end';
}

type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface TourMessages {
  previous: string;
  next: string;
  /** The button of the last step. */
  done: string;
  /** The name of the button that leaves the tour. */
  close: string;
  progress: (step: number, count: number) => string;
}
```

## FloatingPanel

A window that stays over the page while the page is used, such as notes, a chat, or the details of what is selected. It is moved by its head and sized by its corner.

```svelte
<script lang="ts">
  import { Button, FloatingPanel, Textarea } from 'flowact/svelte';
</script>

<FloatingPanel title="Notes">
  {#snippet trigger(props)}
    <Button {...props}>Notes</Button>
  {/snippet}
  <Textarea aria-label="Notes" rows={4} defaultValue="Ask the glazier for a second price." />
</FloatingPanel>
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | Names the panel. It is also what the panel is dragged by. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `defaultPlace` | `Partial<FloatingPlace>` |  | Where it opens first. What is left out follows: the bottom corner at the end side, 360 px wide, as high as its content. Opened again, it stands where it was left. |
| `onPlaceChangeEnd` | `(place: FloatingPlace) => void` |  | Runs once a move or a resize ends, for an app that keeps the place. |
| `resizable` | `boolean` | `true` | The corner that sizes it. On unless `false`. |
| `minWidth` | `number` | `200` | The narrowest it gets, in px. |
| `minHeight` | `number` | `120` | The lowest it gets, in px. |
| `initialFocus` | `FocusTarget` |  | The first focusable element unless said. `'content'` is the panel itself. |
| `finalFocus` | `FocusTarget` |  | The trigger unless said, or what had focus before. |
| `messages` | `Partial<FloatingPanelMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onOpenChange` | `(open: boolean, details: OpenChangeDetails) => void` |  | Runs when it opens and closes. `details.reason` says what did it. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `children` | `OverlaySnippet` |  | The content. |
| `footer` | `OverlaySnippet` |  | The row of buttons, which stays in place while the content scrolls. |
| `trigger` | `TriggerSnippet` |  | The button that opens it. |

The arrow keys on the dots beside its name move it, and those on its corner size it, by 10 px or by 50 px with Shift. Escape during a drag puts it back. It never leaves the window of the browser.

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface FloatingPlace {
  /** From the start side: the left, and the right in right-to-left text. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface FloatingPanelMessages {
  close: string;
  /** The name of the handle that moves the panel. */
  move: string;
  /** The name of the handle that sizes it. */
  resize: string;
  /** Tells how to use a handle. */
  hint: string;
  /** Read out after a key moved or sized it. */
  placed: (place: FloatingPlace) => string;
}

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';

type OverlaySnippet = Snippet<[close: () => void]>;

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## Tabs

Shows one part of a page at a time, by its tab.

The row of tabs from `items`, and a `TabPanel` for each as its children.

```svelte
<script lang="ts">
  import { TabPanel, Tabs } from 'flowact/svelte';

  const tabs = [
    { value: 'plan', label: 'Plan' },
    { value: 'files', label: 'Files', count: 3 },
  ];
  let tab = $state('plan');
</script>

<Tabs label="Project" items={tabs} value={tab} onChange={(next) => (tab = next)}>
  <TabPanel value="plan">The plan</TabPanel>
  <TabPanel value="files">Three files</TabPanel>
</Tabs>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TabItem<IconSource>[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the row of tabs. |
| `value` | `string \| null` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string` |  | The first tab that can be chosen, unless said. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `activation` | `'automatic' \| 'manual'` | `'automatic'` | `manual` waits for Enter or Space, for a panel that takes time to load. |
| `keepMounted` | `boolean` | `false` | Keeps the panels nobody sees in the page, so what was typed in them stays. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last tab to the first. True unless said. |
| `variant` | `'pill' \| 'underline'` |  | Without one the theme decides. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

### TabPanel

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string` | required | The `value` of the tab it belongs to. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface TabItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly count?: number | string;
  readonly disabled?: boolean;
}

type IconSource = string | Component;
```

## TabNav

Links that look like tabs, for parts of a page with addresses of their own.

```svelte
<script lang="ts">
  import { TabNav } from 'flowact/svelte';

  const pages = [
    { value: 'board', label: 'Board', href: '/board' },
    { value: 'list', label: 'List', href: '/list' },
  ];
</script>

<TabNav label="Pages" items={pages} value="board" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TabNavItem<IconSource>[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the navigation. |
| `value` | `string \| null` | required | The page the app is on. |
| `onNavigate` | `(value: string, event: MouseEvent) => void` |  | Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. |
| `variant` | `'pill' \| 'underline'` |  | Without one the theme decides. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface TabNavItem<Icon = string> extends TabItem<Icon> {
  readonly href: string;
}

interface TabItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly count?: number | string;
  readonly disabled?: boolean;
}

type IconSource = string | Component;
```

## TableOfContents

Links to the headings of a long page, with the one the reader is at marked. It reads the headings by itself.

```svelte
<script lang="ts">
  import { TableOfContents } from 'flowact/svelte';
</script>

<TableOfContents target="#how-to" />
<article id="how-to">
  <h2>Measure</h2>
  <p>Take the height at both sides.</p>
  <h2>Cut</h2>
  <p>Leave the width of the saw.</p>
  <h3>The corners</h3>
  <p>Forty five degrees, all four.</p>
</article>
```

| prop | type | default | what it does |
|---|---|---|---|
| `target` | `string \| HTMLElement` | `'main'` | The element whose headings are read: a selector or the element. Without a `main` it is the whole page. |
| `headings` | `string` | `'h2, h3'` | Which headings, as a selector. |
| `items` | `readonly ContentsItem[]` |  | The rows, when the app knows them. Then a server can draw them too, and no heading is read. |
| `offset` | `number` | `0` | How far from the top a heading counts as reached, and stops after a press: the height of a header that stays. |
| `label` | `string` | `'On this page'` | The accessible name of the navigation. |
| `onNavigate` | `(id: string, event: MouseEvent) => void` |  | Runs on a plain press. Call `event.preventDefault()` to scroll in the app's own way. |

A heading without an `id` gets one from its words. The list follows headings that come, go, and change. For a smooth way to the heading set `scroll-behavior` on the page, inside `@media (prefers-reduced-motion: no-preference)`. To keep the list in sight give it `position: sticky`.

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface ContentsItem {
  /** The `id` of its heading. */
  readonly id: string;
  readonly label: string;
  /** 0 is the outermost, and each step sets it further in. 0 unless said. */
  readonly depth?: number;
}
```

## Breadcrumb

Where the page stands in the app. Draws `nav`, or the element `as` names.

```svelte
<script lang="ts">
  import { Breadcrumb, BreadcrumbItem, BreadcrumbList } from 'flowact/svelte';
</script>

<Breadcrumb>
  <BreadcrumbList>
    <BreadcrumbItem><a href="/projects">Projects</a></BreadcrumbItem>
    <BreadcrumbItem><span aria-current="page">Site build</span></BreadcrumbItem>
  </BreadcrumbList>
</Breadcrumb>
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name of the navigation. "Breadcrumb" unless said. |
| `children` | `Snippet` |  | The content. |

### BreadcrumbList

The list of steps. Draws `ol`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### BreadcrumbItem

One step. The last one takes `aria-current="page"`. Draws `li`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Pagination

Buttons for the pages of a long list, with the far ones folded into dots.

```svelte
<script lang="ts">
  import { Pagination } from 'flowact/svelte';

  let page = $state(1);
</script>

<Pagination page={page} onPageChange={(next) => (page = next)} total={95} pageSize={10} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `page` | `number` |  | The current page, from 1. Leave it out to let the component keep it, from `defaultPage`. |
| `defaultPage` | `number` |  | The page it starts on, from 1. |
| `total` | `number` |  | How many items there are, with `pageSize`. Or give `pageCount`. |
| `pageSize` | `number` | `10` | Default: 10. |
| `pageCount` | `number` |  | The number of pages, instead of `total` and `pageSize`. |
| `siblings` | `number` | `1` | Pages on each side of the current one. Default: 1. |
| `boundaries` | `number` | `1` | Pages that always show at each end. Default: 1. |
| `showEnds` | `boolean` | `false` | Adds the buttons to the first and the last page. |
| `iconOnly` | `boolean` | `false` | Leaves the words out of the previous and next buttons. Their names stay. |
| `getHref` | `(page: number) => string` |  | The address of a page. With it the pages are links, without it buttons. |
| `onNavigate` | `(page: number, event: Event) => void` |  | Runs on a plain press of a page that has an address. Call `event.preventDefault()` and hand the address to a router. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `messages` | `Partial<PaginationMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onPageChange` | `(page: number) => void` |  | Runs with the new page. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface PaginationMessages {
  /** Name of the landmark. An `aria-label` on the component wins. */
  label: string;
  page: (page: number) => string;
  first: string;
  /** Name of the button. `previousText` is what shows, and has to be part of it. */
  previous: string;
  previousText: string;
  next: string;
  nextText: string;
  last: string;
  /** Read out after the page changed. */
  status: (page: number, pageCount: number) => string;
}
```

## Link

A link in a text. Draws `a`, or the element `as` names.

```svelte
<script lang="ts">
  import { Link, Text } from 'flowact/svelte';
</script>

<Text>
  Read the <Link href="/guide">guide</Link> first.
</Text>
```

| prop | type | default | what it does |
|---|---|---|---|
| `underline` | `'always' \| 'hover' \| 'none'` |  | When the line under it shows. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Stepper

Shows the steps of a task, and which one a person is at.

The row of steps from `items`, and a `StepPanel` for each as its children.

```svelte
<script lang="ts">
  import { StepPanel, Stepper } from 'flowact/svelte';

  const steps = [
    { value: 'address', label: 'Address' },
    { value: 'payment', label: 'Payment' },
  ];
  let step = $state<string | null>('address');
</script>

<Stepper label="Order" items={steps} controls value={step} onChange={(next) => (step = next)}>
  <StepPanel value="address">Where it ships</StepPanel>
  <StepPanel value="payment">How you pay</StepPanel>
</Stepper>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly StepItem<IconSource>[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name. |
| `value` | `string \| null` |  | The current step. |
| `defaultValue` | `string` |  | The first step, unless said. |
| `onChange` | `(value: string) => void` |  | An app that keeps the old value keeps the step, to check its fields first for instance. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `linear` | `boolean` | `true` | False lets people take the steps in any order. |
| `clickable` | `boolean` | `true` | False draws the steps without buttons, for one that only shows how far it is. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last step to the first. True unless said. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `labelPlacement` | `'end' \| 'bottom'` |  | `bottom` puts the text under the mark, in a horizontal stepper. |
| `controls` | `boolean` | `false` | Adds a Back and a Next button under the content. |
| `keepMounted` | `boolean` | `false` | Keeps the content of the other steps in the page, so what was typed in it stays. |
| `messages` | `Partial<StepperMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `children` | `Snippet` |  | The content. |

### StepPanel

The content of the step with the same `value`.

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string` | required | The `value` of the step it belongs to. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface StepItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  /** Instead of the number. */
  readonly icon?: Icon;
  /** Done although it comes after the current step, so people may go past it. Steps before the current one are done without it. */
  readonly completed?: boolean;
  /** Something in the step is wrong. */
  readonly invalid?: boolean;
  readonly optional?: boolean;
  readonly loading?: boolean;
  readonly disabled?: boolean;
}

type IconSource = string | Component;

interface StepperMessages {
  completed: string;
  invalid: string;
  optional: string;
  loading: string;
  previous: string;
  next: string;
}
```

## TreeView

Rows inside rows, to open and to pick, such as folders and files.

```svelte
<script lang="ts">
  import { TreeView } from 'flowact/svelte';

  const files = [
    { value: 'src', label: 'src', children: [{ value: 'app', label: 'app.ts' }] },
    { value: 'readme', label: 'readme.md' },
  ];
  let open = $state<readonly string[]>(['src']);
</script>

<TreeView label="Files" items={files} expanded={open} onExpandedChange={(next) => (open = next)} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TreeViewItem<IconSource>[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name. |
| `selection` | `'single' \| 'multiple' \| 'none'` | `'single'` | `none` is for a tree of links, of actions or of checkboxes alone. `single` unless said. |
| `value` | `readonly string[]` |  | The selected values, one at most unless `multiple`. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string[]) => void` |  | Runs with the new value. |
| `activation` | `'automatic' \| 'manual'` | `'manual'` | `automatic` selects as the arrow keys move, with one item selectable. |
| `checkable` | `boolean` | `false` | Gives every item a checkbox, apart from the selection. |
| `checked` | `readonly string[]` |  | Whether it is on, when the app holds it. |
| `defaultChecked` | `readonly string[]` |  | Whether it starts on, when the component holds it. |
| `onCheckedChange` | `(checked: string[]) => void` |  | Runs with every checked value. |
| `checkStrategy` | `'leaf' \| 'trunk' \| 'branch' \| 'independent'` | `'leaf'` | What `checked` lists: the leaves, the outermost whole branches, every whole branch and leaf, or each item for itself without passing it on. `leaf` unless said. |
| `expanded` | `readonly string[]` |  | The open branches, when the app holds them. |
| `defaultExpanded` | `readonly string[]` |  | The branches that start open. |
| `onExpandedChange` | `(expanded: string[]) => void` |  | Runs with what is open now. |
| `expandOnPress` | `boolean` | `true` | False leaves opening a branch to its arrow and the keys. |
| `loadChildren` | `(value: string, options: { signal: AbortSignal }) => void \| Promise<unknown>` |  | Runs when a branch with an empty list opens. Put its children into `items`, then let the promise end. |
| `current` | `string \| null` |  | The page the app is on, for a tree of links. |
| `onAction` | `(value: string, event: Event \| undefined) => void` |  | Runs on a press or Enter, also on a link: call `event.preventDefault()` and hand the address to a router. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `keepMounted` | `boolean` | `false` | Keeps closed branches in the page. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `lines` | `boolean` | `false` | Draws a line down each open branch. |
| `name` | `string` |  | The name the values submit under: the checked ones with `checkable`, or else the selected ones. |
| `messages` | `Partial<TreeViewMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface TreeViewItem<Icon = string> {
  /** Unique in the whole tree. */
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
  /** Makes the item a link. */
  readonly href?: string;
  /** Left out for a leaf. An empty list is a branch, whose children `loadChildren` brings. */
  readonly children?: readonly TreeViewItem<Icon>[];
}

type IconSource = string | Component;

interface TreeViewMessages {
  /** Said only where the screen reader does not say it by itself. */
  expanded: string;
  collapsed: string;
  loading: (label: string) => string;
  /** Said when the children did not come. */
  loadFailed: (label: string) => string;
  /** Shown beside the label of such a branch. */
  failed: string;
}
```

## SkipLink

The first thing in the page: seen once it has focus, it takes the keyboard to `target`.

```svelte
<script lang="ts">
  import { SkipLink } from 'flowact/svelte';
</script>

<SkipLink target="content" />
<main id="content">The page</main>
```

| prop | type | default | what it does |
|---|---|---|---|
| `target` | `string` | required | The id of the element to go to. |
| `messages` | `Partial<SkipLinkMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface SkipLinkMessages {
  /** Shown unless the link has content of its own. */
  skip: string;
}
```

## Sidebar

The navigation of an app beside its content.

```svelte
<script lang="ts">
  import { Sidebar, SidebarTrigger, type SidebarEntry } from 'flowact/svelte';

  const pages: readonly SidebarEntry[] = [
    { value: 'home', label: 'Home', href: '/' },
    { value: 'inbox', label: 'Inbox', href: '/inbox', badge: 12 },
  ];
  let page = $state('home');
</script>

<Sidebar label="Main" items={pages} value={page}>
  <main>
    <SidebarTrigger />
    The page
  </main>
</Sidebar>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly SidebarEntry<IconSource>[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the navigation. |
| `value` | `string \| null` |  | The page the app is on. The rows above it unfold. |
| `onNavigate` | `(value: string, event: Event) => void` |  | Runs on a plain press of a link. Call `event.preventDefault()` and hand the address to a router. |
| `side` | `'start' \| 'end'` | `'start'` | `start` unless said. For one on each side, put one Sidebar inside the other. |
| `variant` | `'plain' \| 'floating' \| 'inset'` |  | `floating` is a card beside the content, `inset` makes the content the card. |
| `collapse` | `'icon' \| 'hide' \| 'none'` | `'icon'` | What closing leaves: its icons, nothing, or `none` for one that does not close. `icon` unless said. |
| `open` | `boolean` |  | The app remembers it, if it is to be remembered. |
| `defaultOpen` | `boolean` | `true` | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `expanded` | `Readonly<Record<string, boolean>>` |  | Which rows and groups a person folded or unfolded, by value. The rest follow `value` and `defaultExpanded`. |
| `defaultExpanded` | `Readonly<Record<string, boolean>>` |  | The groups that start open or closed, by value. |
| `onExpandedChange` | `(expanded: Record<string, boolean>) => void` |  | Runs with what is open now. |
| `resizable` | `boolean` | `false` | Shows a handle at its edge, for the pointer and the arrow keys. |
| `width` | `number` | `256` | In px. 256 unless said. |
| `defaultWidth` | `number` |  | The width it starts with, in px. |
| `onWidthChange` | `(width: number) => void` |  | Runs with the width a drag or a key gave it. |
| `minWidth` | `number` |  | 200 and 480 unless said. |
| `maxWidth` | `number` |  | The widest a drag makes it, in px. |
| `sheetBelow` | `number` | `768` | Below this window width in px it opens over the page, as a Sheet. 768 unless said, 0 for never. |
| `shortcut` | `string \| false` | `mod+b` | Opens and closes it from anywhere on the page. `mod+b` unless said, and none for one at the end. |
| `loading` | `boolean` | `false` | Draws grey rows while the entries are on their way. |
| `messages` | `Partial<SidebarMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `header` | `Snippet<[state: SidebarState]>` |  | Above the rows, and staying there. `open` says whether there is room for more than an icon. |
| `footer` | `Snippet<[state: SidebarState]>` |  | Below them. |
| `extra` | `Snippet<[state: SidebarState]>` |  | After the last row, scrolling with them. |
| `children` | `Snippet` |  | What stands beside the sidebar. |

### SidebarTrigger

Opens and closes the Sidebar it stands in, from anywhere in its content. With one inside another, `side` says which.

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `loading` | `boolean` |  | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `side` | `'start' \| 'end'` |  | Which Sidebar it opens, where one stands inside the other. The nearest unless said. |
| `label` | `string` |  | The accessible name, for a button that is only an icon. |
| `onPress` | `() => void` |  | Runs on a click, a tap, Enter and Space. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type SidebarEntry<Icon = string> = SidebarItem<Icon> | SidebarGroup<Icon> | SidebarSeparator;

interface SidebarItem<Icon = string> {
  readonly type?: 'item';
  /** What `value`, `expanded` and `onNavigate` call it. */
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly href?: string;
  readonly target?: string;
  readonly badge?: string | number;
  readonly disabled?: boolean;
  readonly action?: SidebarAction;
  /** Rows under this one. They fold, and stand in a menu beside a sidebar that shows icons alone. */
  readonly items?: readonly SidebarItem<Icon>[];
  readonly defaultExpanded?: boolean;
  /** For a row that is not a page. */
  readonly onSelect?: () => void;
}

interface SidebarAction {
  readonly label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup. Dots unless said. */
  readonly icon?: string;
  readonly onPress?: () => void;
  readonly items?: readonly MenuEntry[];
  /** Hides it until the pointer or focus is on the row. It always shows on touch. */
  readonly quiet?: boolean;
}

type MenuEntry = MenuActionEntry | MenuCheckboxEntry | MenuRadioEntry | MenuGroupEntry | MenuSubmenuEntry | MenuSeparatorEntry;

interface MenuActionEntry extends MenuItemContent {
  type?: 'item';
  /** What the menu's `onSelect` is told. The label unless said. */
  value?: string;
  tone?: 'danger';
  /** Makes the row a real link. */
  href?: string;
  target?: string;
  /** `false` keeps the menu open. */
  closeOnSelect?: boolean;
  /** `event.preventDefault()` keeps the menu open, and a link from being followed. While a returned promise runs the row is busy. */
  onSelect?: (event: Event) => unknown;
}

interface MenuItemContent {
  label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup, as in an icon set of flowact/theme. */
  icon?: string;
  /** Shown at the end of the row and told to screen readers, like `mod+s`. The app handles the keys. */
  shortcut?: string;
  disabled?: boolean;
}

interface MenuCheckboxEntry extends MenuItemContent {
  type: 'checkbox';
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  closeOnSelect?: boolean;
}

interface MenuRadioEntry {
  type: 'radio';
  /** The name of the group. */
  label?: string;
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  items: readonly MenuRadioOption[];
  closeOnSelect?: boolean;
}

interface MenuRadioOption extends MenuItemContent {
  value: string;
}

interface MenuGroupEntry {
  type: 'group';
  label?: string;
  items: readonly MenuEntry[];
}

interface MenuSubmenuEntry extends Omit<MenuItemContent, 'shortcut'> {
  type: 'submenu';
  items: readonly MenuEntry[];
}

interface MenuSeparatorEntry {
  type: 'separator';
}

interface SidebarGroup<Icon = string> {
  readonly type: 'group';
  readonly label: string;
  /** What `expanded` calls it. The label unless said. */
  readonly value?: string;
  readonly items: readonly SidebarItem<Icon>[];
  /** Makes the label a button that folds the group. Unfolded at first unless `defaultExpanded` is `false`. */
  readonly collapsible?: boolean;
  readonly defaultExpanded?: boolean;
  readonly action?: SidebarAction;
}

interface SidebarSeparator {
  readonly type: 'separator';
}

type IconSource = string | Component;

interface SidebarMessages {
  /** The name of the button that opens and closes it. */
  toggle: string;
  /** The name of the handle at its edge. */
  resize: string;
  /** The name of the button that unfolds a row that is a link too. */
  expand: (label: string) => string;
  loading: string;
  /** The name of the button that closes it on a narrow screen. */
  close: string;
}

interface SidebarState {
  /** Whether the whole of it shows. On a narrow screen, whether its sheet is open. */
  readonly open: boolean;
  /** Whether it opens over the page. */
  readonly narrow: boolean;
}
```

## NavigationMenu

The links of a site, some with a panel under them.

```svelte
<script lang="ts">
  import { NavigationMenu, type NavigationMenuItem } from 'flowact/svelte';

  const sites: readonly NavigationMenuItem[] = [
    { value: 'home', label: 'Overview', href: '/' },
    { value: 'products', label: 'Products', links: [{ value: 'grid', label: 'Grid', href: '/grid', description: 'Tables that edit' }] },
  ];
</script>

<NavigationMenu label="Site" items={sites} value="home" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly NavigationMenuItem<IconSource>[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the navigation. |
| `value` | `string \| null` |  | The page the app is on. |
| `onNavigate` | `(value: string, event: Event) => void` |  | Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `collapseBelow` | `number` | `640` | Below this window width in px the row becomes a column whose panels unfold in place. 640 unless said, 0 for never. |
| `openOnHover` | `boolean` | `true` | `false` opens panels on a press alone. |
| `delay` | `number` |  | Milliseconds the pointer rests on a button before its panel opens. |
| `closeDelay` | `number` |  | Milliseconds until it closes once the pointer has left. |
| `align` | `'start' \| 'center' \| 'end'` |  | Where the panel stands along its button. |
| `indicator` | `boolean` | `false` | A line under the open item, or the current one. |
| `messages` | `Partial<NavigationMenuMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `panel` | `Snippet<[item: NavigationMenuItem]>` |  |  |

### NavigationMenuLink

A link of a panel the app draws. Following it closes the panel. Its children stand in for `label` and `description`.

| prop | type | default | what it does |
|---|---|---|---|
| `href` | `string` | required | The address. |
| `value` | `string` |  | What `value` and `onNavigate` of the menu call it. The address unless said. |
| `label` | `string` |  | The visible name. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `icon` | `IconSource` |  | SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface NavigationMenuItem<Icon = string> {
  readonly label: string;
  /** What `value`, `onNavigate` and an own panel call it. The address or the label unless said. */
  readonly value?: string;
  readonly href?: string;
  readonly target?: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
  /** The links of its panel. */
  readonly links?: readonly NavigationLink<Icon>[];
  /** How many columns of links. 1 unless said. */
  readonly columns?: 1 | 2 | 3;
  /** The app draws the panel, or puts more into it than `links`. */
  readonly panel?: boolean;
}

interface NavigationLink<Icon = string> {
  readonly label: string;
  readonly href: string;
  /** What `value` and `onNavigate` call it. The address unless said. */
  readonly value?: string;
  readonly description?: string;
  readonly icon?: Icon;
  readonly target?: string;
}

type IconSource = string | Component;

interface NavigationMenuMessages {
  /** The name of the button that opens the panel of an item that is a link too. */
  more: (label: string) => string;
}
```

## Menubar

The menus of an application in a row.

```svelte
<script lang="ts">
  import { Menubar, type MenubarMenu } from 'flowact/svelte';

  const menus: readonly MenubarMenu[] = [
    { label: 'File', items: [{ value: 'new', label: 'New' }, { value: 'open', label: 'Open' }] },
    { label: 'View', items: [{ value: 'zoom', label: 'Zoom in' }] },
  ];
  const choose = (value: string) => console.log(value);
</script>

<Menubar label="Document" menus={menus} onSelect={choose} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `menus` | `readonly MenubarMenu[]` | required | The menus, each with a label and its rows. |
| `label` | `string` | required | The accessible name. |
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in, and the arrow keys with it. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last menu to the first. True unless said. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `onSelect` | `(value: string, item: MenuActionEntry) => void` |  | Every plain row of every menu, after its own `onSelect`. |
| `item` | `Snippet<[item: MenuItemContent]>` |  | Draws the label of a row in the app's own way. `label` stays what typing finds. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface MenubarMenu {
  label: string;
  /** The same rows as in a DropdownMenu. */
  items: readonly MenuEntry[];
  disabled?: boolean;
}

type MenuEntry = MenuActionEntry | MenuCheckboxEntry | MenuRadioEntry | MenuGroupEntry | MenuSubmenuEntry | MenuSeparatorEntry;

interface MenuActionEntry extends MenuItemContent {
  type?: 'item';
  /** What the menu's `onSelect` is told. The label unless said. */
  value?: string;
  tone?: 'danger';
  /** Makes the row a real link. */
  href?: string;
  target?: string;
  /** `false` keeps the menu open. */
  closeOnSelect?: boolean;
  /** `event.preventDefault()` keeps the menu open, and a link from being followed. While a returned promise runs the row is busy. */
  onSelect?: (event: Event) => unknown;
}

interface MenuItemContent {
  label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup, as in an icon set of flowact/theme. */
  icon?: string;
  /** Shown at the end of the row and told to screen readers, like `mod+s`. The app handles the keys. */
  shortcut?: string;
  disabled?: boolean;
}

interface MenuCheckboxEntry extends MenuItemContent {
  type: 'checkbox';
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  closeOnSelect?: boolean;
}

interface MenuRadioEntry {
  type: 'radio';
  /** The name of the group. */
  label?: string;
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  items: readonly MenuRadioOption[];
  closeOnSelect?: boolean;
}

interface MenuRadioOption extends MenuItemContent {
  value: string;
}

interface MenuGroupEntry {
  type: 'group';
  label?: string;
  items: readonly MenuEntry[];
}

interface MenuSubmenuEntry extends Omit<MenuItemContent, 'shortcut'> {
  type: 'submenu';
  items: readonly MenuEntry[];
}

interface MenuSeparatorEntry {
  type: 'separator';
}
```

## Command

A search field over a list of actions and pages that stays open. In a window of its own it is `CommandDialog`.

```svelte
<script lang="ts">
  import { Command, type CommandEntry } from 'flowact/svelte';

  const commands: readonly CommandEntry[] = [
    { value: 'new', label: 'New task', keywords: ['add'] },
    { value: 'theme', label: 'Change theme' },
  ];
  const choose = (value: string) => console.log(value);
</script>

<Command label="Commands" items={commands} onSelect={choose} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly CommandEntry[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the search field and its list. |
| `emptyItems` | `readonly CommandEntry[]` |  | Shown instead of `items` while nothing is typed: recent or suggested rows. |
| `onSelect` | `(value: string, item: CommandItem) => unknown` |  | Every row that ran, after its own `onSelect`. While a returned promise runs the row is busy. |
| `query` | `string` |  | The text in the field, when the app owns it. |
| `defaultQuery` | `string` |  | The text the search field starts with. |
| `onQueryChange` | `(query: string) => void` |  | Runs with the text in the search field. |
| `pages` | `readonly string[]` |  | The open pages, from the first to the one on screen, by the value of the rows that open them. |
| `defaultPages` | `readonly string[]` |  | The pages it starts on. |
| `onPagesChange` | `(pages: string[]) => void` |  | Runs with the pages that are open, the last one in view. |
| `filter` | `'fuzzy' \| 'contains' \| 'startsWith' \| false \| ((item: { label: string; keywords?: readonly string[] }, query: string) => boolean \| number)` | `'fuzzy'` | `fuzzy` unless said: the typed letters in their order. `false` shows `items` as they are, for a list a server filtered. |
| `status` | `'idle' \| 'loading' \| 'error'` |  | Shows that rows are loading, or that they did not come. |
| `onLoadMore` | `() => void` |  | The end of the list was reached, so the app can add more. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last row to the first. True unless said. |
| `messages` | `Partial<CommandMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `footer` | `Snippet` |  | A line under the list. |
| `item` | `Snippet<[item: CommandItem]>` |  | Draws the label of a row in the app's own way. `label` stays what a search finds. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type CommandEntry = CommandItem | CommandGroup | CommandSeparator;

interface CommandItem {
  readonly type?: 'item';
  readonly value: string;
  readonly label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup. */
  readonly icon?: string;
  readonly description?: string;
  /** More words a search finds it by. */
  readonly keywords?: readonly string[];
  /** Shown at the end of the row, and runs it while the Command is in the page, like `mod+p`. */
  readonly shortcut?: string;
  readonly disabled?: boolean;
  /** Makes the row a link. */
  readonly href?: string;
  readonly target?: string;
  /** Opens a page of its own rows instead of running. */
  readonly items?: readonly CommandEntry[];
  /** Before the Command's own `onSelect`. While a returned promise runs the row is busy. */
  readonly onSelect?: () => unknown;
}

interface CommandGroup {
  readonly type: 'group';
  readonly label: string;
  readonly items: readonly CommandItem[];
}

interface CommandSeparator {
  readonly type: 'separator';
}

interface CommandMessages {
  /** The placeholder of the search field. */
  placeholder: string;
  empty: string;
  loading: string;
  error: string;
  /** The name of the button that leaves a page. */
  back: string;
}
```

## CommandDialog

A Command in a window, from a shortcut or a button.

```svelte
<script lang="ts">
  import { Button, CommandDialog, type CommandEntry } from 'flowact/svelte';

  const commands: readonly CommandEntry[] = [{ value: 'new', label: 'New task' }];
  const choose = (value: string) => console.log(value);
</script>

<CommandDialog label="Commands" items={commands} shortcut="mod+k" onSelect={choose}>
  {#snippet trigger(props)}
    <Button {...props}>Search</Button>
  {/snippet}
</CommandDialog>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly CommandEntry[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the search field and its list. |
| `shortcut` | `string \| false` | `'mod+k'` | Opens and closes it from anywhere on the page. `mod+k` unless said. |
| `closeOnSelect` | `boolean` | `true` | `false` keeps it open after a row ran. |
| `emptyItems` | `readonly CommandEntry[]` |  | Shown instead of `items` while nothing is typed: recent or suggested rows. |
| `onSelect` | `(value: string, item: CommandItem) => unknown` |  | Every row that ran, after its own `onSelect`. While a returned promise runs the row is busy. |
| `query` | `string` |  | The text in the field, when the app owns it. |
| `defaultQuery` | `string` |  | The text the search field starts with. |
| `onQueryChange` | `(query: string) => void` |  | Runs with the text in the search field. |
| `pages` | `readonly string[]` |  | The open pages, from the first to the one on screen, by the value of the rows that open them. |
| `defaultPages` | `readonly string[]` |  | The pages it starts on. |
| `onPagesChange` | `(pages: string[]) => void` |  | Runs with the pages that are open, the last one in view. |
| `filter` | `'fuzzy' \| 'contains' \| 'startsWith' \| false \| ((item: { label: string; keywords?: readonly string[] }, query: string) => boolean \| number)` | `'fuzzy'` | `fuzzy` unless said: the typed letters in their order. `false` shows `items` as they are, for a list a server filtered. |
| `status` | `'idle' \| 'loading' \| 'error'` |  | Shows that rows are loading, or that they did not come. |
| `onLoadMore` | `() => void` |  | The end of the list was reached, so the app can add more. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last row to the first. True unless said. |
| `messages` | `Partial<CommandMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `footer` | `Snippet` |  | A line under the list. |
| `trigger` | `TriggerSnippet` |  | The button that opens it. |
| `item` | `Snippet<[item: CommandItem]>` |  | Draws the label of a row in the app's own way. `label` stays what a search finds. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type CommandEntry = CommandItem | CommandGroup | CommandSeparator;

interface CommandItem {
  readonly type?: 'item';
  readonly value: string;
  readonly label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup. */
  readonly icon?: string;
  readonly description?: string;
  /** More words a search finds it by. */
  readonly keywords?: readonly string[];
  /** Shown at the end of the row, and runs it while the Command is in the page, like `mod+p`. */
  readonly shortcut?: string;
  readonly disabled?: boolean;
  /** Makes the row a link. */
  readonly href?: string;
  readonly target?: string;
  /** Opens a page of its own rows instead of running. */
  readonly items?: readonly CommandEntry[];
  /** Before the Command's own `onSelect`. While a returned promise runs the row is busy. */
  readonly onSelect?: () => unknown;
}

interface CommandGroup {
  readonly type: 'group';
  readonly label: string;
  readonly items: readonly CommandItem[];
}

interface CommandSeparator {
  readonly type: 'separator';
}

interface CommandMessages {
  /** The placeholder of the search field. */
  placeholder: string;
  empty: string;
  loading: string;
  error: string;
  /** The name of the button that leaves a page. */
  back: string;
}

type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
```

## Toolbar

Buttons, toggles, menus and fields with one tab stop. `Toggle` and `ToggleGroup` join by themselves.

```svelte
<script lang="ts">
  import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarInput, ToolbarLink, ToolbarSeparator } from 'flowact/svelte';

  const bold = () => console.log('bold');
</script>

<Toolbar label="Text">
  <ToolbarGroup label="Style">
    <ToolbarButton onPress={bold}>Bold</ToolbarButton>
    <ToolbarButton>Italic</ToolbarButton>
  </ToolbarGroup>
  <ToolbarSeparator />
  <ToolbarLink href="/help">Help</ToolbarLink>
  <ToolbarInput label="Find" placeholder="Find" />
</Toolbar>
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name. |
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in, and the arrow keys with it. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last control to the first. True unless said. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `variant` | `'box' \| 'plain'` |  | `box` draws a surface, as the views of this product do. `plain` draws nothing around the controls. |
| `children` | `Snippet` |  | The content. |

### ToolbarGroup

Buttons that belong together.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name of the group. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `children` | `Snippet` |  | The content. |

### ToolbarButton

A Button of the toolbar, and the `trigger` of a menu or a popover in it.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name of a button that is only an icon. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `onPress` | `() => void` |  | Runs on a click, a tap, Enter and Space. |
| `children` | `Snippet` |  | The content. |

### ToolbarSeparator

A line between groups.

### ToolbarLink

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

### ToolbarInput

A text field. The arrow keys leave it only from its ends.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Alert

A message that stays on the page, such as a warning or an error.

`live` reads it out when it appears: `assertive` for an error, `polite` for the rest. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Alert, AlertActions, AlertDescription, AlertTitle, Button } from 'flowact/svelte';
</script>

<Alert tone="warning">
  <AlertTitle>The plan is two days late</AlertTitle>
  <AlertDescription>Move the end date or cut a task.</AlertDescription>
  <AlertActions><Button size="sm">Review</Button></AlertActions>
</Alert>
```

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'danger' \| 'success' \| 'warning' \| 'info'` |  | What the colour means. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it appears. Leave it out for an alert that is there from the start. |
| `children` | `Snippet` |  | The content. |

### AlertTitle

The first line. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### AlertDescription

What happened and what to do. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### AlertActions

The buttons. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Banner

One message for the whole page or app, from edge to edge. For a message inside the page, take an [Alert](#alert). Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Banner, BannerActions, ButtonLink } from 'flowact/svelte';
</script>

<Banner tone="info">
  The office is closed on Friday.
  <BannerActions><ButtonLink size="xs" href="#hours">Opening hours</ButtonLink></BannerActions>
</Banner>
```

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the color means. Gray unless said. |
| `sticky` | `boolean` | `false` | Stays at the top while the page scrolls. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it appears. Leave it out for a banner that is there from the start. |
| `children` | `Snippet` |  | The content. |

### BannerActions

The buttons or links after the text. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Toaster

Where toasts show. Place it once, near the root of the app.

```svelte
<script lang="ts">
  import { Button, Toaster, toast } from 'flowact/svelte';

  const save = () => toast.success('Saved');
</script>

<Button onPress={save}>Save</Button>
<Toaster />
```

| prop | type | default | what it does |
|---|---|---|---|
| `position` | `'top-start' \| 'top-center' \| 'top-end' \| 'bottom-start' \| 'bottom-center' \| 'bottom-end'` | `'bottom-end'` | Default: `bottom-end`. Start and end follow the writing direction. |
| `limit` | `number` | `3` | How many show at once. The rest wait, with their time stopped. Default: 3. |
| `expanded` | `boolean` | `false` | Shows the stack open. Otherwise it opens under the pointer and with keyboard focus in it. |
| `shortcut` | `string \| false` | `'F6'` | The key that moves focus to the newest toast and back, such as `alt+t`; `false` for none. Default: F6. |
| `messages` | `Partial<ToastMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `toaster` | `ToastApi<ToastContent>` |  | A list of toasts of its own, from `createToaster()`. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface ToastMessages {
  /** Name of the region the toasts are in. */
  region: string;
  close: string;
  /** Read out when an action has been busy for a second. */
  pending: string;
}

interface ToastApi<Content = string> {
  /** Shows a toast and gives its id. Callable from any code, also before a `Toaster` is on the page. */
  (title: Content, options?: ToastOptions<Content>): string;
  (options: ToastOptions<Content>): string;
  info(title: Content, options?: ToastOptions<Content>): string;
  success(title: Content, options?: ToastOptions<Content>): string;
  warning(title: Content, options?: ToastOptions<Content>): string;
  danger(title: Content, options?: ToastOptions<Content>): string;
  loading(title: Content, options?: ToastOptions<Content>): string;
  /** One toast that says loading, then success or danger. Closed while loading, it stays closed. Gives its id. */
  promise<Value>(
    promise: Promise<Value> | (() => Promise<Value>),
    messages: { loading: Content | ToastOptions<Content>; success?: ToastMessage<Content, Value>; danger?: ToastMessage<Content, unknown> },
  ): string;
  /** Changes a toast that still shows. False when it is gone. */
  update(id: string, options: ToastOptions<Content>): boolean;
  /** Closes one toast, or all of them without an id. */
  dismiss(id?: string): void;
}

interface ToastOptions<Content = string> {
  /** A toast with this id that still shows is changed instead of a second one added. */
  id?: string;
  title?: Content;
  /** `undefined` in an update takes it away. */
  description?: Content | undefined;
  tone?: ToastTone;
  /**
   * How long it shows, in ms, while nothing pauses it. `Infinity` keeps it until it is closed. Default: the queue's
   * duration, and `Infinity` with an action, which nobody may lose before reading it. A loading toast always stays
   * until its tone changes or it is closed.
   */
  duration?: number;
  /** `undefined` in an update takes it away. How long the toast shows stays as it was. */
  action?: ToastAction<Content> | undefined;
  /** False takes away the close button, Escape and the swipe. `dismiss` and the time still close it. */
  dismissible?: boolean;
  /** Runs once it closes, by whichever way. */
  onDismiss?: () => void;
}

type ToastTone = 'info' | 'success' | 'warning' | 'danger' | 'loading';

interface ToastAction<Content = string> {
  label: Content;
  /** A returned promise keeps the toast open and the button busy until it settles. */
  onPress?: () => unknown;
  /** Makes the action a link. */
  href?: string;
}

type ToastMessage<Content, Value> = Content | ToastOptions<Content> | ((value: Value) => Content | ToastOptions<Content>);

type ToastContent = string | Snippet;
```

## Progress

A bar for work whose end is known, or a moving one without `value`.

```svelte
<script lang="ts">
  import { Progress } from 'flowact/svelte';
</script>

<Progress label="Upload" value={40} showValue />
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | What is progressing. The accessible name, and the text above the bar unless `hideLabel`. |
| `value` | `number \| null` | required | Null while the end is unknown. |
| `max` | `number` | `100` | Default: 100. |
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `hideLabel` | `boolean` | `false` | Takes the label off the screen and keeps it as the name. |
| `showValue` | `boolean` | `false` | Shows the value text beside the label. |
| `formatValue` | `(value: number \| null, max: number) => string` |  | The value text on screen and in a screen reader. Default: a percentage, and none while the end is unknown. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Spinner

Says that something loads. Draws `span`, or the element `as` names.

```svelte
<script lang="ts">
  import { Spinner } from 'flowact/svelte';
</script>

<Spinner label="Loading tasks" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `label` | `string` |  | The accessible name. "Loading" unless said. An empty text hides it, beside words that already say so. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Skeleton

Holds the place of what still loads. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Skeleton, Stack } from 'flowact/svelte';
</script>

<Stack gap={2} aria-busy="true">
  <Skeleton shape="circle" />
  <Skeleton />
  <Skeleton />
</Stack>
```

| prop | type | default | what it does |
|---|---|---|---|
| `shape` | `'text' \| 'circle'` |  | A line of text, a circle or a box. |
| `still` | `boolean` |  | Stops the shimmer. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Empty

What a list shows while there is nothing in it. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Button, Empty, EmptyActions, EmptyDescription, EmptyIcon, EmptyTitle } from 'flowact/svelte';
</script>

<Empty>
  <EmptyIcon>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M12 5v14M5 12h14" />
    </svg>
  </EmptyIcon>
  <EmptyTitle>No tasks yet</EmptyTitle>
  <EmptyDescription>Add the first one to see the plan.</EmptyDescription>
  <EmptyActions><Button variant="primary">Add a task</Button></EmptyActions>
</Empty>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EmptyIcon

The picture. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EmptyTitle

What is missing. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EmptyDescription

What to do about it. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EmptyActions

The buttons. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## ProgressCircle

A ring that shows how far work has come.

Children stand in the middle instead of the value text.

```svelte
<script lang="ts">
  import { ProgressCircle } from 'flowact/svelte';
</script>

<ProgressCircle label="Storage used" value={35} showValue />
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | What is progressing: the accessible name. |
| `value` | `number \| null` | required | Null while the end is unknown. |
| `size` | `'sm' \| 'md' \| 'lg' \| 'xl' \| number` | `'md'` | 24, 40, 64 or 96 pixels across, or a number of pixels. |
| `thickness` | `number` |  | Width of the ring in pixels. A tenth of the size unless said. |
| `showValue` | `boolean` | `false` | Shows the value text in the middle. Content of the app's own takes its place. |
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `max` | `number` | `100` | Default: 100. |
| `formatValue` | `(value: number \| null, max: number) => string` |  | The value text on screen and in a screen reader. Default: a percentage, and none while the end is unknown. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Indicator

A count or a dot on the corner of an icon or a picture.

The children are what the mark sits on.

```svelte
<script lang="ts">
  import { Button, Indicator } from 'flowact/svelte';
</script>

<Indicator count={3} label="3 unread messages"><Button>Inbox</Button></Indicator>
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | What the mark means, read out after the content: `3 unread messages`. |
| `count` | `number \| string` |  | A number or a short word. Left out, the mark is a dot. |
| `max` | `number` | `99` | A number above it shows as `99+`. 99 unless said. |
| `showZero` | `boolean` | `false` | Shows the mark for a count of 0 as well. |
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `position` | `'top-end' \| 'top-start' \| 'bottom-end' \| 'bottom-start'` |  | The corner it sits on. |
| `shape` | `'square' \| 'circle'` |  | `circle` moves the mark onto the edge of a round content, an avatar for instance. |
| `visible` | `boolean` | `true` | False takes the mark and its text away and keeps the content. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Card

A box around things that belong together. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Badge, Button, Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardLink, CardMedia, CardTitle } from 'flowact/svelte';
</script>

<Card>
  <CardMedia src="/site.jpg" alt="" />
  <CardHeader>
    <CardTitle><CardLink href="/projects/1">Site build</CardLink></CardTitle>
    <CardDescription>Starts on Monday</CardDescription>
    <CardAction><Button size="sm">Edit</Button></CardAction>
  </CardHeader>
  <CardContent>Three people, two weeks.</CardContent>
  <CardFooter><Badge tone="success">On time</Badge></CardFooter>
</Card>
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

### CardMedia

A picture from edge to edge. Draws `img`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### CardHeader

The title, the description and the action. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### CardTitle

The title. Draws `h3`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### CardLink

The one link of a card. Its press area covers the card, and its name stays its own text. Draws `a`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### CardDescription

A line under the title. Draws `p`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### CardAction

Stands at the end of the header. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### CardContent

The body. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### CardFooter

A row under the body, for buttons. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Accordion

Sections that open and close, one at a time or several.

```svelte
<script lang="ts">
  import { Accordion, AccordionItem } from 'flowact/svelte';
</script>

<Accordion defaultValue={['shipping']}>
  <AccordionItem value="shipping" label="Shipping">Two to four days.</AccordionItem>
  <AccordionItem value="returns" label="Returns">Free for thirty days.</AccordionItem>
</Accordion>
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `readonly string[]` |  | The open items, one at most unless `multiple`. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string[]) => void` |  | Runs with the new value. |
| `multiple` | `boolean` | `false` | Takes several values, as an array. |
| `collapsible` | `boolean` | `true` | False keeps one item open once any is. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `variant` | `'line' \| 'box' \| 'card'` |  | Lines between the items, one box around them, or a card each. |
| `headingLevel` | `1 \| 2 \| 3 \| 4 \| 5 \| 6` | `3` | The heading each title is. 3 unless said. |
| `icon` | `'chevron' \| 'plus' \| 'none'` |  | SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `iconPosition` | `'start' \| 'end'` |  | After the title unless said. |
| `keepMounted` | `boolean` | `false` | Keeps closed panels in the page, so what was typed in them stays. |
| `hiddenUntilFound` | `boolean` | `false` | Lets the browser's find in page open a closed panel. |
| `children` | `Snippet` |  | The content. |

### AccordionItem

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string` | required | What `value` of the Accordion calls it. |
| `label` | `string` | required | The visible name. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Collapsible

One button that shows and hides what follows it.

```svelte
<script lang="ts">
  import { Collapsible } from 'flowact/svelte';
</script>

<Collapsible label="More options">Shown once the button is pressed.</Collapsible>
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The text of the button. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `icon` | `'chevron' \| 'plus' \| 'none'` |  | SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `iconPosition` | `'start' \| 'end'` |  | Which end the arrow stands on. |
| `keepMounted` | `boolean` | `false` | Keeps the closed content in the page. |
| `hiddenUntilFound` | `boolean` | `false` | Lets the browser's own search find closed content and open it. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Table

A plain table. `flowact/grid` is the one that sorts, edits and holds many rows. Draws `table`, or the element `as` names.

```svelte
<script lang="ts">
  import { Button, Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll } from 'flowact/svelte';

  const sortByTask = () => console.log('sort');
</script>

<TableScroll label="Tasks">
  <Table>
    <TableCaption>Tasks of this week</TableCaption>
    <TableHeader>
      <TableRow>
        <TableHead sort="ascending"><Button size="sm" variant="ghost" onPress={sortByTask}>Task</Button></TableHead>
        <TableHead align="end">Hours</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow>
        <TableCell>Foundation</TableCell>
        <TableCell align="end">16</TableCell>
      </TableRow>
    </TableBody>
    <TableFooter>
      <TableRow>
        <TableCell>Total</TableCell>
        <TableCell align="end">16</TableCell>
      </TableRow>
    </TableFooter>
  </Table>
</TableScroll>
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `sticky` | `boolean` |  | Keeps the head in view while the table scrolls. |
| `children` | `Snippet` |  | The content. |

### TableScroll

Name it with `label` when the page has more than one table: it is a region that takes focus. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The visible name. |
| `children` | `Snippet` |  | The content. |

### TableCaption

The name of the table. Draws `caption`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### TableHeader

The head rows. Draws `thead`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### TableRow

A row. Draws `tr`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `selected` | `boolean` |  | Draws the row as chosen. |
| `children` | `Snippet` |  | The content. |

### TableHead

The head of a column or a row. Draws `th`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `align` | `'start' \| 'center' \| 'end'` |  | Where the text stands in the column. `end` for numbers. |
| `sort` | `'ascending' \| 'descending' \| 'none'` |  | Shows the arrow and says the order. Sorting the rows is up to the app. |
| `children` | `Snippet` |  | The content. |

### TableBody

The rows. Draws `tbody`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### TableCell

A cell. Draws `td`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `align` | `'start' \| 'center' \| 'end'` |  | Where the text stands in the column. `end` for numbers. |
| `children` | `Snippet` |  | The content. |

### TableFooter

The closing rows. Draws `tfoot`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Avatar

A picture of a person, or their initials.

Children stand in for the initials, an icon for instance.

```svelte
<script lang="ts">
  import { Avatar } from 'flowact/svelte';
</script>

<Avatar name="Ada Lovelace" src="/ada.jpg" status="online" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `name` | `string` | required | Who it is: the accessible name, and the initials shown without a picture. |
| `src` | `string` |  | The picture. Without one, or when it fails, the initials show. |
| `initials` | `string` |  | Instead of the initials taken from `name`. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `status` | `'online' \| 'away' \| 'busy' \| 'offline'` |  | A dot on the edge, with its word for screen readers. |
| `decorative` | `boolean` | `false` | The name stands beside it, so it is not read twice. |
| `delay` | `number` |  | Milliseconds before the initials show, so a fast picture does not flash them. |
| `messages` | `Partial<AvatarMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type AvatarMessages = Record<AvatarStatus, string>;

type AvatarStatus = 'online' | 'away' | 'busy' | 'offline';
```

## AvatarGroup

Overlapping avatars, with a count for those that do not fit.

```svelte
<script lang="ts">
  import { AvatarGroup } from 'flowact/svelte';

  const people = [{ name: 'Ada Lovelace' }, { name: 'Alan Turing' }, { name: 'Grace Hopper' }];
</script>

<AvatarGroup label="Team" items={people} max={2} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly AvatarItem[]` | required | The rows, as data. |
| `max` | `number` |  | How many are drawn. The rest become a count. |
| `total` | `number` |  | How many there are, when `items` holds only the first ones. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `label` | `string` |  | The accessible name of the group. |
| `messages` | `Partial<AvatarGroupMessages & AvatarMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type AvatarItem = Pick<AvatarProps, 'name' | 'src' | 'initials' | 'status'>;

interface AvatarProps {
  /** Who it is: the accessible name, and the initials shown without a picture. */
  name: string;
  src?: string;
  /** Instead of the initials taken from `name`. */
  initials?: string;
  size?: AvatarSize;
  status?: AvatarStatus;
  /** The name stands beside it, so it is not read twice. */
  decorative?: boolean;
  /** Milliseconds before the initials show, so a fast picture does not flash them. */
  delay?: number;
  messages?: Partial<AvatarMessages>;
}

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg';

type AvatarStatus = 'online' | 'away' | 'busy' | 'offline';

type AvatarMessages = Record<AvatarStatus, string>;

interface AvatarGroupMessages {
  more: (count: number) => string;
}
```

## Badge

A short status or a count. Draws `span`, or the element `as` names.

```svelte
<script lang="ts">
  import { Badge } from 'flowact/svelte';
</script>

<Badge tone="success">Done</Badge>
```

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `variant` | `'solid' \| 'soft' \| 'outline'` |  | How strong it stands out. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Icon

Gives an SVG of yours the size and the color of the text around it. Draws `span`, or the element `as` names.

```svelte
<script lang="ts">
  import { Icon } from 'flowact/svelte';
</script>

<Icon label="Add" size="lg">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M12 5v14M5 12h14" />
  </svg>
</Icon>
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Height and text size. Controls of one size line up. |
| `label` | `string` |  | The accessible name. Without one a screen reader skips it. |
| `flip` | `boolean` |  | Mirrors it where text runs from right to left, for an arrow. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Heading

A heading. `size` is its look, `as` its level. Draws `h2`, or the element `as` names.

```svelte
<script lang="ts">
  import { Heading } from 'flowact/svelte';
</script>

<Heading size={2}>This week</Heading>
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `1 \| 2 \| 3 \| 4` |  | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Text

A paragraph or a piece of text. Draws `p`, or the element `as` names.

```svelte
<script lang="ts">
  import { Text } from 'flowact/svelte';
</script>

<Text tone="muted" size="sm">Changed two hours ago</Text>
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'muted' \| 'danger'` |  | What the colour means. |
| `weight` | `'medium' \| 'bold'` |  | The weight of the letters. |
| `clamp` | `1 \| 2 \| 3 \| 4 \| 5 \| 6` |  | Cuts the text off after so many lines. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Prose

Gives plain HTML, such as rendered Markdown, the look of the kit. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Prose } from 'flowact/svelte';
</script>

<Prose>
  <h2>Release notes</h2>
  <p>Plain HTML inside gets the look of the kit.</p>
</Prose>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Code

Code inside a text. Draws `code`, or the element `as` names.

```svelte
<script lang="ts">
  import { Code, Text } from 'flowact/svelte';
</script>

<Text>
  Run <Code>npm test</Code> first.
</Text>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Kbd

A key of the keyboard. Draws `kbd`, or the element `as` names.

```svelte
<script lang="ts">
  import { Kbd, KbdGroup } from 'flowact/svelte';
</script>

<KbdGroup>
  <Kbd>Ctrl</Kbd>
  <Kbd>K</Kbd>
</KbdGroup>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### KbdGroup

Keys pressed together. Draws `kbd`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Item

A row with a picture, texts and actions. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Avatar, Button, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle } from 'flowact/svelte';
</script>

<ItemList divided>
  <li>
    <Item>
      <ItemHeader>New</ItemHeader>
      <ItemMedia><Avatar name="Ada Lovelace" decorative /></ItemMedia>
      <ItemContent>
        <ItemTitle><ItemLink href="/people/ada">Ada Lovelace</ItemLink></ItemTitle>
        <ItemDescription>Joined in May</ItemDescription>
      </ItemContent>
      <ItemActions><Button size="sm">Invite</Button></ItemActions>
      <ItemFooter>Two open tasks</ItemFooter>
    </Item>
  </li>
</ItemList>
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'plain' \| 'outline' \| 'muted'` |  | The look. |
| `size` | `'xs' \| 'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

### ItemList

A list of items. Each child is an `li` that holds an `Item`. `divided` draws one box with a line between them. Draws `ul`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `divided` | `boolean` |  | Draws a line between the rows. |
| `children` | `Snippet` |  | The content. |

### ItemHeader

A row of its own above the rest. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### ItemMedia

An icon, an avatar or a picture at the start. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'plain' \| 'icon' \| 'image'` |  | The look. |
| `children` | `Snippet` |  | The content. |

### ItemContent

The texts. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### ItemTitle

The first line. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### ItemLink

The one link of an item. Its press area covers the item, and buttons in `ItemActions` stay their own. Draws `a`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### ItemDescription

The line under it. Draws `p`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### ItemActions

Buttons at the end. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### ItemFooter

A row of its own below the rest. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## SortableList

A list whose rows a person puts in order. A handle takes a drag, a press to pick up and drop, or the keys: Space, the arrows, Escape.

```svelte
<script lang="ts">
  import { SortableList } from 'flowact/svelte';

  let steps = $state([
    { value: 'measure', label: 'Measure the rooms' },
    { value: 'order', label: 'Order the frames' },
    { value: 'fit', label: 'Fit the windows' },
  ]);
</script>

<SortableList label="Steps" bind:items={steps} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly T[]` | required | The rows in their order. `T` is a `SortableItem` with whatever else the app keeps in it. |
| `label` | `string` | required | The accessible name. |
| `children` | `Snippet<[item: T, index: number]>` |  | Draws the inside of a row. The label unless said. |
| `disabled` | `boolean` | `false` | No row can move. |
| `messages` | `Partial<SortableListMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onChange` | `(items: T[]) => void` |  | Runs with the rows in their new order. |

An order the app does not take goes back. Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface SortableItem {
  /** Unique in the list. */
  readonly value: string;
  /** Names the row to a screen reader, and is its text unless the app draws the row. */
  readonly label: string;
  /** Has no handle that works. Other rows still move past it. */
  readonly disabled?: boolean;
}

interface SortableListMessages {
  /** The name of a handle. */
  move: (label: string) => string;
  /** Tells how to use a handle. */
  hint: string;
  /** Read out while a row moves. Positions count from 1. */
  lifted: (label: string, position: number, count: number) => string;
  moved: (label: string, position: number, count: number) => string;
  dropped: (label: string, position: number, count: number) => string;
  canceled: (label: string) => string;
}
```

## DataList

Labels and values side by side, or with `vertical` the label above its value. Draws `dl`, or the element `as` names.

```svelte
<script lang="ts">
  import { DataList, DataListItem, DataListLabel, DataListValue } from 'flowact/svelte';
</script>

<DataList divided>
  <DataListItem>
    <DataListLabel>Order</DataListLabel>
    <DataListValue>2041</DataListValue>
  </DataListItem>
  <DataListItem>
    <DataListLabel>Ships to</DataListLabel>
    <DataListValue>12 Harbor Street</DataListValue>
  </DataListItem>
</DataList>
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | `vertical` puts the label above its value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `divided` | `boolean` |  | Draws a line between the rows. |
| `children` | `Snippet` |  | The content. |

### DataListItem

One label with its value. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### DataListLabel

The label. Draws `dt`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### DataListValue

The value. Draws `dd`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Stat

One number that matters, with its label and its change. Draws `dl`, or the element `as` names.

```svelte
<script lang="ts">
  import { Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue } from 'flowact/svelte';
</script>

<Stat>
  <StatLabel>Response time</StatLabel>
  <StatValue>
    84
    <StatUnit>ms</StatUnit>
  </StatValue>
  <StatChange direction="down" tone="success">4%</StatChange>
  <StatDescription>Since last month</StatDescription>
</Stat>
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

### StatLabel

What the number counts. Draws `dt`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### StatValue

The number. Draws `dd`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### StatUnit

The unit, smaller than the number. Draws `span`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### StatChange

The arrow is only drawn, so the text says which way it went: `+12%`. `tone` says whether that is good. Draws `dd`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `direction` | `'up' \| 'down'` |  | The arrow. `tone` says whether that is good. |
| `tone` | `'success' \| 'danger'` |  | What the colour means. |
| `children` | `Snippet` |  | The content. |

### StatDescription

A note under it. Draws `dd`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## EventTimeline

What happened, in order. Draws `ol`, or the element `as` names.

```svelte
<script lang="ts">
  import { EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle } from 'flowact/svelte';
</script>

<EventTimeline aria-label="Activity">
  <EventTimelineItem tone="success">
    <EventTimelineAside>Friday</EventTimelineAside>
    <EventTimelineMarker />
    <EventTimelineContent>
      <EventTimelineTitle>Deployed</EventTimelineTitle>
      <EventTimelineTime datetime="2027-01-15T14:32">14:32</EventTimelineTime>
      <EventTimelineDescription>Version 2.4.1 is live.</EventTimelineDescription>
    </EventTimelineContent>
  </EventTimelineItem>
</EventTimeline>
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in. |
| `align` | `'start' \| 'end' \| 'alternate'` |  | Where the texts stand: after the line with `start`, before it with `end`, or on each side in turn. |
| `children` | `Snippet` |  | The content. |

### EventTimelineItem

One event. Draws `li`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `children` | `Snippet` |  | The content. |

### EventTimelineAside

What stands across the line from the content, a date for instance. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EventTimelineMarker

Empty it is a dot. An icon, a number, a spinner or an avatar inside takes its place. Draws `span`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EventTimelineContent

The texts of an event. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EventTimelineTitle

What happened. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EventTimelineTime

When. Draws `time`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### EventTimelineDescription

More about it. Draws `p`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Tag

A word that can be picked or taken away.

`icon` is SVG path data or trusted markup as text, or an element such as an icon component.

```svelte
<script lang="ts">
  import { Tag } from 'flowact/svelte';

  const remove = () => console.log('removed');
</script>

<Tag label="Design" removable onRemove={remove} />
<Tag label="Starred" selectable defaultSelected />
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The visible name. |
| `icon` | `IconSource` |  | SVG path data on a 24 x 24 box, or trusted SVG markup, and in each framework package also what it draws with. |
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `variant` | `'solid' \| 'soft' \| 'outline'` |  | How strong it stands out. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `removable` | `boolean` | `false` | Adds a button that asks the app to take the tag away. Delete and Backspace on the tag do the same. |
| `onRemove` | `() => void` |  | Runs when its cross, Delete or Backspace is pressed. Take the tag out of the list there. |
| `selectable` | `boolean` | `false` | Makes the tag a button that stays pressed. |
| `selected` | `boolean` |  | Whether it is chosen, when the app holds it. |
| `defaultSelected` | `boolean` |  | Whether it starts chosen, when the component holds it. |
| `onChange` | `(selected: boolean) => void` |  | Runs with the new value. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `messages` | `Partial<TagMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type IconSource = string | Component;

interface TagMessages {
  remove: (label: string) => string;
}
```

## Image

A picture that keeps its place while it loads.

`placeholder` shows while the picture loads and `fallback` when it fails.

```svelte
<script lang="ts">
  import { Image } from 'flowact/svelte';
</script>

<Image src="/site.jpg" alt="The site in May" ratio="16/9" fallbackSrc="/none.jpg" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `src` | `string` | required | The address of the picture. |
| `alt` | `string` | required | What the picture shows. Empty for one that only decorates. |
| `fallbackSrc` | `string` |  | A second picture for when the first one fails. |
| `ratio` | `'1/1' \| '4/3' \| '3/4' \| '16/9' \| '21/9'` |  | Width to height, held while the picture loads. |
| `fit` | `'cover' \| 'contain'` | `'cover'` | How the picture fills its box. `cover` unless said. |
| `shape` | `'rounded' \| 'square' \| 'circle'` |  | The corners. |
| `placeholder` | `Snippet` |  | Shows while there is no value. |
| `fallback` | `Snippet` |  | What stands there when no picture came. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Carousel

Slides to go through, one or several at a time.

`children` draws one slide from its item and its index. The shape is the one Svelte writes for a component with generics.

```svelte
<script lang="ts">
  import { Card, CardContent, Carousel } from 'flowact/svelte';

  const places = ['Dunes', 'Forest', 'Glacier'];
</script>

<Carousel label="Places" items={places}>
  {#snippet children(item)}
    <Card><CardContent>{item}</CardContent></Card>
  {/snippet}
</Carousel>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly T[]` | required | One slide each, drawn by the app. |
| `label` | `string` | required | The accessible name. |
| `children` | `Snippet<[T, number]>` | required | The content. |
| `itemLabel` | `(item: T, index: number) => string` |  | The accessible name of a slide, instead of its position. |
| `page` | `number` |  | The current page, from 1. Leave it out to let the component keep it, from `defaultPage`. |
| `defaultPage` | `number` |  | The page it starts on, from 1. |
| `onPageChange` | `(page: number) => void` |  | Runs with the new page. |
| `perView` | `Responsive<1 \| 2 \| 3 \| 4 \| 5 \| 6>` |  | Slides in view, one number or one per width of the carousel. |
| `step` | `number \| 'auto'` | `1` | Slides a press moves by. `auto` moves by as many as show. 1 unless said. |
| `align` | `'start' \| 'center' \| 'end'` | `'start'` | Which edge of that side it lines up with. |
| `gap` | `0 \| 1 \| 2 \| 3 \| 4 \| 5 \| 6 \| 8 \| 10 \| 12` | `4` | Space between the slides, in steps of 4 px. 4 unless said. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | `vertical` is as high as `--fs-carousel-height`, 320 px unless the app sets it. |
| `loop` | `boolean` | `false` | Goes on at the other end. |
| `autoplay` | `boolean` | `false` | Turns the pages by itself, with a button to stop it. It waits under the mouse, stops when the keyboard comes in, and does not start for a reader who asked for less motion. |
| `interval` | `number` | `5000` | Milliseconds each page shows. 5000 unless said. |
| `arrows` | `'inside' \| 'outside' \| 'none'` | `'inside'` | Where the previous and next buttons stand. |
| `dots` | `boolean` | `true` | The dots that name the pages. |
| `drag` | `boolean` | `true` | False leaves only the buttons, the dots and the keys. |
| `messages` | `Partial<CarouselMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type Responsive<T> = T | { readonly base?: T; readonly sm?: T; readonly md?: T; readonly lg?: T };

interface CarouselMessages {
  /** What kind of thing the whole is, read after its name. */
  carousel: string;
  /** What kind of thing one slide is. */
  slide: string;
  /** Name of a slide without a name of its own. */
  position: (slide: number, count: number) => string;
  previous: string;
  next: string;
  play: string;
  pause: string;
  /** Name of the row of dots. */
  pages: string;
  page: (page: number) => string;
}
```

## CodeBlock

Shows code, with line numbers, marked lines, and a button that copies it.

`actions` are buttons of the app beside the one that copies.

```svelte
<script lang="ts">
  import { CodeBlock } from 'flowact/svelte';

  const code = "const total = 3;\nconsole.log(total);";
</script>

<CodeBlock title="total.ts" code={code} lineNumbers highlight={[2]} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `code` | `string` | required | The code as text: what shows, and what the copy button copies. |
| `title` | `string` |  | A file name, or what the code is. |
| `language` | `string` |  | A word at the end of the header, `TypeScript`. It highlights nothing. |
| `tokens` | `readonly (readonly CodeToken[])[]` |  | The code highlighted, one list of pieces per line. |
| `html` | `string` |  | The code highlighted, as trusted markup. It goes in as it is, so never pass what a user wrote. A page that enforces Trusted Types takes `tokens`. |
| `lineNumbers` | `boolean` | `false` | Numbers the lines, from `startLine`. |
| `startLine` | `number` | `1` | The number of the first line. 1 unless said. |
| `highlight` | `CodeLines` |  | Lines to call out. |
| `added` | `CodeLines` |  | Lines of a diff. Each carries a sign beside its colour. |
| `removed` | `CodeLines` |  | Lines a change took out, by number. |
| `wrap` | `boolean` | `false` | Breaks long lines instead of scrolling. |
| `maxRows` | `number` |  | How many lines show before the block scrolls. |
| `size` | `'sm' \| 'md'` | `'md'` | `sm` for the output of a step. |
| `tone` | `'danger'` |  | What the colour means. |
| `copy` | `boolean` | `true` | The copy button. True unless said. |
| `messages` | `Partial<CodeBlockMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `actions` | `Snippet` |  | Buttons in the head, beside the copy button. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface CodeToken {
  readonly text: string;
  readonly class?: string;
  readonly color?: string;
}

type CodeLines = readonly number[] | string;

interface CodeBlockMessages extends CopyButtonMessages {
  /** The name of a block without a title. */
  code: string;
}

interface CopyButtonMessages {
  copy: string;
  copied: string;
  failed: string;
}
```

## VirtualScroller

Thousands of rows of any height, with only those in view in the page.

Typed by its items, in the shape Svelte writes for a component with generics.

```svelte
<script lang="ts">
  import { Text, VirtualScroller } from 'flowact/svelte';

  const lines = Array.from({ length: 10_000 }, (_, at) => `Line ${at + 1}`);
</script>

<VirtualScroller label="Log" items={lines} height={320}>
  {#snippet children(line)}
    <Text>{line}</Text>
  {/snippet}
</VirtualScroller>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly T[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name. The scroller is a list and takes the Tab key, so the keyboard can scroll it. |
| `children` | `Snippet<[item: T, index: number]>` | required | The content. |
| `itemKey` | `(item: T, index: number) => string \| number` |  | What a row is known by when `items` change, so its height moves with it, and the rows in view stay when others come in above. The index unless said. |
| `estimate` | `number \| ((item: T, index: number) => number)` | `36` | The height in px a row counts for until it is measured: one number, or one per row. 36 unless said. |
| `gap` | `number` |  | Px between the rows. |
| `overscan` | `number` |  | Px drawn above and below what is in view. Read once, as it mounts. |
| `height` | `number` |  | Height in px. Without one CSS sets it, 320px unless the app's own says otherwise. |
| `initialIndex` | `number` |  | The row it opens on. |
| `onReachEnd` | `() => void` |  | Runs when the last row comes near, for a list that loads as it goes: once, and again after other items came, told by `itemKey`, or the reader went away from the end and back. |
| `onRangeChange` | `(range: { start: number; end: number }) => void` |  | The rows in view changed. |
| `controller` | `VirtualController` |  | From `createVirtualController()`: `scrollToIndex(index, { align })`. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface VirtualController {
  /** `auto`, the default, moves the least that shows the row. Row heights not seen yet are estimates, so it corrects itself as they are measured. */
  scrollToIndex(index: number, options?: { align?: ScrollAlign }): void;
  /** The rows in view, `end` left out. Null before it is mounted. */
  readonly range: { readonly start: number; readonly end: number } | null;
}

type ScrollAlign = 'auto' | 'start' | 'center' | 'end';
```

## Message

What one side said in a talk, with a name and a time.

`turn` starts a turn: a MessageScroller puts it near the top. `busy` while its text still comes in, so it is read out once and whole. Draws `article`, or the element `as` names.

```svelte
<script lang="ts">
  import { Avatar, Bubble, CopyButton, Message, MessageActions, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader, MessageName, MessageStatus, MessageTime } from 'flowact/svelte';
</script>

<MessageGroup>
  <Message side="start">
    <MessageAvatar><Avatar name="Ada Lovelace" decorative /></MessageAvatar>
    <MessageContent>
      <MessageHeader>
        <MessageName>Ada</MessageName>
        <MessageTime datetime="2027-01-15T10:24">10:24</MessageTime>
      </MessageHeader>
      <Bubble>The plan is ready.</Bubble>
      <MessageFooter>
        <MessageStatus>Seen</MessageStatus>
        <MessageActions><CopyButton value="The plan is ready." size="xs" /></MessageActions>
      </MessageFooter>
    </MessageContent>
  </Message>
</MessageGroup>
```

| prop | type | default | what it does |
|---|---|---|---|
| `side` | `'start' \| 'end'` |  | `end` for what the reader wrote. |
| `turn` | `boolean` |  | Starts a turn: MessageScroller puts it near the top. |
| `busy` | `boolean` |  | While its text still comes in, so it is read out once and whole. |
| `children` | `Snippet` |  | The content. |

### MessageGroup

Messages of one sender in a row. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `turn` | `boolean` |  | Starts a turn: MessageScroller puts it near the top. |
| `children` | `Snippet` |  | The content. |

### MessageAvatar

Holds an avatar. Empty, it keeps the place of one. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `align` | `'start' \| 'end'` |  | `start` puts it beside the first bubble, not the last. |
| `children` | `Snippet` |  | The content. |

### MessageContent

Everything beside the avatar. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### MessageHeader

The name and the time. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### MessageName

Who wrote it. Draws `span`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### MessageTime

When. Draws `time`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### MessageFooter

The status and the actions under a message. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### MessageStatus

Sent, read, failed: the app's own words. Draws `span`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'danger'` |  | What the colour means. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it comes or changes. |
| `children` | `Snippet` |  | The content. |

### MessageActions

`reveal="hover"` shows them under the pointer, on focus, and always where nothing can hover. Draws `span`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `reveal` | `'hover' \| 'always'` |  | `hover` shows them under the pointer and on focus. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Bubble

The box around the text of a message. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Bubble, BubbleGroup, BubbleReactions } from 'flowact/svelte';
</script>

<BubbleGroup>
  <Bubble>First</Bubble>
  <Bubble>
    Second
    <BubbleReactions>+2</BubbleReactions>
  </Bubble>
</BubbleGroup>
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'muted' \| 'tinted' \| 'outline' \| 'ghost' \| 'danger'` |  | The look. |
| `side` | `'start' \| 'end'` |  | `end` for what the reader wrote. A Message sets it for the bubbles in it. |
| `children` | `Snippet` |  | The content. |

### BubbleGroup

Bubbles of one sender, drawn close together. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### BubbleReactions

Inside a bubble, on its edge. `label` names a row of signs, which is then one picture. Leave it out for buttons. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `side` | `'top' \| 'bottom'` | `'bottom'` | The edge of the bubble it sits on. `bottom` unless said. |
| `align` | `'start' \| 'end'` | `'end'` | The end of that edge it sits at. `end` unless said. |
| `label` | `string` |  | The accessible name of a row of signs, which is then one picture. Leave it out for buttons. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Marker

A date, the unread line, a system note. It carries its text between two lines unless `variant` says otherwise. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Marker } from 'flowact/svelte';
</script>

<Marker>12 March</Marker>
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'plain' \| 'border'` |  | The look. |
| `tone` | `'primary' \| 'danger'` |  | What the colour means. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it comes or changes. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## MessageScroller

Holds a talk, and stays at its last line while more comes in.

Fills its parent, so give that one a height.

```svelte
<script lang="ts">
  import { Bubble, Message, MessageContent, MessageScroller } from 'flowact/svelte';
</script>

<div class="chat">
  <MessageScroller><Message><MessageContent><Bubble>Hello</Bubble></MessageContent></Message></MessageScroller>
</div>
```

| prop | type | default | what it does |
|---|---|---|---|
| `follow` | `boolean` | `true` | Opens at the end and follows it while the reader is there. True unless said; false opens at the start. |
| `onReachStart` | `() => void` |  | The reader came near the first message: the moment to load older ones. Once each time. Also when the messages do not fill the view, which cannot be scrolled then, and again after each load that leaves room. |
| `messages` | `Partial<MessageScrollerMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface MessageScrollerMessages {
  /** The name of the scrolling region. */
  label: string;
  /** The button that goes back to the end. */
  toEnd: string;
  /** Beside it, how many messages came while the reader was away. */
  unread: (count: number) => string;
}
```

## PromptInput

A box to write a message in, with a send button.

Children are controls of the app, in the row of the send button. The class goes to the box, the rest to the text field.

```svelte
<script lang="ts">
  import { PromptInput, type PromptMessage } from 'flowact/svelte';

  const send = (message: PromptMessage) => console.log(message.text, message.files);
</script>

<PromptInput label="Message" placeholder="Write a message" attach onSubmit={send} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name of the text field. |
| `value` | `string` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(value: string) => void` |  | Runs with the new value. |
| `onSubmit` | `(message: PromptMessage) => void \| Promise<unknown>` |  | Gets the text and the files, and the field empties after. Return a promise that settles once the message is taken: the field waits for it, sends nothing else until then, and keeps everything when it is rejected. Never while it is busy, there is nothing to send, or a file is on its way by `fileStatus`. |
| `busy` | `boolean` | `false` | An answer is being made: the send button stops it instead. Typing goes on. |
| `onStop` | `() => void` |  | Runs when the button is pressed while `busy`. |
| `submitOn` | `'enter' \| 'mod+enter'` | `'enter'` | `enter` sends with Enter and breaks the line with Shift+Enter. `mod+enter` sends with Ctrl or Command and Enter. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `name` | `string` |  | The name the text submits under in a form around it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `minRows` | `number` | `1` | 1 unless said. |
| `maxRows` | `number` | `8` | 8 unless said. A longer text scrolls inside. |
| `attach` | `boolean` | `false` | Takes files: a button, a drop on the box, and a paste. |
| `files` | `readonly File[]` |  | The files, when the app holds them. |
| `defaultFiles` | `readonly File[]` |  | The files it starts with. |
| `onFilesChange` | `(files: File[]) => void` |  | Runs with every file it holds now. |
| `accept` | `string \| readonly string[]` |  | Types and endings, `image/*` or `.pdf`, as a list or with commas between. |
| `maxFiles` | `number` |  | How many files it takes. |
| `maxSize` | `number` |  | In bytes. |
| `onReject` | `(rejected: readonly RejectedFile[]) => void` |  | The files that were left out, and why. |
| `fileStatus` | `(file: File) => FileStatus \| undefined` |  | How far the app is with sending a file, for one that starts before the message goes. Sending is the app's. |
| `messages` | `Partial<PromptInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface PromptMessage {
  readonly text: string;
  readonly files: readonly File[];
}

interface RejectedFile {
  readonly file: File;
  readonly reasons: readonly FileRejectionReason[];
}

type FileRejectionReason = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files' | 'duplicate-file' | (string & {});

interface FileStatus {
  /** `uploading` unless said, once there is a `progress`. */
  readonly state?: AttachmentState;
  /** 0 to 100, or null while the end is unknown. */
  readonly progress?: number | null;
  /** What stands beside or under the name, such as why it failed. */
  readonly detail?: string;
}

type AttachmentState = 'idle' | 'uploading' | 'processing' | 'done' | 'error';

interface AttachmentMessages {
  /** `percent` is there once `progress` is. */
  uploading: (percent: number | undefined) => string;
  processing: string;
  /** Without a `detail` that says why. */
  error: string;
  remove: (name: string) => string;
}

interface PromptInputMessages extends AttachmentMessages {
  send: string;
  stop: string;
  attach: string;
  /** The name of the list of files. */
  files: string;
  /** What stands under a file's name. */
  detail: (file: File) => string;
  /** Read out after files came or went. */
  changed: (change: PromptFileChange) => string;
}

interface PromptFileChange {
  readonly added: readonly File[];
  readonly removed: readonly File[];
  readonly rejected: readonly RejectedFile[];
}
```

## Attachment

A file in a talk, while it is sent and after.

`onOpen` makes the whole card a button, and `onRemove` shows the button that takes it away.

```svelte
<script lang="ts">
  import { Attachment, AttachmentGroup } from 'flowact/svelte';
</script>

<AttachmentGroup label="Files">
  <Attachment name="report.pdf" detail="PDF, 1.2 MB" href="/report.pdf" />
  <Attachment name="orders.csv" state="uploading" progress={40} />
</AttachmentGroup>
```

| prop | type | default | what it does |
|---|---|---|---|
| `name` | `string` | required | The file's name. |
| `detail` | `string` |  | What stands under the name: a type, a size, or why it failed. |
| `src` | `string` |  | A picture of it. Without one a file icon shows. |
| `icon` | `string` |  | Another icon: SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `state` | `'idle' \| 'uploading' \| 'processing' \| 'done' \| 'error'` | `'done'` | `done` unless said. |
| `progress` | `number` |  | How far the upload is, 0 to 100. |
| `size` | `'xs' \| 'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `orientation` | `'horizontal' \| 'vertical'` |  | `vertical` puts a large picture above the name. |
| `href` | `string` |  | Makes the whole card a link. |
| `messages` | `Partial<AttachmentMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onOpen` | `() => void` |  | Makes the whole card a button. |
| `onRemove` | `() => void` |  | Adds the cross, and runs when it is pressed. |
| `children` | `Snippet` |  | The content. |

### AttachmentGroup

A row of attachments that scrolls, or wraps. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `wrap` | `boolean` |  | Goes on in the next line instead of scrolling. |
| `label` | `string` |  | The accessible name of the group. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface AttachmentMessages {
  /** `percent` is there once `progress` is. */
  uploading: (percent: number | undefined) => string;
  processing: string;
  /** Without a `detail` that says why. */
  error: string;
  remove: (name: string) => string;
}
```

## Trace

The steps an assistant took, each open or folded.

It is a list of `TraceStep`. Draws `ol`, or the element `as` names.

```svelte
<script lang="ts">
  import { Trace, TraceStep } from 'flowact/svelte';
</script>

<Trace>
  <TraceStep label="Read the orders" state="done" time="1.2 s">214 rows</TraceStep>
  <TraceStep label="Compare the dates" state="running" />
</Trace>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

### TraceStep

A step of a Trace. Children are its detail, a Trace of its own for instance, and make it open and close.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | What the step does, or did. |
| `state` | `'pending' \| 'running' \| 'done' \| 'error'` |  | Without one the step is a plain line with a dot. |
| `description` | `string` |  | After the label: a count, a file. |
| `time` | `string` |  | At the end: how long it took, or when. |
| `icon` | `string` |  | Instead of the mark of its state, except while it runs: SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `href` | `string` |  | Makes the label a link. For a step without detail. |
| `open` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `onOpenChange` | `(open: boolean) => void` |  | Runs when it opens and closes. |
| `autoOpen` | `boolean` | `false` | Open while the step runs and closed after, until the reader opens or closes it. |
| `messages` | `Partial<TraceMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type TraceMessages = Record<TraceState, string>;

type TraceState = 'pending' | 'running' | 'done' | 'error';
```

## Questionnaire

Questions from an assistant, one at a time or all at once.

```svelte
<script lang="ts">
  import { Questionnaire, type Question, type QuestionnaireAnswers } from 'flowact/svelte';

  const questions: readonly Question[] = [
    { name: 'speed', title: 'How fast should it ship?', required: true, choices: [{ value: 'standard', label: 'Standard' }, { value: 'express', label: 'Express' }] },
    { name: 'note', title: 'Anything else?', text: true },
  ];
  const answer = (answers: QuestionnaireAnswers) => console.log(answers);
</script>

<Questionnaire questions={questions} onSubmit={answer} />
```

| prop | type | default | what it does |
|---|---|---|---|
| `questions` | `readonly Question[]` | required | Leave out the ones earlier answers make pointless: the list may change at any time. |
| `layout` | `'steps' \| 'all'` | `'steps'` | `steps` shows one at a time, `all` shows them together. `steps` unless said. |
| `value` | `QuestionnaireAnswers` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `QuestionnaireAnswers` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(answers: QuestionnaireAnswers) => void` |  | Runs with the new value. |
| `step` | `string` |  | The name of the question that shows. |
| `defaultStep` | `string` |  | The question it starts on, by `name`. |
| `onStepChange` | `(name: string) => void` |  | Runs with the name of the question in view. |
| `errors` | `Readonly<Record<string, string \| undefined>>` |  | What the app found wrong, by the name of the question. |
| `shortcuts` | `'letters' \| 'numbers'` |  | A key for each choice, shown beside it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | The answers are on their way. |
| `onSubmit` | `(answers: QuestionnaireAnswers) => void` |  | Every required question has an answer. |
| `messages` | `Partial<QuestionnaireMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface Question {
  /** The key of its answer. */
  readonly name: string;
  readonly title: string;
  readonly description?: string;
  /** Fixed answers: one of them, or any with `multiple`. */
  readonly choices?: readonly QuestionChoice[];
  readonly multiple?: boolean;
  /** An answer in the reader's own words, alone or below the choices. */
  readonly text?: boolean | QuestionText;
  readonly required?: boolean;
}

interface QuestionChoice {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

interface QuestionText {
  /** The name of the text field. The title of the question names a field that stands alone. */
  readonly label?: string;
  readonly placeholder?: string;
  /** Several lines. Enter then starts a new one. */
  readonly multiline?: boolean;
}

type QuestionnaireAnswers = Readonly<Record<string, QuestionAnswer>>;

interface QuestionAnswer {
  readonly choices: readonly string[];
  readonly text: string;
}

interface QuestionnaireMessages {
  back: string;
  next: string;
  /** The same button while an optional question has no answer. */
  skip: string;
  submit: string;
  progress: (current: number, total: number) => string;
  required: string;
  /** Names the text field below choices. */
  other: string;
}
```

## Shimmer

A text that shines while work goes on. Draws `span`, or the element `as` names.

```svelte
<script lang="ts">
  import { Shimmer } from 'flowact/svelte';
</script>

<Shimmer>Thinking it over</Shimmer>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## TypingIndicator

Three dots while someone writes. Draws `span`, or the element `as` names.

```svelte
<script lang="ts">
  import { TypingIndicator } from 'flowact/svelte';
</script>

<TypingIndicator label="Ada is typing" />
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name. "Typing" unless said. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Stack

Lays its children out in a column or a row. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Button, Stack } from 'flowact/svelte';
</script>

<Stack direction="row" gap={2} align="center">
  <Button>Back</Button>
  <Button variant="primary">Next</Button>
</Stack>
```

| prop | type | default | what it does |
|---|---|---|---|
| `direction` | `Responsive<'row' \| 'column'>` |  | One direction, or one per width of the Container around it. |
| `gap` | `Responsive<Gap>` |  | Space between the children, in steps of 4 px. |
| `align` | `'start' \| 'center' \| 'end' \| 'baseline'` |  | Where the children stand across the direction. |
| `justify` | `'center' \| 'end' \| 'between'` |  | Where the children stand along the direction. |
| `wrap` | `boolean` |  | Lets a row go on in the next line. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type Responsive<T> = T | { readonly base?: T; readonly sm?: T; readonly md?: T; readonly lg?: T };

type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;
```

## Columns

A grid of equal columns. Their number can follow the width of the Container around it. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Column, Columns, Container } from 'flowact/svelte';
</script>

<Container>
  <Columns columns={{ base: 1, md: 3 }} gap={4}>
    <Column span={{ base: 1, md: 2 }}>Two thirds</Column>
    <Column>One third</Column>
  </Columns>
</Container>
```

| prop | type | default | what it does |
|---|---|---|---|
| `columns` | `Responsive<Columns>` |  | How many, or how many per width of the Container around it. |
| `gap` | `Responsive<Gap>` |  | Space between the cells, in steps of 4 px. |
| `children` | `Snippet` |  | The content. |

### Column

A cell of Columns that takes several of them. Draws `div`, or the element `as` names.

| prop | type | default | what it does |
|---|---|---|---|
| `span` | `Responsive<Columns>` |  | How many columns it takes, or how many per width. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type Responsive<T> = T | { readonly base?: T; readonly sm?: T; readonly md?: T; readonly lg?: T };

type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;
```

## Container

Keeps the content of a page at a width that reads well.

Also the box the responsive values of `Stack` and `Columns` measure. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Container } from 'flowact/svelte';
</script>

<Container size="md">Centred, and never wider than 768 px</Container>
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Height and text size. Controls of one size line up. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## AspectRatio

Keeps a picture or a video in proportion. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { AspectRatio } from 'flowact/svelte';
</script>

<AspectRatio ratio="4/3"><img src="/site.jpg" alt="The site in May" /></AspectRatio>
```

| prop | type | default | what it does |
|---|---|---|---|
| `ratio` | `'1/1' \| '4/3' \| '3/4' \| '16/9' \| '21/9'` |  | Width to height. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Separator

A line between two parts, with or without a text on it. Draws `div`, or the element `as` names.

```svelte
<script lang="ts">
  import { Button, Separator, Stack } from 'flowact/svelte';
</script>

<Stack>
  <Button>Sign in</Button>
  <Separator>or</Separator>
  <Button>Create an account</Button>
</Stack>
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction of the line. |
| `decorative` | `boolean` |  | `false` lets screen readers meet it as a separator. |
| `dashed` | `boolean` |  | Draws a dashed line. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## Resizable

Panels a person resizes: `ResizablePanel`, `ResizableHandle`, `ResizablePanel`. It fills its box.

```svelte
<script lang="ts">
  import { Resizable, ResizableHandle, ResizablePanel } from 'flowact/svelte';
</script>

<Resizable defaultSizes={[30, 70]}>
  <ResizablePanel minSize={20}>List</ResizablePanel>
  <ResizableHandle label="Resize the list" grip />
  <ResizablePanel>Editor</ResizablePanel>
</Resizable>
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | `horizontal` puts the panels side by side, `vertical` on top of each other. The group needs a height then. |
| `sizes` | `readonly number[]` |  | The size of each panel in percent, in order. |
| `defaultSizes` | `readonly number[]` |  | The percents it starts with, one per panel. |
| `onSizesChange` | `(sizes: number[]) => void` |  | On every move. |
| `onSizesChangeEnd` | `(sizes: number[]) => void` |  | Once the hand or the key lets go, for saving. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `step` | `number` | `1` | What an arrow key moves a handle by, in percent. 1 unless said. |
| `largeStep` | `number` | `10` | The same with Shift. 10 unless said. |
| `autoSaveId` | `string` |  | Keeps the sizes in this browser under this name. Give the panels an `id` too. |
| `children` | `Snippet` |  | The content. |

### ResizablePanel

One panel. Sizes are percents, or a text such as `"240px"`.

| prop | type | default | what it does |
|---|---|---|---|
| `id` | `string` |  | Names the panel for `autoSaveId`. |
| `defaultSize` | `PanelSize` |  | Without one, panels share what is left. |
| `minSize` | `PanelSize` |  | The smallest it gets. |
| `maxSize` | `PanelSize` |  | The largest it gets. |
| `collapsible` | `boolean` |  | Closes when it is dragged well below its smallest size, and with Enter or a double press on its handle. |
| `collapsedSize` | `PanelSize` | `0` | What is left of it then. 0 unless said. |
| `children` | `Snippet` |  | The content. |

### ResizableHandle

The line between two panels: drag it, or focus it and use the arrow keys.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name: what it resizes. |
| `grip` | `boolean` | `false` | Shows a mark to grab. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type PanelSize = number | `${number}%` | `${number}px` | `${number}rem`;
```

## TileLayout

A dashboard: cards on a grid that a person moves and resizes, with a layout the app saves. A card moves by a drag of its head, by the steps in its menu, or by keys on its handle: Enter, the arrows, Shift and the arrows to resize, Enter to drop, Escape to cancel.

```svelte
<script lang="ts">
  import { TileLayout, type TilePlace } from 'flowact/svelte';

  const cards = [
    { id: 'sales', label: 'Sales', text: '48,200 this month' },
    { id: 'orders', label: 'Orders', text: '312 open' },
    { id: 'stock', label: 'Stock', text: '9 items run low', minWidth: 3 },
  ];
  let layout = $state.raw<readonly TilePlace[]>([
    { id: 'sales', x: 0, y: 0, width: 8, height: 3 },
    { id: 'orders', x: 8, y: 0, width: 4, height: 3 },
    { id: 'stock', x: 0, y: 3, width: 12, height: 2 },
  ]);
</script>

<TileLayout label="Shop" items={cards} bind:layout>
  {#snippet children(card)}<p>{card.text}</p>{/snippet}
</TileLayout>
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly T[]` | required | The cards. Their order does not matter: the layout has the order. `T` is a `TileItem` with whatever else the app keeps in it. |
| `label` | `string` | required | The accessible name. |
| `children` | `Snippet<[item: T]>` | required | Draws the content of a card. |
| `layout` | `readonly TilePlace[]` |  | Where each card stands. A card without a place goes where there is room. |
| `defaultLayout` | `readonly TilePlace[]` |  | The layout it starts with, when the component holds it. |
| `columns` | `number` | `12` | How many columns the grid has. |
| `rowHeight` | `number` | `80` | The height of a row in px. The rows are 16 px apart. |
| `readOnly` | `boolean` | `false` | The cards stay, without handles and menus. |
| `messages` | `Partial<TileLayoutMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `onLayoutChange` | `(layout: TilePlace[]) => void` |  | Runs with every card in reading order once a card is dropped, and after each step of its menu. |

The layout has no gaps to fill by hand: a card moves up until it meets another one in its columns, and a card that another one is moved into goes below it. A step up or down takes a card past its neighbor.

Save what `onLayoutChange` hands over, and give it back as `layout`. It can be stored as JSON. A card that is new gets a place, the place of a card that is not in `items` is left out, and overlaps are put right. A layout the app does not take goes back.

Under 640 px of its own width the cards stand in one column in reading order, and the menu moves and resizes them. The saved layout is for the full width and does not change with the screen.

Each card has its title, and its content scrolls when it is larger than the card. A view that fills its box, such as a `Grid` or a `Gantt` with a height of 100%, draws itself anew when its card gets another size. A `Plot` has a height of its own: set `--fs-chart-height`. The demo page `dashboard.html` shows the three in one layout.

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
interface TileItem {
  /** Unique in the layout. */
  readonly id: string;
  /** The title of the card, and its name in what is read out. */
  readonly label: string;
  /** Stays where it is, and the others go around it. */
  readonly fixed?: boolean;
  /** In columns. 1 unless said. */
  readonly minWidth?: number;
  /** In rows. 1 unless said. */
  readonly minHeight?: number;
}

/** Where a card stands: `x` and `width` in columns, `y` and `height` in rows, `x` and `y` from 0. `x` counts from the right in right-to-left text. */
interface TilePlace {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface TileLayoutMessages {
  /** The name of the handle of a card. */
  move: (label: string) => string;
  /** Tells how to use a handle. */
  hint: string;
  /** The name of the button that opens the menu of a card. */
  arrange: (label: string) => string;
  moveLeft: string;
  moveRight: string;
  moveUp: string;
  moveDown: string;
  wider: string;
  narrower: string;
  taller: string;
  shorter: string;
  /** Read out while a card moves. */
  lifted: (label: string, at: TileSpot) => string;
  moved: (label: string, at: TileSpot) => string;
  resized: (label: string, at: TileSpot) => string;
  dropped: (label: string, at: TileSpot) => string;
  canceled: (label: string) => string;
  /** A step that leads nowhere, such as left in the first column. */
  blocked: (label: string) => string;
}

/** A place as a person counts it: `column` and `row` from 1. */
interface TileSpot {
  readonly column: number;
  readonly row: number;
  readonly width: number;
  readonly height: number;
  /** How many columns the layout has. */
  readonly columns: number;
}
```

## ScrollArea

A box that scrolls, with scrollbars of the theme. Give it a height, or a `max-height`.

```svelte
<script lang="ts">
  import { ScrollArea, Text } from 'flowact/svelte';
</script>

<ScrollArea label="Release notes" class="notes" fade><Text>A long text</Text></ScrollArea>
```

| prop | type | default | what it does |
|---|---|---|---|
| `axis` | `'vertical' \| 'horizontal' \| 'both'` | `'vertical'` | Which ways it scrolls. `vertical` unless said. |
| `scrollbars` | `'hover' \| 'scroll' \| 'auto' \| 'always' \| 'native'` | `'hover'` | `hover` unless said: under the pointer and while scrolling. `auto` whenever there is more to see. `native` keeps the browser's own. |
| `hideDelay` | `number` |  | Milliseconds a scrollbar stays with `hover` and `scroll`. |
| `stickToEnd` | `boolean` | `false` | Starts at the end and stays there while content is added, until the reader scrolls away. |
| `fade` | `boolean` | `false` | Fades the edges behind which there is more. |
| `label` | `string` |  | The accessible name of the part that scrolls. |
| `onScroll` | `(event: Event & { currentTarget: EventTarget & HTMLElement }) => void` |  | Runs as it scrolls. |
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## ColorModeSwitch

System, light or dark for the whole page. The app stores what `onChange` says and hands it back as `value`.

```svelte
<script lang="ts">
  import { ColorModeSwitch } from 'flowact/svelte';
</script>

<ColorModeSwitch aria-label="Color mode" iconOnly />
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `'system' \| 'light' \| 'dark'` |  | The mode the app stored. It is put on the page as soon as the switch is mounted. Without one the page stays as it is until a press. |
| `defaultValue` | `'system' \| 'light' \| 'dark'` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onChange` | `(mode: ColorMode) => void` |  | Where the app stores the choice. |
| `modes` | `readonly ColorMode[]` |  | All three unless said, in this order. |
| `iconOnly` | `boolean` | `true` | False shows the words beside the icons. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `target` | `HTMLElement` |  | The part of the page that changes. The whole page unless said. Its preset, if it has one, is applied before this. |
| `messages` | `Partial<ColorModeMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

Types in these tables:

```ts
type ColorMode = 'system' | 'light' | 'dark';

interface ColorModeMessages extends Record<ColorMode, string> {
  /** Names the control. */
  label: string;
}
```

## Direction

Sets the writing direction of a part of the page, popups included.

```svelte
<script lang="ts">
  import { Button, Direction } from 'flowact/svelte';
</script>

<Direction dir="rtl"><Button>التالي</Button></Direction>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` | required | The content. |
| `dir` | `'ltr' \| 'rtl'` |  | Left out, the part keeps the direction around it. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

## useShortcut

Runs an action when its keys are pressed anywhere on the page, such as saving with Ctrl or Command and S.

```svelte
<script lang="ts">
  import { Button, Kbd, useShortcut } from 'flowact/svelte';

  const save = () => console.log('saved');
  useShortcut('mod+s', save);
</script>

<Button onPress={save}>Save <Kbd>Ctrl S</Kbd></Button>
```

| argument | type | default | what it does |
|---|---|---|---|
| `keys` | `string \| false \| undefined \| (() => string \| false \| undefined)` | required | The keys, joined with `+`. `mod` is Command on a Mac and Ctrl elsewhere. `false` turns the shortcut off, and a function can say so later. |
| `run` | `() => void` | required | What the keys do. The browser does not act on them. |

A single letter or sign does nothing while a person types in a field. Keys that a menu or another control has already used do nothing either. Call it in the script of a component.

## useClipboard

Copies text and says how it went, for a copy action that is not a [CopyButton](#copybutton), such as a row of a menu.

```svelte
<script lang="ts">
  import { Button, DropdownMenu, useClipboard } from 'flowact/svelte';

  const clipboard = useClipboard();
</script>

<DropdownMenu items={[{ label: 'Copy the number', onSelect: () => clipboard.copy('A-1042') }]}>
  {#snippet trigger(props)}<Button {...props}>{clipboard.state === 'copied' ? 'Copied' : 'Order A-1042'}</Button>{/snippet}
</DropdownMenu>
```

| option | type | default | what it does |
|---|---|---|---|
| `messages` | `Partial<Pick<CopyButtonMessages, 'copied' \| 'failed'>>` | `{ copied: 'Copied', failed: 'Copy failed' }` | What a screen reader hears after a copy. |

It gives back:

| name | type | what it does |
|---|---|---|
| `state` | `'idle' \| 'copied' \| 'failed'` | How the last copy went. It goes back to `idle` after two seconds. |
| `copy(text)` | `(text: string) => Promise<boolean>` | Copies the text, and gives whether the browser let it. Call it from a press or a key. |

Call it in the script of a component. Read `clipboard.state` where it is used: a copy in a variable does not change.

## useElementSize

Follows the width and height of an element, for a part that draws something else in a narrow place.

```svelte
<script lang="ts">
  import { Card, useElementSize } from 'flowact/svelte';

  const box = useElementSize();
</script>

<div {@attach box.ref}><Card>{(box.size?.width ?? 0) < 400 ? 'Mon to Fri' : 'Monday to Friday'}</Card></div>
```

It gives back:

| name | type | what it does |
|---|---|---|
| `size` | `ElementSize \| undefined` | The border box as `width` and `height` in px. Undefined on the server, and while the element is not on the page. |
| `ref` | `(el: Element \| null) => void` | What `{@attach}` puts on the element. |

A container query in CSS needs no script, so use one where only the style changes. Read `box.size` where it is used: a copy in a variable does not change.

## useOpen

Holds whether something is open, with the actions to open and close it, for a dialog or a panel that opens from several places.

```svelte
<script lang="ts">
  import { Button, Dialog, useOpen, useShortcut } from 'flowact/svelte';

  const help = useOpen();
  useShortcut('?', help.toggle);
</script>

<Button onPress={help.show}>Help</Button>
<Dialog title="Help" bind:open={help.open}>Press ? to open this from anywhere.</Dialog>
```

| argument | type | default | what it does |
|---|---|---|---|
| `initial` | `boolean` | `false` | Whether it starts open. |

It gives back:

| name | type | what it does |
|---|---|---|
| `open` | `boolean` | Whether it is open. `bind:open` can write it. |
| `setOpen(open)` | `(open: boolean) => void` | Opens or closes it. Fits `onOpenChange` of a component. |
| `show()` | `() => void` | Opens it. |
| `hide()` | `() => void` | Closes it. |
| `toggle()` | `() => void` | Turns it over. |

A component that opens by its own trigger needs none of this. Read `help.open` where it is used: a copy in a variable does not change.

## VisuallyHidden

A text only a screen reader gets. Draws `span`, or the element `as` names.

```svelte
<script lang="ts">
  import { Button, VisuallyHidden } from 'flowact/svelte';
</script>

<Button>
  Delete
  <VisuallyHidden> the task Foundation</VisuallyHidden>
</Button>
```

| prop | type | default | what it does |
|---|---|---|---|
| `children` | `Snippet` |  | The content. |

Attributes of the element, such as `id`, `class`, `data-*` and `aria-*`, are passed on.

<!-- ui-docs:end -->
