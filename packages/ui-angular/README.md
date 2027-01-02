# flowact/angular: basic components

The Angular components of the basic UI kit. The list further down has an example and the props of each. The rules they all follow, on values, forms, sizes, `messages`, icons and CSP, are in [`flowact/ui`](https://github.com/flowaction/flowact/blob/main/packages/ui/README.md). What is one element, such as a button, is a directive on an element of the app; the rest are elements that start with `fs-`. They take the same preset and the same classes as `flowact/grid` and `flowact/gantt`.

Install [`flowact`](https://github.com/flowaction/flowact/blob/main/README.md#quick-start) with `npm install flowact`, then import from `flowact/angular`.

`npx flowact mcp` gives a coding agent these pages, the props, and the examples of the installed version ([setup](https://github.com/flowaction/flowact/blob/main/README.md#with-a-coding-agent)).

```html
<fs-dialog [(open)]="open" title="New task">
  <fs-select [items]="items" [(value)]="status" aria-label="Status" />
  <button fsButton variant="primary" [loading]="saving()" (press)="save()">Save</button>
</fs-dialog>
```

## What differs in Angular

| What you want | What you use |
|---|---|
| Hear a press | `(press)` |
| Hear a value | `[(value)]` or `(valueChange)` |
| Hear open and close | `[(open)]` or `(openChange)` |
| Put content in | Children |
| The button that opens an overlay | `[fsTrigger]="dialog"` on the button and `#dialog` on the overlay |
| Close from inside | `dialog.close()` |
| An empty form at each opening | `@if (open())` around the children, which stay while the overlay is closed |
| The row of buttons of an overlay | `fsFooter` on the button |
| Attributes of the control inside `<fs-...>` | `[aria]` |
| Give an `<fs-...>` a width or a class | An element around it. Those with no box of their own (`display: contents`), such as `fs-search-input`, take no class |
| Put a control of another library in a `Field` | `connectControl`, [described here](https://github.com/flowaction/flowact/blob/main/packages/ui/README.md#controls-of-other-libraries) |

## Angular forms

The controls work with `formControlName`, `[formControl]`, `[(ngModel)]` and the `[formField]` of signal forms, with nothing to import or set up in the kit. The app imports `ReactiveFormsModule`, `FormsModule` or `FormField` as it does for a native input. The kit itself never imports `@angular/forms`: an app without it neither installs nor ships it.

```html
<form [formGroup]="task">
  <fs-field label="Status" [error]="task.controls.status.touched && task.controls.status.invalid ? 'Pick a status' : undefined">
    <fs-select [items]="items" formControlName="status" />
  </fs-field>
  <fs-date-picker formControlName="due" />
</form>
```

- The form's value is the value of the control, of the type in the tables below. `null` and `undefined` mean empty:

| Control | The value of a form | What `null` shows |
|---|---|---|
| Input, Textarea, SearchInput, PasswordInput, OtpInput | `string` | No text. Emptied by hand it is `''`. |
| NativeSelect | `string` | The `placeholder`, or no option. |
| NumberInput, Rating | `number \| null` | Empty, no star. |
| Select, Combobox, RadioGroup | `string \| null` | Nothing chosen. |
| Select and Combobox with `multiple`, CheckboxGroup, ToggleGroup, TagsInput | `string[]` | Nothing chosen, no tag. Emptied by hand it is `[]`. |
| Checkbox, Switch | `boolean` | Off. |
| Slider | `number`, or a list for a range | `defaultValue`, else `min`. A range needs a `defaultValue` for this. |
| ColorPicker | `string \| null` | No color. |
| FileUpload | `File[]` | No file. |
| DatePicker, Calendar, TimePicker, DateTimePicker, MonthPicker | `string \| null`, with `range` `{ start, end } \| null` | No date. |

- Hold a control with a form directive or with `[(value)]`, never both. The form does not hear what the binding writes, and the last to write is what shows.
- The first value belongs in the `FormControl`. `defaultValue` does nothing under a form, except in a Slider.
- `disabled` and `required` follow the form. For a Checkbox that has to be on, use `Validators.requiredTrue`.
- A control is touched once focus leaves the whole of it, its popup too. `updateOn: 'blur'` needs Angular 22.2.5. An invalid control is marked once it is touched. A Calendar and a ToggleGroup draw no mark, so give their Field the error. The text of the error is the app's, in the `error` of the Field.
- An OtpInput under `formControlName` or `ngModel` takes digits only: Angular reads the `pattern` attribute as a validator of its own for the whole text.

## Limits

- Under a strict CSP the page needs `<meta property="csp-nonce">` in its `<head>`. It needs no value.
- Server rendering in Angular: the build and the takeover in Chrome were checked by hand. Import `flowact/ui.css` for the look before any script runs.

<!-- ui-docs:start, generated from the types and their comments. Do not edit by hand. -->

Below is every Angular component with an example and its props, generated from the types and their doc comments.

- Actions: [Button](#button), [IconButton](#iconbutton), [ButtonLink](#buttonlink), [ButtonGroup](#buttongroup), [Toggle](#toggle), [ToggleGroup](#togglegroup), [DropdownMenu](#dropdownmenu), [ContextMenu](#contextmenu), [SplitButton](#splitbutton), [CopyButton](#copybutton)
- Form controls: [Form](#form), [useForm](#useform), [Field](#field), [FieldSet](#fieldset), [Label](#label), [Input](#input), [Textarea](#textarea), [InputGroup](#inputgroup), [PasswordInput](#passwordinput), [NativeSelect](#nativeselect), [Select](#select), [Combobox](#combobox), [Checkbox](#checkbox), [CheckboxGroup](#checkboxgroup), [RadioGroup](#radiogroup), [Switch](#switch), [DatePicker](#datepicker), [Calendar](#calendar), [TimePicker](#timepicker), [DateTimePicker](#datetimepicker), [MonthPicker](#monthpicker), [NumberInput](#numberinput), [Slider](#slider), [Rating](#rating), [OtpInput](#otpinput), [TagsInput](#tagsinput), [MaskedInput](#maskedinput), [Mention](#mention), [TreeSelect](#treeselect), [ColorPicker](#colorpicker), [FileUpload](#fileupload), [SearchInput](#searchinput)
- Overlays: [Dialog](#dialog), [AlertDialog](#alertdialog), [Sheet](#sheet), [Popover](#popover), [Tooltip](#tooltip), [Drawer](#drawer), [HoverCard](#hovercard), [Tour](#tour), [FloatingPanel](#floatingpanel), [Trigger](#trigger)
- Navigation: [Tabs](#tabs), [TabNav](#tabnav), [TableOfContents](#tableofcontents), [Breadcrumb](#breadcrumb), [Pagination](#pagination), [Link](#link), [Stepper](#stepper), [TreeView](#treeview), [SkipLink](#skiplink), [Sidebar](#sidebar), [NavigationMenu](#navigationmenu), [Menubar](#menubar), [Command](#command), [CommandDialog](#commanddialog), [Toolbar](#toolbar)
- Feedback: [Alert](#alert), [Banner](#banner), [Toaster](#toaster), [Progress](#progress), [Spinner](#spinner), [Skeleton](#skeleton), [Empty](#empty), [ProgressCircle](#progresscircle), [Indicator](#indicator)
- Content: [Card](#card), [Accordion](#accordion), [Collapsible](#collapsible), [Table](#table), [Avatar](#avatar), [AvatarGroup](#avatargroup), [Badge](#badge), [Icon](#icon), [Heading](#heading), [Text](#text), [Prose](#prose), [Code](#code), [Kbd](#kbd), [Item](#item), [SortableList](#sortablelist), [DataList](#datalist), [Stat](#stat), [EventTimeline](#eventtimeline), [Tag](#tag), [Image](#image), [Carousel](#carousel), [CodeBlock](#codeblock), [VirtualScroller](#virtualscroller)
- Chat and agents: [Message](#message), [Bubble](#bubble), [Marker](#marker), [MessageScroller](#messagescroller), [PromptInput](#promptinput), [Attachment](#attachment), [Trace](#trace), [Questionnaire](#questionnaire), [Shimmer](#shimmer), [TypingIndicator](#typingindicator)
- Layout: [Stack](#stack), [Columns](#columns), [Container](#container), [AspectRatio](#aspectratio), [Separator](#separator), [Resizable](#resizable), [TileLayout](#tilelayout), [ScrollArea](#scrollarea)
- Utilities: [ColorModeSwitch](#colormodeswitch), [Direction](#direction), [useShortcut](#useshortcut), [useClipboard](#useclipboard), [useElementSize](#useelementsize), [useOpen](#useopen), [VisuallyHidden](#visuallyhidden), [FsAttrs](#fsattrs), [FsMount](#fsmount)

## Button

Runs an action when it is pressed, such as save or delete.

On the native button, so `form`, `name`, `class` and every ARIA attribute are the element's own. `label` makes it an icon button and names it. `press` runs only when the button can be pressed: never while disabled, `aria-disabled` or loading. Nor does `(click)`. Selector: `button[fsButton]`.

```ts
import { Component } from '@angular/core';
import { Button } from 'flowact/angular';

@Component({
  selector: 'app-button-example',
  imports: [Button],
  template: `
    <button fsButton variant="primary" (press)="save()">Save</button>
    <button fsButton variant="ghost">Cancel</button>
  `,
})
export class ButtonExample {
  protected readonly save = () => console.log('saved');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | `button` unless said, so a button in a form does not submit it by accident. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `label` | `string` |  | The visible name. |
| `(press)` | `void` |  | Runs on a click, a tap, Enter and Space. |
| content | content |  | The content. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## IconButton

An action shown as an icon alone, with a name that a screen reader reads.

On the native button, so `form`, `name`, `class` and every ARIA attribute are the element's own. `label` makes it an icon button and names it. `press` runs only when the button can be pressed: never while disabled, `aria-disabled` or loading. Nor does `(click)`. Selector: `button[fsButton]`.

```ts
import { Component } from '@angular/core';
import { Button } from 'flowact/angular';

@Component({
  selector: 'app-icon-button-example',
  imports: [Button],
  template: `
    <button fsButton label="Add a task" (press)="add()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  `,
})
export class IconButtonExample {
  protected readonly add = () => console.log('added');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name. An icon alone has none. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | `button` unless said, so a button in a form does not submit it by accident. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `(press)` | `void` |  | Runs on a click, a tap, Enter and Space. |
| content | content |  | The content. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## ButtonLink

A link that looks like a button. Selector: `[fsButtonLink]`. Meant for `a`.

```ts
import { Component } from '@angular/core';
import { ButtonLink } from 'flowact/angular';

@Component({
  selector: 'app-button-link-example',
  imports: [ButtonLink],
  template: `
    <a fsButtonLink href="/tasks/new" variant="primary">New task</a>
  `,
})
export class ButtonLinkExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | What the colour means. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## ButtonGroup

Joins buttons, inputs and selects into one row. Selector: `[fsButtonGroup]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Button, ButtonGroup, ButtonGroupText } from 'flowact/angular';

@Component({
  selector: 'app-button-group-example',
  imports: [Button, ButtonGroup, ButtonGroupText],
  template: `
    <div fsButtonGroup aria-label="Range">
      <span fsButtonGroupText>Show</span>
      <button fsButton>Day</button>
      <button fsButton>Week</button>
      <button fsButton>Month</button>
    </div>
  `,
})
export class ButtonGroupExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in. |

### ButtonGroupText

A plain text between the members of a ButtonGroup. Selector: `[fsButtonGroupText]`. Meant for `span`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Toggle

A button that stays pressed. Selector: `fs-toggle`.

```ts
import { Component, signal } from '@angular/core';
import { Toggle } from 'flowact/angular';

@Component({
  selector: 'app-toggle-example',
  imports: [Toggle],
  template: `
    <fs-toggle [(pressed)]="bold">Bold</fs-toggle>
  `,
})
export class ToggleExample {
  protected readonly bold = signal(false);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(pressed)]` | `boolean` |  | Whether it is pressed, when the app holds it. |
| `defaultPressed` | `boolean` |  | Whether it starts pressed, when the component holds it. |
| `variant` | `'ghost' \| 'outline'` | `'ghost'` | The look. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `label` | `string` |  | The accessible name of a toggle that holds only an icon. |
| `aria` | `Attrs` |  |  |
| content | content |  | The content. |

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## ToggleGroup

Buttons in a row of which one or several stay pressed. Selector: `fs-toggle-group`.

```ts
import { Component, signal } from '@angular/core';
import { ToggleGroup } from 'flowact/angular';

@Component({
  selector: 'app-toggle-group-example',
  imports: [ToggleGroup],
  template: `
    <fs-toggle-group label="View" [items]="views" [(value)]="view" variant="segmented" [emptiable]="false" />
  `,
})
export class ToggleGroupExample {
  protected readonly views = [
    { value: 'list', label: 'List' },
    { value: 'board', label: 'Board' },
  ];
  protected readonly view = signal<readonly string[]>(['list']);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ToggleItem[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the group. |
| `[(value)]` | `readonly string[]` |  | The pressed values, one at most unless `multiple`. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `multiple` | `boolean` | `false` | Takes several values, as an array. |
| `emptiable` | `boolean` | `true` | False keeps one pressed once any is. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `gap` | `0 \| 1 \| 2 \| 3 \| 4` |  | Steps of 4 px between the toggles. 0 attaches them. |
| `variant` | `ToggleVariant \| 'segmented'` |  | `segmented` draws them as one control. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `iconOnly` | `boolean` | `false` | Shows the icons alone, and names each toggle with its label. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last toggle to the first. True unless said. |
| `aria` | `Attrs` |  |  |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

Types in these tables:

```ts
interface ToggleItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
}

type ToggleVariant = 'ghost' | 'outline';

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## DropdownMenu

Actions and settings from a button. `[fsTrigger]` puts the behaviour on it. Selector: `fs-dropdown-menu`.

```ts
import { Component } from '@angular/core';
import { Button, DropdownMenu, Trigger, type MenuEntry } from 'flowact/angular';

@Component({
  selector: 'app-dropdown-menu-example',
  imports: [Button, DropdownMenu, Trigger],
  template: `
    <button fsButton [fsTrigger]="dropdownMenu">Actions</button>
    <fs-dropdown-menu #dropdownMenu [items]="items" (select)="choose($event.value)" />
  `,
})
export class DropdownMenuExample {
  protected readonly items: readonly MenuEntry[] = [
    { label: 'Rename', shortcut: 'F2' },
    { type: 'separator' },
    { label: 'Delete', tone: 'danger' },
  ];
  protected readonly choose = (value: string) => console.log(value);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly MenuEntry[]` | required | The rows, as data. |
| `(select)` | `{ value: string; item: MenuActionEntry; }` |  | Every plain row, in submenus too, after its own `onSelect`. |
| `disabled` | `boolean` | `false` | Leaves the trigger as it is. In a ContextMenu, the browser's own menu shows. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'bottom'` | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` | `'start'` | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| `itemTemplate` | `TemplateRef<{ $implicit: MenuItemContent; }>` |  | Draws the label of a row in the app's own way: `<ng-template #row let-item>`. `label` stays what typing finds. |
| `aria` | `Attrs` |  |  |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## ContextMenu

The same menu at the pointer, on a right click, a long press, or Shift+F10 on an area that takes focus. Selector: `fs-context-menu`.

```ts
import { Component } from '@angular/core';
import { Card, CardContent, ContextMenu, Trigger, type MenuEntry } from 'flowact/angular';

@Component({
  selector: 'app-context-menu-example',
  imports: [Card, CardContent, ContextMenu, Trigger],
  template: `
    <div fsCard [fsTrigger]="contextMenu" tabindex="0"><div fsCardContent>Right click here</div></div>
    <fs-context-menu #contextMenu [items]="items" (select)="choose($event.value)" />
  `,
})
export class ContextMenuExample {
  protected readonly items: readonly MenuEntry[] = [{ label: 'Copy' }, { label: 'Paste' }];
  protected readonly choose = (value: string) => console.log(value);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly MenuEntry[]` | required | The rows, as data. |
| `disabled` | `boolean` | `false` | Leaves the trigger as it is. In a ContextMenu, the browser's own menu shows. |
| `(select)` | `{ value: string; item: MenuActionEntry; }` |  | Every plain row, in submenus too, after its own `onSelect`. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `itemTemplate` | `TemplateRef<{ $implicit: MenuItemContent; }>` |  | Draws the label of a row in the app's own way: `<ng-template #row let-item>`. `label` stays what typing finds. |
| `aria` | `Attrs` |  |  |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## SplitButton

One action, and a menu of its other ways beside it. `aria` reaches the action's button, with any other native attribute in it. Selector: `fs-split-button`.

```ts
import { Component } from '@angular/core';
import { SplitButton, type MenuEntry } from 'flowact/angular';

@Component({
  selector: 'app-split-button-example',
  imports: [SplitButton],
  template: `
    <fs-split-button variant="primary" [items]="more" (press)="save()" (select)="choose($event.value)">
      Save
    </fs-split-button>
  `,
})
export class SplitButtonExample {
  protected readonly more: readonly MenuEntry[] = [{ value: 'draft', label: 'Save as a draft' }];
  protected readonly save = () => console.log('saved');
  protected readonly choose = (value: string) => console.log(value);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly MenuEntry[]` | required | The menu, as a DropdownMenu takes it. |
| `(select)` | `{ value: string; item: MenuActionEntry; }` |  | Every plain row, after its own `onSelect`. |
| `menuDisabled` | `boolean` | `false` | Turns off the menu alone. `disabled` turns off both, and so does `loading`. |
| `messages` | `Partial<SplitButtonMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'outline'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | `button` unless said, so a button in a form does not submit it by accident. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` |  | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` | `'end'` | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| `(press)` | `void` |  | Runs on a click, a tap, Enter and Space. |
| `itemTemplate` | `TemplateRef<{ $implicit: MenuItemContent; }>` |  | Draws the label of a row in the app's own way, as in a DropdownMenu. |
| `aria` | `Attrs` |  |  |
| content | content |  | The content. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## CopyButton

Copies a text, and says that it did.

On the native button. `copy` says whether the browser let it. Selector: `button[fsCopyButton]`.

```ts
import { Component } from '@angular/core';
import { CopyButton } from 'flowact/angular';

@Component({
  selector: 'app-copy-button-example',
  imports: [CopyButton],
  template: `
    <button fsCopyButton value="npm install flowact"></button>
  `,
})
export class CopyButtonExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string \| (() => string)` | required | The text to copy, or what gives it at the press. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | `ghost` unless said. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `showLabel` | `boolean` | `false` | Shows the word beside the icon. |
| `messages` | `Partial<CopyButtonMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `(copy)` | `boolean` |  | Runs after a try, with `false` when the browser refused. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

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

On the native form. `onSubmit` is an input and not an event, since the form waits for the promise it returns and hands the errors it returns to their fields. Selector: `form[fsForm]`.

```ts
import { Component } from '@angular/core';
import { Button, Field, FieldGroup, Form, Input, type FormValues } from 'flowact/angular';

@Component({
  selector: 'app-form-example',
  imports: [Button, Field, FieldGroup, Form, Input],
  template: `
    <form fsForm [onSubmit]="save">
      <div fsFieldGroup>
        <fs-field label="Email" name="email" required><input fsInput type="email" /></fs-field>
        <button fsButton type="submit" variant="primary">Send</button>
      </div>
    </form>
  `,
})
export class FormExample {
  protected readonly save = async (values: FormValues) => {
    console.log(values);
  };
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `schema` | `StandardSchema<unknown, Output>` |  | Checks the values and turns them into what `onSubmit` gets. |
| `errors` | `FormErrors` |  | Errors from the server by field name. Each goes away once its field is edited. |
| `validateOn` | `'submit' \| 'blur' \| 'change'` |  | When a field is first checked. After that, and after a refused submit, it is checked on every change. |
| `form` | `FormLink` |  | What [`useForm`](#useform) gave: it then knows which fields were changed and visited, and the rows of a repeated part. |
| `onSubmit` | `(values: Output, submit: FormSubmit) => void \| Readonly<Record<string, string \| readonly string[] \| undefined>> \| Promise<void \| Readonly<Record<string, string \| readonly string[] \| undefined>>>` |  | Runs once every check passed. While the promise it returns is open the form is busy and refuses another submit. Errors it returns go to their fields, and one under a name no field has shows at the top of the form. Without it the browser sends the form as usual. When it throws or its promise fails, the form is no longer busy and says nothing: catch the failure and return an error. |
| `(busyChange)` | `boolean` |  | Runs when `onSubmit` starts and ends. |
| content | content |  | The content. |

### FieldGroup

Stacks fields, and is what their `responsive` orientation measures. Selector: `[fsFieldGroup]`. Meant for `div`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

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

```ts
import { Component } from '@angular/core';
import { Button, Field, FieldGroup, Form, Input, NumberInput, useForm } from 'flowact/angular';

@Component({
  selector: 'app-use-form-example',
  imports: [Button, Field, FieldGroup, Form, Input, NumberInput],
  template: `
    <form fsForm [form]="form" [onSubmit]="save">
      <div fsFieldGroup>
        @for (row of form.rows().lines; track row.key; let at = $index) {
          <div fsFieldGroup>
            <fs-field label="Title" [name]="'lines.' + at + '.title'" required><input fsInput [defaultValue]="row.value.title" /></fs-field>
            <fs-field label="Count" [name]="'lines.' + at + '.count'"><fs-number-input [defaultValue]="row.value.count" /></fs-field>
            <button fsButton [disabled]="at === 0" (press)="form.move('lines', at, at - 1)">Move up</button>
            <button fsButton (press)="form.remove('lines', at)">Remove</button>
          </div>
        }
        <button fsButton (press)="form.add('lines', { title: '', count: 1 })">Add a line</button>
        <button fsButton type="submit" variant="primary" [disabled]="!form.dirty()">Save</button>
        <button fsButton type="reset" [disabled]="!form.dirty()">Undo the changes</button>
      </div>
    </form>
  `,
})
export class UseFormExample {
  protected readonly form = useForm({ rows: { lines: [{ title: 'Oak frames', count: 4 }, { title: 'Glass', count: 8 }] } });
  protected readonly save = () => this.form.keep();
}
```

| option | type | default | what it does |
|---|---|---|---|
| `rows` | `Record<string, readonly object[]>` |  | The repeated parts by name, with the rows each starts with. Read once. |

It gives back, with the first four as signals:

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

Name the fields of a row by place, `lines.0.title`: `onSubmit` and the `schema` then get a list of objects, and an error under that name shows in that field. A reset puts back the `defaultValue` of each field, so after `keep()` give the fields what was saved. The rows take it by themselves. Read the signals where they are used.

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

`label` and `description` take a template for more than text. Selector: `fs-field`.

```ts
import { Component } from '@angular/core';
import { Field, Input } from 'flowact/angular';

@Component({
  selector: 'app-field-example',
  imports: [Field, Input],
  template: `
    <fs-field label="Project name" description="Everyone in the team sees it." required>
      <input fsInput name="project" />
    </fs-field>
  `,
})
export class FieldExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `disabled` | `boolean` |  | Disables the control inside. |
| `name` | `string` |  | The name the control submits under when it has none of its own, and the one a Form's errors are matched with. |
| `messages` | `Partial<FieldMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `required` | `boolean` | `false` | Marks the label and makes the control inside required. |
| `invalid` | `boolean` | `false` | Marks the control as wrong without a text. |
| `error` | `string \| readonly string[] \| undefined` |  | Shows at once and marks the control as wrong. Several are listed. Without it the Field shows what the Form or the browser found. |
| `orientation` | `'vertical' \| 'horizontal' \| 'responsive'` |  | `horizontal` puts the label beside the control. `responsive` does so once its FieldGroup is 480 px wide. |
| `count` | `boolean` | `false` | Shows how long the text is, and its `maxlength`. |
| `label` | `string \| TemplateRef<unknown>` |  | The visible name. |
| `description` | `string \| TemplateRef<unknown>` |  | A line of help under the name, read out with it. |
| content | content |  | The content. |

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

Groups fields under one legend. Selector: `fieldset[fsFieldSet]`.

```ts
import { Component } from '@angular/core';
import { Field, FieldSet, Input } from 'flowact/angular';

@Component({
  selector: 'app-field-set-example',
  imports: [Field, FieldSet, Input],
  template: `
    <fieldset fsFieldSet legend="Address">
      <fs-field label="Street"><input fsInput name="street" /></fs-field>
      <fs-field label="City"><input fsInput name="city" /></fs-field>
    </fieldset>
  `,
})
export class FieldSetExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `legend` | `string` | required | The name of the group. |
| `disabled` | `boolean` |  | Disables every control inside. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| content | content |  | The content. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Label

The label of a control outside a Field, by `for` or around it. Inside a Field, give the Field its `label`. Selector: `label[fsLabel]`.

```ts
import { Component } from '@angular/core';
import { Input, Label } from 'flowact/angular';

@Component({
  selector: 'app-label-example',
  imports: [Input, Label],
  template: `
    <label fsLabel for="nickname">Nickname</label>
    <input fsInput id="nickname" />
  `,
})
export class LabelExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Input

One line of text to type.

On the native input, so `type`, `name`, `placeholder` and every other attribute are the element's own. Selector: `input[fsInput]`.

```ts
import { Component, signal } from '@angular/core';
import { Input } from 'flowact/angular';

@Component({
  selector: 'app-input-example',
  imports: [Input],
  template: `
    <input fsInput aria-label="Name" placeholder="Ada" [(value)]="name" />
  `,
})
export class InputExample {
  protected readonly name = signal('');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | The height of the button of the same size. |
| `[(value)]` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Textarea

A text of several lines. Selector: `textarea[fsTextarea]`.

```ts
import { Component, signal } from '@angular/core';
import { Textarea } from 'flowact/angular';

@Component({
  selector: 'app-textarea-example',
  imports: [Textarea],
  template: `
    <textarea fsTextarea aria-label="Note" autoResize [(value)]="note"></textarea>
  `,
})
export class TextareaExample {
  protected readonly note = signal('');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `autoResize` | `boolean` | `false` | Grows and shrinks with its text, between `minRows` and `maxRows`. |
| `minRows` | `number` | `3` | 3 unless said. |
| `maxRows` | `number` | `12` | 12 unless said. A longer text scrolls inside. |
| `resize` | `'none' \| 'vertical'` | `'vertical'` | The drag handle. `vertical` unless said, and `none` with `autoResize`. |
| `[(value)]` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## InputGroup

One box around an input and what stands beside it. Selector: `[fsInputGroup]`.

```ts
import { Component } from '@angular/core';
import { Input, InputClear, InputGroup, InputGroupAddon } from 'flowact/angular';

@Component({
  selector: 'app-input-group-example',
  imports: [Input, InputClear, InputGroup, InputGroupAddon],
  template: `
    <div fsInputGroup>
      <span fsInputGroupAddon>https://</span>
      <input fsInput aria-label="Site" placeholder="example.com" />
      <button fsInputClear></button>
    </div>
  `,
})
export class InputGroupExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |

### InputGroupAddon

Text, an icon or buttons beside the input of an InputGroup. `block` gives it a row of its own, above or below. Selector: `[fsInputGroupAddon]`. Meant for `span`.

| prop | type | default | what it does |
|---|---|---|---|
| `block` | `boolean` |  | Gives it a row of its own, above or below the input. |
| `variant` | `'plain' \| 'solid'` |  | `solid` sets it off with a ground of its own. |

### InputClear

The button that empties the input of an InputGroup. Selector: `button[fsInputClear]`.

| prop | type | default | what it does |
|---|---|---|---|
| `messages` | `Partial<InputClearMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

Types in these tables:

```ts
interface InputClearMessages {
  /** The name of the button. */
  clear: string;
}
```

## PasswordInput

A password field, with a button that shows what was typed.

`aria` reaches the input itself, with any other native attribute in it, an `id` too. Selector: `fs-password-input`.

```ts
import { Component, signal } from '@angular/core';
import { PasswordInput } from 'flowact/angular';

@Component({
  selector: 'app-password-input-example',
  imports: [PasswordInput],
  template: `
    <fs-password-input name="password" [(value)]="password" [aria]="{ 'aria-label': 'Password' }" />
  `,
})
export class PasswordInputExample {
  protected readonly password = signal('');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `autoComplete` | `'current-password' \| 'new-password' \| 'off'` | `'current-password'` | What a password manager fills in. `current-password` unless said; a sign-up form wants `new-password`. |
| `[(visible)]` | `boolean` |  | Whether the password shows, when the app owns it. |
| `defaultVisible` | `boolean` |  | Starts with the password readable. |
| `messages` | `Partial<PasswordInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | The height of the button of the same size. |
| `[(value)]` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `aria` | `Attrs` |  |  |

Types in these tables:

```ts
interface PasswordInputMessages {
  /** The name of the button. It stays the same while the password shows: the pressed state says the rest. */
  show: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## NativeSelect

One choice from the list of the browser itself, which works best on a phone.

`aria` reaches the select itself, with any other native attribute in it, an `id` too. Selector: `fs-native-select`.

```ts
import { Component, signal } from '@angular/core';
import { NativeSelect } from 'flowact/angular';

@Component({
  selector: 'app-native-select-example',
  imports: [NativeSelect],
  template: `
    <fs-native-select [items]="statuses" [(value)]="status" [aria]="{ 'aria-label': 'Status' }" />
  `,
})
export class NativeSelectExample {
  protected readonly statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  protected readonly status = signal('todo');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly (Item \| OptionGroup)[]` | required | The rows, as data. |
| `[(value)]` | `string` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `placeholder` | `string` |  | Shows while nothing is chosen. It cannot be chosen, and submits nothing. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `aria` | `Attrs` |  |  |

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Select

One or several choices from a short list.

The element is the box: `class`, `style` and `data-*` stay on it. Its `id` and accessible name move to the control inside. Further attributes for the control go through `aria`. Selector: `fs-select`.

```ts
import { Component, signal } from '@angular/core';
import { Select } from 'flowact/angular';

@Component({
  selector: 'app-select-example',
  imports: [Select],
  template: `
    <fs-select aria-label="Status" [items]="statuses" placeholder="Choose one" [(value)]="status" />
  `,
})
export class SelectExample {
  protected readonly statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  protected readonly status = signal<string | null>(null);
}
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
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `clearable` | `boolean` |  | Shows a button that empties the value. |
| `name` | `string` |  | The name the value is submitted under. Nothing is submitted while nothing is chosen. |
| `form` | `string` |  | The id of the form it belongs to, when it is outside that form. |
| `labelFor` | `(value: string) => string \| undefined` |  | Names a value that is not among `items`, such as one the server has not listed yet. Without it the value itself shows. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Opens as soon as it is mounted: a cell editor that is only a list. |
| `multiple` | `boolean` |  | Takes several values, as an array. |
| `[(value)]` | `string \| readonly string[] \| null` |  | The app owns the value: a page that keeps the old one keeps showing the old one. |
| `defaultValue` | `string \| readonly string[] \| null` |  | The control owns the value, and a form reset returns to this one. |
| `maxLabels` | `number` |  | How many labels the closed control shows before it counts the rest. |
| `id` | `string` |  |  |
| `aria-label` | `string` |  | The visible name. |
| `aria-labelledby` | `string` |  |  |
| `aria-describedby` | `string` |  |  |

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

The element is the box: `class`, `style` and `data-*` stay on it. Its `id` and accessible name move to the input inside. Further attributes for the input go through `aria`. Selector: `fs-combobox`.

```ts
import { Component, signal } from '@angular/core';
import { Combobox } from 'flowact/angular';

@Component({
  selector: 'app-combobox-example',
  imports: [Combobox],
  template: `
    <fs-combobox aria-label="Status" [items]="statuses" placeholder="Search" clearable [(value)]="status" />
  `,
})
export class ComboboxExample {
  protected readonly statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  protected readonly status = signal<string | null>(null);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ListEntry[]` | required | The rows, as data. |
| `[(query)]` | `string` |  | The text in the input, when the app owns it. |
| `(search)` | `string` |  | The text to look options up by, for a list that comes from a server. Empty when the whole list is wanted. |
| `filter` | `false \| 'contains' \| 'startsWith' \| ((item: Item, query: string) => boolean)` | `'contains'` | `contains` unless said. `false` shows `items` as they are, for an app or a server that already filtered them. |
| `status` | `'idle' \| 'loading' \| 'error'` |  | Whether `items` are still on their way, or failed to come. |
| `(loadMore)` | `void` |  | The end of the list was reached, so the app can add the next page. |
| `onCreate` | `(text: string) => unknown` |  | Offers to create the typed text. An input, not an output: the promise it returns keeps the row busy. |
| `freeText` | `boolean` |  | Text that matches no option becomes the value. |
| `messages` | `Partial<ComboboxMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | Attributes for the control: its accessible name, plus what a host such as a data grid pushes (aria-invalid, aria-describedby). |
| `placeholder` | `string` |  | Shows while there is no value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` |  | Can be focused and is submitted, but does not open or change. |
| `required` | `boolean` |  | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `clearable` | `boolean` |  | Shows a button that empties the value. |
| `name` | `string` |  | The name the value is submitted under. Nothing is submitted while nothing is chosen. |
| `form` | `string` |  | The id of the form it belongs to, when it is outside that form. |
| `labelFor` | `(value: string) => string \| undefined` |  | Names a value that is not among `items`, such as one the server has not listed yet. Without it the value itself shows. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Opens as soon as it is mounted: a cell editor that is only a list. |
| `multiple` | `boolean` |  | Takes several values, as an array. |
| `[(value)]` | `string \| readonly string[] \| null` |  | The app owns the value: a page that keeps the old one keeps showing the old one. |
| `defaultValue` | `string \| readonly string[] \| null` |  | The control owns the value, and a form reset returns to this one. |
| `maxSelected` | `number` |  | The other options are disabled once this many are chosen. |
| `keepQuery` | `boolean` |  | Keeps the typed text after a choice, to pick several of its matches. |
| `id` | `string` |  |  |
| `aria-label` | `string` |  | The visible name. |
| `aria-labelledby` | `string` |  |  |
| `aria-describedby` | `string` |  |  |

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

Selector: `fs-checkbox`.

```ts
import { Component, signal } from '@angular/core';
import { Checkbox } from 'flowact/angular';

@Component({
  selector: 'app-checkbox-example',
  imports: [Checkbox],
  template: `
    <fs-checkbox label="Send me a copy" [(checked)]="agreed" />
  `,
})
export class CheckboxExample {
  protected readonly agreed = signal(false);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(checked)]` | `boolean` |  | Whether it is on, when the app holds it. |
| `defaultChecked` | `boolean` |  | Checked at first, and again after a form reset. |
| `indeterminate` | `boolean` |  | Shows that only a part is chosen, whatever `checked` says. A press asks for checked; the app takes this off. |
| `value` | `string` | `on` | What it submits while checked, and its entry in a `CheckboxGroup`. `on` unless said. |
| `label` | `string` |  | Pressing it presses the control. |
| `description` | `string` |  | Read after the name, and outside it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | `card` draws a box whose whole area presses the control. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |
| content | content |  | The content. |
| `parent` | `boolean` |  | The checkbox of a group that follows the others. `CheckboxGroup` sets it for `selectAll`. |
| `aria` | `Attrs` |  | ARIA attributes, and an `id`, for the control or the group. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## CheckboxGroup

Several choices from a list, with an optional checkbox for all of them. Selector: `fs-checkbox-group`.

```ts
import { Component, signal } from '@angular/core';
import { CheckboxGroup } from 'flowact/angular';

@Component({
  selector: 'app-checkbox-group-example',
  imports: [CheckboxGroup],
  template: `
    <fs-checkbox-group label="Show" [items]="statuses" [(value)]="chosen" selectAll />
  `,
})
export class CheckboxGroupExample {
  protected readonly statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  protected readonly chosen = signal<readonly string[]>(['todo']);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ChoiceItem[]` | required | The rows, as data. |
| `[(value)]` | `readonly string[]` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `selectAll` | `boolean` | `false` | A first checkbox that follows the others and sets them all. |
| `messages` | `Partial<CheckboxGroupMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `label` | `string` |  | The visible name of the group. A group inside a field takes the field's label instead. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | The look. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |
| `aria` | `Attrs` |  | ARIA attributes, and an `id`, for the control or the group. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## RadioGroup

One choice from a list that is always in view. Selector: `fs-radio-group`.

```ts
import { Component, signal } from '@angular/core';
import { RadioGroup } from 'flowact/angular';

@Component({
  selector: 'app-radio-group-example',
  imports: [RadioGroup],
  template: `
    <fs-radio-group label="Status" [items]="statuses" [(value)]="status" />
  `,
})
export class RadioGroupExample {
  protected readonly statuses = [
    { value: 'todo', label: 'To do' },
    { value: 'doing', label: 'In progress' },
    { value: 'done', label: 'Done' },
  ];
  protected readonly status = signal<string | null>('todo');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly ChoiceItem[]` | required | The rows, as data. |
| `orientation` | `'vertical' \| 'horizontal'` |  | The direction it runs in, and the arrow keys with it. |
| `[(value)]` | `string \| null` |  | Null chooses nothing. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `label` | `string` |  | The visible name of the group. A group inside a field takes the field's label instead. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | The look. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |
| `aria` | `Attrs` |  | ARIA attributes, and an `id`, for the control or the group. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

Types in these tables:

```ts
interface ChoiceItem {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Switch

Turns a setting on and off at once. Selector: `fs-switch`.

```ts
import { Component, signal } from '@angular/core';
import { Switch } from 'flowact/angular';

@Component({
  selector: 'app-switch-example',
  imports: [Switch],
  template: `
    <fs-switch label="Notify me" [(checked)]="on" />
  `,
})
export class SwitchExample {
  protected readonly on = signal(true);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(checked)]` | `boolean` |  | Whether it is on, when the app holds it. |
| `defaultChecked` | `boolean` |  | Whether it starts on, when the component holds it. |
| `value` | `string` | `on` | What it submits while on. `on` unless said. |
| `icons` | `boolean \| SwitchIcons` | `false` | True draws a check and a cross in the thumb. |
| `loading` | `boolean` | `false` | Shows that the change is being saved, and holds the switch until then. |
| `label` | `string` |  | Pressing it presses the control. |
| `description` | `string` |  | Read after the name, and outside it. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `variant` | `'plain' \| 'card'` |  | `card` draws a box whose whole area presses the control. |
| `name` | `string` |  | The name the value submits under. Without one it submits nothing. |
| `form` | `string` |  | The id of a form elsewhere on the page. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and stops changes. |
| content | content |  | The content. |
| `aria` | `Attrs` |  | ARIA attributes, and an `id`, for the control or the group. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

Types in these tables:

```ts
interface SwitchIcons {
  readonly on: string;
  readonly off: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## DatePicker

One date typed or picked, or with `range` a start and an end. Selector: `fs-date-picker`.

```ts
import { Component, signal } from '@angular/core';
import { DatePicker } from 'flowact/angular';

@Component({
  selector: 'app-date-picker-example',
  imports: [DatePicker],
  template: `
    <fs-date-picker [(value)]="due" [aria]="{ 'aria-label': 'Due date' }" />
  `,
})
export class DatePickerExample {
  protected readonly due = signal<string | null>('2027-01-15');
}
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
| `[(value)]` | `NonNullable<DateValue> \| null` |  | Null for none. Left out, the component keeps it. |
| `defaultValue` | `NonNullable<DateValue> \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `presets` | `readonly PickerPreset<DateValue>[]` |  | Listed beside the calendar. One that starts or ends on a day that cannot be picked is off. |
| `aria` | `Attrs` |  | `id` and the ARIA attributes of the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type DateValue = string | DateRange | null;

interface DateRange {
  readonly start: string | null;
  readonly end: string | null;
}

interface PickerPreset<V> {
  readonly label: string;
  readonly value: V | ((now: string) => V);
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Calendar

A month that stays on the page, to pick a day or, with `range`, a start and an end.

Selector: `fs-calendar`.

```ts
import { Component, signal } from '@angular/core';
import { Calendar } from 'flowact/angular';

@Component({
  selector: 'app-calendar-example',
  imports: [Calendar],
  template: `
    <fs-calendar [(value)]="day" [aria]="{ 'aria-label': 'Start day' }" />
  `,
})
export class CalendarExample {
  protected readonly day = signal<string | null>('2027-01-15');
}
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
| `[(value)]` | `NonNullable<DateValue> \| null` |  | Null for none. Left out, the component keeps it. |
| `defaultValue` | `NonNullable<DateValue> \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `aria` | `Attrs` |  | `id` and the ARIA attributes of the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type DateValue = string | DateRange | null;

interface DateRange {
  readonly start: string | null;
  readonly end: string | null;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## TimePicker

A time of day, typed or picked. Values are `HH:mm`. Selector: `fs-time-picker`.

```ts
import { Component, signal } from '@angular/core';
import { TimePicker } from 'flowact/angular';

@Component({
  selector: 'app-time-picker-example',
  imports: [TimePicker],
  template: `
    <fs-time-picker min="08:00" max="18:00" [step]="30" [(value)]="start" [aria]="{ 'aria-label': 'Start' }" />
  `,
})
export class TimePickerExample {
  protected readonly start = signal<string | null>('09:30');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `min` | `string` |  | The first and the last time that can be picked. A `max` before `min` runs past midnight. |
| `max` | `string` |  | The largest value it takes. |
| `isTimeDisabled` | `(time: string) => boolean` |  | Says for a time, written as the value is, whether it cannot be picked. |
| `messages` | `Partial<TimeMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `[(value)]` | `string \| null` |  | Null for none. Left out, the component keeps it. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `step` | `number` |  | Minutes between the times of the list, and what the arrow keys move the minute by. Any minute can be typed. |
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
| `aria` | `Attrs` |  | `id` and the ARIA attributes of the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## DateTimePicker

A date and a time of day in one control. Values are `YYYY-MM-DDTHH:mm`, the wall clock without a time zone. Selector: `fs-date-time-picker`.

```ts
import { Component, signal } from '@angular/core';
import { DateTimePicker } from 'flowact/angular';

@Component({
  selector: 'app-date-time-picker-example',
  imports: [DateTimePicker],
  template: `
    <fs-date-time-picker [(value)]="due" [aria]="{ 'aria-label': 'Due' }" />
  `,
})
export class DateTimePickerExample {
  protected readonly due = signal<string | null>('2027-01-15T14:00');
}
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
| `[(value)]` | `string \| null` |  | Null for none. Left out, the component keeps it. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `step` | `number` |  | Minutes between the times of the list, and what the arrow keys move the minute by. Any minute can be typed. |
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
| `aria` | `Attrs` |  | `id` and the ARIA attributes of the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## MonthPicker

A month of a year. Values are `YYYY-MM`. Selector: `fs-month-picker`.

```ts
import { Component, signal } from '@angular/core';
import { MonthPicker } from 'flowact/angular';

@Component({
  selector: 'app-month-picker-example',
  imports: [MonthPicker],
  template: `
    <fs-month-picker [(value)]="month" [aria]="{ 'aria-label': 'Billing month' }" />
  `,
})
export class MonthPickerExample {
  protected readonly month = signal<string | null>('2027-01');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `unit` | `'month' \| 'quarter'` | `'month'` | With `'quarter'` it picks a quarter of the calendar year. The value is the first month of the quarter, and any other month of it is read as that one. `min` and `max` let in the quarters that hold them, and `isMonthDisabled` is asked about the first month. |
| `[(value)]` | `string \| null` |  | Null for none. Left out, the component keeps it. |
| `defaultValue` | `string \| null` |  | The value it starts with and a form reset goes back to, when the component holds it. |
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
| `aria` | `Attrs` |  | `id` and the ARIA attributes of the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## NumberInput

A number, typed or stepped, in the format of the reader.

A number outside `min` and `max` goes to the nearest one that fits when Enter is pressed or the focus leaves, and a text the locale does not write (`1,5` in `en-US`) is taken out. The press that did it does not send the form: the control is invalid, with the reason, until the next press.

`className` goes to the box, every other native attribute to the text input. Selector: `fs-number-input`.

```ts
import { Component, signal } from '@angular/core';
import { NumberInput } from 'flowact/angular';

@Component({
  selector: 'app-number-input-example',
  imports: [NumberInput],
  template: `
    <fs-number-input [min]="0" [format]="euro" [(value)]="price" [aria]="{ 'aria-label': 'Price' }" />
  `,
})
export class NumberInputExample {
  protected readonly euro: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR' };
  protected readonly price = signal<number | null>(20);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `number \| null` |  | Null while it is empty. |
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
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `messages` | `Partial<NumberInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `(changeEnd)` | `number \| null` |  | The number once the typing, the press or the key ends. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |

Types in these tables:

```ts
interface NumberInputMessages {
  increase: string;
  decrease: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Slider

A number, or a list of them for a range. Selector: `fs-slider`.

```ts
import { Component, signal } from '@angular/core';
import { Slider } from 'flowact/angular';

@Component({
  selector: 'app-slider-example',
  imports: [Slider],
  template: `
    <fs-slider valueLabel="text" [(value)]="volume" [aria]="{ 'aria-label': 'Volume' }" />
  `,
})
export class SliderExample {
  protected readonly volume = signal(40);
}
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
| `[(value)]` | `Value` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `Value` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `(changeEnd)` | `(value: Value extends number ? number : number[]) => void` |  | The value once the drag or the key ends. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Rating

Stars, or icons of your own, to give a score. Selector: `fs-rating`.

```ts
import { Component, signal } from '@angular/core';
import { Rating } from 'flowact/angular';

@Component({
  selector: 'app-rating-example',
  imports: [Rating],
  template: `
    <fs-rating [(value)]="stars" [aria]="{ 'aria-label': 'Rating' }" />
  `,
})
export class RatingExample {
  protected readonly stars = signal<number | null>(3);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `number \| null` |  | Null while nobody rated. |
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
| `icon` | `IconSource` |  | SVG path data, trusted markup, or a template, instead of the star. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

Types in these tables:

```ts
interface RatingMessages {
  /** The name of each score, and of the whole rating while it is read only. */
  score: (value: number, max: number, readOnly: boolean) => string;
}

type IconSource = string | TemplateRef<unknown>;

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## OtpInput

A code of a few digits, with a box for each.

`id` and `aria-*` go to the input over the boxes, the rest to the element around them. Selector: `fs-otp-input`.

```ts
import { Component } from '@angular/core';
import { OtpInput } from 'flowact/angular';

@Component({
  selector: 'app-otp-input-example',
  imports: [OtpInput],
  template: `
    <fs-otp-input [length]="6" (complete)="check($event)" [aria]="{ 'aria-label': 'Login code' }" />
  `,
})
export class OtpInputExample {
  protected readonly check = (code: string) => console.log(code);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `string` |  | The value, when the app holds it. A change the app does not take is not shown. |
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
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `(complete)` | `string` |  | Sent when the last box is filled, and again when a full code changes. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## TagsInput

Several short words in one field.

`className` goes to the box, every other native attribute to the text input. Selector: `fs-tags-input`.

```ts
import { Component, signal } from '@angular/core';
import { TagsInput } from 'flowact/angular';

@Component({
  selector: 'app-tags-input-example',
  imports: [TagsInput],
  template: `
    <fs-tags-input [max]="5" [(value)]="topics" [aria]="{ 'aria-label': 'Topics' }" />
  `,
})
export class TagsInputExample {
  protected readonly topics = signal<readonly string[]>(['news']);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `readonly string[]` |  | The value, when the app holds it. A change the app does not take is not shown. |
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
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `messages` | `Partial<TagsInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## MaskedInput

A text field that writes the fixed characters of a format by itself, such as a phone number, a plate, or a date. It adds the format to an `fsInput`. Selector: `input[fsMaskedInput]`.

```ts
import { Component, signal } from '@angular/core';
import { Input, MaskedInput } from 'flowact/angular';

@Component({
  selector: 'app-masked-input-example',
  imports: [Input, MaskedInput],
  template: `
    <input fsInput fsMaskedInput="0000-00-00" aria-label="Date" placeholder="YYYY-MM-DD" [(value)]="date" />
  `,
})
export class MaskedInputExample {
  protected readonly date = signal('2027-01-12');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `fsMaskedInput` | `string` | required | `0` takes a digit, `a` a letter and `*` either. The field writes any other character, and one after a backslash. |

A value that does not fill the format is wrong in a form. `unmaskText(text, mask)` gives what was typed without the fixed characters, and `maskText(text, mask)` puts them back. The other props are those of [Input](#input). It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Mention

A text area that offers names after an `@`, and puts the chosen one in the text. Selector: `fs-mention`.

```ts
import { Component, signal } from '@angular/core';
import { Mention } from 'flowact/angular';

@Component({
  selector: 'app-mention-example',
  imports: [Mention],
  template: `
    <fs-mention [aria]="{ 'aria-label': 'Note' }" [items]="people" placeholder="Type @ to name a person" [(value)]="note" />
  `,
})
export class MentionExample {
  protected readonly people = [
    { value: 'ana', label: 'Ana Silva' },
    { value: 'kenji', label: 'Kenji Arai' },
  ];
  protected readonly note = signal('');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly Item[]` | required | Who or what can be mentioned. The label is what goes into the text. |
| `trigger` | `string` | `'@'` | Opens the list, at the start of a word. `@` unless said. |
| `loading` | `boolean` | `false` | Shows that `items` are still on their way. |
| `search` | `(query: string) => void` |  | Runs with what is typed after the trigger. With it the list shows `items` as they are: the app searches. |
| `(mention)` | `Item` |  | The item that went into the text. |
| `[(value)]` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `autoResize` | `boolean` | `false` | Grows and shrinks with its text, between `minRows` and `maxRows`. |
| `minRows` | `number` | `3` | 3 unless said. |
| `maxRows` | `number` | `12` | 12 unless said. A longer text scrolls inside. |
| `resize` | `'none' \| 'vertical'` | `'vertical'` | The drag handle. `vertical` unless said, and `none` with `autoResize`. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `messages` | `Partial<MentionMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |

The value is plain text. To know who was named, keep what `(mention)` gives, and drop those whose name is no longer in the text.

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## TreeSelect

A field that opens a tree to choose from, such as a place, a folder, or a category. Selector: `fs-tree-select`.

```ts
import { Component, signal } from '@angular/core';
import { TreeSelect } from 'flowact/angular';

@Component({
  selector: 'app-tree-select-example',
  imports: [TreeSelect],
  template: `
    <fs-tree-select [aria]="{ 'aria-label': 'Place' }" [items]="places" leavesOnly [(value)]="place" />
  `,
})
export class TreeSelectExample {
  protected readonly places = [
    { value: 'europe', label: 'Europe', children: [{ value: 'lisbon', label: 'Lisbon' }, { value: 'oslo', label: 'Oslo' }] },
    { value: 'asia', label: 'Asia', children: [{ value: 'osaka', label: 'Osaka' }] },
  ];
  protected readonly place = signal<readonly string[]>(['lisbon']);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TreeViewItem[]` | required | The rows, as data. |
| `multiple` | `boolean` | `false` | Gives every item a checkbox. `checkStrategy` says what the value lists. |
| `[(value)]` | `readonly string[]` |  | The chosen values, one at most unless `multiple`. |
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
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `messages` | `Partial<TreeSelectMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## ColorPicker

A field that opens a panel to pick or type a color. Selector: `fs-color-picker`.

```ts
import { Component, signal } from '@angular/core';
import { ColorPicker } from 'flowact/angular';

@Component({
  selector: 'app-color-picker-example',
  imports: [ColorPicker],
  template: `
    <fs-color-picker
      [swatches]="['#0091ff', '#30a46c', '#e5484d']"
      [(value)]="color"
      [aria]="{ 'aria-label': 'Label color' }"
    />
  `,
})
export class ColorPickerExample {
  protected readonly color = signal<string | null>('#0091ff');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `string \| null` |  | Any CSS color. Null for none. |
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
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `messages` | `Partial<ColorPickerMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `(changeEnd)` | `string \| null` |  | The color once the drag, the key or the press ends. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## FileUpload

Takes files, dropped or chosen, within the limits you set.

`aria` reaches the button. Sending the files is the app's. Selector: `fs-file-upload`.

```ts
import { Component, signal } from '@angular/core';
import { FileUpload } from 'flowact/angular';

@Component({
  selector: 'app-file-upload-example',
  imports: [FileUpload],
  template: `
    <fs-file-upload
      accept="image/*"
      multiple
      [maxSize]="1000000"
      description="Pictures up to 1 MB"
      [(value)]="files"
      [aria]="{ 'aria-label': 'Attachments' }"
    />
  `,
})
export class FileUploadExample {
  protected readonly files = signal<readonly File[]>([]);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `readonly File[]` |  | The value, when the app holds it. A change the app does not take is not shown. |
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
| `(reject)` | `readonly RejectedFile[]` |  | The files that were left out, and why. |
| `readOnly` | `boolean` | `false` | Keeps the focus and the submitted value, and refuses changes. |
| `aria` | `Attrs` |  | `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## SearchInput

A box to search with. `aria` reaches the input itself, with any other native attribute in it, an `id` too. Selector: `fs-search-input`.

```ts
import { Component } from '@angular/core';
import { SearchInput } from 'flowact/angular';

@Component({
  selector: 'app-search-input-example',
  imports: [SearchInput],
  template: `
    <fs-search-input placeholder="Search" (search)="search($event)" [aria]="{ 'aria-label': 'Search tasks' }" />
  `,
})
export class SearchInputExample {
  protected readonly search = (text: string) => console.log(text);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `(search)` | `string` |  | Enter, or the text emptied. With `delay` also once typing pauses. |
| `delay` | `number` |  | Milliseconds typing has to pause before `onSearch` runs. |
| `loading` | `boolean` | `false` | Shows a spinner in place of the search icon. |
| `clearable` | `boolean` | `true` | The button that empties it. On unless `false`. Escape does the same. |
| `messages` | `Partial<SearchMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | The height of the button of the same size. |
| `[(value)]` | `string` |  | The text, when the app owns it. |
| `defaultValue` | `string` |  | The text it starts with. A form reset comes back to it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `readOnly` | `boolean` | `false` | Keeps the text selectable, focusable and submitted, and refuses edits. |
| `required` | `boolean` | `false` | An empty value stops the form from being sent. |
| `invalid` | `boolean` | `false` | Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. |
| `name` | `string` |  | The name in the form data. Nothing is sent while it is empty. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `aria` | `Attrs` |  |  |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Dialog

A window over the page. `[fsTrigger]` on a button opens it. Buttons marked `fsFooter` stay in place while the content scrolls. Selector: `fs-dialog`.

```ts
import { Component } from '@angular/core';
import { Button, Dialog, Input, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-dialog-example',
  imports: [Button, Dialog, Input, Trigger],
  template: `
    <button fsButton [fsTrigger]="dialog">Rename</button>
    <fs-dialog #dialog title="Rename the project">
      <input fsInput aria-label="Name" />
      <button fsButton fsFooter variant="primary" (press)="dialog.close()">Done</button>
    </fs-dialog>
  `,
})
export class DialogExample {}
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
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| content | content |  | The content. |
| `[fsFooter]` | content |  | The row of buttons, which stays in place while the content scrolls. |
| `aria` | `Attrs` |  | Attributes of the window itself. Those on `<fs-dialog>` stay on that element, which has no box. |
| `(openDetails)` | `OpenChangeDetails & { readonly open: boolean; }` |  | Right before `openChange`, with what opened or closed it. |
| `close()` | method |  | For a button of the app's own: `<button fsButton fsFooter (press)="dialog.close()">`. |

Types in these tables:

```ts
type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface CloseMessages {
  close: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';
```

## AlertDialog

A question that has to be answered. A press outside does not close it, and Escape is the same as cancel. An element marked `fsMedia` stands above the title. Selector: `fs-alert-dialog`.

```ts
import { Component } from '@angular/core';
import { AlertDialog, Button, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-alert-dialog-example',
  imports: [AlertDialog, Button, Trigger],
  template: `
    <button fsButton [fsTrigger]="alertDialog" tone="danger">Delete</button>
    <fs-alert-dialog
      #alertDialog
      title="Delete this project?"
      description="It is deleted for everyone."
      tone="danger"
      [onConfirm]="remove"
    />
  `,
})
export class AlertDialogExample {
  protected readonly remove = async () => console.log('deleted');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | The heading, which also names it. |
| `description` | `string` | required | What will happen. Read out with the title, so a question always says what it is about. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | A confirm button for something that is hard to undo. |
| `onConfirm` | `() => unknown` |  | A function rather than an output, which would throw away the promise it returns. |
| `initialFocus` | `FocusTarget` |  | Cancel unless said. |
| `finalFocus` | `FocusTarget` |  | What gets focus on closing. The trigger unless said. |
| `messages` | `Partial<AlertDialogMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| content | content |  | The content. |
| `[fsMedia]` | content |  | A picture or an icon above the title. |
| `aria` | `Attrs` |  |  |
| `(openDetails)` | `OpenChangeDetails & { readonly open: boolean; }` |  | Right before `openChange`, with what opened or closed it. |

Types in these tables:

```ts
type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface AlertDialogMessages {
  cancel: string;
  confirm: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';
```

## Sheet

A window held against one side of the screen. Selector: `fs-sheet`.

```ts
import { Component, signal } from '@angular/core';
import { Button, Sheet, Text } from 'flowact/angular';

@Component({
  selector: 'app-sheet-example',
  imports: [Button, Sheet, Text],
  template: `
    <button fsButton (press)="open.set(true)">Filters</button>
    <fs-sheet title="Filters" side="end" [(open)]="open"><p fsText>Choose what the list shows.</p></fs-sheet>
  `,
})
export class SheetExample {
  protected readonly open = signal(false);
}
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
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| content | content |  | The content. |
| `[fsFooter]` | content |  | The row of buttons, which stays in place while the content scrolls. |
| `aria` | `Attrs` |  | Attributes of the window itself. Those on `<fs-dialog>` stay on that element, which has no box. |
| `(openDetails)` | `OpenChangeDetails & { readonly open: boolean; }` |  | Right before `openChange`, with what opened or closed it. |
| `close()` | method |  | For a button of the app's own: `<button fsButton fsFooter (press)="dialog.close()">`. |

Types in these tables:

```ts
type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface CloseMessages {
  close: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';
```

## Popover

A small task beside its trigger. Without a `title`, name it: `[aria]="{ 'aria-label': 'Filters' }"`. Selector: `fs-popover`.

```ts
import { Component } from '@angular/core';
import { Button, Popover, Text, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-popover-example',
  imports: [Button, Popover, Text, Trigger],
  template: `
    <button fsButton [fsTrigger]="popover">Share</button>
    <fs-popover #popover title="Share" arrow>
      <p fsText>Anyone with the link can read it.</p>
      <button fsButton (press)="popover.close()">Done</button>
    </fs-popover>
  `,
})
export class PopoverExample {}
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
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'bottom'` | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` |  | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| content | content |  | The content. |
| `aria` | `Attrs` |  |  |
| `(openDetails)` | `OpenChangeDetails & { readonly open: boolean; }` |  | Right before `openChange`, with what opened or closed it. |
| `close()` | method |  | For a button of the app's own inside. |

Types in these tables:

```ts
type OverlayAnchor = string | HTMLElement | { x: number; y: number } | { getBoundingClientRect: () => DOMRect };

type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

interface CloseMessages {
  close: string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';
```

## Tooltip

A few words about its trigger, on hover and on keyboard focus: `<button fsButton [fsTrigger]="tip">` and `<fs-tooltip #tip text="Save" />`. Selector: `fs-tooltip`.

```ts
import { Component } from '@angular/core';
import { Button, Tooltip, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-tooltip-example',
  imports: [Button, Tooltip, Trigger],
  template: `
    <button fsButton [fsTrigger]="tooltip">Save</button>
    <fs-tooltip #tooltip text="Saves every change" shortcut="mod+s" />
  `,
})
export class TooltipExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `text` | `string` | required | Plain words. A link or a button in a tooltip cannot be reached: use a Popover. |
| `purpose` | `'name' \| 'description'` |  | `name` names the trigger, for a button that is only an icon. `description` adds to the name it has. Told from the trigger unless said. |
| `delay` | `number` | `600` | Milliseconds the pointer rests before it opens. 600 unless said, and none right after a neighbour's tooltip. |
| `closeDelay` | `number` |  | Milliseconds until it closes once the pointer has left. |
| `arrow` | `boolean` | `false` | Draws a small arrow towards what it belongs to. |
| `shortcut` | `string` |  | Shown beside the text and told to screen readers, like `mod+s`. The app handles the keys. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` |  | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |

## Drawer

A Sheet that is dragged: shut, or from one size to the next. `[fsTrigger]` on a button opens it. Buttons marked `fsFooter` stay in place while the content scrolls. Selector: `fs-drawer`.

```ts
import { Component } from '@angular/core';
import { Button, Drawer, Text, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-drawer-example',
  imports: [Button, Drawer, Text, Trigger],
  template: `
    <button fsButton [fsTrigger]="drawer">Filters</button>
    <fs-drawer #drawer title="Filters">
      <p fsText>Drag it down to close it.</p>
      <button fsButton fsFooter variant="primary" (press)="drawer.close()">Show results</button>
    </fs-drawer>
  `,
})
export class DrawerExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | Names the drawer. `hideTitle` keeps the name and takes it off the screen. |
| `hideTitle` | `boolean` | `false` | Takes the title off the screen and keeps it as the name. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `side` | `'start' \| 'end' \| 'top' \| 'bottom'` | `'bottom'` | `bottom` unless said. `start` and `end` follow the writing direction. |
| `size` | `'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Height and text size. Controls of one size line up. |
| `snapPoints` | `readonly DrawerSnapPoint[]` |  | Where it can rest. With more than one, dragging and the handle go from one to the next. |
| `[(snapPoint)]` | `DrawerSnapPoint` |  | The height it rests at, when the app holds it. |
| `defaultSnapPoint` | `DrawerSnapPoint` |  | The height it opens at. |
| `modalAbove` | `DrawerSnapPoint` |  | At this snap point and below, the page behind stays usable. |
| `handle` | `boolean` | `true` | The bar at the edge. On unless `false`. |
| `closeButton` | `boolean` | `false` | Off unless said: a drawer is dragged shut. |
| `closeOnOutsidePress` | `boolean` |  | Whether a press beside it closes it. |
| `dismissible` | `boolean` | `true` | `false` keeps Escape, a drag and a press outside from closing it, and tells `onDismissAttempt`. |
| `(dismissAttempt)` | `void` |  | Runs when someone tries to close a drawer that is not `dismissible`. |
| `modal` | `boolean` | `true` | `false` leaves the page behind usable. |
| `initialFocus` | `FocusTarget` |  | What gets focus on opening. The first focusable element unless said. |
| `finalFocus` | `FocusTarget` |  | What gets focus on closing. The trigger unless said. |
| `messages` | `Partial<DrawerMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| content | content |  | The content. |
| `[fsFooter]` | content |  | The row of buttons, which stays in place while the content scrolls. |
| `aria` | `Attrs` |  | Attributes of the drawer itself. Those on `<fs-drawer>` stay on that element, which has no box. |
| `(openDetails)` | `OpenChangeDetails & { readonly open: boolean; }` |  | Right before `openChange`, with what opened or closed it. |
| `close()` | method |  | For a button of the app's own: `<button fsButton fsFooter (press)="drawer.close()">`. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;

interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}

type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';
```

## HoverCard

A preview of what a link points to: `<a href="/kim" [fsTrigger]="card">` and `<fs-hover-card #card>`. Selector: `fs-hover-card`.

```ts
import { Component } from '@angular/core';
import { HoverCard, Link, Text, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-hover-card-example',
  imports: [HoverCard, Link, Text, Trigger],
  template: `
    <a fsLink [fsTrigger]="hoverCard" href="/people/ada">Ada</a>
    <fs-hover-card #hoverCard><p fsText>Draws calendars. Joined in March.</p></fs-hover-card>
  `,
})
export class HoverCardExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `delay` | `number` |  | Milliseconds the pointer rests on the trigger before it opens. |
| `closeDelay` | `number` |  | Milliseconds until it closes once the pointer has left. |
| `arrow` | `boolean` | `false` | Draws a small arrow towards what it belongs to. |
| `disabled` | `boolean` | `false` | Keeps it shut. The trigger stays a link. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `side` | `'top' \| 'bottom' \| 'start' \| 'end'` |  | The side it stands on. Without room there it turns to the other side. |
| `align` | `'start' \| 'center' \| 'end'` |  | Which edge of that side it lines up with. |
| `sideOffset` | `number` | `4` | The gap in px. 4 unless said, and room for the arrow when there is one. |
| content | content |  | The content. |
| `aria` | `Attrs` |  |  |

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Tour

Leads through a screen one part at a time, for a first visit or a new feature. Each step stands beside its part, which stays lit while the rest of the page is dimmed. Selector: `fs-tour`.

```ts
import { Component, signal } from '@angular/core';
import { Button, ButtonGroup, Tour } from 'flowact/angular';

@Component({
  selector: 'app-tour-example',
  imports: [Button, ButtonGroup, Tour],
  template: `
    <div fsButtonGroup aria-label="Orders">
      <button fsButton id="tour-new">New order</button>
      <button fsButton id="tour-export">Export</button>
    </div>
    <button fsButton variant="ghost" (press)="open.set(true)">Show me around</button>
    <fs-tour [steps]="steps" [(open)]="open" />
  `,
})
export class TourExample {
  protected readonly open = signal(false);
  protected readonly steps = [
    { target: '#tour-new', title: 'Start here', description: 'Every order begins with this button.' },
    { target: '#tour-export', title: 'Take it with you', description: 'A file with the orders you see.' },
    { title: 'That is all' },
  ];
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `steps` | `readonly TourStep[]` | required | The parts to show, in order. One without a target, or whose target is not on the page, stands in the middle of the screen. |
| `[(step)]` | `number` |  | The step on screen, from 0, when the app holds it. |
| `defaultStep` | `number` | `0` | Where it starts, when the component holds it. Opened again, it starts there again. |
| `(finish)` | `void` |  | Runs when the last step is done, before it closes. Leaving early only closes it. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `messages` | `Partial<TourMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | Attributes of the popover itself. |

The page goes to a target that is out of sight. Tab stays in the step, Escape or the button in the corner ends the tour, and a press beside it does nothing. Each next step is read out.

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## FloatingPanel

A window that stays over the page while the page is used, such as notes, a chat, or the details of what is selected. It is moved by its head and sized by its corner. Selector: `fs-floating-panel`.

```ts
import { Component } from '@angular/core';
import { Button, FloatingPanel, Textarea, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-floating-panel-example',
  imports: [Button, FloatingPanel, Textarea, Trigger],
  template: `
    <button fsButton [fsTrigger]="panel">Notes</button>
    <fs-floating-panel #panel title="Notes">
      <textarea fsTextarea aria-label="Notes" rows="4" defaultValue="Ask the glazier for a second price."></textarea>
    </fs-floating-panel>
  `,
})
export class FloatingPanelExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `title` | `string` | required | Names the panel. It is also what the panel is dragged by. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `defaultPlace` | `Partial<FloatingPlace>` |  | Where it opens first. What is left out follows: the bottom corner at the end side, 360 px wide, as high as its content. Opened again, it stands where it was left. |
| `(placeChangeEnd)` | `FloatingPlace` |  | Runs once a move or a resize ends, for an app that keeps the place. |
| `resizable` | `boolean` | `true` | The corner that sizes it. On unless `false`. |
| `minWidth` | `number` | `200` | The narrowest it gets, in px. |
| `minHeight` | `number` | `120` | The lowest it gets, in px. |
| `initialFocus` | `FocusTarget` |  | The first focusable element unless said. `'content'` is the panel itself. |
| `finalFocus` | `FocusTarget` |  | The trigger unless said, or what had focus before. |
| `messages` | `Partial<FloatingPanelMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| content | content |  | The content. |
| `[fsFooter]` | content |  | The row of buttons, which stays in place while the content scrolls. |
| `aria` | `Attrs` |  | Attributes of the panel itself. Those on `<fs-floating-panel>` stay on that element, which has no box. |
| `(openDetails)` | `OpenChangeDetails & { readonly open: boolean; }` |  | Right before `openChange`, with what opened or closed it. |
| `close()` | method |  | For a button of the app's own. |

The arrow keys on the dots beside its name move it, and those on its corner size it, by 10 px or by 50 px with Shift. Escape during a drag puts it back. It never leaves the window of the browser.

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Trigger

Puts the behaviour of an overlay on the app's own button: `<button fsButton [fsTrigger]="menu">` for a `<fs-dropdown-menu #menu …>` anywhere in the template. For a ContextMenu it goes on the area. One button can open one thing and be explained by another: `[fsTrigger]="[menu, tip]"`. The number of overlays is read once. Selector: `[fsTrigger]`.

```ts
import { Component } from '@angular/core';
import { Button, Dialog, Tooltip, Trigger } from 'flowact/angular';

@Component({
  selector: 'app-trigger-example',
  imports: [Button, Dialog, Tooltip, Trigger],
  template: `
    <button fsButton [fsTrigger]="[share, tip]">Share</button>
    <fs-dialog #share title="Share this file" />
    <fs-tooltip #tip text="Opens a dialog" />
  `,
})
export class TriggerExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `fsTrigger` | `Overlay \| readonly Overlay[]` | required | The overlay to open, or a list of them for a button with a tooltip too. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Tabs

Shows one part of a page at a time, by its tab.

The row of tabs from `items`, and a template with `fsTabPanel` for each. Selector: `fs-tabs`.

```ts
import { Component, signal } from '@angular/core';
import { TabPanel, Tabs } from 'flowact/angular';

@Component({
  selector: 'app-tabs-example',
  imports: [TabPanel, Tabs],
  template: `
    <fs-tabs label="Project" [items]="tabs" [(value)]="tab">
      <ng-template fsTabPanel="plan">The plan</ng-template>
      <ng-template fsTabPanel="files">Three files</ng-template>
    </fs-tabs>
  `,
})
export class TabsExample {
  protected readonly tabs = [
    { value: 'plan', label: 'Plan' },
    { value: 'files', label: 'Files', count: 3 },
  ];
  protected readonly tab = signal('plan');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TabItem[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the row of tabs. |
| `[(value)]` | `string \| null` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string` |  | The first tab that can be chosen, unless said. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `activation` | `'automatic' \| 'manual'` | `'automatic'` | `manual` waits for Enter or Space, for a panel that takes time to load. |
| `keepMounted` | `boolean` | `false` | Keeps the panels nobody sees in the page, so what was typed in them stays. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last tab to the first. True unless said. |
| `variant` | `'pill' \| 'underline'` |  | Without one the theme decides. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |

### TabPanel

The panel of one tab, as a template: `<ng-template fsTabPanel="general">` or `<p *fsTabPanel="'general'">`. Selector: `[fsTabPanel]`.

| prop | type | default | what it does |
|---|---|---|---|
| `fsTabPanel` | `string` | required | The `value` of the tab it belongs to. |

Types in these tables:

```ts
interface TabItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly count?: number | string;
  readonly disabled?: boolean;
}
```

## TabNav

Links that look like tabs, for parts of a page with addresses of their own. Selector: `fs-tab-nav`.

```ts
import { Component } from '@angular/core';
import { TabNav } from 'flowact/angular';

@Component({
  selector: 'app-tab-nav-example',
  imports: [TabNav],
  template: `
    <fs-tab-nav label="Pages" [items]="pages" value="board" />
  `,
})
export class TabNavExample {
  protected readonly pages = [
    { value: 'board', label: 'Board', href: '/board' },
    { value: 'list', label: 'List', href: '/list' },
  ];
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TabNavItem[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the navigation. |
| `value` | `string \| null` | `null` | The page the app is on. |
| `(navigate)` | `{ value: string; event: MouseEvent; }` |  | Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. |
| `variant` | `'pill' \| 'underline'` |  | Without one the theme decides. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |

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
```

## TableOfContents

Links to the headings of a long page, with the one the reader is at marked. It reads the headings by itself. Selector: `fs-table-of-contents`.

```ts
import { Component } from '@angular/core';
import { TableOfContents } from 'flowact/angular';

@Component({
  selector: 'app-table-of-contents-example',
  imports: [TableOfContents],
  template: `
    <fs-table-of-contents target="#how-to" />
    <article id="how-to">
      <h2>Measure</h2>
      <p>Take the height at both sides.</p>
      <h2>Cut</h2>
      <p>Leave the width of the saw.</p>
      <h3>The corners</h3>
      <p>Forty five degrees, all four.</p>
    </article>
  `,
})
export class TableOfContentsExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `target` | `string \| HTMLElement` | `'main'` | The element whose headings are read: a selector or the element. Without a `main` it is the whole page. |
| `headings` | `string` | `'h2, h3'` | Which headings, as a selector. |
| `items` | `readonly ContentsItem[]` |  | The rows, when the app knows them. Then a server can draw them too, and no heading is read. |
| `offset` | `number` | `0` | How far from the top a heading counts as reached, and stops after a press: the height of a header that stays. |
| `label` | `string` | `'On this page'` | The accessible name of the navigation. |
| `(navigate)` | `{ id: string; event: MouseEvent; }` |  | Runs on a plain press. Call `event.preventDefault()` to scroll in the app's own way. |

A heading without an `id` gets one from its words. The list follows headings that come, go, and change. For a smooth way to the heading set `scroll-behavior` on the page, inside `@media (prefers-reduced-motion: no-preference)`. To keep the list in sight give it `position: sticky`.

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

Where the page stands in the app. Selector: `[fsBreadcrumb]`. Meant for `nav`.

```ts
import { Component } from '@angular/core';
import { Breadcrumb, BreadcrumbItem, BreadcrumbList } from 'flowact/angular';

@Component({
  selector: 'app-breadcrumb-example',
  imports: [Breadcrumb, BreadcrumbItem, BreadcrumbList],
  template: `
    <nav fsBreadcrumb>
      <ol fsBreadcrumbList>
        <li fsBreadcrumbItem><a href="/projects">Projects</a></li>
        <li fsBreadcrumbItem><span aria-current="page">Site build</span></li>
      </ol>
    </nav>
  `,
})
export class BreadcrumbExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name of the navigation. "Breadcrumb" unless said. |

### BreadcrumbList

The list of steps. Selector: `[fsBreadcrumbList]`. Meant for `ol`.

### BreadcrumbItem

One step. The last one takes `aria-current="page"`. Selector: `[fsBreadcrumbItem]`. Meant for `li`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Pagination

Buttons for the pages of a long list, with the far ones folded into dots. Selector: `fs-pagination`.

```ts
import { Component, signal } from '@angular/core';
import { Pagination } from 'flowact/angular';

@Component({
  selector: 'app-pagination-example',
  imports: [Pagination],
  template: `
    <fs-pagination [(page)]="page" [total]="95" [pageSize]="10" />
  `,
})
export class PaginationExample {
  protected readonly page = signal(1);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(page)]` | `number` |  | With `[(page)]`. Left out, the component keeps the page, from `defaultPage`. |
| `defaultPage` | `number` |  | The page it starts on, from 1. |
| `total` | `number` |  | How many items there are, with `pageSize`. Or give `pageCount`. |
| `pageSize` | `number` | `10` | Default: 10. |
| `pageCount` | `number` |  | The number of pages, instead of `total` and `pageSize`. |
| `siblings` | `number` | `1` | Pages on each side of the current one. Default: 1. |
| `boundaries` | `number` | `1` | Pages that always show at each end. Default: 1. |
| `showEnds` | `boolean` | `false` | Adds the buttons to the first and the last page. |
| `iconOnly` | `boolean` | `false` | Leaves the words out of the previous and next buttons. Their names stay. |
| `getHref` | `(page: number) => string` |  | The address of a page. With it the pages are links, without it buttons. |
| `(navigate)` | `{ value: number; event: Event; }` |  | Runs on a plain press of a page that has an address. Call `event.preventDefault()` and hand the address to a router. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `messages` | `Partial<PaginationMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `label` | `string` |  | Name of the landmark, for a second pagination on the page. |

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

A link in a text. Selector: `[fsLink]`. Meant for `a`.

```ts
import { Component } from '@angular/core';
import { Link, Text } from 'flowact/angular';

@Component({
  selector: 'app-link-example',
  imports: [Link, Text],
  template: `
    <p fsText>
      Read the <a fsLink href="/guide">guide</a> first.
    </p>
  `,
})
export class LinkExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `underline` | `'always' \| 'hover' \| 'none'` |  | When the line under it shows. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Stepper

Shows the steps of a task, and which one a person is at.

The row of steps from `items`, and a `StepPanel` for each as its children. Selector: `fs-stepper`.

```ts
import { Component, signal } from '@angular/core';
import { StepPanel, Stepper } from 'flowact/angular';

@Component({
  selector: 'app-stepper-example',
  imports: [StepPanel, Stepper],
  template: `
    <fs-stepper label="Order" [items]="steps" controls [(value)]="step">
      <ng-template fsStepPanel="address">Where it ships</ng-template>
      <ng-template fsStepPanel="payment">How you pay</ng-template>
    </fs-stepper>
  `,
})
export class StepperExample {
  protected readonly steps = [
    { value: 'address', label: 'Address' },
    { value: 'payment', label: 'Payment' },
  ];
  protected readonly step = signal<string | null>('address');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly StepItem[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name. |
| `[(value)]` | `string \| null` |  | The current step. |
| `defaultValue` | `string` |  | The first step, unless said. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `linear` | `boolean` | `true` | False lets people take the steps in any order. |
| `clickable` | `boolean` | `true` | False draws the steps without buttons, for one that only shows how far it is. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last step to the first. True unless said. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `labelPlacement` | `'end' \| 'bottom'` |  | `bottom` puts the text under the mark, in a horizontal stepper. |
| `controls` | `boolean` | `false` | Adds a Back and a Next button under the content. |
| `keepMounted` | `boolean` | `false` | Keeps the content of the other steps in the page, so what was typed in it stays. |
| `messages` | `Partial<StepperMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

### StepPanel

The content of one step, as a template: `<ng-template fsStepPanel="address">`. Selector: `[fsStepPanel]`.

| prop | type | default | what it does |
|---|---|---|---|
| `fsStepPanel` | `string` | required | The `value` of the step it belongs to. |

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

Selector: `fs-tree-view`.

```ts
import { Component, signal } from '@angular/core';
import { TreeView } from 'flowact/angular';

@Component({
  selector: 'app-tree-view-example',
  imports: [TreeView],
  template: `
    <fs-tree-view label="Files" [items]="files" [(expanded)]="open" />
  `,
})
export class TreeViewExample {
  protected readonly files = [
    { value: 'src', label: 'src', children: [{ value: 'app', label: 'app.ts' }] },
    { value: 'readme', label: 'readme.md' },
  ];
  protected readonly open = signal<readonly string[]>(['src']);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly TreeViewItem[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name. |
| `selection` | `'single' \| 'multiple' \| 'none'` | `'single'` | `none` is for a tree of links, of actions or of checkboxes alone. `single` unless said. |
| `[(value)]` | `readonly string[]` |  | The selected values, one at most unless `multiple`. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `activation` | `'automatic' \| 'manual'` | `'manual'` | `automatic` selects as the arrow keys move, with one item selectable. |
| `checkable` | `boolean` | `false` | Gives every item a checkbox, apart from the selection. |
| `[(checked)]` | `readonly string[]` |  | Whether it is on, when the app holds it. |
| `defaultChecked` | `readonly string[]` |  | Whether it starts on, when the component holds it. |
| `checkStrategy` | `'leaf' \| 'trunk' \| 'branch' \| 'independent'` | `'leaf'` | What `checked` lists: the leaves, the outermost whole branches, every whole branch and leaf, or each item for itself without passing it on. `leaf` unless said. |
| `[(expanded)]` | `readonly string[]` |  | The open branches, when the app holds them. |
| `defaultExpanded` | `readonly string[]` |  | The branches that start open. |
| `expandOnPress` | `boolean` | `true` | False leaves opening a branch to its arrow and the keys. |
| `loadChildren` | `(value: string, options: { signal: AbortSignal }) => void \| Promise<unknown>` |  | Runs when a branch with an empty list opens. Put its children into `items`, then let the promise end. |
| `current` | `string \| null` |  | The page the app is on, for a tree of links. |
| `(action)` | `{ value: string; event: Event \| undefined; }` |  | A press or Enter, also on a link: call `event.preventDefault()` and hand the address to a router. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `keepMounted` | `boolean` | `false` | Keeps closed branches in the page. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `lines` | `boolean` | `false` | Draws a line down each open branch. |
| `name` | `string` |  | The name the values submit under: the checked ones with `checkable`, or else the selected ones. |
| `messages` | `Partial<TreeViewMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  | More attributes for the tree element. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## SkipLink

The first thing in the page: seen once it has focus, it takes the keyboard to the element with this id: `<a fsSkipLink="main"></a>`. Selector: `a[fsSkipLink]`.

```ts
import { Component } from '@angular/core';
import { SkipLink } from 'flowact/angular';

@Component({
  selector: 'app-skip-link-example',
  imports: [SkipLink],
  template: `
    <a fsSkipLink="content"></a>
    <main id="content">The page</main>
  `,
})
export class SkipLinkExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `fsSkipLink` | `string` | required | The id of the element to go to. |
| `messages` | `Partial<SkipLinkMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| content | content |  | The content. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

Types in these tables:

```ts
interface SkipLinkMessages {
  /** Shown unless the link has content of its own. */
  skip: string;
}
```

## Sidebar

The navigation of an app beside its content.

The content is what stands inside. It fills its box, so that box needs a height. Selector: `fs-sidebar`.

```ts
import { Component, signal } from '@angular/core';
import { Sidebar, SidebarTrigger, type SidebarEntry } from 'flowact/angular';

@Component({
  selector: 'app-sidebar-example',
  imports: [Sidebar, SidebarTrigger],
  template: `
    <fs-sidebar label="Main" [items]="pages" [value]="page()">
      <main>
        <button fsSidebarTrigger></button>
        The page
      </main>
    </fs-sidebar>
  `,
})
export class SidebarExample {
  protected readonly pages: readonly SidebarEntry[] = [
    { value: 'home', label: 'Home', href: '/' },
    { value: 'inbox', label: 'Inbox', href: '/inbox', badge: 12 },
  ];
  protected readonly page = signal('home');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly SidebarEntry[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the navigation. |
| `value` | `string \| null` |  | The page the app is on. The rows above it unfold. |
| `(navigate)` | `{ value: string; event: Event; }` |  | Runs on a plain press of a link. Call `event.preventDefault()` and hand the address to a router. |
| `side` | `'start' \| 'end'` | `'start'` | `start` unless said. For one on each side, put one Sidebar inside the other. |
| `variant` | `'plain' \| 'floating' \| 'inset'` |  | `floating` is a card beside the content, `inset` makes the content the card. |
| `collapse` | `'icon' \| 'hide' \| 'none'` | `'icon'` | What closing leaves: its icons, nothing, or `none` for one that does not close. `icon` unless said. |
| `[(open)]` | `boolean` |  | The app remembers it, if it is to be remembered. |
| `defaultOpen` | `boolean` | `true` | Starts open, when the component holds it. |
| `[(expanded)]` | `Readonly<Record<string, boolean>>` |  | Which rows and groups a person folded or unfolded, by value. The rest follow `value` and `defaultExpanded`. |
| `defaultExpanded` | `Readonly<Record<string, boolean>>` |  | The groups that start open or closed, by value. |
| `resizable` | `boolean` | `false` | Shows a handle at its edge, for the pointer and the arrow keys. |
| `[(width)]` | `number` | `256` | In px. 256 unless said. |
| `defaultWidth` | `number` |  | The width it starts with, in px. |
| `minWidth` | `number` |  | 200 and 480 unless said. |
| `maxWidth` | `number` |  | The widest a drag makes it, in px. |
| `sheetBelow` | `number` |  | Read once. |
| `shortcut` | `string \| false` | `mod+b` | Opens and closes it from anywhere on the page. `mod+b` unless said, and none for one at the end. |
| `loading` | `boolean` | `false` | Draws grey rows while the entries are on their way. |
| `messages` | `Partial<SidebarMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| content | content |  | What stands beside the sidebar. |
| `toggle()` | method |  | Opens or closes what shows now, the sidebar or its sheet. |

### SidebarTrigger

Opens and closes the Sidebar it stands in, from anywhere in its content. With one inside another, `side` says which. Selector: `button[fsSidebarTrigger]`.

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `side` | `'start' \| 'end'` |  | Which Sidebar it opens, where one stands inside the other. The nearest unless said. |
| `label` | `string` |  | The accessible name, for a button that is only an icon. |
| `(press)` | `void` |  | Runs on a click, a tap, Enter and Space. |
| content | content |  | The content. |

### SidebarHeader

Above the rows, and staying there: `<ng-template fsSidebarHeader let-state>`. `state.open` says whether there is room for more than an icon. Selector: `ng-template[fsSidebarHeader]`.

### SidebarFooter

Below the rows. Selector: `ng-template[fsSidebarFooter]`.

### SidebarExtra

After the last row, scrolling with them. Selector: `ng-template[fsSidebarExtra]`.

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
```

## NavigationMenu

The links of a site, some with a panel under them.

Selector: `fs-navigation-menu`.

```ts
import { Component } from '@angular/core';
import { NavigationMenu, type NavigationMenuItem } from 'flowact/angular';

@Component({
  selector: 'app-navigation-menu-example',
  imports: [NavigationMenu],
  template: `
    <fs-navigation-menu label="Site" [items]="sites" value="home" />
  `,
})
export class NavigationMenuExample {
  protected readonly sites: readonly NavigationMenuItem[] = [
    { value: 'home', label: 'Overview', href: '/' },
    { value: 'products', label: 'Products', links: [{ value: 'grid', label: 'Grid', href: '/grid', description: 'Tables that edit' }] },
  ];
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly NavigationMenuItem[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the navigation. |
| `value` | `string \| null` |  | The page the app is on. |
| `(navigate)` | `{ value: string; event: Event; }` |  | Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | The direction it runs in, and the arrow keys with it. |
| `collapseBelow` | `number` | `640` | Read once. |
| `openOnHover` | `boolean` | `true` | `false` opens panels on a press alone. |
| `delay` | `number` |  | Milliseconds the pointer rests on a button before its panel opens. |
| `closeDelay` | `number` |  | Milliseconds until it closes once the pointer has left. |
| `align` | `'start' \| 'center' \| 'end'` |  | Where the panel stands along its button. |
| `indicator` | `boolean` | `false` | A line under the open item, or the current one. |
| `messages` | `Partial<NavigationMenuMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `panelTemplate` | `TemplateRef<{ $implicit: NavigationMenuItem; }>` |  | What the panel of an item with `panel` shows: `<ng-template #more let-item>`. |
| `aria` | `Attrs` |  |  |

### NavigationMenuLink

A link of a panel the app draws. Following it closes the panel. Its content stands in for `label` and `description`. Selector: `fs-navigation-menu-link`.

| prop | type | default | what it does |
|---|---|---|---|
| `href` | `string` | required | The address. |
| `value` | `string` |  | What `value` and `onNavigate` of the menu call it. The address unless said. |
| `label` | `string` |  | The visible name. |
| `description` | `string` |  | A line of help under the name, read out with it. |
| `icon` | `IconSource` |  | SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `target` | `string` |  |  |
| `aria` | `Attrs` |  |  |
| content | content |  | The content. |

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

interface NavigationMenuMessages {
  /** The name of the button that opens the panel of an item that is a link too. */
  more: (label: string) => string;
}

type Attrs = Readonly<Record<string, string | true | undefined>>;

type IconSource = string | TemplateRef<unknown>;
```

## Menubar

The menus of an application in a row. Selector: `fs-menubar`.

```ts
import { Component } from '@angular/core';
import { Menubar, type MenubarMenu } from 'flowact/angular';

@Component({
  selector: 'app-menubar-example',
  imports: [Menubar],
  template: `
    <fs-menubar label="Document" [menus]="menus" (select)="choose($event.value)" />
  `,
})
export class MenubarExample {
  protected readonly menus: readonly MenubarMenu[] = [
    { label: 'File', items: [{ value: 'new', label: 'New' }, { value: 'open', label: 'Open' }] },
    { label: 'View', items: [{ value: 'zoom', label: 'Zoom in' }] },
  ];
  protected readonly choose = (value: string) => console.log(value);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `menus` | `readonly MenubarMenu[]` | required | The menus, each with a label and its rows. |
| `label` | `string` | required | The accessible name. |
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in, and the arrow keys with it. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last menu to the first. True unless said. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `(select)` | `{ value: string; item: MenuActionEntry; }` |  | Every plain row of every menu, after its own `onSelect`. |
| `itemTemplate` | `TemplateRef<{ $implicit: MenuItemContent; }>` |  | Draws the label of a row in the app's own way: `<ng-template #row let-item>`. |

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

A search field over a list of actions and pages that stays open. An element marked `fsFooter` stands under the list. In a window of its own it is `fs-command-dialog`. Selector: `fs-command`.

```ts
import { Component } from '@angular/core';
import { Command, type CommandEntry } from 'flowact/angular';

@Component({
  selector: 'app-command-example',
  imports: [Command],
  template: `
    <fs-command label="Commands" [items]="commands" [onSelect]="choose" />
  `,
})
export class CommandExample {
  protected readonly commands: readonly CommandEntry[] = [
    { value: 'new', label: 'New task', keywords: ['add'] },
    { value: 'theme', label: 'Change theme' },
  ];
  protected readonly choose = (value: string) => console.log(value);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly CommandEntry[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the search field and its list. |
| `emptyItems` | `readonly CommandEntry[]` |  | Shown instead of `items` while nothing is typed: recent or suggested rows. |
| `onSelect` | `(value: string, item: CommandItem) => unknown` |  | Every row that ran, after its own. A function rather than an output, which would throw away the promise it returns. |
| `[(query)]` | `string` |  | The text in the field, when the app owns it. |
| `defaultQuery` | `string` |  | The text the search field starts with. |
| `[(pages)]` | `readonly string[]` |  | The open pages, from the first to the one on screen, by the value of the rows that open them. |
| `defaultPages` | `readonly string[]` |  | The pages it starts on. |
| `filter` | `'fuzzy' \| 'contains' \| 'startsWith' \| false \| ((item: { label: string; keywords?: readonly string[] }, query: string) => boolean \| number)` | `'fuzzy'` | `fuzzy` unless said: the typed letters in their order. `false` shows `items` as they are, for a list a server filtered. |
| `status` | `'idle' \| 'loading' \| 'error'` |  | Shows that rows are loading, or that they did not come. |
| `(loadMore)` | `void` |  | The end of the list was reached, so the app can add more. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last row to the first. True unless said. |
| `messages` | `Partial<CommandMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `[fsFooter]` | content |  | A line under the list. |
| `itemTemplate` | `TemplateRef<{ $implicit: CommandItem; }>` |  | Draws the label of a row in the app's own way: `<ng-template #row let-item>`. `label` stays what a search finds. |
| `aria` | `Attrs` |  | Attributes of the Command itself. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## CommandDialog

A Command in a window, from a shortcut or `[fsTrigger]` on a button. Selector: `fs-command-dialog`.

```ts
import { Component } from '@angular/core';
import { Button, CommandDialog, Trigger, type CommandEntry } from 'flowact/angular';

@Component({
  selector: 'app-command-dialog-example',
  imports: [Button, CommandDialog, Trigger],
  template: `
    <button fsButton [fsTrigger]="commandDialog">Search</button>
    <fs-command-dialog #commandDialog label="Commands" [items]="commands" shortcut="mod+k" [onSelect]="choose" />
  `,
})
export class CommandDialogExample {
  protected readonly commands: readonly CommandEntry[] = [{ value: 'new', label: 'New task' }];
  protected readonly choose = (value: string) => console.log(value);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly CommandEntry[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name of the search field and its list. |
| `shortcut` | `string \| false` | `'mod+k'` | Opens and closes it from anywhere on the page. |
| `closeOnSelect` | `boolean` | `true` | `false` keeps it open after a row ran. |
| `emptyItems` | `readonly CommandEntry[]` |  | Shown instead of `items` while nothing is typed: recent or suggested rows. |
| `onSelect` | `(value: string, item: CommandItem) => unknown` |  | Every row that ran, after its own. A function rather than an output, which would throw away the promise it returns. |
| `[(query)]` | `string` |  | The text in the field, when the app owns it. |
| `defaultQuery` | `string` |  | The text the search field starts with. |
| `[(pages)]` | `readonly string[]` |  | The open pages, from the first to the one on screen, by the value of the rows that open them. |
| `defaultPages` | `readonly string[]` |  | The pages it starts on. |
| `filter` | `'fuzzy' \| 'contains' \| 'startsWith' \| false \| ((item: { label: string; keywords?: readonly string[] }, query: string) => boolean \| number)` | `'fuzzy'` | `fuzzy` unless said: the typed letters in their order. `false` shows `items` as they are, for a list a server filtered. |
| `status` | `'idle' \| 'loading' \| 'error'` |  | Shows that rows are loading, or that they did not come. |
| `(loadMore)` | `void` |  | The end of the list was reached, so the app can add more. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last row to the first. True unless said. |
| `messages` | `Partial<CommandMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `[fsFooter]` | content |  | A line under the list. |
| `itemTemplate` | `TemplateRef<{ $implicit: CommandItem; }>` |  | Draws the label of a row in the app's own way: `<ng-template #row let-item>`. `label` stays what a search finds. |
| `aria` | `Attrs` |  | Attributes of the Command itself. |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Toolbar

Buttons, toggles, menus and fields with one tab stop. `fsToggle` and `fs-toggle-group` join by themselves. Selector: `[fsToolbar]`.

```ts
import { Component } from '@angular/core';
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarInput, ToolbarLink, ToolbarSeparator } from 'flowact/angular';

@Component({
  selector: 'app-toolbar-example',
  imports: [Toolbar, ToolbarButton, ToolbarGroup, ToolbarInput, ToolbarLink, ToolbarSeparator],
  template: `
    <div fsToolbar label="Text">
      <div fsToolbarGroup label="Style">
        <button fsToolbarButton (press)="bold()">Bold</button>
        <button fsToolbarButton>Italic</button>
      </div>
      <div fsToolbarSeparator></div>
      <a fsToolbarLink href="/help">Help</a>
      <input fsToolbarInput label="Find" placeholder="Find" />
    </div>
  `,
})
export class ToolbarExample {
  protected readonly bold = () => console.log('bold');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name. |
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in, and the arrow keys with it. |
| `loop` | `boolean` | `true` | Whether the arrow keys go from the last control to the first. True unless said. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `variant` | `'box' \| 'plain'` |  | `box` draws a surface, as the views of this product do. `plain` draws nothing around the controls. |

### ToolbarGroup

Buttons that belong together. Selector: `[fsToolbarGroup]`.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name of the group. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |

### ToolbarButton

A Button of the toolbar. With `[fsTrigger]` it opens a menu or a popover from there. Selector: `button[fsToolbarButton]`.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name of a button that is only an icon. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'danger'` |  | An action that is hard to undo. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | Keeps the press target and its focus while the work runs, instead of taking the button away. |
| `(press)` | `void` |  | Runs on a click, a tap, Enter and Space. |
| content | content |  | The content. |

### ToolbarSeparator

A line between groups. Selector: `[fsToolbarSeparator]`.

### ToolbarLink

On the app's own link, so a router's directive stands beside it. Selector: `a[fsToolbarLink]`.

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'link'` | `'ghost'` | The look. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |

### ToolbarInput

On a native text field. The arrow keys leave it only from its ends. Selector: `input[fsToolbarInput]`.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name. |
| `disabled` |  |  | Takes no input. A form leaves its value out. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Alert

A message that stays on the page, such as a warning or an error.

`live` reads it out when it appears: `assertive` for an error, `polite` for the rest. Selector: `[fsAlert]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Alert, AlertActions, AlertDescription, AlertTitle, Button } from 'flowact/angular';

@Component({
  selector: 'app-alert-example',
  imports: [Alert, AlertActions, AlertDescription, AlertTitle, Button],
  template: `
    <div fsAlert tone="warning">
      <div fsAlertTitle>The plan is two days late</div>
      <div fsAlertDescription>Move the end date or cut a task.</div>
      <div fsAlertActions><button fsButton size="sm">Review</button></div>
    </div>
  `,
})
export class AlertExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'danger' \| 'success' \| 'warning' \| 'info'` |  | What the colour means. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it appears. Leave it out for an alert that is there from the start. |

### AlertTitle

The first line. Selector: `[fsAlertTitle]`. Meant for `div`.

### AlertDescription

What happened and what to do. Selector: `[fsAlertDescription]`. Meant for `div`.

### AlertActions

The buttons. Selector: `[fsAlertActions]`. Meant for `div`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Banner

One message for the whole page or app, from edge to edge. For a message inside the page, take an [Alert](#alert). Selector: `[fsBanner]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Banner, BannerActions, ButtonLink } from 'flowact/angular';

@Component({
  selector: 'app-banner-example',
  imports: [Banner, BannerActions, ButtonLink],
  template: `
    <div fsBanner tone="info">
      The office is closed on Friday.
      <div fsBannerActions><a fsButtonLink size="xs" href="#hours">Opening hours</a></div>
    </div>
  `,
})
export class BannerExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the color means. Gray unless said. |
| `sticky` | `boolean` | `false` | Stays at the top while the page scrolls. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it appears. Leave it out for a banner that is there from the start. |

### BannerActions

The buttons or links after the text. Selector: `[fsBannerActions]`. Meant for `div`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Toaster

Where toasts show. Place it once, near the root of the app. Selector: `fs-toaster`.

```ts
import { Component } from '@angular/core';
import { Button, Toaster, toast } from 'flowact/angular';

@Component({
  selector: 'app-toaster-example',
  imports: [Button, Toaster],
  template: `
    <button fsButton (press)="save()">Save</button>
    <fs-toaster />
  `,
})
export class ToasterExample {
  protected readonly save = () => toast.success('Saved');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `position` | `'top-start' \| 'top-center' \| 'top-end' \| 'bottom-start' \| 'bottom-center' \| 'bottom-end'` | `'bottom-end'` | Default: `bottom-end`. Start and end follow the writing direction. |
| `limit` | `number` | `3` | How many show at once. The rest wait, with their time stopped. Default: 3. |
| `expanded` | `boolean` | `false` | Shows the stack open. Otherwise it opens under the pointer and with keyboard focus in it. |
| `shortcut` | `string \| false` | `'F6'` | The key that moves focus to the newest toast and back; `false` for none. |
| `messages` | `Partial<ToastMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `toaster` | `ToastApi<ToastContent>` |  | A list of toasts of its own, from `createToaster()`. |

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

type ToastContent = string | TemplateRef<unknown>;
```

## Progress

A bar for work whose end is known, or a moving one without `value`. Selector: `fs-progress`.

```ts
import { Component } from '@angular/core';
import { Progress } from 'flowact/angular';

@Component({
  selector: 'app-progress-example',
  imports: [Progress],
  template: `
    <fs-progress label="Upload" [value]="40" showValue />
  `,
})
export class ProgressExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | What is progressing. The accessible name, and the text above the bar unless `hideLabel`. |
| `value` | `number \| null` | `null` | Null while the end is unknown. |
| `max` | `number` | `100` | Default: 100. |
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `hideLabel` | `boolean` | `false` | Takes the label off the screen and keeps it as the name. |
| `showValue` | `boolean` | `false` | Shows the value text beside the label. |
| `formatValue` | `(value: number \| null, max: number) => string` |  | The value text on screen and in a screen reader. Default: a percentage, and none while the end is unknown. |
| `aria` | `Attrs` |  | More attributes for the native `progress` element. |

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Spinner

Says that something loads. Selector: `[fsSpinner]`. Meant for `span`.

```ts
import { Component } from '@angular/core';
import { Spinner } from 'flowact/angular';

@Component({
  selector: 'app-spinner-example',
  imports: [Spinner],
  template: `
    <span fsSpinner label="Loading tasks"></span>
  `,
})
export class SpinnerExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `label` | `string` |  | The accessible name. "Loading" unless said. An empty text hides it, beside words that already say so. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Skeleton

Holds the place of what still loads. Selector: `[fsSkeleton]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Skeleton, Stack } from 'flowact/angular';

@Component({
  selector: 'app-skeleton-example',
  imports: [Skeleton, Stack],
  template: `
    <div fsStack [gap]="2" aria-busy="true">
      <div fsSkeleton shape="circle"></div>
      <div fsSkeleton></div>
      <div fsSkeleton></div>
    </div>
  `,
})
export class SkeletonExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `shape` | `'text' \| 'circle'` |  | A line of text, a circle or a box. |
| `still` | `boolean` |  | Stops the shimmer. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Empty

What a list shows while there is nothing in it. Selector: `[fsEmpty]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Button, Empty, EmptyActions, EmptyDescription, EmptyIcon, EmptyTitle } from 'flowact/angular';

@Component({
  selector: 'app-empty-example',
  imports: [Button, Empty, EmptyActions, EmptyDescription, EmptyIcon, EmptyTitle],
  template: `
    <div fsEmpty>
      <div fsEmptyIcon>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </div>
      <div fsEmptyTitle>No tasks yet</div>
      <div fsEmptyDescription>Add the first one to see the plan.</div>
      <div fsEmptyActions><button fsButton variant="primary">Add a task</button></div>
    </div>
  `,
})
export class EmptyExample {}
```

It has no inputs of its own.

### EmptyIcon

The picture. Selector: `[fsEmptyIcon]`. Meant for `div`.

### EmptyTitle

What is missing. Selector: `[fsEmptyTitle]`. Meant for `div`.

### EmptyDescription

What to do about it. Selector: `[fsEmptyDescription]`. Meant for `div`.

### EmptyActions

The buttons. Selector: `[fsEmptyActions]`. Meant for `div`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## ProgressCircle

A ring that shows how far work has come.

What is between the tags stands in the middle instead of the value text. Selector: `fs-progress-circle`.

```ts
import { Component } from '@angular/core';
import { ProgressCircle } from 'flowact/angular';

@Component({
  selector: 'app-progress-circle-example',
  imports: [ProgressCircle],
  template: `
    <fs-progress-circle label="Storage used" [value]="35" showValue />
  `,
})
export class ProgressCircleExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | What is progressing: the accessible name. |
| `size` | `'sm' \| 'md' \| 'lg' \| 'xl' \| number` | `'md'` | 24, 40, 64 or 96 pixels across, or a number of pixels. |
| `thickness` | `number` |  | Width of the ring in pixels. A tenth of the size unless said. |
| `showValue` | `boolean` | `false` | Shows the value text in the middle. Content of the app's own takes its place. |
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `value` | `number \| null` | `null` | Null while the end is unknown. |
| `max` | `number` | `100` | Default: 100. |
| `formatValue` | `(value: number \| null, max: number) => string` |  | The value text on screen and in a screen reader. Default: a percentage, and none while the end is unknown. |
| content | content |  | The content. |

## Indicator

A count or a dot on the corner of an icon or a picture.

What is between the tags is what the mark sits on. Selector: `fs-indicator`.

```ts
import { Component } from '@angular/core';
import { Button, Indicator } from 'flowact/angular';

@Component({
  selector: 'app-indicator-example',
  imports: [Button, Indicator],
  template: `
    <fs-indicator [count]="3" label="3 unread messages"><button fsButton>Inbox</button></fs-indicator>
  `,
})
export class IndicatorExample {}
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
| content | content |  | The content. |

## Card

A box around things that belong together. Selector: `[fsCard]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Badge, Button, Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardLink, CardMedia, CardTitle } from 'flowact/angular';

@Component({
  selector: 'app-card-example',
  imports: [Badge, Button, Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardLink, CardMedia, CardTitle],
  template: `
    <div fsCard>
      <img fsCardMedia src="/site.jpg" alt="" />
      <div fsCardHeader>
        <h3 fsCardTitle><a fsCardLink href="/projects/1">Site build</a></h3>
        <p fsCardDescription>Starts on Monday</p>
        <div fsCardAction><button fsButton size="sm">Edit</button></div>
      </div>
      <div fsCardContent>Three people, two weeks.</div>
      <div fsCardFooter><span fsBadge tone="success">On time</span></div>
    </div>
  `,
})
export class CardExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |

### CardMedia

A picture from edge to edge. Selector: `[fsCardMedia]`. Meant for `img`.

### CardHeader

The title, the description and the action. Selector: `[fsCardHeader]`. Meant for `div`.

### CardTitle

The title. Selector: `[fsCardTitle]`. Meant for `h3`.

### CardLink

The one link of a card. Its press area covers the card, and its name stays its own text. Selector: `[fsCardLink]`. Meant for `a`.

### CardDescription

A line under the title. Selector: `[fsCardDescription]`. Meant for `p`.

### CardAction

Stands at the end of the header. Selector: `[fsCardAction]`. Meant for `div`.

### CardContent

The body. Selector: `[fsCardContent]`. Meant for `div`.

### CardFooter

A row under the body, for buttons. Selector: `[fsCardFooter]`. Meant for `div`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Accordion

Sections that open and close, one at a time or several. Selector: `fs-accordion`.

```ts
import { Component } from '@angular/core';
import { Accordion, AccordionItem } from 'flowact/angular';

@Component({
  selector: 'app-accordion-example',
  imports: [Accordion, AccordionItem],
  template: `
    <fs-accordion [defaultValue]="['shipping']">
      <ng-template fsAccordionItem value="shipping" label="Shipping">Two to four days.</ng-template>
      <ng-template fsAccordionItem value="returns" label="Returns">Free for thirty days.</ng-template>
    </fs-accordion>
  `,
})
export class AccordionExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `readonly string[]` |  | The open items, one at most unless `multiple`. |
| `defaultValue` | `readonly string[]` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `multiple` | `boolean` | `false` | Takes several values, as an array. |
| `collapsible` | `boolean` | `true` | False keeps one item open once any is. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `variant` | `'line' \| 'box' \| 'card'` |  | Lines between the items, one box around them, or a card each. |
| `headingLevel` | `1 \| 2 \| 3 \| 4 \| 5 \| 6` | `3` | The heading each title is. 3 unless said. |
| `icon` | `'chevron' \| 'plus' \| 'none'` |  | SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `iconPosition` | `'start' \| 'end'` |  | After the title unless said. |
| `keepMounted` | `boolean` | `false` | Keeps closed panels in the page, so what was typed in them stays. |
| `hiddenUntilFound` | `boolean` | `false` | Lets the browser's find in page open a closed panel. |

### AccordionItem

One item, as a template that holds its panel: `<ng-template fsAccordionItem value="a" label="Shipping">`. Selector: `ng-template[fsAccordionItem]`.

| prop | type | default | what it does |
|---|---|---|---|
| `value` | `string` | required | What `value` of the Accordion calls it. |
| `label` | `string` | required | The visible name. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |

## Collapsible

One button that shows and hides what follows it. Selector: `fs-collapsible`.

```ts
import { Component } from '@angular/core';
import { Collapsible } from 'flowact/angular';

@Component({
  selector: 'app-collapsible-example',
  imports: [Collapsible],
  template: `
    <fs-collapsible label="More options">Shown once the button is pressed.</fs-collapsible>
  `,
})
export class CollapsibleExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The text of the button. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `icon` | `'chevron' \| 'plus' \| 'none'` |  | SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `iconPosition` | `'start' \| 'end'` |  | Which end the arrow stands on. |
| `keepMounted` | `boolean` | `false` | Keeps the closed content in the page. |
| `hiddenUntilFound` | `boolean` | `false` | Lets the browser's own search find closed content and open it. |
| content | content |  | The content. |

## Table

A plain table. `flowact/grid` is the one that sorts, edits and holds many rows. Selector: `[fsTable]`. Meant for `table`.

```ts
import { Component } from '@angular/core';
import { Button, Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll } from 'flowact/angular';

@Component({
  selector: 'app-table-example',
  imports: [Button, Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableScroll],
  template: `
    <div fsTableScroll label="Tasks">
      <table fsTable>
        <caption fsTableCaption>Tasks of this week</caption>
        <thead fsTableHeader>
          <tr fsTableRow>
            <th fsTableHead sort="ascending">
              <button fsButton size="sm" variant="ghost" (press)="sortByTask()">Task</button>
            </th>
            <th fsTableHead align="end">Hours</th>
          </tr>
        </thead>
        <tbody fsTableBody>
          <tr fsTableRow>
            <td fsTableCell>Foundation</td>
            <td fsTableCell align="end">16</td>
          </tr>
        </tbody>
        <tfoot fsTableFooter>
          <tr fsTableRow>
            <td fsTableCell>Total</td>
            <td fsTableCell align="end">16</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `,
})
export class TableExample {
  protected readonly sortByTask = () => console.log('sort');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |
| `sticky` | `boolean` |  | Keeps the head in view while the table scrolls. |

### TableScroll

Name it with `label` when the page has more than one table: it is a region that takes focus. Selector: `[fsTableScroll]`. Meant for `div`.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The visible name. |

### TableCaption

The name of the table. Selector: `[fsTableCaption]`. Meant for `caption`.

### TableHeader

The head rows. Selector: `[fsTableHeader]`. Meant for `thead`.

### TableRow

A row. Selector: `[fsTableRow]`. Meant for `tr`.

| prop | type | default | what it does |
|---|---|---|---|
| `selected` | `boolean` |  | Draws the row as chosen. |

### TableHead

The head of a column or a row. Selector: `[fsTableHead]`. Meant for `th`.

| prop | type | default | what it does |
|---|---|---|---|
| `align` | `'start' \| 'center' \| 'end'` |  | Where the text stands in the column. `end` for numbers. |
| `sort` | `'ascending' \| 'descending' \| 'none'` |  | Shows the arrow and says the order. Sorting the rows is up to the app. |

### TableBody

The rows. Selector: `[fsTableBody]`. Meant for `tbody`.

### TableCell

A cell. Selector: `[fsTableCell]`. Meant for `td`.

| prop | type | default | what it does |
|---|---|---|---|
| `align` | `'start' \| 'center' \| 'end'` |  | Where the text stands in the column. `end` for numbers. |

### TableFooter

The closing rows. Selector: `[fsTableFooter]`. Meant for `tfoot`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Avatar

A picture of a person, or their initials.

Content between the tags stands in for the initials, an icon for instance. Selector: `fs-avatar`.

```ts
import { Component } from '@angular/core';
import { Avatar } from 'flowact/angular';

@Component({
  selector: 'app-avatar-example',
  imports: [Avatar],
  template: `
    <fs-avatar name="Ada Lovelace" src="/ada.jpg" status="online" />
  `,
})
export class AvatarExample {}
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
| content | content |  | The content. |

Types in these tables:

```ts
type AvatarMessages = Record<AvatarStatus, string>;

type AvatarStatus = 'online' | 'away' | 'busy' | 'offline';
```

## AvatarGroup

Overlapping avatars, with a count for those that do not fit. Selector: `fs-avatar-group`.

```ts
import { Component } from '@angular/core';
import { AvatarGroup } from 'flowact/angular';

@Component({
  selector: 'app-avatar-group-example',
  imports: [AvatarGroup],
  template: `
    <fs-avatar-group label="Team" [items]="people" [max]="2" />
  `,
})
export class AvatarGroupExample {
  protected readonly people = [{ name: 'Ada Lovelace' }, { name: 'Alan Turing' }, { name: 'Grace Hopper' }];
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly AvatarItem[]` | required | The rows, as data. |
| `max` | `number` |  | How many are drawn. The rest become a count. |
| `total` | `number` |  | How many there are, when `items` holds only the first ones. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `label` | `string` |  | The accessible name of the group. |
| `messages` | `Partial<AvatarGroupMessages & AvatarMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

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

A short status or a count. Selector: `[fsBadge]`. Meant for `span`.

```ts
import { Component } from '@angular/core';
import { Badge } from 'flowact/angular';

@Component({
  selector: 'app-badge-example',
  imports: [Badge],
  template: `
    <span fsBadge tone="success">Done</span>
  `,
})
export class BadgeExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `variant` | `'solid' \| 'soft' \| 'outline'` |  | How strong it stands out. |
| `size` | `'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Icon

Gives an SVG of yours the size and the color of the text around it. Selector: `[fsIcon]`. Meant for `span`.

```ts
import { Component } from '@angular/core';
import { Icon } from 'flowact/angular';

@Component({
  selector: 'app-icon-example',
  imports: [Icon],
  template: `
    <span fsIcon label="Add" size="lg">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </span>
  `,
})
export class IconExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Height and text size. Controls of one size line up. |
| `label` | `string` |  | The accessible name. Without one a screen reader skips it. |
| `flip` | `boolean` |  | Mirrors it where text runs from right to left, for an arrow. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Heading

A heading. `size` is its look, `as` its level. Selector: `[fsHeading]`. Meant for `h2`.

```ts
import { Component } from '@angular/core';
import { Heading } from 'flowact/angular';

@Component({
  selector: 'app-heading-example',
  imports: [Heading],
  template: `
    <h2 fsHeading [size]="2">This week</h2>
  `,
})
export class HeadingExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `1 \| 2 \| 3 \| 4` |  | Height and text size. Controls of one size line up. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Text

A paragraph or a piece of text. Selector: `[fsText]`. Meant for `p`.

```ts
import { Component } from '@angular/core';
import { Text } from 'flowact/angular';

@Component({
  selector: 'app-text-example',
  imports: [Text],
  template: `
    <p fsText tone="muted" size="sm">Changed two hours ago</p>
  `,
})
export class TextExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `tone` | `'muted' \| 'danger'` |  | What the colour means. |
| `weight` | `'medium' \| 'bold'` |  | The weight of the letters. |
| `clamp` | `1 \| 2 \| 3 \| 4 \| 5 \| 6` |  | Cuts the text off after so many lines. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Prose

Gives plain HTML, such as rendered Markdown, the look of the kit. Selector: `[fsProse]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Prose } from 'flowact/angular';

@Component({
  selector: 'app-prose-example',
  imports: [Prose],
  template: `
    <div fsProse>
      <h2>Release notes</h2>
      <p>Plain HTML inside gets the look of the kit.</p>
    </div>
  `,
})
export class ProseExample {}
```

It has no inputs of its own.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Code

Code inside a text. Selector: `[fsCode]`. Meant for `code`.

```ts
import { Component } from '@angular/core';
import { Code, Text } from 'flowact/angular';

@Component({
  selector: 'app-code-example',
  imports: [Code, Text],
  template: `
    <p fsText>
      Run <code fsCode>npm test</code> first.
    </p>
  `,
})
export class CodeExample {}
```

It has no inputs of its own.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Kbd

A key of the keyboard. Selector: `[fsKbd]`. Meant for `kbd`.

```ts
import { Component } from '@angular/core';
import { Kbd, KbdGroup } from 'flowact/angular';

@Component({
  selector: 'app-kbd-example',
  imports: [Kbd, KbdGroup],
  template: `
    <kbd fsKbdGroup>
      <kbd fsKbd>Ctrl</kbd>
      <kbd fsKbd>K</kbd>
    </kbd>
  `,
})
export class KbdExample {}
```

It has no inputs of its own.

### KbdGroup

Keys pressed together. Selector: `[fsKbdGroup]`. Meant for `kbd`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Item

A row with a picture, texts and actions. Selector: `[fsItem]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Avatar, Button, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle } from 'flowact/angular';

@Component({
  selector: 'app-item-example',
  imports: [Avatar, Button, Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemHeader, ItemLink, ItemList, ItemMedia, ItemTitle],
  template: `
    <ul fsItemList divided>
      <li>
        <div fsItem>
          <div fsItemHeader>New</div>
          <div fsItemMedia><fs-avatar name="Ada Lovelace" decorative /></div>
          <div fsItemContent>
            <div fsItemTitle><a fsItemLink href="/people/ada">Ada Lovelace</a></div>
            <p fsItemDescription>Joined in May</p>
          </div>
          <div fsItemActions><button fsButton size="sm">Invite</button></div>
          <div fsItemFooter>Two open tasks</div>
        </div>
      </li>
    </ul>
  `,
})
export class ItemExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'plain' \| 'outline' \| 'muted'` |  | The look. |
| `size` | `'xs' \| 'sm' \| 'md'` | `'md'` | Height and text size. Controls of one size line up. |

### ItemList

A list of items. Each child is an `li` that holds an `Item`. `divided` draws one box with a line between them. Selector: `[fsItemList]`. Meant for `ul`.

| prop | type | default | what it does |
|---|---|---|---|
| `divided` | `boolean` |  | Draws a line between the rows. |

### ItemHeader

A row of its own above the rest. Selector: `[fsItemHeader]`. Meant for `div`.

### ItemMedia

An icon, an avatar or a picture at the start. Selector: `[fsItemMedia]`. Meant for `div`.

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'plain' \| 'icon' \| 'image'` |  | The look. |

### ItemContent

The texts. Selector: `[fsItemContent]`. Meant for `div`.

### ItemTitle

The first line. Selector: `[fsItemTitle]`. Meant for `div`.

### ItemLink

The one link of an item. Its press area covers the item, and buttons in `ItemActions` stay their own. Selector: `[fsItemLink]`. Meant for `a`.

### ItemDescription

The line under it. Selector: `[fsItemDescription]`. Meant for `p`.

### ItemActions

Buttons at the end. Selector: `[fsItemActions]`. Meant for `div`.

### ItemFooter

A row of its own below the rest. Selector: `[fsItemFooter]`. Meant for `div`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## SortableList

A list whose rows a person puts in order. A handle takes a drag, a press to pick up and drop, or the keys: Space, the arrows, Escape. Selector: `fs-sortable-list`.

```ts
import { Component, signal } from '@angular/core';
import { SortableList } from 'flowact/angular';

@Component({
  selector: 'app-sortable-list-example',
  imports: [SortableList],
  template: `
    <fs-sortable-list label="Steps" [(items)]="steps" />
  `,
})
export class SortableListExample {
  protected readonly steps = signal([
    { value: 'measure', label: 'Measure the rooms' },
    { value: 'order', label: 'Order the frames' },
    { value: 'fit', label: 'Fit the windows' },
  ]);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(items)]` | `readonly T[]` | required | The rows in their order. `T` is a `SortableItem` with whatever else the app keeps in it. |
| `label` | `string` | required | The accessible name. |
| `disabled` | `boolean` | `false` | No row can move. |
| `messages` | `Partial<SortableListMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

An order the app does not take goes back. An `<ng-template let-item let-index="index">` inside it draws a row.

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

Labels and values side by side, or with `vertical` the label above its value. Selector: `[fsDataList]`. Meant for `dl`.

```ts
import { Component } from '@angular/core';
import { DataList, DataListItem, DataListLabel, DataListValue } from 'flowact/angular';

@Component({
  selector: 'app-data-list-example',
  imports: [DataList, DataListItem, DataListLabel, DataListValue],
  template: `
    <dl fsDataList divided>
      <div fsDataListItem>
        <dt fsDataListLabel>Order</dt>
        <dd fsDataListValue>2041</dd>
      </div>
      <div fsDataListItem>
        <dt fsDataListLabel>Ships to</dt>
        <dd fsDataListValue>12 Harbor Street</dd>
      </div>
    </dl>
  `,
})
export class DataListExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | `vertical` puts the label above its value. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `divided` | `boolean` |  | Draws a line between the rows. |

### DataListItem

One label with its value. Selector: `[fsDataListItem]`. Meant for `div`.

### DataListLabel

The label. Selector: `[fsDataListLabel]`. Meant for `dt`.

### DataListValue

The value. Selector: `[fsDataListValue]`. Meant for `dd`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Stat

One number that matters, with its label and its change. Selector: `[fsStat]`. Meant for `dl`.

```ts
import { Component } from '@angular/core';
import { Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue } from 'flowact/angular';

@Component({
  selector: 'app-stat-example',
  imports: [Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue],
  template: `
    <dl fsStat>
      <dt fsStatLabel>Response time</dt>
      <dd fsStatValue>
        84
        <span fsStatUnit>ms</span>
      </dd>
      <dd fsStatChange direction="down" tone="success">4%</dd>
      <dd fsStatDescription>Since last month</dd>
    </dl>
  `,
})
export class StatExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |

### StatLabel

What the number counts. Selector: `[fsStatLabel]`. Meant for `dt`.

### StatValue

The number. Selector: `[fsStatValue]`. Meant for `dd`.

### StatUnit

The unit, smaller than the number. Selector: `[fsStatUnit]`. Meant for `span`.

### StatChange

The arrow is only drawn, so the text says which way it went: `+12%`. `tone` says whether that is good. Selector: `[fsStatChange]`. Meant for `dd`.

| prop | type | default | what it does |
|---|---|---|---|
| `direction` | `'up' \| 'down'` |  | The arrow. `tone` says whether that is good. |
| `tone` | `'success' \| 'danger'` |  | What the colour means. |

### StatDescription

A note under it. Selector: `[fsStatDescription]`. Meant for `dd`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## EventTimeline

What happened, in order. Selector: `[fsEventTimeline]`. Meant for `ol`.

```ts
import { Component } from '@angular/core';
import { EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle } from 'flowact/angular';

@Component({
  selector: 'app-event-timeline-example',
  imports: [EventTimeline, EventTimelineAside, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle],
  template: `
    <ol fsEventTimeline aria-label="Activity">
      <li fsEventTimelineItem tone="success">
        <div fsEventTimelineAside>Friday</div>
        <span fsEventTimelineMarker></span>
        <div fsEventTimelineContent>
          <div fsEventTimelineTitle>Deployed</div>
          <time fsEventTimelineTime datetime="2027-01-15T14:32">14:32</time>
          <p fsEventTimelineDescription>Version 2.4.1 is live.</p>
        </div>
      </li>
    </ol>
  `,
})
export class EventTimelineExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction it runs in. |
| `align` | `'start' \| 'end' \| 'alternate'` |  | Where the texts stand: after the line with `start`, before it with `end`, or on each side in turn. |

### EventTimelineItem

One event. Selector: `[fsEventTimelineItem]`. Meant for `li`.

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |

### EventTimelineAside

What stands across the line from the content, a date for instance. Selector: `[fsEventTimelineAside]`. Meant for `div`.

### EventTimelineMarker

Empty it is a dot. An icon, a number, a spinner or an avatar inside takes its place. Selector: `[fsEventTimelineMarker]`. Meant for `span`.

### EventTimelineContent

The texts of an event. Selector: `[fsEventTimelineContent]`. Meant for `div`.

### EventTimelineTitle

What happened. Selector: `[fsEventTimelineTitle]`. Meant for `div`.

### EventTimelineTime

When. Selector: `[fsEventTimelineTime]`. Meant for `time`.

### EventTimelineDescription

More about it. Selector: `[fsEventTimelineDescription]`. Meant for `p`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Tag

A word that can be picked or taken away.

`icon` is SVG path data or trusted markup as text, or a template. Selector: `fs-tag`.

```ts
import { Component } from '@angular/core';
import { Tag } from 'flowact/angular';

@Component({
  selector: 'app-tag-example',
  imports: [Tag],
  template: `
    <fs-tag label="Design" removable (remove)="remove()" />
    <fs-tag label="Starred" selectable defaultSelected />
  `,
})
export class TagExample {
  protected readonly remove = () => console.log('removed');
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The visible name. |
| `icon` | `IconSource` |  | SVG path data on a 24 x 24 box, or trusted SVG markup, and in each framework package also what it draws with. |
| `tone` | `'primary' \| 'success' \| 'warning' \| 'danger' \| 'info'` |  | What the colour means. |
| `variant` | `'solid' \| 'soft' \| 'outline'` |  | How strong it stands out. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `removable` | `boolean` | `false` | Adds a button that asks the app to take the tag away. Delete and Backspace on the tag do the same. |
| `(remove)` | `void` |  | Asks the app to take the tag away. |
| `selectable` | `boolean` | `false` | Makes the tag a button that stays pressed. |
| `[(selected)]` | `boolean` |  | Whether it is chosen, when the app holds it. |
| `defaultSelected` | `boolean` |  | Whether it starts chosen, when the component holds it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `messages` | `Partial<TagMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Types in these tables:

```ts
type IconSource = string | TemplateRef<unknown>;

interface TagMessages {
  remove: (label: string) => string;
}
```

## Image

A picture that keeps its place while it loads.

`placeholder` is a template that shows while the picture loads and `fallback` one for when it fails, instead of a plain box and of the `alt` text. Selector: `fs-image`.

```ts
import { Component } from '@angular/core';
import { Image } from 'flowact/angular';

@Component({
  selector: 'app-image-example',
  imports: [Image],
  template: `
    <fs-image src="/site.jpg" alt="The site in May" ratio="16/9" fallbackSrc="/none.jpg" />
  `,
})
export class ImageExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `src` | `string` | required | The address of the picture. |
| `alt` | `string` | required | What the picture shows. Empty for one that only decorates. |
| `fallbackSrc` | `string` |  | A second picture for when the first one fails. |
| `ratio` | `'1/1' \| '4/3' \| '3/4' \| '16/9' \| '21/9'` |  | Width to height, held while the picture loads. |
| `fit` | `'cover' \| 'contain'` | `'cover'` | How the picture fills its box. `cover` unless said. |
| `shape` | `'rounded' \| 'square' \| 'circle'` |  | The corners. |
| `placeholder` | `TemplateRef<unknown>` |  | Shows while there is no value. |
| `fallback` | `TemplateRef<unknown>` |  | What stands there when no picture came. |
| `srcset` | `string` |  |  |
| `sizes` | `string` |  |  |
| `loading` | `'eager' \| 'lazy'` |  |  |
| `width` | `number \| string` |  |  |
| `height` | `number \| string` |  |  |
| `aria` | `Attrs` |  | More attributes for the `img`. |

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Carousel

Slides to go through, one or several at a time.

`children` draws one slide from its item. Selector: `fs-carousel`.

```ts
import { Component } from '@angular/core';
import { Card, CardContent, Carousel, CarouselSlide } from 'flowact/angular';

@Component({
  selector: 'app-carousel-example',
  imports: [Card, CardContent, Carousel, CarouselSlide],
  template: `
    <fs-carousel label="Places" [items]="places">
      <ng-template fsCarouselSlide let-item><div fsCard><div fsCardContent>{{ item }}</div></div></ng-template>
    </fs-carousel>
  `,
})
export class CarouselExample {
  protected readonly places = ['Dunes', 'Forest', 'Glacier'];
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly T[]` | required | One slide each, drawn by the app. |
| `label` | `string` | required | The accessible name. |
| `itemLabel` | `(item: T, index: number) => string` |  | The accessible name of a slide, instead of its position. |
| `[(page)]` | `number` |  | With `[(page)]`. Left out, the component keeps the page, from `defaultPage`. |
| `defaultPage` | `number` |  | The page it starts on, from 1. |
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
| `aria` | `Attrs` |  | More attributes for the carousel element. |

### CarouselSlide

Draws one slide: `<ng-template fsCarouselSlide let-item let-index="index">`. Selector: `ng-template[fsCarouselSlide]`.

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## CodeBlock

Shows code, with line numbers, marked lines, and a button that copies it.

Content goes beside the button that copies: buttons of the app. Selector: `fs-code-block`.

```ts
import { Component } from '@angular/core';
import { CodeBlock } from 'flowact/angular';

@Component({
  selector: 'app-code-block-example',
  imports: [CodeBlock],
  template: `
    <fs-code-block title="total.ts" [code]="code" lineNumbers [highlight]="[2]" />
  `,
})
export class CodeBlockExample {
  protected readonly code = "const total = 3;\nconsole.log(total);";
}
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
| content | content |  | The content. |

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

Thousands of rows of any height, with only those in view in the page. `<ng-template let-item let-index="index">` inside draws one row. Selector: `fs-virtual-scroller`.

```ts
import { Component } from '@angular/core';
import { Text, VirtualScroller } from 'flowact/angular';

@Component({
  selector: 'app-virtual-scroller-example',
  imports: [Text, VirtualScroller],
  template: `
    <fs-virtual-scroller label="Log" [items]="lines" [height]="320">
      <ng-template let-line><p fsText>{{ line }}</p></ng-template>
    </fs-virtual-scroller>
  `,
})
export class VirtualScrollerExample {
  protected readonly lines = Array.from({ length: 10_000 }, (_, at) => `Line ${at + 1}`);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly T[]` | required | The rows, as data. |
| `label` | `string` | required | The accessible name. The scroller is a list and takes the Tab key, so the keyboard can scroll it. |
| `itemKey` | `(item: T, index: number) => string \| number` |  | What a row is known by when `items` change, so its height moves with it, and the rows in view stay when others come in above. The index unless said. |
| `estimate` | `number \| ((item: T, index: number) => number)` | `36` | The height in px a row counts for until it is measured: one number, or one per row. 36 unless said. |
| `gap` | `number` |  | Px between the rows. |
| `overscan` | `number` |  | Px drawn above and below what is in view. Read once, as it mounts. |
| `height` | `number` |  | Height in px. Without one CSS sets it, 320px unless the app's own says otherwise. |
| `initialIndex` | `number` |  | The row it opens on. |
| `(reachEnd)` | `void` |  | Runs when the last row comes near, for a list that loads as it goes: once, and again after other items came, told by `itemKey`, or the reader went away from the end and back. |
| `(rangeChange)` | `{ start: number; end: number; }` |  | The rows in view changed. |
| `controller` | `VirtualController` |  | From `createVirtualController()`: `scrollToIndex(index, { align })`. |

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

`turn` starts a turn: a MessageScroller puts it near the top. `busy` while its text still comes in, so it is read out once and whole. Selector: `[fsMessage]`. Meant for `article`.

```ts
import { Component } from '@angular/core';
import { Avatar, Bubble, CopyButton, Message, MessageActions, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader, MessageName, MessageStatus, MessageTime } from 'flowact/angular';

@Component({
  selector: 'app-message-example',
  imports: [Avatar, Bubble, CopyButton, Message, MessageActions, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader, MessageName, MessageStatus, MessageTime],
  template: `
    <div fsMessageGroup>
      <article fsMessage side="start">
        <div fsMessageAvatar><fs-avatar name="Ada Lovelace" decorative /></div>
        <div fsMessageContent>
          <div fsMessageHeader>
            <span fsMessageName>Ada</span>
            <time fsMessageTime datetime="2027-01-15T10:24">10:24</time>
          </div>
          <div fsBubble>The plan is ready.</div>
          <div fsMessageFooter>
            <span fsMessageStatus>Seen</span>
            <span fsMessageActions><button fsCopyButton value="The plan is ready." size="xs"></button></span>
          </div>
        </div>
      </article>
    </div>
  `,
})
export class MessageExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `side` | `'start' \| 'end'` |  | `end` for what the reader wrote. |
| `turn` | `boolean` |  | Starts a turn: MessageScroller puts it near the top. |
| `busy` | `boolean` |  | While its text still comes in, so it is read out once and whole. |

### MessageGroup

Messages of one sender in a row. Selector: `[fsMessageGroup]`. Meant for `div`.

| prop | type | default | what it does |
|---|---|---|---|
| `turn` | `boolean` |  | Starts a turn: MessageScroller puts it near the top. |

### MessageAvatar

Holds an avatar. Empty, it keeps the place of one. Selector: `[fsMessageAvatar]`. Meant for `div`.

| prop | type | default | what it does |
|---|---|---|---|
| `align` | `'start' \| 'end'` |  | `start` puts it beside the first bubble, not the last. |

### MessageContent

Everything beside the avatar. Selector: `[fsMessageContent]`. Meant for `div`.

### MessageHeader

The name and the time. Selector: `[fsMessageHeader]`. Meant for `div`.

### MessageName

Who wrote it. Selector: `[fsMessageName]`. Meant for `span`.

### MessageTime

When. Selector: `[fsMessageTime]`. Meant for `time`.

### MessageFooter

The status and the actions under a message. Selector: `[fsMessageFooter]`. Meant for `div`.

### MessageStatus

Sent, read, failed: the app's own words. Selector: `[fsMessageStatus]`. Meant for `span`.

| prop | type | default | what it does |
|---|---|---|---|
| `tone` | `'danger'` |  | What the colour means. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it comes or changes. |

### MessageActions

`reveal="hover"` shows them under the pointer, on focus, and always where nothing can hover. Selector: `[fsMessageActions]`. Meant for `span`.

| prop | type | default | what it does |
|---|---|---|---|
| `reveal` | `'hover' \| 'always'` |  | `hover` shows them under the pointer and on focus. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Bubble

The box around the text of a message. Selector: `[fsBubble]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Bubble, BubbleGroup, BubbleReactions } from 'flowact/angular';

@Component({
  selector: 'app-bubble-example',
  imports: [Bubble, BubbleGroup, BubbleReactions],
  template: `
    <div fsBubbleGroup>
      <div fsBubble>First</div>
      <div fsBubble>
        Second
        <div fsBubbleReactions>+2</div>
      </div>
    </div>
  `,
})
export class BubbleExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'muted' \| 'tinted' \| 'outline' \| 'ghost' \| 'danger'` |  | The look. |
| `side` | `'start' \| 'end'` |  | `end` for what the reader wrote. A Message sets it for the bubbles in it. |

### BubbleGroup

Bubbles of one sender, drawn close together. Selector: `[fsBubbleGroup]`. Meant for `div`.

### BubbleReactions

Inside a bubble, on its edge. `label` names a row of signs, which is then one picture. Leave it out for buttons. Selector: `[fsBubbleReactions]`. Meant for `div`.

| prop | type | default | what it does |
|---|---|---|---|
| `side` | `'top' \| 'bottom'` | `'bottom'` | The edge of the bubble it sits on. `bottom` unless said. |
| `align` | `'start' \| 'end'` | `'end'` | The end of that edge it sits at. `end` unless said. |
| `label` | `string` |  | The accessible name of a row of signs, which is then one picture. Leave it out for buttons. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Marker

A date, the unread line, a system note. It carries its text between two lines unless `variant` says otherwise. Selector: `[fsMarker]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Marker } from 'flowact/angular';

@Component({
  selector: 'app-marker-example',
  imports: [Marker],
  template: `
    <div fsMarker>12 March</div>
  `,
})
export class MarkerExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `variant` | `'plain' \| 'border'` |  | The look. |
| `tone` | `'primary' \| 'danger'` |  | What the colour means. |
| `live` | `'polite' \| 'assertive'` |  | Reads it out when it comes or changes. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## MessageScroller

Holds a talk, and stays at its last line while more comes in.

Fills its parent, so give that one a height. Selector: `fs-message-scroller`.

```ts
import { Component } from '@angular/core';
import { Bubble, Message, MessageContent, MessageScroller } from 'flowact/angular';

@Component({
  selector: 'app-message-scroller-example',
  imports: [Bubble, Message, MessageContent, MessageScroller],
  template: `
    <div class="chat">
      <fs-message-scroller>
        <article fsMessage><div fsMessageContent><div fsBubble>Hello</div></div></article>
      </fs-message-scroller>
    </div>
  `,
})
export class MessageScrollerExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `follow` | `boolean` | `true` | Opens at the end and follows it while the reader is there. True unless said; false opens at the start. |
| `(reachStart)` | `void` |  | The reader came near the first message: the moment to load older ones. Once each time. Also when the messages do not fill the view, which cannot be scrolled then, and again after each load that leaves room. |
| `messages` | `Partial<MessageScrollerMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| content | content |  | The content. |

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

Content goes in the row of the send button: controls of the app. `aria` reaches the text field, with any other native attribute in it. Selector: `fs-prompt-input`.

```ts
import { Component } from '@angular/core';
import { PromptInput, type PromptMessage } from 'flowact/angular';

@Component({
  selector: 'app-prompt-input-example',
  imports: [PromptInput],
  template: `
    <fs-prompt-input label="Message" placeholder="Write a message" attach [onSubmit]="send" />
  `,
})
export class PromptInputExample {
  protected readonly send = (message: PromptMessage) => console.log(message.text, message.files);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name of the text field. |
| `[(value)]` | `string` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `string` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `onSubmit` | `(message: PromptMessage) => void \| Promise<unknown>` |  | Gets the text and the files, and the field empties after. Return a promise that settles once the message is taken: the field waits for it, sends nothing else until then, and keeps everything when it is rejected. Never while it is busy, there is nothing to send, or a file is on its way by `fileStatus`. |
| `(submit)` | `PromptMessage` |  | The same, for an app that has nothing to wait for: an event returns no promise. |
| `busy` | `boolean` | `false` | An answer is being made: the send button stops it instead. Typing goes on. |
| `(stop)` | `void` |  | Runs when the button is pressed while `busy`. |
| `submitOn` | `'enter' \| 'mod+enter'` | `'enter'` | `enter` sends with Enter and breaks the line with Shift+Enter. `mod+enter` sends with Ctrl or Command and Enter. |
| `placeholder` | `string` |  | Shows while there is no value. |
| `name` | `string` |  | The name the text submits under in a form around it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `minRows` | `number` | `1` | 1 unless said. |
| `maxRows` | `number` | `8` | 8 unless said. A longer text scrolls inside. |
| `attach` | `boolean` | `false` | Takes files: a button, a drop on the box, and a paste. |
| `[(files)]` | `readonly File[]` |  | The files, when the app holds them. |
| `defaultFiles` | `readonly File[]` |  | The files it starts with. |
| `accept` | `string \| readonly string[]` |  | Types and endings, `image/*` or `.pdf`, as a list or with commas between. |
| `maxFiles` | `number` |  | How many files it takes. |
| `maxSize` | `number` |  | In bytes. |
| `(reject)` | `readonly RejectedFile[]` |  | The files that were left out, and why. |
| `fileStatus` | `(file: File) => FileStatus \| undefined` |  | How far the app is with sending a file, for one that starts before the message goes. Sending is the app's. |
| `messages` | `Partial<PromptInputMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| content | content |  | The content. |
| `aria` | `Attrs` |  |  |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Attachment

A file in a talk, while it is sent and after.

Content goes before the button that removes it: buttons of the app. Selector: `fs-attachment`.

```ts
import { Component } from '@angular/core';
import { Attachment, AttachmentGroup } from 'flowact/angular';

@Component({
  selector: 'app-attachment-example',
  imports: [Attachment, AttachmentGroup],
  template: `
    <div fsAttachmentGroup label="Files">
      <fs-attachment name="report.pdf" detail="PDF, 1.2 MB" href="/report.pdf" />
      <fs-attachment name="orders.csv" state="uploading" [progress]="40" />
    </div>
  `,
})
export class AttachmentExample {}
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
| `(open)` | `void` |  | Makes the whole card a button. |
| `(remove)` | `void` |  | Adds the cross, and runs when it is pressed. |
| content | content |  | The content. |
| `openable` | `boolean` | `false` | Makes the whole card a button, which emits `open`. |
| `removable` | `boolean` | `false` | Shows the button that takes it away, which emits `remove`. |

### AttachmentGroup

A row of attachments that scrolls, or wraps. Selector: `[fsAttachmentGroup]`. Meant for `div`.

| prop | type | default | what it does |
|---|---|---|---|
| `wrap` | `boolean` |  | Goes on in the next line instead of scrolling. |
| `label` | `string` |  | The accessible name of the group. |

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

It is a list of `TraceStep`. Selector: `[fsTrace]`. Meant for `ol`.

```ts
import { Component } from '@angular/core';
import { Trace, TraceDetail, TraceStep } from 'flowact/angular';

@Component({
  selector: 'app-trace-example',
  imports: [Trace, TraceDetail, TraceStep],
  template: `
    <ol fsTrace>
      <li fsTraceStep label="Read the orders" state="done" time="1.2 s"><ng-template fsTraceDetail>214 rows</ng-template></li>
      <li fsTraceStep label="Compare the dates" state="running"></li>
    </ol>
  `,
})
export class TraceExample {}
```

It has no inputs of its own.

### TraceStep

A step of a Trace, on an `li`. Selector: `li[fsTraceStep]`.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | What the step does, or did. |
| `state` | `'pending' \| 'running' \| 'done' \| 'error'` |  | Without one the step is a plain line with a dot. |
| `description` | `string` |  | After the label: a count, a file. |
| `time` | `string` |  | At the end: how long it took, or when. |
| `icon` | `string` |  | Instead of the mark of its state, except while it runs: SVG path data on a 24 x 24 box, or trusted SVG markup. |
| `href` | `string` |  | Makes the label a link. For a step without detail. |
| `[(open)]` | `boolean` |  | Whether it is open, when the app holds it. |
| `defaultOpen` | `boolean` |  | Starts open, when the component holds it. |
| `autoOpen` | `boolean` | `false` | Open while the step runs and closed after, until the reader opens or closes it. |
| `messages` | `Partial<TraceMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

### TraceDetail

The detail of a step, `<ng-template fsTraceDetail>` inside it, which makes it open and close. Selector: `ng-template[fsTraceDetail]`.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

Types in these tables:

```ts
type TraceMessages = Record<TraceState, string>;

type TraceState = 'pending' | 'running' | 'done' | 'error';
```

## Questionnaire

Questions from an assistant, one at a time or all at once.

`aria` reaches the form, with any other native attribute in it. Selector: `fs-questionnaire`.

```ts
import { Component } from '@angular/core';
import { Questionnaire, type Question, type QuestionnaireAnswers } from 'flowact/angular';

@Component({
  selector: 'app-questionnaire-example',
  imports: [Questionnaire],
  template: `
    <fs-questionnaire [questions]="questions" (submit)="answer($event)" />
  `,
})
export class QuestionnaireExample {
  protected readonly questions: readonly Question[] = [
    { name: 'speed', title: 'How fast should it ship?', required: true, choices: [{ value: 'standard', label: 'Standard' }, { value: 'express', label: 'Express' }] },
    { name: 'note', title: 'Anything else?', text: true },
  ];
  protected readonly answer = (answers: QuestionnaireAnswers) => console.log(answers);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `questions` | `readonly Question[]` | required | Leave out the ones earlier answers make pointless: the list may change at any time. |
| `layout` | `'steps' \| 'all'` | `'steps'` | `steps` shows one at a time, `all` shows them together. `steps` unless said. |
| `[(value)]` | `QuestionnaireAnswers` |  | The value, when the app holds it. A change the app does not take is not shown. |
| `defaultValue` | `QuestionnaireAnswers` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `[(step)]` | `string` |  | The name of the question that shows. |
| `defaultStep` | `string` |  | The question it starts on, by `name`. |
| `errors` | `Readonly<Record<string, string \| undefined>>` |  | What the app found wrong, by the name of the question. |
| `shortcuts` | `'letters' \| 'numbers'` |  | A key for each choice, shown beside it. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `loading` | `boolean` | `false` | The answers are on their way. |
| `(submit)` | `QuestionnaireAnswers` |  | Every required question has an answer. |
| `messages` | `Partial<QuestionnaireMessages>` |  | The words it shows or reads out by itself. English unless replaced. |
| `aria` | `Attrs` |  |  |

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

type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## Shimmer

A text that shines while work goes on. Selector: `[fsShimmer]`. Meant for `span`.

```ts
import { Component } from '@angular/core';
import { Shimmer } from 'flowact/angular';

@Component({
  selector: 'app-shimmer-example',
  imports: [Shimmer],
  template: `
    <span fsShimmer>Thinking it over</span>
  `,
})
export class ShimmerExample {}
```

It has no inputs of its own.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## TypingIndicator

Three dots while someone writes. Selector: `[fsTypingIndicator]`. Meant for `span`.

```ts
import { Component } from '@angular/core';
import { TypingIndicator } from 'flowact/angular';

@Component({
  selector: 'app-typing-indicator-example',
  imports: [TypingIndicator],
  template: `
    <span fsTypingIndicator label="Ada is typing"></span>
  `,
})
export class TypingIndicatorExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` |  | The accessible name. "Typing" unless said. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Stack

Lays its children out in a column or a row. Selector: `[fsStack]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Button, Stack } from 'flowact/angular';

@Component({
  selector: 'app-stack-example',
  imports: [Button, Stack],
  template: `
    <div fsStack direction="row" [gap]="2" align="center">
      <button fsButton>Back</button>
      <button fsButton variant="primary">Next</button>
    </div>
  `,
})
export class StackExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `direction` | `Responsive<'row' \| 'column'>` |  | One direction, or one per width of the Container around it. |
| `gap` | `Responsive<Gap>` |  | Space between the children, in steps of 4 px. |
| `align` | `'start' \| 'center' \| 'end' \| 'baseline'` |  | Where the children stand across the direction. |
| `justify` | `'center' \| 'end' \| 'between'` |  | Where the children stand along the direction. |
| `wrap` | `boolean` |  | Lets a row go on in the next line. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

Types in these tables:

```ts
type Responsive<T> = T | { readonly base?: T; readonly sm?: T; readonly md?: T; readonly lg?: T };

type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;
```

## Columns

A grid of equal columns. Their number can follow the width of the Container around it. Selector: `[fsColumns]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Column, Columns, Container } from 'flowact/angular';

@Component({
  selector: 'app-columns-example',
  imports: [Column, Columns, Container],
  template: `
    <div fsContainer>
      <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
        <div fsColumn [span]="{ base: 1, md: 2 }">Two thirds</div>
        <div fsColumn>One third</div>
      </div>
    </div>
  `,
})
export class ColumnsExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `columns` | `Responsive<Columns>` |  | How many, or how many per width of the Container around it. |
| `gap` | `Responsive<Gap>` |  | Space between the cells, in steps of 4 px. |

### Column

A cell of Columns that takes several of them. Selector: `[fsColumn]`. Meant for `div`.

| prop | type | default | what it does |
|---|---|---|---|
| `span` | `Responsive<Columns>` |  | How many columns it takes, or how many per width. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

Types in these tables:

```ts
type Responsive<T> = T | { readonly base?: T; readonly sm?: T; readonly md?: T; readonly lg?: T };

type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;
```

## Container

Keeps the content of a page at a width that reads well.

Also the box the responsive values of `Stack` and `Columns` measure. Selector: `[fsContainer]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Container } from 'flowact/angular';

@Component({
  selector: 'app-container-example',
  imports: [Container],
  template: `
    <div fsContainer size="md">Centred, and never wider than 768 px</div>
  `,
})
export class ContainerExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `size` | `'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Height and text size. Controls of one size line up. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## AspectRatio

Keeps a picture or a video in proportion. Selector: `[fsAspectRatio]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { AspectRatio } from 'flowact/angular';

@Component({
  selector: 'app-aspect-ratio-example',
  imports: [AspectRatio],
  template: `
    <div fsAspectRatio ratio="4/3"><img src="/site.jpg" alt="The site in May" /></div>
  `,
})
export class AspectRatioExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `ratio` | `'1/1' \| '4/3' \| '3/4' \| '16/9' \| '21/9'` |  | Width to height. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Separator

A line between two parts, with or without a text on it. Selector: `[fsSeparator]`. Meant for `div`.

```ts
import { Component } from '@angular/core';
import { Button, Separator, Stack } from 'flowact/angular';

@Component({
  selector: 'app-separator-example',
  imports: [Button, Separator, Stack],
  template: `
    <div fsStack>
      <button fsButton>Sign in</button>
      <div fsSeparator>or</div>
      <button fsButton>Create an account</button>
    </div>
  `,
})
export class SeparatorExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | The direction of the line. |
| `decorative` | `boolean` |  | `false` lets screen readers meet it as a separator. |
| `dashed` | `boolean` |  | Draws a dashed line. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## Resizable

Panels a person resizes: `<div fsResizable>` around `fsResizablePanel`, `fsResizableHandle`, `fsResizablePanel`. It fills its box. Selector: `[fsResizable]`.

```ts
import { Component } from '@angular/core';
import { Resizable, ResizableHandle, ResizablePanel } from 'flowact/angular';

@Component({
  selector: 'app-resizable-example',
  imports: [Resizable, ResizableHandle, ResizablePanel],
  template: `
    <div fsResizable [defaultSizes]="[30, 70]">
      <div fsResizablePanel [minSize]="20">List</div>
      <div fsResizableHandle label="Resize the list" grip></div>
      <div fsResizablePanel>Editor</div>
    </div>
  `,
})
export class ResizableExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` |  | `horizontal` puts the panels side by side, `vertical` on top of each other. The group needs a height then. |
| `[(sizes)]` | `readonly number[]` |  | The size of each panel in percent, in order. |
| `defaultSizes` | `readonly number[]` |  | The percents it starts with, one per panel. |
| `(sizesChangeEnd)` | `number[]` |  | Once the hand or the key lets go, for saving. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |
| `step` | `number` | `1` | What an arrow key moves a handle by, in percent. 1 unless said. |
| `largeStep` | `number` | `10` | The same with Shift. 10 unless said. |
| `autoSaveId` | `string` |  | Keeps the sizes in this browser under this name. Give the panels an `id` too. |

### ResizablePanel

One panel. Sizes are percents, or a text such as `"240px"`. Selector: `[fsResizablePanel]`.

| prop | type | default | what it does |
|---|---|---|---|
| `id` | `string` |  | Names the panel for `autoSaveId`. |
| `defaultSize` | `PanelSize` |  | Without one, panels share what is left. |
| `minSize` | `PanelSize` |  | The smallest it gets. |
| `maxSize` | `PanelSize` |  | The largest it gets. |
| `collapsible` | `boolean` |  | Closes when it is dragged well below its smallest size, and with Enter or a double press on its handle. |
| `collapsedSize` | `PanelSize` | `0` | What is left of it then. 0 unless said. |

### ResizableHandle

The line between two panels: drag it, or focus it and use the arrow keys. Selector: `[fsResizableHandle]`.

| prop | type | default | what it does |
|---|---|---|---|
| `label` | `string` | required | The accessible name: what it resizes. |
| `grip` | `boolean` | `false` | Shows a mark to grab. |
| `disabled` | `boolean` |  | Takes no input. A form leaves its value out. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

Types in these tables:

```ts
type PanelSize = number | `${number}%` | `${number}px` | `${number}rem`;
```

## TileLayout

A dashboard: cards on a grid that a person moves and resizes, with a layout the app saves. A card moves by a drag of its head, by the steps in its menu, or by keys on its handle: Enter, the arrows, Shift and the arrows to resize, Enter to drop, Escape to cancel. Selector: `fs-tile-layout`.

```ts
import { Component, signal } from '@angular/core';
import { TileLayout, type TilePlace } from 'flowact/angular';

@Component({
  selector: 'app-tile-layout-example',
  imports: [TileLayout],
  template: `
    <fs-tile-layout label="Shop" [items]="cards" [(layout)]="layout">
      <ng-template let-card><p>{{ card.text }}</p></ng-template>
    </fs-tile-layout>
  `,
})
export class TileLayoutExample {
  protected readonly cards = [
    { id: 'sales', label: 'Sales', text: '48,200 this month' },
    { id: 'orders', label: 'Orders', text: '312 open' },
    { id: 'stock', label: 'Stock', text: '9 items run low', minWidth: 3 },
  ];
  protected readonly layout = signal<readonly TilePlace[]>([
    { id: 'sales', x: 0, y: 0, width: 8, height: 3 },
    { id: 'orders', x: 8, y: 0, width: 4, height: 3 },
    { id: 'stock', x: 0, y: 3, width: 12, height: 2 },
  ]);
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `items` | `readonly T[]` | required | The cards. Their order does not matter: the layout has the order. `T` is a `TileItem` with whatever else the app keeps in it. |
| `label` | `string` | required | The accessible name. |
| `[(layout)]` | `readonly TilePlace[]` |  | Where each card stands. A card without a place goes where there is room. It changes once a card is dropped, and after each step of its menu, and then has every card in reading order. |
| `defaultLayout` | `readonly TilePlace[]` |  | The layout it starts with, when the component holds it. |
| `columns` | `number` | `12` | How many columns the grid has. |
| `rowHeight` | `number` | `80` | The height of a row in px. The rows are 16 px apart. |
| `readOnly` | `boolean` | `false` | The cards stay, without handles and menus. |
| `messages` | `Partial<TileLayoutMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

The layout has no gaps to fill by hand: a card moves up until it meets another one in its columns, and a card that another one is moved into goes below it. A step up or down takes a card past its neighbor.

Save what `layoutChange` hands over, and give it back as `layout`. It can be stored as JSON. A card that is new gets a place, the place of a card that is not in `items` is left out, and overlaps are put right. A layout the app does not take goes back.

Under 640 px of its own width the cards stand in one column in reading order, and the menu moves and resizes them. The saved layout is for the full width and does not change with the screen.

Each card has its title, and its content scrolls when it is larger than the card. A view that fills its box, such as a `Grid` or a `Gantt` with a height of 100%, draws itself anew when its card gets another size. A `Plot` has a height of its own: set `--fs-chart-height`. The demo page `dashboard.html` shows the three in one layout.

An `<ng-template let-item>` inside it draws the content of a card.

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

A box that scrolls, with scrollbars of the theme. Give it a height, or a `max-height`. Selector: `fs-scroll-area`.

```ts
import { Component } from '@angular/core';
import { ScrollArea, Text } from 'flowact/angular';

@Component({
  selector: 'app-scroll-area-example',
  imports: [ScrollArea, Text],
  template: `
    <fs-scroll-area label="Release notes" class="notes" fade><p fsText>A long text</p></fs-scroll-area>
  `,
})
export class ScrollAreaExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `axis` | `'vertical' \| 'horizontal' \| 'both'` | `'vertical'` | Which ways it scrolls. `vertical` unless said. |
| `scrollbars` | `'hover' \| 'scroll' \| 'auto' \| 'always' \| 'native'` | `'hover'` | `hover` unless said: under the pointer and while scrolling. `auto` whenever there is more to see. `native` keeps the browser's own. |
| `hideDelay` | `number` |  | Milliseconds a scrollbar stays with `hover` and `scroll`. |
| `stickToEnd` | `boolean` | `false` | Starts at the end and stays there while content is added, until the reader scrolls away. |
| `fade` | `boolean` | `false` | Fades the edges behind which there is more. |
| `label` | `string` |  | The accessible name of the part that scrolls. |
| `(scrolled)` | `Event` |  | The `currentTarget` is the element that scrolls. Not `scroll`, which the browser fires on that element itself. |
| content | content |  | The content. |

## ColorModeSwitch

System, light or dark for the whole page. The app stores what `valueChange` says and hands it back as `value`. Selector: `fs-color-mode-switch`.

```ts
import { Component } from '@angular/core';
import { ColorModeSwitch } from 'flowact/angular';

@Component({
  selector: 'app-color-mode-switch-example',
  imports: [ColorModeSwitch],
  template: `
    <fs-color-mode-switch aria-label="Color mode" iconOnly />
  `,
})
export class ColorModeSwitchExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `[(value)]` | `'system' \| 'light' \| 'dark'` |  | The mode the app stored. It is put on the page as soon as the switch is mounted. Without one the page stays as it is until a press. |
| `defaultValue` | `'system' \| 'light' \| 'dark'` |  | The value it starts with and a form reset goes back to, when the component holds it. |
| `modes` | `readonly ColorMode[]` |  | All three unless said, in this order. |
| `iconOnly` | `boolean` | `true` | False shows the words beside the icons. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Height and text size. Controls of one size line up. |
| `disabled` | `boolean` | `false` | Takes no input. A form leaves its value out. |
| `target` | `HTMLElement` |  | The part of the page that changes. The whole page unless said. Its preset, if it has one, is applied before this. |
| `messages` | `Partial<ColorModeMessages>` |  | The words it shows or reads out by itself. English unless replaced. |

Types in these tables:

```ts
type ColorMode = 'system' | 'light' | 'dark';

interface ColorModeMessages extends Record<ColorMode, string> {
  /** Names the control. */
  label: string;
}
```

## Direction

Sets the writing direction of a part of the page, popups included. Selector: `[fsDirection]`.

```ts
import { Component } from '@angular/core';
import { Button, Direction } from 'flowact/angular';

@Component({
  selector: 'app-direction-example',
  imports: [Button, Direction],
  template: `
    <div fsDirection dir="rtl"><button fsButton>التالي</button></div>
  `,
})
export class DirectionExample {}
```

| prop | type | default | what it does |
|---|---|---|---|
| `dir` | `'ltr' \| 'rtl'` |  | Left out, the part keeps the direction around it. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## useShortcut

Runs an action when its keys are pressed anywhere on the page, such as saving with Ctrl or Command and S.

```ts
import { Component } from '@angular/core';
import { Button, Kbd, useShortcut } from 'flowact/angular';

@Component({
  selector: 'app-use-shortcut-example',
  imports: [Button, Kbd],
  template: `
    <button fsButton (press)="save()">Save <kbd fsKbd>Ctrl S</kbd></button>
  `,
})
export class UseShortcutExample {
  protected readonly save = () => console.log('saved');

  constructor() {
    useShortcut('mod+s', this.save);
  }
}
```

| argument | type | default | what it does |
|---|---|---|---|
| `keys` | `string \| false \| undefined \| (() => string \| false \| undefined)` | required | The keys, joined with `+`. `mod` is Command on a Mac and Ctrl elsewhere. `false` turns the shortcut off, and a signal or a function can say so later. |
| `run` | `() => void` | required | What the keys do. The browser does not act on them. |

A single letter or sign does nothing while a person types in a field. Keys that a menu or another control has already used do nothing either. Call it where `inject` works, such as a field of the class.

## useClipboard

Copies text and says how it went, for a copy action that is not a [CopyButton](#copybutton), such as a row of a menu.

```ts
import { Component } from '@angular/core';
import { Button, DropdownMenu, Trigger, useClipboard } from 'flowact/angular';

@Component({
  selector: 'app-use-clipboard-example',
  imports: [Button, DropdownMenu, Trigger],
  template: `
    <button fsButton [fsTrigger]="menu">{{ clipboard.state() === 'copied' ? 'Copied' : 'Order A-1042' }}</button>
    <fs-dropdown-menu #menu [items]="items" />
  `,
})
export class UseClipboardExample {
  protected readonly clipboard = useClipboard();
  protected readonly items = [{ label: 'Copy the number', onSelect: () => this.clipboard.copy('A-1042') }];
}
```

| option | type | default | what it does |
|---|---|---|---|
| `messages` | `Partial<Pick<CopyButtonMessages, 'copied' \| 'failed'>>` | `{ copied: 'Copied', failed: 'Copy failed' }` | What a screen reader hears after a copy. |

It gives back:

| name | type | what it does |
|---|---|---|
| `state` | `Signal<'idle' \| 'copied' \| 'failed'>` | How the last copy went. It goes back to `idle` after two seconds. |
| `copy(text)` | `(text: string) => Promise<boolean>` | Copies the text, and gives whether the browser let it. Call it from a press or a key. |

Call it where `inject` works, such as a field of the class.

## useElementSize

Follows the width and height of an element, for a part that draws something else in a narrow place.

```ts
import { Component } from '@angular/core';
import { Card, FsMount, useElementSize } from 'flowact/angular';

@Component({
  selector: 'app-use-element-size-example',
  imports: [Card, FsMount],
  template: `
    <div [fsMount]="box.ref"><div fsCard>{{ (box.size()?.width ?? 0) < 400 ? 'Mon to Fri' : 'Monday to Friday' }}</div></div>
  `,
})
export class UseElementSizeExample {
  protected readonly box = useElementSize();
}
```

It gives back:

| name | type | what it does |
|---|---|---|
| `size` | `Signal<ElementSize \| undefined>` | The border box as `width` and `height` in px. Undefined on the server, and while the element is not on the page. |
| `ref` | `(el: Element \| null) => void` | What `[fsMount]` puts on the element. |

A container query in CSS needs no script, so use one where only the style changes.

## useOpen

Holds whether something is open, with the actions to open and close it, for a dialog or a panel that opens from several places.

```ts
import { Component } from '@angular/core';
import { Button, Dialog, useOpen, useShortcut } from 'flowact/angular';

@Component({
  selector: 'app-use-open-example',
  imports: [Button, Dialog],
  template: `
    <button fsButton (press)="help.show()">Help</button>
    <fs-dialog title="Help" [(open)]="help.open">Press ? to open this from anywhere.</fs-dialog>
  `,
})
export class UseOpenExample {
  protected readonly help = useOpen();

  constructor() {
    useShortcut('?', this.help.toggle);
  }
}
```

| argument | type | default | what it does |
|---|---|---|---|
| `initial` | `boolean` | `false` | Whether it starts open. |

It gives back:

| name | type | what it does |
|---|---|---|
| `open` | `WritableSignal<boolean>` | Whether it is open. `[(open)]` can write it. |
| `setOpen(open)` | `(open: boolean) => void` | Opens or closes it. |
| `show()` | `() => void` | Opens it. |
| `hide()` | `() => void` | Closes it. |
| `toggle()` | `() => void` | Turns it over. |

A component that opens by its own trigger needs none of this.

## VisuallyHidden

A text only a screen reader gets. Selector: `[fsVisuallyHidden]`. Meant for `span`.

```ts
import { Component } from '@angular/core';
import { Button, VisuallyHidden } from 'flowact/angular';

@Component({
  selector: 'app-visually-hidden-example',
  imports: [Button, VisuallyHidden],
  template: `
    <button fsButton>
      Delete
      <span fsVisuallyHidden> the task Foundation</span>
    </button>
  `,
})
export class VisuallyHiddenExample {}
```

It has no inputs of its own.

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

## FsAttrs

Angular has no attribute spread: puts what the core says on the element and takes off what it stops saying. Selector: `[fsAttrs]`.

```ts
import { Component } from '@angular/core';
import { type Attrs, FsAttrs } from 'flowact/angular';

@Component({
  selector: 'app-fs-attrs-example',
  imports: [FsAttrs],
  template: `<div [fsAttrs]="attrs">Read out when it changes</div>`,
})
export class FsAttrsExample {
  protected readonly attrs: Attrs = { role: 'status', 'data-state': 'ready' };
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `fsAttrs` | `Attrs` | required | The attributes. One that is gone in the next value is taken off. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

Types in these tables:

```ts
type Attrs = Readonly<Record<string, string | true | undefined>>;
```

## FsMount

Angular has no ref callback: this hands the element it sits on to one of the kit's mount functions (`adoptUiStyle`, `mountChevron`, `mountCheck`) once it is rendered. Selector: `[fsMount]`.

```ts
import { Component } from '@angular/core';
import { FsMount } from 'flowact/angular';

@Component({
  selector: 'app-fs-mount-example',
  imports: [FsMount],
  template: `<div tabindex="-1" [fsMount]="focus">Has focus once it is drawn</div>`,
})
export class FsMountExample {
  protected readonly focus = (el: Element) => (el as HTMLElement).focus();
}
```

| prop | type | default | what it does |
|---|---|---|---|
| `fsMount` | `(el: Element) => void` | required | Runs with the element once it is in the page. |

It sits on your own element, so `id`, `class`, `data-*`, `aria-*` and the rest are written there.

<!-- ui-docs:end -->
