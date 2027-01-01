# @flowact/ui-svelte API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { checkSchema, connectControl, createVirtualController, fileDetail, formValues, maskText, ownsKey, type AccordionItemProps, type AccordionProps, type AlertDialogMessages, type AlertDialogProps, type AttachmentMessages, type AttachmentProps, type AttachmentSize, type AttachmentState, type Attrs, type AvatarGroupMessages, type AvatarGroupProps, type AvatarItem, type AvatarMessages, type AvatarProps, type AvatarSize, type AvatarStatus, type BubbleVariant, type ButtonProps, type ButtonSize, type ButtonVariant, type CalendarProps, type CarouselMessages, type CarouselProps, type CheckboxGroupMessages, type CheckboxGroupProps, type CheckboxProps, type Checked, type ChoiceItem, type ChoiceSize, type ChoiceVariant, type ClipboardOptions, type CloseMessages, type CodeBlockMessages, type CodeBlockProps, type CodeLines, type CodeToken, type CollapsibleProps, type ColorMode, type ColorModeMessages, type ColorModeSwitchProps, type ColorPickerFormat, type ColorPickerMessages, type ColorPickerProps, type ColorSwatch, type Columns as ColumnCount, type ComboboxManyProps, type ComboboxMessages, type ComboboxOneProps, type ComboboxProps, type CommandDialogProps, type CommandEntry, type CommandGroup, type CommandItem, type CommandMessages, type CommandProps, type CommandSeparator, type ConnectedControl, type ContentsItem, type CopyButtonMessages, type CopyButtonProps, type CopyState, type DateMessages, type DateOptions, type DatePickerOptions, type DatePickerProps, type DateRange, type DateTimeMessages, type DateTimePickerProps, type DialogProps, type Dir, type DirectionProps, type DrawerMessages, type DrawerProps, type DrawerSnapPoint, type ElementSize, type FieldMessage, type FieldMessages, type FieldProps, type FieldSetProps, type FieldSize, type FileRejectionReason, type FileStatus, type FileUploadMessages, type FileUploadProps, type FloatingPanelMessages, type FloatingPanelProps, type FloatingPlace, type FocusTarget, type FormActions, type FormErrors, type FormHandle, type FormLink, type FormOptions, type FormProps, type FormRow, type FormRows, type FormStatus, type FormSubmit, type FormValues, type Gap, type HeadingLevel, type HoverCardProps, type IconButtonProps, type ImageProps, type IndicatorProps, type InputClearMessages, type InputClearProps, type InputGroupProps, type InputProps, type Item as SelectItem, type ItemGroup, type ItemSeparator, type ListEntry, type ListStatus, type MaskedInputProps, type MentionMessages, type MentionProps, type MenuActionEntry, type MenuCheckboxEntry, type MenuEntry, type MenuGroupEntry, type MenuItemContent, type MenuProps, type MenuRadioEntry, type MenuRadioOption, type MenuSeparatorEntry, type MenuSubmenuEntry, type MenubarMenu, type MenubarProps, type MessageScrollerMessages, type MessageScrollerProps, type MonthMessages, type MonthPickerProps, type NativeSelectProps, type NavigationMenuMessages, type NavigationMenuProps, type NumberInputMessages, type NumberInputProps, type OpenActions, type OpenChangeDetails, type OpenChangeReason, type OtpInputProps, type OutsideControl, type OverlayAlign, type OverlayAnchor, type OverlaySide, type OverlaySize, type PaginationMessages, type PaginationProps, type PanelSize, type PasswordInputMessages, type PasswordInputProps, type PickerPreset, type PopoverProps, type ProgressCircleProps, type ProgressProps, type PromptFileChange, type PromptInputMessages, type PromptInputProps, type PromptMessage, type Question, type QuestionAnswer, type QuestionChoice, type QuestionText, type QuestionnaireAnswers, type QuestionnaireMessages, type QuestionnaireProps, type RadioGroupProps, type RatingMessages, type RatingProps, type RejectedFile, type ResizableHandleProps, type ResizablePanelProps, type ResizableProps, type Responsive, type ScrollAlign, type ScrollAreaProps, type SearchInputProps, type SearchMessages, type SelectManyProps, type SelectMessages, type SelectOneProps, type SelectProps, type SelectSize, type SheetProps, type SheetSide, type Side, type SidebarAction, type SidebarMessages, type SidebarProps, type SidebarSeparator, type SidebarState, type SkipLinkMessages, type SkipLinkProps, type SliderMark, type SliderMessages, type SliderProps, type SliderValue, type SortableItem, type SortableListMessages, type SortableListProps, type SplitButtonMessages, type SplitButtonProps, type StandardIssue, type StandardResult, type StandardSchema, type StepperMessages, type StepperProps, type SwitchIcons, type SwitchProps, type TabNavProps, type TableOfContentsProps, type TabsProps, type TagMessages, type TagProps, type TagsInputMessages, type TagsInputProps, type TextareaProps, type TileItem, type TileLayoutMessages, type TileLayoutProps, type TilePlace, type TileSpot, type TimeMessages, type TimePickerProps, type ToastAction, type ToastApi, type ToastMessage, type ToastMessages, type ToastOptions, type ToastPosition, type ToastTone, type ToasterProps, type ToggleGroupProps, type ToggleProps, type ToggleSize, type ToggleVariant, type Tone, type ToolbarButtonProps, type ToolbarGroupProps, type ToolbarProps, type TooltipProps, type TourMessages, type TourProps, type TourStep, type TraceMessages, type TraceState, type TraceStepProps, type TreeSelectMessages, type TreeSelectProps, type TreeViewMessages, type TreeViewProps, type VirtualController, type VirtualScrollerProps, unmaskText } from '@flowact/ui';

export declare const Accordion: Component<WithChildren<AccordionProps>, NoExports, "value">;

export declare const AccordionItem: Component<WithChildren<AccordionItemProps>, NoExports, "">;

export declare const Alert: import("./part.ts").PartOf<{
    tone?: Exclude<import("@flowact/ui").Tone, "primary">;
    live?: "polite" | "assertive";
}>;

export declare const AlertActions: import("./part.ts").PartOf<object>;

export declare const AlertDescription: import("./part.ts").PartOf<object>;

export declare const AlertDialog: Component<AlertDialogProps & {
    trigger?: TriggerSnippet;
    children?: Snippet;
    media?: Snippet;
} & NativeOverlay, NoExports, "open">;

export declare const AlertTitle: import("./part.ts").PartOf<object>;

export declare const AspectRatio: import("./part.ts").PartOf<{
    ratio?: "1/1" | "4/3" | "3/4" | "16/9" | "21/9";
}>;

export declare const Attachment: Component<WithChildren<AttachmentProps & {
    onOpen?: () => void;
    onRemove?: () => void;
}>, NoExports, "">;

export declare const AttachmentGroup: import("./part.ts").PartOf<{
    wrap?: boolean;
    label?: string;
}>;

export declare const Avatar: Component<WithChildren<AvatarProps>, NoExports, "">;

export declare const AvatarGroup: Component<OnBox<AvatarGroupProps>, NoExports, "">;

export declare const Badge: import("./part.ts").PartOf<{
    tone?: import("@flowact/ui").Tone;
    variant?: "solid" | "soft" | "outline";
    size?: "sm" | "md";
}>;

export declare const Banner: import("./part.ts").PartOf<{
    tone?: import("@flowact/ui").Tone;
    sticky?: boolean;
    live?: "polite" | "assertive";
}>;

export declare const BannerActions: import("./part.ts").PartOf<object>;

export declare const Breadcrumb: import("./part.ts").PartOf<{
    label?: string;
}>;

export declare const BreadcrumbItem: import("./part.ts").PartOf<object>;

export declare const BreadcrumbList: import("./part.ts").PartOf<object>;

export declare const Bubble: import("./part.ts").PartOf<{
    variant?: import("@flowact/ui").BubbleVariant;
    side?: import("@flowact/ui").Side;
}>;

export declare const BubbleGroup: import("./part.ts").PartOf<object>;

export declare const BubbleReactions: import("./part.ts").PartOf<{
    side?: "top" | "bottom";
    align?: import("@flowact/ui").Side;
    label?: string;
}>;

export declare const Button: Component<ButtonProps & NativeButton, NoExports, "">;

export declare const ButtonGroup: import("./part.ts").PartOf<{
    orientation?: "horizontal" | "vertical";
}>;

export declare const ButtonGroupText: import("./part.ts").PartOf<object>;

export declare const ButtonLink: import("./part.ts").PartOf<{
    variant?: import("@flowact/ui").ButtonVariant;
    size?: import("@flowact/ui").ButtonSize;
    tone?: "danger";
}>;

export declare const Calendar: OneOf<"range", Exclude<CalendarProps, {
    range: true;
}> & NativeBox<CalendarProps>, Extract<CalendarProps, {
    range: true;
}> & NativeBox<CalendarProps>, "value">;

export declare const Card: import("./part.ts").PartOf<{
    size?: "sm" | "md";
}>;

export declare const CardAction: import("./part.ts").PartOf<object>;

export declare const CardContent: import("./part.ts").PartOf<object>;

export declare const CardDescription: import("./part.ts").PartOf<object>;

export declare const CardFooter: import("./part.ts").PartOf<object>;

export declare const CardHeader: import("./part.ts").PartOf<object>;

export declare const CardLink: import("./part.ts").PartOf<object>;

export declare const CardMedia: import("./part.ts").PartOf<object>;

export declare const CardTitle: import("./part.ts").PartOf<object>;

export declare const Carousel: {
    new <T>(options: ComponentConstructorOptions<CarouselOf<T>>): SvelteComponent<CarouselOf<T>>;
    <T>(internals: unknown, props: CarouselOf<T>): NoExports;
    z_$$bindings?: "page";
};

export declare const Checkbox: Component<OnButton<CheckboxProps>, NoExports, "checked">;

export declare const CheckboxGroup: Component<OnBox<CheckboxGroupProps>, NoExports, "value">;

export declare const Code: import("./part.ts").PartOf<object>;

export declare const CodeBlock: Component<OnBox<CodeBlockProps & {
    actions?: Snippet;
}>, NoExports, "">;

export declare const Collapsible: Component<WithChildren<CollapsibleProps>, NoExports, "open">;

export declare const ColorModeSwitch: Component<OnBox<ColorModeSwitchProps>, NoExports, "value">;

export declare const ColorPicker: Component<OnBox<ColorPickerProps & Changing<string | null>>, NoExports, "value">;

export declare const Column: import("./part.ts").PartOf<{
    span?: import("@flowact/ui").Responsive<import("@flowact/ui").Columns>;
}>;

export declare const Columns: import("./part.ts").PartOf<{
    columns?: import("@flowact/ui").Responsive<import("@flowact/ui").Columns>;
    gap?: import("@flowact/ui").Responsive<import("@flowact/ui").Gap>;
}>;

export declare const Combobox: OneOf<"multiple", ComboboxOneProps & ComboboxNative, ComboboxManyProps & ComboboxNative, "value" | "open" | "query">;

export declare const Command: Component<CommandProps & CommandSnippets & NativeDiv<CommandProps>, NoExports, "query" | "pages">;

export declare const CommandDialog: Component<CommandDialogProps & CommandSnippets & {
    trigger?: TriggerSnippet;
} & NativeDiv<CommandDialogProps>, NoExports, "open" | "query" | "pages">;

export declare const Container: import("./part.ts").PartOf<{
    size?: "sm" | "md" | "lg" | "full";
}>;

export declare const ContextMenu: Component<Omit<MenuProps, "side" | "align" | "sideOffset"> & MenuSnippets & NativeOverlay, NoExports, "open">;

export declare const CopyButton: Component<Omit<OnButton<CopyButtonProps & {
    onCopy?: (done: boolean) => void;
}>, "children">, NoExports, "">;

export declare const DataList: import("./part.ts").PartOf<{
    orientation?: "horizontal" | "vertical";
    size?: "sm" | "md" | "lg";
    divided?: boolean;
}>;

export declare const DataListItem: import("./part.ts").PartOf<object>;

export declare const DataListLabel: import("./part.ts").PartOf<object>;

export declare const DataListValue: import("./part.ts").PartOf<object>;

export declare const DatePicker: OneOf<"range", Exclude<DatePickerProps, {
    range: true;
}> & NativeBox<DatePickerProps>, Extract<DatePickerProps, {
    range: true;
}> & NativeBox<DatePickerProps>, "value">;

export declare const DateTimePicker: Component<DateTimePickerProps & NativeBox<DateTimePickerProps>, NoExports, "value">;

export declare const Dialog: Component<DialogProps & WindowSnippets & NativeOverlay, NoExports, "open">;

export declare const Direction: Component<DirectionProps & NativeBox<DirectionProps> & {
    children: Snippet;
}, NoExports, "">;

export declare const Drawer: Component<DrawerProps & WindowSnippets & NativeOverlay, NoExports, "open" | "snapPoint">;

export declare const DropdownMenu: Component<MenuProps & MenuSnippets & Omit<NativeOverlay, "onselect">, NoExports, "open">;

export declare const Empty: import("./part.ts").PartOf<object>;

export declare const EmptyActions: import("./part.ts").PartOf<object>;

export declare const EmptyDescription: import("./part.ts").PartOf<object>;

export declare const EmptyIcon: import("./part.ts").PartOf<object>;

export declare const EmptyTitle: import("./part.ts").PartOf<object>;

export declare const EventTimeline: import("./part.ts").PartOf<{
    orientation?: "horizontal" | "vertical";
    align?: "start" | "end" | "alternate";
}>;

export declare const EventTimelineAside: import("./part.ts").PartOf<object>;

export declare const EventTimelineContent: import("./part.ts").PartOf<object>;

export declare const EventTimelineDescription: import("./part.ts").PartOf<object>;

export declare const EventTimelineItem: import("./part.ts").PartOf<{
    tone?: import("@flowact/ui").Tone;
}>;

export declare const EventTimelineMarker: import("./part.ts").PartOf<object>;

export declare const EventTimelineTime: import("./part.ts").PartOf<object>;

export declare const EventTimelineTitle: import("./part.ts").PartOf<object>;

export declare const Field: Component<Omit<FieldProps, "label" | "description"> & {
    label?: string | Snippet;
    description?: string | Snippet;
    children: Snippet;
} & Rest<HTMLAttributes<HTMLDivElement>, FieldProps>, NoExports, "">;

export declare const FieldGroup: import("./part.ts").PartOf<object>;

export declare const FieldSet: Component<FieldSetProps & {
    children: Snippet;
} & Rest<HTMLFieldsetAttributes, FieldSetProps>, NoExports, "">;

export declare const FileUpload: Component<OnBox<FileUploadProps & {
    onChange?: (value: File[]) => void;
    onReject?: (rejected: readonly RejectedFile[]) => void;
}>, NoExports, "value">;

export declare const FloatingPanel: Component<FloatingPanelProps & WindowSnippets & NativeOverlay, NoExports, "open">;

export declare const Form: {
    new <Output = FormValues>(options: ComponentConstructorOptions<FormOf<Output>>): SvelteComponent<FormOf<Output>>;
    <Output = FormValues>(internals: unknown, props: FormOf<Output>): NoExports;
};

export declare const Heading: import("./part.ts").PartOf<{
    size?: 1 | 2 | 3 | 4;
}>;

export declare const HoverCard: Component<HoverCardProps & {
    trigger: TriggerSnippet;
    children?: Snippet;
} & NativeOverlay, NoExports, "open">;

export declare const Icon: import("./part.ts").PartOf<{
    size?: "sm" | "md" | "lg" | "xl";
    label?: string;
    flip?: boolean;
}>;

export declare const IconButton: Component<IconButtonProps & NativeButton, NoExports, "">;

export type IconSource = string | Component;

export declare const Image: Component<ImageProps & Omit<HTMLImgAttributes, keyof ImageProps | "class" | "placeholder"> & Data & {
    class?: string;
    placeholder?: Snippet;
    fallback?: Snippet;
}, NoExports, "">;

export declare const Indicator: Component<WithChildren<IndicatorProps>, NoExports, "">;

export declare const Input: Component<InputProps & Changes & Rest<HTMLInputAttributes, InputProps>, NoExports, "value">;

export declare const InputClear: Component<InputClearProps & Rest<HTMLButtonAttributes, InputClearProps>, NoExports, "">;

export declare const InputGroup: Component<InputGroupProps & {
    children: Snippet;
} & Rest<HTMLAttributes<HTMLDivElement>, InputGroupProps>, NoExports, "">;

export declare const InputGroupAddon: import("./part.ts").PartOf<{
    block?: boolean;
    variant?: "plain" | "solid";
}>;

export declare const Item: import("./part.ts").PartOf<{
    variant?: "plain" | "outline" | "muted";
    size?: "xs" | "sm" | "md";
}>;

export declare const ItemActions: import("./part.ts").PartOf<object>;

export declare const ItemContent: import("./part.ts").PartOf<object>;

export declare const ItemDescription: import("./part.ts").PartOf<object>;

export declare const ItemFooter: import("./part.ts").PartOf<object>;

export declare const ItemHeader: import("./part.ts").PartOf<object>;

export declare const ItemLink: import("./part.ts").PartOf<object>;

export declare const ItemList: import("./part.ts").PartOf<{
    divided?: boolean;
}>;

export declare const ItemMedia: import("./part.ts").PartOf<{
    variant?: "plain" | "icon" | "image";
}>;

export declare const ItemTitle: import("./part.ts").PartOf<object>;

export declare const Kbd: import("./part.ts").PartOf<object>;

export declare const KbdGroup: import("./part.ts").PartOf<object>;

export declare const Label: Component<{
    required?: boolean;
    children: Snippet;
} & Omit<HTMLLabelAttributes, "children">, NoExports, "">;

export declare const Link: import("./part.ts").PartOf<{
    underline?: "always" | "hover" | "none";
}>;

export declare const Marker: import("./part.ts").PartOf<{
    variant?: "plain" | "border";
    tone?: "primary" | "danger";
    live?: "polite" | "assertive";
}>;

export declare const MaskedInput: Component<MaskedInputProps & Changes & Rest<HTMLInputAttributes, MaskedInputProps>, NoExports, "value">;

export declare const Mention: Component<MentionProps & MentionEvents & Changes & Rest<HTMLTextareaAttributes, MentionProps>, NoExports, "value">;

export declare const Menubar: Component<MenubarProps & Pick<MenuSnippets, "item"> & NativeDiv<MenubarProps>, NoExports, "">;

export declare const Message: import("./part.ts").PartOf<{
    side?: import("@flowact/ui").Side;
    turn?: boolean;
    busy?: boolean;
}>;

export declare const MessageActions: import("./part.ts").PartOf<{
    reveal?: "hover" | "always";
}>;

export declare const MessageAvatar: import("./part.ts").PartOf<{
    align?: import("@flowact/ui").Side;
}>;

export declare const MessageContent: import("./part.ts").PartOf<object>;

export declare const MessageFooter: import("./part.ts").PartOf<object>;

export declare const MessageGroup: import("./part.ts").PartOf<{
    turn?: boolean;
}>;

export declare const MessageHeader: import("./part.ts").PartOf<object>;

export declare const MessageName: import("./part.ts").PartOf<object>;

export declare const MessageScroller: Component<WithChildren<MessageScrollerProps>, NoExports, "">;

export declare const MessageStatus: import("./part.ts").PartOf<{
    tone?: "danger";
    live?: "polite" | "assertive";
}>;

export declare const MessageTime: import("./part.ts").PartOf<object>;

export declare const MonthPicker: Component<MonthPickerProps & NativeBox<MonthPickerProps>, NoExports, "value">;

export declare const NativeSelect: Component<NativeSelectProps & Changes & Omit<Rest<HTMLSelectAttributes, NativeSelectProps>, "multiple">, NoExports, "value">;

export type NavigationLink = NavigationLinkOf<IconSource>;

export declare const NavigationMenu: Component<OnBox<NavigationMenuProps<IconSource>> & {
    panel?: Snippet<[
        item: NavigationMenuItem
    ]>;
}, NoExports, "">;

export type NavigationMenuItem = NavigationMenuItemOf<IconSource>;

export declare const NavigationMenuLink: Component<OnLink<LinkProps>, NoExports, "">;

export declare const NumberInput: Component<OnText<NumberInputProps & Changing<number | null>>, NoExports, "value">;

export declare const OtpInput: Component<OnBox<OtpInputProps & {
    onChange?: (value: string) => void;
    onComplete?: (value: string) => void;
}>, NoExports, "value">;

export type OverlaySnippet = Snippet<[
    close: () => void
]>;

export declare const Pagination: Component<PaginationProps & {
    onPageChange?: (page: number) => void;
} & NativeBox<PaginationProps>, NoExports, "page">;

export declare const PasswordInput: Component<PasswordInputProps & Changes & {
    onVisibleChange?: (visible: boolean) => void;
} & Rest<HTMLInputAttributes, PasswordInputProps>, NoExports, "value" | "visible">;

export declare const Popover: Component<PopoverProps & Named & Pick<WindowSnippets, "trigger" | "children"> & NativeOverlay, NoExports, "open">;

export declare const Progress: Component<ProgressProps & NativeBox<ProgressProps>, NoExports, "">;

export declare const ProgressCircle: Component<WithChildren<ProgressCircleProps>, NoExports, "">;

export declare const PromptInput: Component<PromptInputProps & {
    children?: Snippet;
    class?: string;
} & Omit<HTMLTextareaAttributes, keyof PromptInputProps | "children" | "class" | "rows">, NoExports, "value" | "files">;

export declare const Prose: import("./part.ts").PartOf<object>;

export declare const Questionnaire: Component<OnBox<QuestionnaireProps>, NoExports, "value" | "step">;

export declare const RadioGroup: Component<OnBox<RadioGroupProps>, NoExports, "value">;

export declare const Rating: Component<OnBox<RatingProps & {
    onChange?: (value: number | null) => void;
    icon?: IconSource;
}>, NoExports, "value">;

export declare const Resizable: Component<WithChildren<ResizableProps>, NoExports, "sizes">;

export declare const ResizableHandle: Component<OnBox<ResizableHandleProps>, NoExports, "">;

export declare const ResizablePanel: Component<WithChildren<ResizablePanelProps>, NoExports, "">;

export declare const ScrollArea: Component<WithChildren<ScrollAreaProps & {
    onScroll?: (event: Event & {
        currentTarget: EventTarget & HTMLElement;
    }) => void;
}>, NoExports, "">;

export declare const SearchInput: Component<SearchInputProps & Changes & Rest<HTMLInputAttributes, SearchInputProps>, NoExports, "value">;

export declare const Select: OneOf<"multiple", SelectOneProps & SelectNative, SelectManyProps & SelectNative, "value" | "open">;

export declare const Separator: import("./part.ts").PartOf<{
    orientation?: "horizontal" | "vertical";
    decorative?: boolean;
    dashed?: boolean;
}>;

export declare const Sheet: Component<SheetProps & WindowSnippets & NativeOverlay, NoExports, "open">;

export declare const Shimmer: import("./part.ts").PartOf<object>;

export declare const Sidebar: Component<SidebarProps<IconSource> & SidebarSnippets & NativeDiv<SidebarProps>, NoExports, "open" | "expanded" | "width">;

export type SidebarEntry = SidebarEntryOf<IconSource>;

export type SidebarGroup = SidebarGroupOf<IconSource>;

export type SidebarItem = SidebarItemOf<IconSource>;

export declare const SidebarTrigger: Component<OnButton<Omit<ButtonProps, "type"> & {
    side?: "start" | "end";
    label?: string;
    onPress?: () => void;
}>, NoExports, "">;

export declare const Skeleton: import("./part.ts").PartOf<{
    shape?: "text" | "circle";
    still?: boolean;
}>;

export declare const SkipLink: Component<SkipLinkProps & {
    children?: Snippet;
} & Omit<HTMLAnchorAttributes, "target" | "href" | "children">, NoExports, "">;

export declare const Slider: GenericSlider;

export declare const SortableList: {
    new <T extends SortableItem>(options: ComponentConstructorOptions<SortableOf<T>>): SvelteComponent<SortableOf<T>> & {
        $$bindings?: "items";
    };
    <T extends SortableItem>(internals: unknown, props: SortableOf<T>): NoExports;
    z_$$bindings?: "items";
};

export declare const Spinner: import("./part.ts").PartOf<{
    size?: "sm" | "md" | "lg";
    label?: string;
}>;

export declare const SplitButton: Component<SplitButtonProps & {
    onPress?: () => void;
    children: Snippet;
    item?: Snippet<[
        item: MenuItemContent
    ]>;
} & Omit<OnButton<SplitButtonProps>, "children">, NoExports, "open">;

export declare const Stack: import("./part.ts").PartOf<{
    direction?: import("@flowact/ui").Responsive<"row" | "column">;
    gap?: import("@flowact/ui").Responsive<import("@flowact/ui").Gap>;
    align?: "start" | "center" | "end" | "baseline";
    justify?: "center" | "end" | "between";
    wrap?: boolean;
}>;

export declare const Stat: import("./part.ts").PartOf<{
    size?: "sm" | "md" | "lg";
}>;

export declare const StatChange: import("./part.ts").PartOf<{
    direction?: "up" | "down";
    tone?: "success" | "danger";
}>;

export declare const StatDescription: import("./part.ts").PartOf<object>;

export declare const StatLabel: import("./part.ts").PartOf<object>;

export declare const StatUnit: import("./part.ts").PartOf<object>;

export declare const StatValue: import("./part.ts").PartOf<object>;

export type StepItem = StepItemOf<IconSource>;

export declare const StepPanel: Component<WithChildren<{
    value: string;
}>, NoExports, "">;

export declare const Stepper: Component<WithChildren<StepperProps<IconSource>>, NoExports, "value">;

export declare const Switch: Component<OnButton<SwitchProps>, NoExports, "checked">;

export type TabItem = TabItemOf<IconSource>;

export declare const TabNav: Component<OnBox<TabNavProps<IconSource>>, NoExports, "">;

export type TabNavItem = TabNavItemOf<IconSource>;

export declare const TabPanel: Component<WithChildren<{
    value: string;
}>, NoExports, "">;

export declare const Table: import("./part.ts").PartOf<{
    size?: "sm" | "md";
    sticky?: boolean;
}>;

export declare const TableBody: import("./part.ts").PartOf<object>;

export declare const TableCaption: import("./part.ts").PartOf<object>;

export declare const TableCell: import("./part.ts").PartOf<{
    align?: "start" | "center" | "end";
}>;

export declare const TableFooter: import("./part.ts").PartOf<object>;

export declare const TableHead: import("./part.ts").PartOf<{
    align?: "start" | "center" | "end";
} & {
    sort?: "ascending" | "descending" | "none";
}>;

export declare const TableHeader: import("./part.ts").PartOf<object>;

export declare const TableOfContents: Component<TableOfContentsProps & Omit<HTMLAttributes<HTMLElement>, "class" | "children"> & {
    class?: string;
    [data: `data-${string}`]: unknown;
}>;

export declare const TableRow: import("./part.ts").PartOf<{
    selected?: boolean;
}>;

export declare const TableScroll: import("./part.ts").PartOf<{
    label?: string;
}>;

export declare const Tabs: Component<WithChildren<TabsProps<IconSource>>, NoExports, "value">;

export declare const Tag: Component<OnBox<TagProps<IconSource>>, NoExports, "selected">;

export declare const TagsInput: Component<OnText<TagsInputProps & {
    onChange?: (value: string[]) => void;
}>, NoExports, "value">;

export declare const Text: import("./part.ts").PartOf<{
    size?: "xs" | "sm" | "md" | "lg";
    tone?: "muted" | "danger";
    weight?: "medium" | "bold";
    clamp?: 1 | 2 | 3 | 4 | 5 | 6;
}>;

export declare const Textarea: Component<TextareaProps & Changes & Rest<HTMLTextareaAttributes, TextareaProps>, NoExports, "value">;

export declare const TileLayout: {
    new <T extends TileItem>(options: ComponentConstructorOptions<TilesOf<T>>): SvelteComponent<TilesOf<T>> & {
        $$bindings?: "layout";
    };
    <T extends TileItem>(internals: unknown, props: TilesOf<T>): NoExports;
    z_$$bindings?: "layout";
};

export declare const TimePicker: Component<TimePickerProps & NativeBox<TimePickerProps>, NoExports, "value">;

export type ToastContent = string | Snippet;

export declare const Toaster: Component<ToasterProps & {
    toaster?: ToastApi<ToastContent>;
} & NativeBox<ToasterProps>, NoExports, "">;

export declare const Toggle: Component<OnButton<ToggleProps>, NoExports, "pressed">;

export declare const ToggleGroup: Component<OnBox<ToggleGroupProps<IconSource>>, NoExports, "value">;

export type ToggleItem = ToggleItemOf<IconSource>;

export declare const Toolbar: Component<WithChildren<ToolbarProps>, NoExports, "">;

export declare const ToolbarButton: Component<OnButton<ToolbarButtonProps & {
    onPress?: () => void;
}>, NoExports, "">;

export declare const ToolbarGroup: Component<WithChildren<ToolbarGroupProps>, NoExports, "">;

export declare const ToolbarInput: Component<{
    label: string;
    class?: string;
} & Omit<HTMLInputAttributes, "class">, NoExports, "">;

export declare const ToolbarLink: Component<OnLink<Pick<ToolbarButtonProps, "variant" | "size">>, NoExports, "">;

export declare const ToolbarSeparator: Component<OnBox<object>, NoExports, "">;

export declare const Tooltip: Component<TooltipProps & {
    trigger: TriggerSnippet;
} & NativeTrigger, NoExports, "open">;

export declare const Tour: Component<TourProps & NativeOverlay, NoExports, "open" | "step">;

export declare const Trace: import("./part.ts").PartOf<object>;

export declare const TraceStep: Component<WithChildren<TraceStepProps>, NoExports, "open">;

export declare const TreeSelect: Component<OnText<TreeSelectProps<IconSource> & {
    onChange?: (value: string[]) => void;
}>, NoExports, "value">;

export declare const TreeView: Component<OnBox<TreeViewProps<IconSource>>, NoExports, "value" | "checked" | "expanded">;

export type TreeViewItem = TreeViewItemOf<IconSource>;

export type TriggerSnippet = Snippet<[
    props: Record<string, unknown>
]>;

export declare const TypingIndicator: import("./part.ts").PartOf<{
    label?: string;
}>;

export declare const VirtualScroller: {
    new <T>(options: ComponentConstructorOptions<ScrollerOf<T>>): SvelteComponent<ScrollerOf<T>>;
    <T>(internals: unknown, props: ScrollerOf<T>): NoExports;
};

export declare const VisuallyHidden: import("./part.ts").PartOf<object>;

export declare const createToaster: (options?: {
    duration?: number;
}) => ToastApi<ToastContent>;

export declare const toast: ToastApi<ToastContent>;

export declare function useClipboard(options?: ClipboardOptions): {
    readonly state: CopyState;
    copy(text: string): Promise<boolean>;
};

export declare function useDirection(): {
    readonly current: Dir;
};

export declare function useElementSize(): {
    readonly size: ElementSize | undefined;
    ref(el: Element): () => void;
};

export declare function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormHandle<Rows>;

export declare function useOpen(initial?: boolean): {
    open: boolean;
} & OpenActions;

export declare function useShortcut(keys: string | false | undefined | (() => string | false | undefined), run: () => void): void;

export declare function useSidebar(): {
    readonly state: SidebarState;
    toggle: () => void;
};
```
