import type { Component, Snippet } from 'svelte';
import type { HTMLButtonAttributes } from 'svelte/elements';
import type { ButtonProps, DialogProps, IconButtonProps } from '@flowact/ui';
import ButtonComponent from './Button.svelte';
import DialogComponent from './Dialog.svelte';
import SelectComponent from './Select.svelte';

export type { Attrs, ButtonProps, ButtonSize, ButtonVariant, Columns as ColumnCount, DialogProps, Gap, IconButtonProps, Item as SelectItem, Responsive, SelectMessages, SelectProps, Tone } from '@flowact/ui';
export { ownsKey } from '@flowact/ui';
export * from './parts.ts';

/** No component here exposes an instance, so every `Component` has an empty exports type. */
type NoExports = Record<string, never>;
/**
 * For props that are a union with an optional discriminant, such as `multiple`. Svelte's constructor takes `props?`, and
 * without `exactOptionalPropertyTypes` the `undefined` in it stops TypeScript from choosing the branch, so
 * `onChange={(next) => ...}` would have no type. Here the constructor, which svelte-check reads, has the
 * discriminant as a type parameter that starts at `false`.
 */
type OneOf<Key extends string, One extends object, Many extends object, Bound extends keyof One & keyof Many & string> = Component<Many | One, NoExports, Bound> &
  (new <On extends boolean = false>(options: ComponentConstructorOptions<Chosen<Key, On, One, Many>>) => SvelteComponent<Chosen<Key, On, One, Many>> & { $$bindings?: Bound });
type Chosen<Key extends string, On extends boolean, One, Many> = { [K in Key]?: On } & (On extends true ? Many : One);

// tsc sees a `.svelte` import as Svelte's untyped `*.svelte` module; each component declares its props here.
type NativeButton = Omit<HTMLButtonAttributes, 'type' | 'disabled' | 'class' | 'children'> & { onPress?: () => void; children: Snippet; class?: string };
export const Button = ButtonComponent as unknown as Component<ButtonProps & NativeButton, NoExports, ''>;
export const IconButton = ButtonComponent as unknown as Component<IconButtonProps & NativeButton, NoExports, ''>;
export type { CalendarProps, DateMessages, DateOptions, DatePickerOptions, DatePickerProps, DateRange, Dir, DirectionProps, PaginationMessages, PaginationProps, ProgressProps, ToastAction, ToastApi, ToasterProps, ToastMessage, ToastMessages, ToastOptions, ToastPosition, ToastTone } from '@flowact/ui';
import type { CalendarProps, DatePickerProps, DirectionProps, PaginationProps, ProgressProps, ToastApi, ToasterProps } from '@flowact/ui';
import CalendarComponent from './Calendar.svelte';
import DatePickerComponent from './DatePicker.svelte';
import DirectionComponent from './Direction.svelte';
import PaginationComponent from './Pagination.svelte';
import ProgressComponent from './Progress.svelte';
import ToasterComponent from './Toaster.svelte';
import type { ToastContent } from './toast.ts';

type NativeBox<P> = Omit<HTMLAttributes<HTMLElement>, keyof P | 'children' | 'class' | 'dir'> & { class?: string; [data: `data-${string}`]: unknown };
export const Calendar = CalendarComponent as unknown as OneOf<'range', Exclude<CalendarProps, { range: true }> & NativeBox<CalendarProps>, Extract<CalendarProps, { range: true }> & NativeBox<CalendarProps>, 'value'>;
export const DatePicker = DatePickerComponent as unknown as OneOf<'range', Exclude<DatePickerProps, { range: true }> & NativeBox<DatePickerProps>, Extract<DatePickerProps, { range: true }> & NativeBox<DatePickerProps>, 'value'>;
export const Direction = DirectionComponent as unknown as Component<DirectionProps & NativeBox<DirectionProps> & { children: Snippet }, NoExports, ''>;
export const Pagination = PaginationComponent as unknown as Component<PaginationProps & { onPageChange?: (page: number) => void } & NativeBox<PaginationProps>, NoExports, 'page'>;
export const Progress = ProgressComponent as unknown as Component<ProgressProps & NativeBox<ProgressProps>, NoExports, ''>;
export const Toaster = ToasterComponent as unknown as Component<ToasterProps & { toaster?: ToastApi<ToastContent> } & NativeBox<ToasterProps>, NoExports, ''>;
export { useDirection } from './use-direction.ts';
export { createToaster, toast, type ToastContent } from './toast.ts';

import type { ComponentConstructorOptions, SvelteComponent } from 'svelte';
import type { FieldProps, FieldSetProps, FormProps, FormValues, InputClearProps, InputGroupProps, InputProps, NativeSelectProps, PasswordInputProps, TextareaProps } from '@flowact/ui';
import type { HTMLAttributes, HTMLFieldsetAttributes, HTMLFormAttributes, HTMLInputAttributes, HTMLLabelAttributes, HTMLSelectAttributes, HTMLTextareaAttributes } from 'svelte/elements';
import FieldComponent from './Field.svelte';
import FieldSetComponent from './FieldSet.svelte';
import FormComponent from './Form.svelte';
import InputComponent from './Input.svelte';
import InputClearComponent from './InputClear.svelte';
import InputGroupComponent from './InputGroup.svelte';
import LabelComponent from './Label.svelte';
import NativeSelectComponent from './NativeSelect.svelte';
import PasswordInputComponent from './PasswordInput.svelte';
import TextareaComponent from './Textarea.svelte';

export type { Checked, FieldMessage, FieldMessages, FieldProps, FieldSetProps, FieldSize, FormErrors, FormProps, FormActions, FormHandle, FormLink, FormOptions, FormRow, FormRows, FormStatus, FormSubmit, FormValues, InputClearMessages, InputClearProps, InputGroupProps, InputProps, ItemGroup, NativeSelectProps, PasswordInputMessages, PasswordInputProps, StandardIssue, StandardResult, StandardSchema, TextareaProps } from '@flowact/ui';
export { checkSchema, connectControl, formValues } from '@flowact/ui';
export type { ConnectedControl, OutsideControl } from '@flowact/ui';
export { useForm } from './use-form.ts';
export { useClipboard, useElementSize, useOpen, useShortcut } from './helpers.ts';

interface Changes {
  onChange?: (value: string) => void;
}
type Rest<Native, Own> = Omit<Native, keyof Own | 'children' | 'onchange'>;
export const Input = InputComponent as unknown as Component<InputProps & Changes & Rest<HTMLInputAttributes, InputProps>, NoExports, 'value'>;
export const Textarea = TextareaComponent as unknown as Component<TextareaProps & Changes & Rest<HTMLTextareaAttributes, TextareaProps>, NoExports, 'value'>;
export const InputGroup = InputGroupComponent as unknown as Component<InputGroupProps & { children: Snippet } & Rest<HTMLAttributes<HTMLDivElement>, InputGroupProps>, NoExports, ''>;
export const InputClear = InputClearComponent as unknown as Component<InputClearProps & Rest<HTMLButtonAttributes, InputClearProps>, NoExports, ''>;
export const PasswordInput = PasswordInputComponent as unknown as Component<PasswordInputProps & Changes & { onVisibleChange?: (visible: boolean) => void } & Rest<HTMLInputAttributes, PasswordInputProps>, NoExports, 'value' | 'visible'>;
export const NativeSelect = NativeSelectComponent as unknown as Component<NativeSelectProps & Changes & Omit<Rest<HTMLSelectAttributes, NativeSelectProps>, 'multiple'>, NoExports, 'value'>;
export const Label = LabelComponent as unknown as Component<{ required?: boolean; children: Snippet } & Omit<HTMLLabelAttributes, 'children'>, NoExports, ''>;
/** `label` and `description` take a snippet for more than text. */
export const Field = FieldComponent as unknown as Component<Omit<FieldProps, 'label' | 'description'> & { label?: string | Snippet; description?: string | Snippet; children: Snippet } & Rest<HTMLAttributes<HTMLDivElement>, FieldProps>, NoExports, ''>;
export const FieldSet = FieldSetComponent as unknown as Component<FieldSetProps & { children: Snippet } & Rest<HTMLFieldsetAttributes, FieldSetProps>, NoExports, ''>;
type FormOf<Output> = FormProps<Output> & { children: Snippet } & Omit<HTMLFormAttributes, 'children' | 'onsubmit'>;
/** Typed by its schema: `onSubmit` gets what the schema gives out. The shape is the one Svelte writes for a component with generics. */
export const Form = FormComponent as unknown as {
  new <Output = FormValues>(options: ComponentConstructorOptions<FormOf<Output>>): SvelteComponent<FormOf<Output>>;
  <Output = FormValues>(internals: unknown, props: FormOf<Output>): NoExports;
};

import type { AccordionItemProps, AccordionProps, AvatarGroupProps, AvatarProps, CheckboxGroupProps, CheckboxProps, CollapsibleProps, RadioGroupProps, SwitchProps, TabItem as TabItemOf, TabNavItem as TabNavItemOf, TabNavProps, TabsProps, ToggleGroupProps, ToggleItem as ToggleItemOf, ToggleProps } from '@flowact/ui';
import AccordionComponent from './Accordion.svelte';
import AccordionItemComponent from './AccordionItem.svelte';
import AvatarComponent from './Avatar.svelte';
import AvatarGroupComponent from './AvatarGroup.svelte';
import CheckboxComponent from './Checkbox.svelte';
import CheckboxGroupComponent from './CheckboxGroup.svelte';
import CollapsibleComponent from './Collapsible.svelte';
import RadioGroupComponent from './RadioGroup.svelte';
import SwitchComponent from './Switch.svelte';
import TabNavComponent from './TabNav.svelte';
import TabPanelComponent from './TabPanel.svelte';
import TabsComponent from './Tabs.svelte';
import ToggleComponent from './Toggle.svelte';
import ToggleGroupComponent from './ToggleGroup.svelte';

export type { AccordionItemProps, AccordionProps, AvatarGroupMessages, AvatarGroupProps, AvatarItem, AvatarMessages, AvatarProps, AvatarSize, AvatarStatus, CheckboxGroupMessages, CheckboxGroupProps, CheckboxProps, ChoiceItem, ChoiceSize, ChoiceVariant, CollapsibleProps, HeadingLevel, RadioGroupProps, SwitchIcons, SwitchProps, TabNavProps, TabsProps, ToggleGroupProps, ToggleProps, ToggleSize, ToggleVariant } from '@flowact/ui';

/** SVG path data or trusted markup as text, or an icon component. */
export type IconSource = string | Component;
export type TabItem = TabItemOf<IconSource>;
export type TabNavItem = TabNavItemOf<IconSource>;
export type ToggleItem = ToggleItemOf<IconSource>;

type Data = { [data: `data-${string}`]: unknown };
type OnButton<P> = P & Omit<HTMLButtonAttributes, keyof P | 'type' | 'class' | 'children'> & Data & { class?: string; children?: Snippet };
type OnBox<P> = P & Omit<HTMLAttributes<HTMLElement>, keyof P | 'class' | 'children'> & Data & { class?: string };
type WithChildren<P> = OnBox<P> & { children?: Snippet };

export const Accordion = AccordionComponent as unknown as Component<WithChildren<AccordionProps>, NoExports, 'value'>;
export const AccordionItem = AccordionItemComponent as unknown as Component<WithChildren<AccordionItemProps>, NoExports, ''>;
export const Avatar = AvatarComponent as unknown as Component<WithChildren<AvatarProps>, NoExports, ''>;
export const AvatarGroup = AvatarGroupComponent as unknown as Component<OnBox<AvatarGroupProps>, NoExports, ''>;
export const Checkbox = CheckboxComponent as unknown as Component<OnButton<CheckboxProps>, NoExports, 'checked'>;
export const CheckboxGroup = CheckboxGroupComponent as unknown as Component<OnBox<CheckboxGroupProps>, NoExports, 'value'>;
export const Collapsible = CollapsibleComponent as unknown as Component<WithChildren<CollapsibleProps>, NoExports, 'open'>;
export const RadioGroup = RadioGroupComponent as unknown as Component<OnBox<RadioGroupProps>, NoExports, 'value'>;
export const Switch = SwitchComponent as unknown as Component<OnButton<SwitchProps>, NoExports, 'checked'>;
export const TabNav = TabNavComponent as unknown as Component<OnBox<TabNavProps<IconSource>>, NoExports, ''>;
export const TabPanel = TabPanelComponent as unknown as Component<WithChildren<{ value: string }>, NoExports, ''>;
export const Tabs = TabsComponent as unknown as Component<WithChildren<TabsProps<IconSource>>, NoExports, 'value'>;
export const Toggle = ToggleComponent as unknown as Component<OnButton<ToggleProps>, NoExports, 'pressed'>;
export const ToggleGroup = ToggleGroupComponent as unknown as Component<OnBox<ToggleGroupProps<IconSource>>, NoExports, 'value'>;
/** The attributes a control takes. A union of props over the whole HTML set is more than the type checker works out. */
type ControlKeys = 'id' | 'class' | 'style' | 'title' | 'tabindex' | 'dir' | 'lang' | 'onclick' | 'onfocus' | 'onblur' | 'onkeydown' | 'onkeyup' | 'onpaste';
type Aria<K> = K extends `aria-${string}` ? K : never;
interface SelectNative extends Pick<HTMLButtonAttributes, ControlKeys | Aria<keyof HTMLButtonAttributes>> {
  [data: `data-${string}`]: unknown;
}
export const Select = SelectComponent as unknown as OneOf<'multiple', SelectOneProps & SelectNative, SelectManyProps & SelectNative, 'value' | 'open'>;
import type { ComboboxManyProps, ComboboxOneProps, SelectManyProps, SelectOneProps } from '@flowact/ui';
import ComboboxComponent from './Combobox.svelte';

export type { ComboboxManyProps, ComboboxMessages, ComboboxOneProps, ComboboxProps, ItemSeparator, ListEntry, ListStatus, SelectManyProps, SelectOneProps, SelectSize } from '@flowact/ui';
interface ComboboxNative extends Pick<HTMLInputAttributes, ControlKeys | 'maxlength' | 'inputmode' | 'enterkeyhint' | Aria<keyof HTMLInputAttributes>> {
  [data: `data-${string}`]: unknown;
}
export const Combobox = ComboboxComponent as unknown as OneOf<'multiple', ComboboxOneProps & ComboboxNative, ComboboxManyProps & ComboboxNative, 'value' | 'open' | 'query'>;

import type { AlertDialogProps, MenuItemContent, MenuProps, PopoverProps, SheetProps, TooltipProps } from '@flowact/ui';
import AlertDialogComponent from './AlertDialog.svelte';
import ContextMenuComponent from './ContextMenu.svelte';
import MenuComponent from './Menu.svelte';
import PopoverComponent from './Popover.svelte';
import SheetComponent from './Sheet.svelte';
import TooltipComponent from './Tooltip.svelte';
export type { AlertDialogMessages, AlertDialogProps, CloseMessages, FocusTarget, MenuActionEntry, MenuCheckboxEntry, MenuEntry, MenuGroupEntry, MenuItemContent, MenuProps, MenuRadioEntry, MenuRadioOption, MenuSeparatorEntry, MenuSubmenuEntry, OpenChangeDetails, OpenChangeReason, OverlayAlign, OverlayAnchor, OverlaySide, OverlaySize, PopoverProps, SheetProps, SheetSide, TooltipProps } from '@flowact/ui';

/** The app's own button. The snippet is handed what the overlay puts on it: `{#snippet trigger(props)}<Button {...props}>`. */
export type TriggerSnippet = Snippet<[props: Record<string, unknown>]>;
/** Content that can close its overlay: `{#snippet footer(close)}`. */
export type OverlaySnippet = Snippet<[close: () => void]>;
/** Attributes of the element that opens. */
type NativeOverlay = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'class' | 'children'> & { class?: string; [data: `data-${string}`]: unknown };
type NativeTrigger = Omit<HTMLButtonAttributes, 'children'> & { [data: `data-${string}`]: unknown };
interface WindowSnippets {
  trigger?: TriggerSnippet;
  children?: OverlaySnippet;
  /** The row of buttons, which stays in place while the content scrolls. */
  footer?: OverlaySnippet;
}
interface MenuSnippets {
  trigger: TriggerSnippet;
  /** Draws the label of a row in the app's own way. `label` stays what typing finds. */
  item?: Snippet<[item: MenuItemContent]>;
}
/** A popover without a title on screen needs its name some other way. */
type Named = { title: string } | { title?: undefined; 'aria-label': string } | { title?: undefined; 'aria-labelledby': string };

export const Dialog = DialogComponent as unknown as Component<DialogProps & WindowSnippets & NativeOverlay, NoExports, 'open'>;
export const Sheet = SheetComponent as unknown as Component<SheetProps & WindowSnippets & NativeOverlay, NoExports, 'open'>;
export const AlertDialog = AlertDialogComponent as unknown as Component<AlertDialogProps & { trigger?: TriggerSnippet; children?: Snippet; /** An icon or a picture above the title. */ media?: Snippet } & NativeOverlay, NoExports, 'open'>;
export const Popover = PopoverComponent as unknown as Component<PopoverProps & Named & Pick<WindowSnippets, 'trigger' | 'children'> & NativeOverlay, NoExports, 'open'>;
export const Tooltip = TooltipComponent as unknown as Component<TooltipProps & { trigger: TriggerSnippet } & NativeTrigger, NoExports, 'open'>;
export const DropdownMenu = MenuComponent as unknown as Component<MenuProps & MenuSnippets & Omit<NativeOverlay, 'onselect'>, NoExports, 'open'>;
export const ContextMenu = ContextMenuComponent as unknown as Component<Omit<MenuProps, 'side' | 'align' | 'sideOffset'> & MenuSnippets & NativeOverlay, NoExports, 'open'>;

import type { CarouselProps, ImageProps, IndicatorProps, ProgressCircleProps, StepItem as StepItemOf, StepperProps, TagProps, TreeViewItem as TreeViewItemOf, TreeViewProps } from '@flowact/ui';
import CarouselComponent from './Carousel.svelte';
import ImageComponent from './Image.svelte';
import IndicatorComponent from './Indicator.svelte';
import ProgressCircleComponent from './ProgressCircle.svelte';
import StepPanelComponent from './StepPanel.svelte';
import StepperComponent from './Stepper.svelte';
import TagComponent from './Tag.svelte';
import TreeViewComponent from './TreeView.svelte';
import type { HTMLImgAttributes } from 'svelte/elements';

export type { CarouselMessages, CarouselProps, ImageProps, IndicatorProps, ProgressCircleProps, StepperMessages, StepperProps, TagMessages, TagProps, TreeViewMessages, TreeViewProps } from '@flowact/ui';

export type StepItem = StepItemOf<IconSource>;
export type TreeViewItem = TreeViewItemOf<IconSource>;

type CarouselOf<T> = OnBox<CarouselProps<T>> & { children: Snippet<[T, number]> };
/** `children` draws one slide from its item and its index. The shape is the one Svelte writes for a component with generics. */
export const Carousel = CarouselComponent as unknown as {
  new <T>(options: ComponentConstructorOptions<CarouselOf<T>>): SvelteComponent<CarouselOf<T>>;
  <T>(internals: unknown, props: CarouselOf<T>): NoExports;
  z_$$bindings?: 'page';
};
/** `placeholder` shows while the picture loads and `fallback` when it fails. */
export const Image = ImageComponent as unknown as Component<ImageProps & Omit<HTMLImgAttributes, keyof ImageProps | 'class' | 'placeholder'> & Data & { class?: string; placeholder?: Snippet; fallback?: Snippet }, NoExports, ''>;
export const Indicator = IndicatorComponent as unknown as Component<WithChildren<IndicatorProps>, NoExports, ''>;
export const ProgressCircle = ProgressCircleComponent as unknown as Component<WithChildren<ProgressCircleProps>, NoExports, ''>;
export const StepPanel = StepPanelComponent as unknown as Component<WithChildren<{ value: string }>, NoExports, ''>;
export const Stepper = StepperComponent as unknown as Component<WithChildren<StepperProps<IconSource>>, NoExports, 'value'>;
export const Tag = TagComponent as unknown as Component<OnBox<TagProps<IconSource>>, NoExports, 'selected'>;
export const TreeView = TreeViewComponent as unknown as Component<OnBox<TreeViewProps<IconSource>>, NoExports, 'value' | 'checked' | 'expanded'>;
import type { ColorModeSwitchProps, DateTimePickerProps, MonthPickerProps, SearchInputProps, SkipLinkProps, SplitButtonProps, TimePickerProps, VirtualScrollerProps } from '@flowact/ui';
import type { HTMLAnchorAttributes } from 'svelte/elements';
import ColorModeSwitchComponent from './ColorModeSwitch.svelte';
import DateTimePickerComponent from './DateTimePicker.svelte';
import MonthPickerComponent from './MonthPicker.svelte';
import SearchInputComponent from './SearchInput.svelte';
import SkipLinkComponent from './SkipLink.svelte';
import SplitButtonComponent from './SplitButton.svelte';
import TimePickerComponent from './TimePicker.svelte';
import VirtualScrollerComponent from './VirtualScroller.svelte';

export type { ColorMode, ColorModeMessages, ColorModeSwitchProps, DateTimeMessages, DateTimePickerProps, MonthMessages, MonthPickerProps, PickerPreset, ScrollAlign, SearchInputProps, SearchMessages, SkipLinkMessages, SkipLinkProps, SplitButtonMessages, SplitButtonProps, TimeMessages, TimePickerProps, VirtualController, VirtualScrollerProps } from '@flowact/ui';
export { createVirtualController } from '@flowact/ui';

export const TimePicker = TimePickerComponent as unknown as Component<TimePickerProps & NativeBox<TimePickerProps>, NoExports, 'value'>;
export const DateTimePicker = DateTimePickerComponent as unknown as Component<DateTimePickerProps & NativeBox<DateTimePickerProps>, NoExports, 'value'>;
export const MonthPicker = MonthPickerComponent as unknown as Component<MonthPickerProps & NativeBox<MonthPickerProps>, NoExports, 'value'>;
export const SearchInput = SearchInputComponent as unknown as Component<SearchInputProps & Changes & Rest<HTMLInputAttributes, SearchInputProps>, NoExports, 'value'>;
export const SplitButton = SplitButtonComponent as unknown as Component<SplitButtonProps & { onPress?: () => void; children: Snippet; /** Draws the label of a row in the app's own way. */ item?: Snippet<[item: MenuItemContent]> } & Omit<OnButton<SplitButtonProps>, 'children'>, NoExports, 'open'>;
export const SkipLink = SkipLinkComponent as unknown as Component<SkipLinkProps & { children?: Snippet } & Omit<HTMLAnchorAttributes, 'target' | 'href' | 'children'>, NoExports, ''>;
export const ColorModeSwitch = ColorModeSwitchComponent as unknown as Component<OnBox<ColorModeSwitchProps>, NoExports, 'value'>;
type ScrollerOf<T> = VirtualScrollerProps<T> & { /** One row. */ children: Snippet<[item: T, index: number]> } & NativeBox<VirtualScrollerProps<T>>;
/** Typed by its items, in the shape Svelte writes for a component with generics. */
export const VirtualScroller = VirtualScrollerComponent as unknown as {
  new <T>(options: ComponentConstructorOptions<ScrollerOf<T>>): SvelteComponent<ScrollerOf<T>>;
  <T>(internals: unknown, props: ScrollerOf<T>): NoExports;
};

import type { AttachmentProps, CodeBlockProps, CopyButtonProps, MessageScrollerProps, PromptInputProps, QuestionnaireProps, TraceStepProps } from '@flowact/ui';
import AttachmentComponent from './Attachment.svelte';
import CodeBlockComponent from './CodeBlock.svelte';
import CopyButtonComponent from './CopyButton.svelte';
import MessageScrollerComponent from './MessageScroller.svelte';
import PromptInputComponent from './PromptInput.svelte';
import QuestionnaireComponent from './Questionnaire.svelte';
import TraceStepComponent from './TraceStep.svelte';

export type { AttachmentMessages, AttachmentProps, AttachmentSize, AttachmentState, BubbleVariant, CodeBlockMessages, CodeBlockProps, CodeLines, CodeToken, CopyButtonMessages, CopyButtonProps, FileRejectionReason, MessageScrollerMessages, MessageScrollerProps, PromptFileChange, PromptInputMessages, PromptInputProps, PromptMessage, Question, QuestionAnswer, QuestionChoice, QuestionnaireAnswers, QuestionnaireMessages, QuestionnaireProps, QuestionText, RejectedFile, Side, TraceMessages, TraceState, TraceStepProps } from '@flowact/ui';
export { fileDetail } from '@flowact/ui';
/** `onOpen` makes the whole card a button, and `onRemove` shows the button that takes it away. */
export const Attachment = AttachmentComponent as unknown as Component<WithChildren<AttachmentProps & { onOpen?: () => void; onRemove?: () => void }>, NoExports, ''>;
/** `actions` are buttons of the app beside the one that copies. */
export const CodeBlock = CodeBlockComponent as unknown as Component<OnBox<CodeBlockProps & { actions?: Snippet }>, NoExports, ''>;
/** `onCopy` gets false where the browser refused. */
export const CopyButton = CopyButtonComponent as unknown as Component<Omit<OnButton<CopyButtonProps & { onCopy?: (done: boolean) => void }>, 'children'>, NoExports, ''>;
export const MessageScroller = MessageScrollerComponent as unknown as Component<WithChildren<MessageScrollerProps>, NoExports, ''>;
export const PromptInput = PromptInputComponent as unknown as Component<PromptInputProps & { children?: Snippet; class?: string } & Omit<HTMLTextareaAttributes, keyof PromptInputProps | 'children' | 'class' | 'rows'>, NoExports, 'value' | 'files'>;
export const Questionnaire = QuestionnaireComponent as unknown as Component<OnBox<QuestionnaireProps>, NoExports, 'value' | 'step'>;
export const TraceStep = TraceStepComponent as unknown as Component<WithChildren<TraceStepProps>, NoExports, 'open'>;

import type { ColorPickerProps, FileUploadProps, NumberInputProps, OtpInputProps, RatingProps, RejectedFile, SliderProps, SliderValue, TagsInputProps } from '@flowact/ui';
import ColorPickerComponent from './ColorPicker.svelte';
import FileUploadComponent from './FileUpload.svelte';
import NumberInputComponent from './NumberInput.svelte';
import OtpInputComponent from './OtpInput.svelte';
import RatingComponent from './Rating.svelte';
import SliderComponent from './Slider.svelte';
import TagsInputComponent from './TagsInput.svelte';

export type { ColorPickerFormat, ColorPickerMessages, ColorPickerProps, ColorSwatch, FileStatus, FileUploadMessages, FileUploadProps, NumberInputMessages, NumberInputProps, OtpInputProps, RatingMessages, RatingProps, SliderMark, SliderMessages, SliderProps, SliderValue, TagsInputMessages, TagsInputProps } from '@flowact/ui';

/** `onChange` runs while the value changes, `onChangeEnd` once the drag, the key or the typing ends. */
interface Changing<Value> {
  onChange?: (value: Value) => void;
  onChangeEnd?: (value: Value) => void;
}
type OnText<P> = P & Omit<HTMLInputAttributes, keyof P | 'onchange' | 'type'> & Data;
type SliderBox = OnBox<Omit<SliderProps, 'value' | 'defaultValue'>>;
type SliderOf<Value extends SliderValue> = SliderBox & { value?: Value; defaultValue?: Value } & Changing<Value extends number ? number : number[]>;
/** Generic, so `onChange` gets a number for a number and a list for a list. Svelte's type check reads the class form. */
interface GenericSlider {
  new <Value extends SliderValue = number>(options: ComponentConstructorOptions<SliderOf<Value>>): SvelteComponent<SliderOf<Value>> & { $$bindings?: 'value' };
  <Value extends SliderValue = number>(internals: Parameters<Component>[0], props: SliderOf<Value>): ReturnType<Component>;
  z_$$bindings?: 'value';
}
export const ColorPicker = ColorPickerComponent as unknown as Component<OnBox<ColorPickerProps & Changing<string | null>>, NoExports, 'value'>;
export const FileUpload = FileUploadComponent as unknown as Component<OnBox<FileUploadProps & { onChange?: (value: File[]) => void; onReject?: (rejected: readonly RejectedFile[]) => void }>, NoExports, 'value'>;
export const NumberInput = NumberInputComponent as unknown as Component<OnText<NumberInputProps & Changing<number | null>>, NoExports, 'value'>;
export const OtpInput = OtpInputComponent as unknown as Component<OnBox<OtpInputProps & { onChange?: (value: string) => void; onComplete?: (value: string) => void }>, NoExports, 'value'>;
export const Rating = RatingComponent as unknown as Component<OnBox<RatingProps & { onChange?: (value: number | null) => void; icon?: IconSource }>, NoExports, 'value'>;
/** A number, or a list of them for a range. */
export const Slider = SliderComponent as unknown as GenericSlider;
export const TagsInput = TagsInputComponent as unknown as Component<OnText<TagsInputProps & { onChange?: (value: string[]) => void }>, NoExports, 'value'>;

import type { MaskedInputProps, MentionEvents, MentionProps, SortableItem, SortableListProps, TileItem, TileLayoutProps, TreeSelectProps } from '@flowact/ui';
import MaskedInputComponent from './MaskedInput.svelte';
import MentionComponent from './Mention.svelte';
import SortableListComponent from './SortableList.svelte';
import TileLayoutComponent from './TileLayout.svelte';
import TreeSelectComponent from './TreeSelect.svelte';

export type { MaskedInputProps, MentionMessages, MentionProps, SortableItem, SortableListMessages, SortableListProps, TileItem, TileLayoutMessages, TileLayoutProps, TilePlace, TileSpot, TreeSelectMessages, TreeSelectProps } from '@flowact/ui';
export { maskText, unmaskText } from '@flowact/ui';

/** `onChange` gets the text as it shows. `unmaskText` leaves out what the field wrote. */
export const MaskedInput = MaskedInputComponent as unknown as Component<MaskedInputProps & Changes & Rest<HTMLInputAttributes, MaskedInputProps>, NoExports, 'value'>;
export const Mention = MentionComponent as unknown as Component<MentionProps & MentionEvents & Changes & Rest<HTMLTextareaAttributes, MentionProps>, NoExports, 'value'>;
export type { ClipboardOptions, CopyState, ElementSize, OpenActions, ContentsItem, FloatingPanelMessages, FloatingPanelProps, FloatingPlace, TableOfContentsProps, TourMessages, TourProps, TourStep } from '@flowact/ui';
import type { FloatingPanelProps, TableOfContentsProps, TourProps } from '@flowact/ui';
import FloatingPanelComponent from './FloatingPanel.svelte';
import TableOfContentsComponent from './TableOfContents.svelte';
import TourComponent from './Tour.svelte';
export const FloatingPanel = FloatingPanelComponent as unknown as Component<FloatingPanelProps & WindowSnippets & NativeOverlay, NoExports, 'open'>;
export const TableOfContents = TableOfContentsComponent as unknown as Component<TableOfContentsProps & Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'> & { class?: string; [data: `data-${string}`]: unknown }>;
export const Tour = TourComponent as unknown as Component<TourProps & NativeOverlay, NoExports, 'open' | 'step'>;
type SortableOf<T extends SortableItem> = SortableListProps<T> & { onChange?: (items: T[]) => void; /** Draws a row. Without it the label shows. */ children?: Snippet<[item: T, index: number]> } & NativeBox<SortableListProps<T>>;
/** Typed by its items, in the shape Svelte writes for a component with generics. */
export const SortableList = SortableListComponent as unknown as {
  new <T extends SortableItem>(options: ComponentConstructorOptions<SortableOf<T>>): SvelteComponent<SortableOf<T>> & { $$bindings?: 'items' };
  <T extends SortableItem>(internals: unknown, props: SortableOf<T>): NoExports;
  z_$$bindings?: 'items';
};
type TilesOf<T extends TileItem> = TileLayoutProps<T> & { /** Draws the content of a card. */ children: Snippet<[item: T]> } & NativeBox<TileLayoutProps<T>>;
/** Typed by its items, in the shape Svelte writes for a component with generics. */
export const TileLayout = TileLayoutComponent as unknown as {
  new <T extends TileItem>(options: ComponentConstructorOptions<TilesOf<T>>): SvelteComponent<TilesOf<T>> & { $$bindings?: 'layout' };
  <T extends TileItem>(internals: unknown, props: TilesOf<T>): NoExports;
  z_$$bindings?: 'layout';
};
export const TreeSelect = TreeSelectComponent as unknown as Component<OnText<TreeSelectProps<IconSource> & { onChange?: (value: string[]) => void }>, NoExports, 'value'>;
import type { CommandDialogProps, CommandItem, CommandProps, DrawerProps, HoverCardProps, MenubarProps, NavigationLink as NavigationLinkOf, NavigationMenuItem as NavigationMenuItemOf, NavigationMenuProps, ResizableHandleProps, ResizablePanelProps, ResizableProps, ScrollAreaProps, SidebarEntry as SidebarEntryOf, SidebarGroup as SidebarGroupOf, SidebarItem as SidebarItemOf, SidebarProps, SidebarState, ToolbarButtonProps, ToolbarGroupProps, ToolbarProps } from '@flowact/ui';
import CommandComponent from './Command.svelte';
import CommandDialogComponent from './CommandDialog.svelte';
import DrawerComponent from './Drawer.svelte';
import HoverCardComponent from './HoverCard.svelte';
import MenubarComponent from './Menubar.svelte';
import NavigationMenuComponent from './NavigationMenu.svelte';
import NavigationMenuLinkComponent from './NavigationMenuLink.svelte';
import ResizableComponent from './Resizable.svelte';
import ResizableHandleComponent from './ResizableHandle.svelte';
import ResizablePanelComponent from './ResizablePanel.svelte';
import ScrollAreaComponent from './ScrollArea.svelte';
import SidebarComponent from './Sidebar.svelte';
import SidebarTriggerComponent from './SidebarTrigger.svelte';
import ToolbarComponent from './Toolbar.svelte';
import ToolbarButtonComponent from './ToolbarButton.svelte';
import ToolbarGroupComponent from './ToolbarGroup.svelte';
import ToolbarInputComponent from './ToolbarInput.svelte';
import ToolbarLinkComponent from './ToolbarLink.svelte';
import ToolbarSeparatorComponent from './ToolbarSeparator.svelte';
export type { CommandDialogProps, CommandEntry, CommandGroup, CommandItem, CommandMessages, CommandProps, CommandSeparator, DrawerMessages, DrawerProps, DrawerSnapPoint, HoverCardProps, MenubarMenu, MenubarProps, NavigationMenuMessages, NavigationMenuProps, PanelSize, ResizableHandleProps, ResizablePanelProps, ResizableProps, ScrollAreaProps, SidebarAction, SidebarMessages, SidebarProps, SidebarSeparator, SidebarState, ToolbarButtonProps, ToolbarGroupProps, ToolbarProps } from '@flowact/ui';
export { useSidebar } from './use-sidebar.ts';

export type NavigationLink = NavigationLinkOf<IconSource>;
export type NavigationMenuItem = NavigationMenuItemOf<IconSource>;
export type SidebarItem = SidebarItemOf<IconSource>;
export type SidebarGroup = SidebarGroupOf<IconSource>;
export type SidebarEntry = SidebarEntryOf<IconSource>;

type OnLink<P> = P & Omit<HTMLAnchorAttributes, keyof P | 'class' | 'children'> & Data & { class?: string; children?: Snippet };
type NativeDiv<P> = Omit<NativeOverlay, keyof P | 'onselect'>;
interface CommandSnippets {
  /** Draws the label of a row in the app's own way. `label` stays what a search finds. */
  item?: Snippet<[item: CommandItem]>;
  /** A line under the list. */
  footer?: Snippet;
}
interface SidebarSnippets {
  /** Above the rows, and staying there. `open` says whether there is room for more than an icon. */
  header?: Snippet<[state: SidebarState]>;
  footer?: Snippet<[state: SidebarState]>;
  /** After the last row, scrolling with them. */
  extra?: Snippet<[state: SidebarState]>;
  /** What stands beside the sidebar. */
  children?: Snippet;
}
interface LinkProps {
  href: string;
  value?: string;
  label?: string;
  description?: string;
  icon?: IconSource;
}

export const Drawer = DrawerComponent as unknown as Component<DrawerProps & WindowSnippets & NativeOverlay, NoExports, 'open' | 'snapPoint'>;
export const HoverCard = HoverCardComponent as unknown as Component<HoverCardProps & { trigger: TriggerSnippet; children?: Snippet } & NativeOverlay, NoExports, 'open'>;
export const ScrollArea = ScrollAreaComponent as unknown as Component<WithChildren<ScrollAreaProps & { /** `currentTarget` is the element that scrolls. */ onScroll?: (event: Event & { currentTarget: EventTarget & HTMLElement }) => void }>, NoExports, ''>;
export const Resizable = ResizableComponent as unknown as Component<WithChildren<ResizableProps>, NoExports, 'sizes'>;
export const ResizablePanel = ResizablePanelComponent as unknown as Component<WithChildren<ResizablePanelProps>, NoExports, ''>;
export const ResizableHandle = ResizableHandleComponent as unknown as Component<OnBox<ResizableHandleProps>, NoExports, ''>;
export const Toolbar = ToolbarComponent as unknown as Component<WithChildren<ToolbarProps>, NoExports, ''>;
export const ToolbarButton = ToolbarButtonComponent as unknown as Component<OnButton<ToolbarButtonProps & { onPress?: () => void }>, NoExports, ''>;
export const ToolbarLink = ToolbarLinkComponent as unknown as Component<OnLink<Pick<ToolbarButtonProps, 'variant' | 'size'>>, NoExports, ''>;
export const ToolbarInput = ToolbarInputComponent as unknown as Component<{ label: string; class?: string } & Omit<HTMLInputAttributes, 'class'>, NoExports, ''>;
export const ToolbarGroup = ToolbarGroupComponent as unknown as Component<WithChildren<ToolbarGroupProps>, NoExports, ''>;
export const ToolbarSeparator = ToolbarSeparatorComponent as unknown as Component<OnBox<object>, NoExports, ''>;
export const Menubar = MenubarComponent as unknown as Component<MenubarProps & Pick<MenuSnippets, 'item'> & NativeDiv<MenubarProps>, NoExports, ''>;
export const NavigationMenu = NavigationMenuComponent as unknown as Component<OnBox<NavigationMenuProps<IconSource>> & { /** What the panel of an item with `panel` shows. */ panel?: Snippet<[item: NavigationMenuItem]> }, NoExports, ''>;
export const NavigationMenuLink = NavigationMenuLinkComponent as unknown as Component<OnLink<LinkProps>, NoExports, ''>;
export const Command = CommandComponent as unknown as Component<CommandProps & CommandSnippets & NativeDiv<CommandProps>, NoExports, 'query' | 'pages'>;
export const CommandDialog = CommandDialogComponent as unknown as Component<CommandDialogProps & CommandSnippets & { trigger?: TriggerSnippet } & NativeDiv<CommandDialogProps>, NoExports, 'open' | 'query' | 'pages'>;
export const Sidebar = SidebarComponent as unknown as Component<SidebarProps<IconSource> & SidebarSnippets & NativeDiv<SidebarProps>, NoExports, 'open' | 'expanded' | 'width'>;
export const SidebarTrigger = SidebarTriggerComponent as unknown as Component<OnButton<Omit<ButtonProps, 'type'> & { side?: 'start' | 'end'; label?: string; onPress?: () => void }>, NoExports, ''>;
