# @flowact/ui-react API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { checkSchema, connectControl, createVirtualController, fileDetail, formValues, maskText, ownsKey, type AccordionItemProps, type AccordionProps, type AlertDialogMessages, type AlertDialogProps, type AttachmentMessages, type AttachmentProps, type AttachmentSize, type AttachmentState, type Attrs, type AvatarGroupMessages, type AvatarGroupProps, type AvatarItem, type AvatarMessages, type AvatarProps, type AvatarSize, type AvatarStatus, type BubbleVariant, type ButtonProps, type ButtonSize, type ButtonVariant, type CalendarProps, type CarouselMessages, type CarouselProps, type CheckboxGroupMessages, type CheckboxGroupProps, type CheckboxProps, type Checked, type ChoiceItem, type ChoiceSize, type ChoiceVariant, type ClipboardOptions, type CloseMessages, type CodeBlockMessages, type CodeBlockProps, type CodeLines, type CodeToken, type CollapsibleProps, type ColorMode, type ColorModeMessages, type ColorModeSwitchProps, type ColorPickerFormat, type ColorPickerMessages, type ColorPickerProps, type ColorSwatch, type Columns as ColumnCount, type ComboboxManyProps, type ComboboxMessages, type ComboboxOneProps, type ComboboxProps, type CommandDialogProps, type CommandEntry, type CommandGroup, type CommandItem, type CommandMessages, type CommandProps, type CommandSeparator, type ConnectedControl, type ContentsItem, type CopyButtonMessages, type CopyButtonProps, type CopyState, type DateMessages, type DateOptions, type DatePickerOptions, type DatePickerProps, type DateRange, type DateTimeMessages, type DateTimePickerProps, type DialogProps, type Dir, type DirectionProps, type DrawerMessages, type DrawerProps, type DrawerSnapPoint, type ElementSize, type FieldMessage, type FieldMessages, type FieldProps, type FieldSetProps, type FieldSize, type FileRejectionReason, type FileStatus, type FileUploadMessages, type FileUploadProps, type FloatingPanelMessages, type FloatingPanelProps, type FloatingPlace, type FocusTarget, type FormActions, type FormErrors, type FormHandle, type FormLink, type FormOptions, type FormProps, type FormRow, type FormRows, type FormStatus, type FormSubmit, type FormValues, type Gap, type HeadingLevel, type HoverCardProps, type IconButtonProps, type ImageProps, type IndicatorProps, type InputClearMessages, type InputClearProps, type InputGroupProps, type InputProps, type Item as SelectItem, type ItemGroup, type ItemSeparator, type ListEntry, type ListStatus, type MaskedInputProps, type MentionMessages, type MentionProps, type MenuActionEntry, type MenuCheckboxEntry, type MenuEntry, type MenuGroupEntry, type MenuItemContent, type MenuProps, type MenuRadioEntry, type MenuRadioOption, type MenuSeparatorEntry, type MenuSubmenuEntry, type MenubarMenu, type MenubarProps, type MessageScrollerMessages, type MessageScrollerProps, type MonthMessages, type MonthPickerProps, type NativeSelectProps, type NavigationMenuMessages, type NavigationMenuProps, type NumberInputMessages, type NumberInputProps, type OpenActions, type OpenChangeDetails, type OpenChangeReason, type OtpInputProps, type OutsideControl, type OverlayAlign, type OverlayAnchor, type OverlaySide, type OverlaySize, type PaginationMessages, type PaginationProps, type PanelSize, type PasswordInputMessages, type PasswordInputProps, type PickerPreset, type PopoverProps, type ProgressCircleProps, type ProgressProps, type PromptFileChange, type PromptInputMessages, type PromptInputProps, type PromptMessage, type Question, type QuestionAnswer, type QuestionChoice, type QuestionText, type QuestionnaireAnswers, type QuestionnaireMessages, type QuestionnaireProps, type RadioGroupProps, type RatingMessages, type RatingProps, type RejectedFile, type ResizableHandleProps, type ResizablePanelProps, type ResizableProps, type Responsive, type ScrollAlign, type ScrollAreaProps, type SearchInputProps, type SearchMessages, type SelectManyProps, type SelectMessages, type SelectOneProps, type SelectProps, type SelectSize, type SheetProps, type SheetSide, type Side, type SidebarAction, type SidebarMessages, type SidebarProps, type SidebarSeparator, type SidebarState, type SkipLinkMessages, type SkipLinkProps, type SliderMark, type SliderMessages, type SliderProps, type SliderValue, type SortableItem, type SortableListMessages, type SortableListProps, type SplitButtonMessages, type SplitButtonProps, type StandardIssue, type StandardResult, type StandardSchema, type StepperMessages, type StepperProps, type SwitchIcons, type SwitchProps, type TabNavProps, type TableOfContentsProps, type TabsProps, type TagMessages, type TagProps, type TagsInputMessages, type TagsInputProps, type TextareaProps, type TileItem, type TileLayoutMessages, type TileLayoutProps, type TilePlace, type TileSpot, type TimeMessages, type TimePickerProps, type ToastAction, type ToastApi, type ToastMessage, type ToastMessages, type ToastOptions, type ToastPosition, type ToastTone, type ToasterProps, type ToggleGroupProps, type ToggleProps, type ToggleSize, type ToggleVariant, type Tone, type ToolbarButtonProps, type ToolbarGroupProps, type ToolbarProps, type TooltipProps, type TourMessages, type TourProps, type TourStep, type TraceMessages, type TraceState, type TraceStepProps, type TreeSelectMessages, type TreeSelectProps, type TreeViewMessages, type TreeViewProps, type VirtualController, type VirtualScrollerProps, unmaskText } from '@flowact/ui';

export declare const Accordion: ({ value, defaultValue, onChange, multiple, collapsible, disabled, variant, headingLevel, icon, iconPosition, keepMounted, hiddenUntilFound, className, ref, children, ...rest }: AccordionProps & Native<AccordionProps>) => import("react").JSX.Element;

export declare const AccordionItem: ({ value, label, disabled, className, children, ...rest }: AccordionItemProps & Native<AccordionItemProps>) => import("react").JSX.Element;

export declare const Alert: import("./part.tsx").PartComponent<{
    tone?: Exclude<import("@flowact/ui").Tone, "primary">;
    live?: "polite" | "assertive";
}, "div">;

export declare const AlertActions: import("./part.tsx").PartComponent<object, "div">;

export declare const AlertDescription: import("./part.tsx").PartComponent<object, "div">;

export declare const AlertDialog: ({ trigger, children, media, title, description, size, tone, onConfirm, initialFocus, finalFocus, messages: said, open, defaultOpen, onOpenChange, className, ...rest }: AlertDialogProps & TriggerProps & OverlayAttributes & {
    children?: ReactNode;
    media?: ReactNode;
}) => import("react").JSX.Element;

export declare const AlertTitle: import("./part.tsx").PartComponent<object, "div">;

export declare const AspectRatio: import("./part.tsx").PartComponent<{
    ratio?: "1/1" | "4/3" | "3/4" | "16/9" | "21/9";
}, "div">;

export declare const Attachment: ({ name, detail, src, icon, state, progress, size, orientation, href, messages: said, onOpen, onRemove, className, children, ref, ...rest }: AttachmentProps & {
    onOpen?: () => void;
    onRemove?: () => void;
    children?: ReactNode;
} & Native) => import("react").JSX.Element;

export declare const AttachmentGroup: import("./part.tsx").PartComponent<{
    wrap?: boolean;
    label?: string;
}, "div">;

export declare const Avatar: ({ name, src, initials, size, status, decorative, delay, messages: said, className, ref, children, ...rest }: AvatarProps & Native<"span", AvatarProps>) => import("react").JSX.Element;

export declare const AvatarGroup: ({ items, max, total, size, label, messages: said, className, ref, ...rest }: AvatarGroupProps & Omit<Native<"div", AvatarGroupProps>, "children">) => import("react").JSX.Element;

export declare const Badge: import("./part.tsx").PartComponent<{
    tone?: import("@flowact/ui").Tone;
    variant?: "solid" | "soft" | "outline";
    size?: "sm" | "md";
}, "span">;

export declare const Banner: import("./part.tsx").PartComponent<{
    tone?: import("@flowact/ui").Tone;
    sticky?: boolean;
    live?: "polite" | "assertive";
}, "div">;

export declare const BannerActions: import("./part.tsx").PartComponent<object, "div">;

export declare const Breadcrumb: import("./part.tsx").PartComponent<{
    label?: string;
}, "nav">;

export declare const BreadcrumbItem: import("./part.tsx").PartComponent<object, "li">;

export declare const BreadcrumbList: import("./part.tsx").PartComponent<object, "ol">;

export declare const Bubble: import("./part.tsx").PartComponent<{
    variant?: import("@flowact/ui").BubbleVariant;
    side?: import("@flowact/ui").Side;
}, "div">;

export declare const BubbleGroup: import("./part.tsx").PartComponent<object, "div">;

export declare const BubbleReactions: import("./part.tsx").PartComponent<{
    side?: "top" | "bottom";
    align?: import("@flowact/ui").Side;
    label?: string;
}, "div">;

export declare const Button: ({ children, className, ref, onPress, onClick, variant, size, tone, type, disabled, loading, label, ...rest }: ButtonProps & {
    label?: string;
    onPress?: () => void;
} & Native) => import("react").JSX.Element;

export declare const ButtonGroup: import("./part.tsx").PartComponent<{
    orientation?: "horizontal" | "vertical";
}, "div">;

export declare const ButtonGroupText: import("./part.tsx").PartComponent<object, "span">;

export declare const ButtonLink: import("./part.tsx").PartComponent<{
    variant?: import("@flowact/ui").ButtonVariant;
    size?: import("@flowact/ui").ButtonSize;
    tone?: "danger";
}, "a">;

export declare const Calendar: (props: CalendarProps & DateNative) => React.JSX.Element;

export declare const Card: import("./part.tsx").PartComponent<{
    size?: "sm" | "md";
}, "div">;

export declare const CardAction: import("./part.tsx").PartComponent<object, "div">;

export declare const CardContent: import("./part.tsx").PartComponent<object, "div">;

export declare const CardDescription: import("./part.tsx").PartComponent<object, "p">;

export declare const CardFooter: import("./part.tsx").PartComponent<object, "div">;

export declare const CardHeader: import("./part.tsx").PartComponent<object, "div">;

export declare const CardLink: import("./part.tsx").PartComponent<object, "a">;

export declare const CardMedia: import("./part.tsx").PartComponent<object, "img">;

export declare const CardTitle: import("./part.tsx").PartComponent<object, "h3">;

export declare const Carousel: <T>({ items, label, itemLabel, page, defaultPage, onPageChange, perView, step, align, gap, orientation, loop, autoplay, interval, arrows, dots, drag, messages: said, className, ref, children, ...rest }: CarouselProps<T> & Native & {
    children: (item: T, index: number) => ReactNode;
}) => import("react").JSX.Element;

export declare const Checkbox: (props: CheckboxAll) => React.JSX.Element;

export declare const CheckboxGroup: ({ items, value, defaultValue, onChange, label, description, size, variant, selectAll, messages: said, className, ref, ...rest }: CheckboxGroupProps & Native<"div", CheckboxGroupProps>) => import("react").JSX.Element;

export declare const Code: import("./part.tsx").PartComponent<object, "code">;

export declare const CodeBlock: ({ code, title, language, tokens, html, lineNumbers, startLine, highlight, added, removed, wrap, maxRows, size, tone, copy, messages: said, actions, className, ref, ...rest }: CodeBlockProps & {
    actions?: ReactNode;
} & Native) => import("react").JSX.Element;

export declare const Collapsible: ({ label, open, defaultOpen, onOpenChange, disabled, icon, iconPosition, keepMounted, hiddenUntilFound, className, ref, children, ...rest }: CollapsibleProps & Native<CollapsibleProps>) => import("react").JSX.Element;

export declare const ColorModeSwitch: ({ value, defaultValue, onChange, modes, iconOnly, messages: said, target, size, ...rest }: ColorModeSwitchProps & Omit<ComponentPropsWithRef<"div">, (typeof COLOR_MODE_PROPS)[number] | "children">) => import("react").JSX.Element;

export declare const ColorPicker: ({ value, defaultValue, onChange, onChangeEnd, format, alpha, swatches, inline, clearable, eyeDropper, placeholder, size, name, form, required, disabled, readOnly, invalid, messages: said, className, ref, ...rest }: ColorPickerProps & Changes & Native) => import("react").JSX.Element;

export declare const Column: import("./part.tsx").PartComponent<{
    span?: import("@flowact/ui").Responsive<import("@flowact/ui").Columns>;
}, "div">;

export declare const Columns: import("./part.tsx").PartComponent<{
    columns?: import("@flowact/ui").Responsive<import("@flowact/ui").Columns>;
    gap?: import("@flowact/ui").Responsive<import("@flowact/ui").Gap>;
}, "div">;

export declare const Combobox: (props: ComboboxProps & Native) => import("react").JSX.Element;

export declare const Command: ({ items, emptyItems, label, onSelect, query, defaultQuery, onQueryChange, pages, defaultPages, onPagesChange, filter, status, onLoadMore, loop, messages: said, footer, className, ...rest }: CommandProps & Slots & Native) => import("react").JSX.Element;

export declare const CommandDialog: ({ trigger, shortcut, closeOnSelect, open, defaultOpen, onOpenChange, onSelect, ...rest }: CommandDialogProps & Slots & Native & {
    trigger?: ReactElement;
}) => import("react").JSX.Element;

export declare const Container: import("./part.tsx").PartComponent<{
    size?: "sm" | "md" | "lg" | "full";
}, "div">;

export declare const ContextMenu: (props: Omit<MenuProps, "side" | "align" | "sideOffset"> & Slots) => import("react").JSX.Element;

export declare const CopyButton: ({ value, variant, size, disabled, showLabel, messages: said, onCopy, className, onClick, ref, ...rest }: CopyButtonProps & {
    onCopy?: (done: boolean) => void;
} & Native) => import("react").JSX.Element;

export declare const DataList: import("./part.tsx").PartComponent<{
    orientation?: "horizontal" | "vertical";
    size?: "sm" | "md" | "lg";
    divided?: boolean;
}, "dl">;

export declare const DataListItem: import("./part.tsx").PartComponent<object, "div">;

export declare const DataListLabel: import("./part.tsx").PartComponent<object, "dt">;

export declare const DataListValue: import("./part.tsx").PartComponent<object, "dd">;

export declare const DatePicker: (props: DatePickerProps & DateNative) => React.JSX.Element;

export declare const DateTimePicker: (props: DateTimePickerProps & DateNative) => React.JSX.Element;

export declare const Dialog: (props: DialogProps & Slots) => import("react").JSX.Element;

export declare function Direction({ dir, className, children, ...rest }: DirectionProps & Omit<ComponentPropsWithRef<'div'>, 'dir' | 'ref'>): import("react").JSX.Element;

export declare const Drawer: ({ trigger, children, footer, title, hideTitle, description, side, size, snapPoints, snapPoint, defaultSnapPoint, onSnapPointChange, modalAbove, handle, closeButton, closeOnOutsidePress, dismissible, onDismissAttempt, modal, initialFocus, finalFocus, messages: said, open, defaultOpen, onOpenChange, className, ...rest }: DrawerProps & Slots) => import("react").JSX.Element;

export declare const DropdownMenu: (props: MenuProps & Slots) => import("react").JSX.Element;

export declare const Empty: import("./part.tsx").PartComponent<object, "div">;

export declare const EmptyActions: import("./part.tsx").PartComponent<object, "div">;

export declare const EmptyDescription: import("./part.tsx").PartComponent<object, "div">;

export declare const EmptyIcon: import("./part.tsx").PartComponent<object, "div">;

export declare const EmptyTitle: import("./part.tsx").PartComponent<object, "div">;

export declare const EventTimeline: import("./part.tsx").PartComponent<{
    orientation?: "horizontal" | "vertical";
    align?: "start" | "end" | "alternate";
}, "ol">;

export declare const EventTimelineAside: import("./part.tsx").PartComponent<object, "div">;

export declare const EventTimelineContent: import("./part.tsx").PartComponent<object, "div">;

export declare const EventTimelineDescription: import("./part.tsx").PartComponent<object, "p">;

export declare const EventTimelineItem: import("./part.tsx").PartComponent<{
    tone?: import("@flowact/ui").Tone;
}, "li">;

export declare const EventTimelineMarker: import("./part.tsx").PartComponent<object, "span">;

export declare const EventTimelineTime: import("./part.tsx").PartComponent<object, "time">;

export declare const EventTimelineTitle: import("./part.tsx").PartComponent<object, "div">;

export declare const Field: ({ label, description, error, name, required, disabled, invalid, orientation, count, messages: said, className, children, ref, ...rest }: Omit<FieldProps, "label" | "description"> & Text & Omit<ComponentPropsWithRef<"div">, keyof FieldProps>) => import("react").JSX.Element;

export declare const FieldGroup: import("./part.tsx").PartComponent<object, "div">;

export declare const FieldSet: ({ legend, description, disabled, className, children, ref, ...rest }: Omit<FieldSetProps, "legend" | "description"> & {
    legend: ReactNode;
    description?: ReactNode;
} & Omit<ComponentPropsWithRef<"fieldset">, keyof FieldSetProps>) => import("react").JSX.Element;

export declare const FileUpload: ({ value, defaultValue, onChange, onReject, accept, multiple, maxFiles, maxSize, minSize, validate, directory, capture, variant, list, preview, fileStatus, description, name, form, required, disabled, messages: said, className, id, ref, ...rest }: FileUploadProps & Changes & Native) => import("react").JSX.Element;

export declare const FloatingPanel: ({ children, defaultPlace, onPlaceChangeEnd, resizable, minWidth, minHeight, messages: said, ...rest }: FloatingPanelProps & TriggerProps & OverlayAttributes & {
    children?: OverlayContent;
    footer?: OverlayContent;
}) => import("react").JSX.Element;

export declare const Form: <Output = FormValues>({ schema, errors, validateOn, onSubmit, onBusyChange, form, className, children, ref, ...rest }: FormProps<Output> & Omit<ComponentPropsWithRef<"form">, keyof FormProps>) => import("react").JSX.Element;

export declare const Heading: import("./part.tsx").PartComponent<{
    size?: 1 | 2 | 3 | 4;
}, "h2">;

export declare const HoverCard: ({ trigger, children, side, align, sideOffset, delay, closeDelay, arrow, disabled, open, defaultOpen, onOpenChange, className, ...rest }: HoverCardProps & OverlayAttributes & {
    trigger: ReactElement;
    children?: ReactNode;
}) => import("react").JSX.Element;

export declare const Icon: import("./part.tsx").PartComponent<{
    size?: "sm" | "md" | "lg" | "xl";
    label?: string;
    flip?: boolean;
}, "span">;

export declare const IconButton: (props: IconButtonProps & {
    onPress?: () => void;
} & Native) => React.JSX.Element;

export declare const Image: ({ src, alt, fallbackSrc, ratio, fit, shape, placeholder, fallback, className, ref, ...rest }: ImageProps & Native & {
    placeholder?: ReactNode;
    fallback?: ReactNode;
    ref?: React.Ref<HTMLSpanElement>;
}) => import("react").JSX.Element;

export declare const Indicator: ({ label, count, max, showZero, tone, size, position, shape, visible, className, ref, children, ...rest }: IndicatorProps & Native) => import("react").JSX.Element;

export declare const Input: ({ size, invalid, value, defaultValue, onChange, className, ref, ...rest }: InputProps & Changes & Native<"input", InputProps>) => import("react").JSX.Element;

export declare const InputClear: ({ messages: said, className, ...rest }: InputClearProps & Native<"button", InputClearProps>) => import("react").JSX.Element;

export declare const InputGroup: ({ size, className, ref, ...rest }: InputGroupProps & Native<"div", InputGroupProps>) => import("react").JSX.Element;

export declare const InputGroupAddon: import("./part.tsx").PartComponent<{
    block?: boolean;
    variant?: "plain" | "solid";
}, "span">;

export declare const Item: import("./part.tsx").PartComponent<{
    variant?: "plain" | "outline" | "muted";
    size?: "xs" | "sm" | "md";
}, "div">;

export declare const ItemActions: import("./part.tsx").PartComponent<object, "div">;

export declare const ItemContent: import("./part.tsx").PartComponent<object, "div">;

export declare const ItemDescription: import("./part.tsx").PartComponent<object, "p">;

export declare const ItemFooter: import("./part.tsx").PartComponent<object, "div">;

export declare const ItemHeader: import("./part.tsx").PartComponent<object, "div">;

export declare const ItemLink: import("./part.tsx").PartComponent<object, "a">;

export declare const ItemList: import("./part.tsx").PartComponent<{
    divided?: boolean;
}, "ul">;

export declare const ItemMedia: import("./part.tsx").PartComponent<{
    variant?: "plain" | "icon" | "image";
}, "div">;

export declare const ItemTitle: import("./part.tsx").PartComponent<object, "div">;

export declare const Kbd: import("./part.tsx").PartComponent<object, "kbd">;

export declare const KbdGroup: import("./part.tsx").PartComponent<object, "kbd">;

export declare const Label: ({ required, className, ref, ...rest }: {
    required?: boolean;
} & ComponentPropsWithRef<"label">) => import("react").JSX.Element;

export declare const Link: import("./part.tsx").PartComponent<{
    underline?: "always" | "hover" | "none";
}, "a">;

export declare const Marker: import("./part.tsx").PartComponent<{
    variant?: "plain" | "border";
    tone?: "primary" | "danger";
    live?: "polite" | "assertive";
}, "div">;

export declare const MaskedInput: ({ mask, value, defaultValue, ref, ...rest }: MaskedInputProps & {
    onChange?: (value: string) => void;
} & Omit<ComponentPropsWithRef<"input">, keyof MaskedInputProps | "onChange">) => import("react").JSX.Element;

export declare const Mention: ({ items, trigger, loading, messages: said, onSearch, onMention, className, ...rest }: MentionProps & MentionEvents & {
    onChange?: (value: string) => void;
} & Native) => import("react").JSX.Element;

export declare const Menubar: ({ menus, label, orientation, loop, disabled, onSelect, renderItem, linkAs, className, ref, ...rest }: MenubarProps & Slots & Omit<ComponentPropsWithRef<"div">, keyof MenubarProps | "children"> & {
    [data: `data-${string}`]: unknown;
}) => import("react").JSX.Element;

export declare const Message: import("./part.tsx").PartComponent<{
    side?: import("@flowact/ui").Side;
    turn?: boolean;
    busy?: boolean;
}, "article">;

export declare const MessageActions: import("./part.tsx").PartComponent<{
    reveal?: "hover" | "always";
}, "span">;

export declare const MessageAvatar: import("./part.tsx").PartComponent<{
    align?: import("@flowact/ui").Side;
}, "div">;

export declare const MessageContent: import("./part.tsx").PartComponent<object, "div">;

export declare const MessageFooter: import("./part.tsx").PartComponent<object, "div">;

export declare const MessageGroup: import("./part.tsx").PartComponent<{
    turn?: boolean;
}, "div">;

export declare const MessageHeader: import("./part.tsx").PartComponent<object, "div">;

export declare const MessageName: import("./part.tsx").PartComponent<object, "span">;

export declare const MessageScroller: ({ follow, onReachStart, messages: said, className, children, ref, ...rest }: MessageScrollerProps & Native) => import("react").JSX.Element;

export declare const MessageStatus: import("./part.tsx").PartComponent<{
    tone?: "danger";
    live?: "polite" | "assertive";
}, "span">;

export declare const MessageTime: import("./part.tsx").PartComponent<object, "time">;

export declare const MonthPicker: (props: MonthPickerProps & DateNative) => React.JSX.Element;

export declare const NativeSelect: ({ items, value, defaultValue, placeholder, size, invalid, onChange, className, ref, ...rest }: NativeSelectProps & {
    onChange?: (value: string) => void;
} & Omit<ComponentPropsWithRef<"select">, keyof NativeSelectProps | "onChange" | "children" | "multiple">) => import("react").JSX.Element;

export type NavigationLink = Link<ReactNode>;

export declare const NavigationMenu: ({ items, label, value, onNavigate, orientation, collapseBelow, openOnHover, delay, closeDelay, align, indicator, messages: said, renderPanel, linkAs, className, ref, ...rest }: NavigationMenuProps<ReactNode> & Slots & Omit<ComponentPropsWithRef<"nav">, keyof NavigationMenuProps | "children"> & {
    [data: `data-${string}`]: unknown;
}) => import("react").JSX.Element;

export type NavigationMenuItem = Item<ReactNode>;

export declare const NavigationMenuLink: ({ value, label, description, icon, as, className, onClick, children, ...rest }: LinkProps) => import("react").JSX.Element;

export declare const NumberInput: ({ value, defaultValue, onChange, onChangeEnd, min, max, step, largeStep, format, locale: region, prefix, suffix, stepper, wheel, size, name, form, required, disabled, readOnly, invalid, messages: said, className, ref, ...rest }: NumberInputProps & Changes & Native) => import("react").JSX.Element;

export declare const OtpInput: ({ value, defaultValue, onChange, onComplete, length, groups, separator, pattern, masked, placeholder, size, autoComplete, name, form, required, disabled, readOnly, invalid, className, ref, ...rest }: OtpInputProps & Changes & Native) => import("react").JSX.Element;

export type OverlayContent = ReactNode | ((close: () => void) => ReactNode);

export declare function Pagination({ page, defaultPage, onPageChange, total, pageSize, pageCount, siblings, boundaries, showEnds, iconOnly, getHref, onNavigate, linkAs, size, disabled, messages: said, className, ...native }: PaginationProps & Slots & {
    onPageChange?: (page: number) => void;
} & Native): import("react").JSX.Element;

export declare const PasswordInput: ({ size, invalid, value, defaultValue, onChange, visible, defaultVisible, onVisibleChange, name, autoComplete, required, disabled, readOnly, messages: said, className, ref, ...rest }: PasswordInputProps & Changes & {
    onVisibleChange?: (visible: boolean) => void;
} & Native<"input", PasswordInputProps>) => import("react").JSX.Element;

export declare const Popover: ({ trigger, children, title, description, side, align, sideOffset, arrow, anchor, width, modal, closeButton, initialFocus, finalFocus, messages: said, open, defaultOpen, onOpenChange, className, ...rest }: PopoverProps & Named & TriggerProps & OverlayAttributes & {
    children?: OverlayContent;
}) => import("react").JSX.Element;

export declare const Progress: ({ label, value, max, tone, size, hideLabel, showValue, formatValue, className, ref, ...native }: ProgressProps & Native) => import("react").JSX.Element;

export declare const ProgressCircle: ({ label, value, max, tone, size, thickness, showValue, formatValue, className, ref, children, ...rest }: ProgressCircleProps & Native) => import("react").JSX.Element;

export declare const PromptInput: ({ label, value, defaultValue, onChange, onSubmit, busy, onStop, submitOn, placeholder, name, disabled, minRows, maxRows, attach, files, defaultFiles, onFilesChange, accept, maxFiles, maxSize, onReject, fileStatus, messages: said, className, children, ref, ...rest }: PromptInputProps & {
    children?: ReactNode;
} & Native) => import("react").JSX.Element;

export declare const Prose: import("./part.tsx").PartComponent<object, "div">;

export declare const Questionnaire: ({ questions, layout, value, defaultValue, onChange, step, defaultStep, onStepChange, errors, shortcuts, disabled, loading, onSubmit, messages: said, className, ref, ...rest }: QuestionnaireProps & Native) => import("react").JSX.Element;

export declare const RadioGroup: ({ items, value, defaultValue, onChange, label, description, orientation, size, variant, className, ref, ...rest }: RadioGroupProps & Native<"div", RadioGroupProps>) => import("react").JSX.Element;

export declare const Rating: ({ value, defaultValue, onChange, icon, max, step, clearable, size, name, form, required, disabled, readOnly, messages: said, className, ref, ...rest }: RatingProps & Changes & Native) => import("react").JSX.Element;

export declare const Resizable: ({ sizes, defaultSizes, onSizesChange, onSizesChangeEnd, orientation, disabled, step, largeStep, autoSaveId, className, ref, ...rest }: ResizableProps & Native<ResizableProps>) => import("react").JSX.Element;

export declare const ResizableHandle: ({ label, grip, className, ...rest }: ResizableHandleProps & Omit<Native<ResizableHandleProps>, "children">) => import("react").JSX.Element;

export declare const ResizablePanel: ({ className, ...rest }: ResizablePanelProps & Native<ResizablePanelProps>) => import("react").JSX.Element;

export declare const ScrollArea: ({ axis, scrollbars, hideDelay, stickToEnd, fade, label, onScroll, className, children, ...rest }: ScrollAreaProps & {
    onScroll?: UIEventHandler<HTMLDivElement>;
} & Omit<ComponentPropsWithRef<"div">, "onScroll"> & {
    [data: `data-${string}`]: unknown;
}) => import("react").JSX.Element;

export declare const SearchInput: ({ onSearch, delay, loading, clearable, messages: said, size, className, onChange, onKeyDown, ...rest }: SearchInputProps & {
    onChange?: (value: string) => void;
} & Omit<ComponentPropsWithRef<"input">, keyof SearchInputProps | "onChange" | "type">) => import("react").JSX.Element;

export declare const Select: (props: SelectProps & Native) => import("react").JSX.Element;

export declare const Separator: import("./part.tsx").PartComponent<{
    orientation?: "horizontal" | "vertical";
    decorative?: boolean;
    dashed?: boolean;
}, "div">;

export declare const Sheet: (props: SheetProps & Slots) => import("react").JSX.Element;

export declare const Shimmer: import("./part.tsx").PartComponent<object, "span">;

export declare const Sidebar: ({ items, label, value, onNavigate, side, variant, collapse, open, defaultOpen, onOpenChange, expanded, defaultExpanded, onExpandedChange, resizable, width, defaultWidth, onWidthChange, minWidth, maxWidth, sheetBelow, shortcut, loading, messages: said, header, footer, extra, linkAs, className, style, children, ...rest }: SidebarProps<ReactNode> & Slots & Native) => import("react").JSX.Element;

export type SidebarEntry = Entry<ReactNode>;

export type SidebarGroup = Group<ReactNode>;

export type SidebarItem = Item<ReactNode>;

export declare const SidebarTrigger: ({ side, label, onPress, children, ...rest }: Omit<ButtonProps, "type"> & {
    side?: "start" | "end";
    label?: string;
    onPress?: () => void;
} & Omit<ComponentPropsWithRef<"button">, "onClick" | "type">) => import("react").JSX.Element | null;

export declare const Skeleton: import("./part.tsx").PartComponent<{
    shape?: "text" | "circle";
    still?: boolean;
}, "div">;

export declare function SkipLink({ target, messages: said, className, children, onClick, ...rest }: SkipLinkProps & Omit<ComponentPropsWithoutRef<'a'>, 'target' | 'href'>): import("react").JSX.Element;

export declare const Slider: <Value extends SliderValue = number>(props: Shape<Value> & Native) => React.JSX.Element;

export declare function SortableList<T extends SortableItem>({ items, label, disabled, messages: said, onChange, children, className, ...rest }: SortableListProps<T> & {
    onChange: (items: T[]) => void;
    children?: (item: T, index: number) => ReactNode;
} & Native): import("react").JSX.Element;

export declare const Spinner: import("./part.tsx").PartComponent<{
    size?: "sm" | "md" | "lg";
    label?: string;
}, "span">;

export declare const SplitButton: ({ items, onSelect, menuDisabled, messages: said, side, align, sideOffset, open, defaultOpen, onOpenChange, className, ...button }: SplitButtonProps & {
    onPress?: () => void;
} & Omit<ComponentPropsWithRef<"button">, keyof SplitButtonProps>) => import("react").JSX.Element;

export declare const Stack: import("./part.tsx").PartComponent<{
    direction?: import("@flowact/ui").Responsive<"row" | "column">;
    gap?: import("@flowact/ui").Responsive<import("@flowact/ui").Gap>;
    align?: "start" | "center" | "end" | "baseline";
    justify?: "center" | "end" | "between";
    wrap?: boolean;
}, "div">;

export declare const Stat: import("./part.tsx").PartComponent<{
    size?: "sm" | "md" | "lg";
}, "dl">;

export declare const StatChange: import("./part.tsx").PartComponent<{
    direction?: "up" | "down";
    tone?: "success" | "danger";
}, "dd">;

export declare const StatDescription: import("./part.tsx").PartComponent<object, "dd">;

export declare const StatLabel: import("./part.tsx").PartComponent<object, "dt">;

export declare const StatUnit: import("./part.tsx").PartComponent<object, "span">;

export declare const StatValue: import("./part.tsx").PartComponent<object, "dd">;

export type StepItem = Item<ReactNode>;

export declare const StepPanel: ({ value, className, ...rest }: {
    value: string;
} & Native<{
    value: string;
}>) => import("react").JSX.Element;

export declare const Stepper: ({ items, label, value, defaultValue, onChange, orientation, linear, clickable, loop, size, labelPlacement, controls, keepMounted, messages: said, className, ref, children, ...rest }: StepperProps<ReactNode> & Native<StepperProps>) => import("react").JSX.Element;

export declare const Switch: ({ checked, defaultChecked, onChange, icons, loading, readOnly, label, description, size, variant, children, className, id, ref, ...rest }: SwitchAll) => import("react").JSX.Element;

export type TabItem = Item<ReactNode>;

export declare const TabNav: ({ items, label, value, onNavigate, variant, size, className, ref, ...rest }: TabNavProps<ReactNode> & Omit<Native<"nav", TabNavProps>, "children">) => import("react").JSX.Element;

export type TabNavItem = NavItem<ReactNode>;

export declare const TabPanel: ({ value, className, ...rest }: {
    value: string;
} & Native<"div", {
    value: string;
}>) => import("react").JSX.Element;

export declare const Table: import("./part.tsx").PartComponent<{
    size?: "sm" | "md";
    sticky?: boolean;
}, "table">;

export declare const TableBody: import("./part.tsx").PartComponent<object, "tbody">;

export declare const TableCaption: import("./part.tsx").PartComponent<object, "caption">;

export declare const TableCell: import("./part.tsx").PartComponent<{
    align?: "start" | "center" | "end";
}, "td">;

export declare const TableFooter: import("./part.tsx").PartComponent<object, "tfoot">;

export declare const TableHead: import("./part.tsx").PartComponent<{
    align?: "start" | "center" | "end";
} & {
    sort?: "ascending" | "descending" | "none";
}, "th">;

export declare const TableHeader: import("./part.tsx").PartComponent<object, "thead">;

export declare function TableOfContents({ target, headings, items, offset, label, onNavigate, className, ...rest }: TableOfContentsProps & Native): import("react").JSX.Element;

export declare const TableRow: import("./part.tsx").PartComponent<{
    selected?: boolean;
}, "tr">;

export declare const TableScroll: import("./part.tsx").PartComponent<{
    label?: string;
}, "div">;

export declare const Tabs: ({ items, label, value, defaultValue, onChange, orientation, activation, keepMounted, loop, variant, size, className, ref, children, ...rest }: TabsProps<ReactNode> & Native<"div", TabsProps>) => import("react").JSX.Element;

export declare const Tag: ({ label, icon, tone, variant, size, removable, onRemove, selectable, selected, defaultSelected, onChange, disabled, messages: said, className, ref, onKeyDown, ...rest }: TagProps<ReactNode> & Native) => import("react").JSX.Element;

export declare const TagsInput: ({ className, messages: said, ...rest }: TagsInputProps & Changes & Native) => import("react").JSX.Element;

export declare const Text: import("./part.tsx").PartComponent<{
    size?: "xs" | "sm" | "md" | "lg";
    tone?: "muted" | "danger";
    weight?: "medium" | "bold";
    clamp?: 1 | 2 | 3 | 4 | 5 | 6;
}, "p">;

export declare const Textarea: ({ autoResize, minRows, maxRows, resize, invalid, value, defaultValue, onChange, className, ref, ...rest }: TextareaProps & Changes & Native<"textarea", TextareaProps>) => import("react").JSX.Element;

export declare function TileLayout<T extends TileItem>({ items, label, layout: given, defaultLayout, onLayoutChange, columns, rowHeight, readOnly, messages: said, children, className, ...rest }: TileLayoutProps<T> & {
    children: (item: T) => ReactNode;
} & Native): import("react").JSX.Element;

export declare const TimePicker: (props: TimePickerProps & DateNative) => React.JSX.Element;

export declare function Toaster({ toaster, position, limit, expanded, shortcut, messages: said, className, ...native }: ToasterProps & {
    toaster?: ToastApi<ReactNode>;
} & Omit<ComponentPropsWithoutRef<'section'>, 'children'>): import("react").JSX.Element;

export declare const Toggle: ({ pressed, defaultPressed, onChange, variant, size, label, className, ref, children, ...rest }: ToggleProps & Native<"button", ToggleProps>) => import("react").JSX.Element;

export declare const ToggleGroup: ({ items, label, value, defaultValue, onChange, multiple, emptiable, orientation, gap, variant, size, iconOnly, className, ref, ...rest }: ToggleGroupProps<ReactNode> & Omit<Native<"div", ToggleGroupProps>, "children">) => import("react").JSX.Element;

export type ToggleItem = Item<ReactNode>;

export declare const Toolbar: ({ label, variant, orientation, loop, disabled, className, ref, ...rest }: ToolbarProps & Native<"div", ToolbarProps>) => import("react").JSX.Element;

export declare const ToolbarButton: ({ disabled, variant, size, tone, loading, label, onPress, children, ...rest }: ToolbarButtonProps & {
    onPress?: () => void;
} & Native<"button", ToolbarButtonProps>) => import("react").JSX.Element;

export declare const ToolbarGroup: ({ label, className, ...rest }: ToolbarGroupProps & Native<"div", ToolbarGroupProps>) => import("react").JSX.Element;

export declare const ToolbarInput: ({ label, className, ...rest }: {
    label: string;
} & Native<"input", {
    label: string;
}>) => import("react").JSX.Element;

export declare const ToolbarLink: ({ variant, size, as, className, children, ...rest }: Pick<ToolbarButtonProps, "variant" | "size"> & {
    as?: ElementType;
} & Native<"a", object>) => import("react").JSX.Element;

export declare const ToolbarSeparator: ({ className, ...rest }: Native<"div", object>) => import("react").JSX.Element;

export declare const Tooltip: ({ trigger, text, purpose, side, align, sideOffset, delay, closeDelay, arrow, shortcut, open, defaultOpen, onOpenChange, ...rest }: TooltipProps & {
    trigger: ReactElement;
} & ComponentPropsWithRef<"button">) => import("react").JSX.Element;

export declare const Tour: ({ steps, step, defaultStep, onStepChange, onFinish, messages: said, open, defaultOpen, onOpenChange, className, ...rest }: TourProps & OverlayAttributes) => import("react").JSX.Element;

export declare const Trace: import("./part.tsx").PartComponent<object, "ol">;

export declare const TraceStep: ({ label, state, description, time, icon, href, open, defaultOpen, onOpenChange, autoOpen, messages: said, className, children, ...rest }: TraceStepProps & {
    children?: ReactNode;
} & Native) => import("react").JSX.Element;

export declare const TreeSelect: ({ items, value, defaultValue, onChange, multiple, checkStrategy, searchable, leavesOnly, labelFor, defaultExpanded, loadChildren, lines, clearable, placeholder, size, name, form, required, disabled, readOnly, invalid, messages: said, className, ...rest }: TreeSelectProps<ReactNode> & {
    onChange?: (value: string[]) => void;
} & Native) => import("react").JSX.Element;

export declare const TreeView: ({ items, label, selection, value, defaultValue, onChange, activation, checkable, checked, defaultChecked, onCheckedChange, checkStrategy, expanded, defaultExpanded, onExpandedChange, expandOnPress, loadChildren, current, onAction, disabled, keepMounted, size, lines, name, messages: said, className, ref, ...rest }: TreeViewProps<ReactNode> & Native) => import("react").JSX.Element;

export type TreeViewItem = Item<ReactNode>;

export declare const TypingIndicator: import("./part.tsx").PartComponent<{
    label?: string;
}, "span">;

export declare const VirtualScroller: <T>({ className, ref, children, ...props }: VirtualScrollerProps<T> & {
    children: (item: T, index: number) => ReactNode;
} & Omit<ComponentPropsWithRef<"div">, (typeof VIRTUAL_PROPS)[number] | "children"> & {
    [data: `data-${string}`]: unknown;
}) => import("react").JSX.Element;

export declare const VisuallyHidden: import("./part.tsx").PartComponent<object, "span">;

export declare const createToaster: (options?: {
    duration?: number;
}) => ToastApi<ReactNode>;

export declare const toast: ToastApi<ReactNode>;

export declare function useClipboard(options?: ClipboardOptions): {
    state: CopyState;
    copy(text: string): Promise<boolean>;
};

export declare function useDirection(): Dir;

export declare function useElementSize(): {
    size: ElementSize | undefined;
    ref(el: Element | null): Leave;
};

export declare function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormHandle<Rows>;

export declare function useOpen(initial?: boolean): {
    open: boolean;
} & OpenActions;

export declare function useShortcut(keys: string | false | undefined, run: () => void): void;

export declare const useSidebar: () => SidebarState & {
    toggle: () => void;
};
```
