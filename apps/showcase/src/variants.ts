/** What a component does behind a prop, and people look for as a component of its own. React runs from `variants/<id>.tsx`. */
export interface Variant { readonly id: string; readonly of: string; readonly text: string; readonly tag: string; readonly angular: string; readonly vue: string; readonly svelte: string; readonly rows?: string }

const STATES = "const states = [{ value: 'todo', label: 'To do' }, { value: 'doing', label: 'In progress' }, { value: 'done', label: 'Done' }];";
export const VARIANTS: readonly Variant[] = [
  { id: 'MultiSelect', of: 'Select', text: 'Several from a list, with a checkmark on each. A Combobox takes several too.', tag: 'Select', rows: STATES,
    vue: `<Select multiple aria-label="States" :items="states" placeholder="Any state" :default-value="['todo', 'doing']" />`,
    svelte: `<Select multiple aria-label="States" items={states} placeholder="Any state" defaultValue={['todo', 'doing']} />`,
    angular: `<fs-select [multiple]="true" aria-label="States" [items]="states" placeholder="Any state" [defaultValue]="['todo', 'doing']" />` },
  { id: 'DateRangePicker', of: 'DatePicker', text: 'A first and a last day, typed or picked over two months.', tag: 'DatePicker',
    vue: `<DatePicker range aria-label="Trip" :default-value="{ start: '2027-01-12', end: '2027-01-15' }" />`,
    svelte: `<DatePicker range aria-label="Trip" defaultValue={{ start: '2027-01-12', end: '2027-01-15' }} />`,
    angular: `<fs-date-picker range [aria]="{ 'aria-label': 'Trip' }" [defaultValue]="{ start: '2027-01-12', end: '2027-01-15' }" />` },
  { id: 'RangeSlider', of: 'Slider', text: 'A lowest and a highest number, with a thumb for each.', tag: 'Slider',
    vue: `<Slider aria-label="Price" value-label="text" :min="0" :max="500" :step="10" :default-value="[120, 340]" />`,
    svelte: `<Slider aria-label="Price" valueLabel="text" min={0} max={500} step={10} defaultValue={[120, 340]} />`,
    angular: `<fs-slider [aria]="{ 'aria-label': 'Price' }" valueLabel="text" [min]="0" [max]="500" [step]="10" [defaultValue]="[120, 340]" />` },
  { id: 'AutosizeTextarea', of: 'Textarea', text: 'A box that grows with its text, up to a number of lines.', tag: 'Textarea',
    vue: `<Textarea aria-label="Note" auto-resize :min-rows="2" :max-rows="8" default-value="The frames come out on Thursday." />`,
    svelte: `<Textarea aria-label="Note" autoResize minRows={2} maxRows={8} defaultValue="The frames come out on Thursday." />`,
    angular: `<textarea fsTextarea aria-label="Note" autoResize [minRows]="2" [maxRows]="8" defaultValue="The frames come out on Thursday."></textarea>` },
];

/** The other names people search a component by. */
export const ALSO: Readonly<Record<string, string>> = {
  AlertDialog: 'confirm popconfirm modal', Alert: 'callout message notice', AvatarGroup: 'facepile', Badge: 'pill status label', Banner: 'announcement bar notice', Bubble: 'chat', Calendar: 'date',
  Carousel: 'slideshow gallery', Collapsible: 'spoiler show more disclosure', ColorModeSwitch: 'dark mode theme toggle', Columns: 'grid', Combobox: 'autocomplete multi select typeahead',
  Command: 'command palette', CommandDialog: 'command palette spotlight', DataList: 'description list', Dialog: 'modal popup', Drawer: 'bottom sheet', DropdownMenu: 'menu actions',
  Empty: 'empty state placeholder', EventTimeline: 'timeline history activity', FileUpload: 'dropzone drag and drop', FloatingPanel: 'floating window draggable resizable palette', HoverCard: 'preview', Indicator: 'notification dot counter',
  Item: 'list row', Kbd: 'keyboard shortcut hotkey', Marker: 'divider', MaskedInput: 'input mask format phone number', Mention: 'at mention autocomplete tag people', NavigationMenu: 'navbar mega menu', NativeSelect: 'dropdown', NumberInput: 'stepper spinner quantity',
  OtpInput: 'pin code verification', Popover: 'popup', Progress: 'progress bar loading', Prose: 'typography blockquote markdown', Rating: 'stars', Resizable: 'splitter split pane',
  Select: 'dropdown', Separator: 'divider line', Sheet: 'side panel offcanvas drawer', Skeleton: 'loading placeholder', SortableList: 'drag and drop reorder', Spinner: 'loader loading', Stack: 'flex row group', Stat: 'kpi metric',
  Stepper: 'wizard steps', Switch: 'toggle', TableOfContents: 'on this page anchor scrollspy', Tag: 'chip', TileLayout: 'dashboard widgets cards drag resize grid', TagsInput: 'chips', Toaster: 'toast snackbar notification', ToggleGroup: 'segmented control', Tour: 'onboarding walkthrough product tour coach mark', TreeSelect: 'tree dropdown category cascader', TreeView: 'file tree', VirtualScroller: 'virtual list infinite scroll',
};

/** The code of a variant in the frameworks beside React. */
export const codeOf = ({ id, tag, rows = '', vue, svelte, angular }: Variant, product: string) => ({
  Vue: `<script setup lang="ts">\nimport { ${tag} } from '${product}/vue';\n${rows && `\n${rows}\n`}</script>\n\n<template>\n  ${vue}\n</template>\n`,
  Svelte: `<script lang="ts">\n  import { ${tag} } from '${product}/svelte';\n${rows && `\n  ${rows}\n`}</script>\n\n${svelte}\n`,
  Angular: `import { Component } from '@angular/core';\nimport { ${tag} } from '${product}/angular';\n\n@Component({\n  selector: 'app-example',\n  imports: [${tag}],\n  template: \`${angular}\`,\n})\nexport class ${id}Example {${rows && `\n  protected readonly ${rows.replace('const ', '')}\n`}}\n`,
});
