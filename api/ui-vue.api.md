# @flowact/ui-vue API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { checkSchema, connectControl, createVirtualController, fileDetail, formValues, maskText, ownsKey, type AccordionItemProps, type AccordionProps, type AlertDialogMessages, type AlertDialogProps, type AttachmentMessages, type AttachmentProps, type AttachmentSize, type AttachmentState, type Attrs, type AvatarGroupMessages, type AvatarGroupProps, type AvatarItem, type AvatarMessages, type AvatarProps, type AvatarSize, type AvatarStatus, type BubbleVariant, type ButtonProps, type ButtonSize, type ButtonVariant, type CalendarProps, type CarouselMessages, type CarouselProps, type CheckboxGroupMessages, type CheckboxGroupProps, type CheckboxProps, type Checked, type ChoiceItem, type ChoiceSize, type ChoiceVariant, type ClipboardOptions, type CloseMessages, type CodeBlockMessages, type CodeBlockProps, type CodeLines, type CodeToken, type CollapsibleProps, type ColorMode, type ColorModeMessages, type ColorModeSwitchProps, type ColorPickerFormat, type ColorPickerMessages, type ColorPickerProps, type ColorSwatch, type Columns as ColumnCount, type ComboboxManyProps, type ComboboxMessages, type ComboboxOneProps, type ComboboxProps, type CommandDialogProps, type CommandEntry, type CommandGroup, type CommandItem, type CommandMessages, type CommandProps, type CommandSeparator, type ConnectedControl, type ContentsItem, type CopyButtonMessages, type CopyButtonProps, type CopyState, type DateMessages, type DateOptions, type DatePickerOptions, type DatePickerProps, type DateRange, type DateTimeMessages, type DateTimePickerProps, type DialogProps, type Dir, type DirectionProps, type DrawerMessages, type DrawerProps, type DrawerSnapPoint, type ElementSize, type FieldMessage, type FieldMessages, type FieldProps, type FieldSetProps, type FieldSize, type FileRejectionReason, type FileStatus, type FileUploadMessages, type FileUploadProps, type FloatingPanelMessages, type FloatingPanelProps, type FloatingPlace, type FocusTarget, type FormActions, type FormErrors, type FormHandle, type FormLink, type FormOptions, type FormProps, type FormRow, type FormRows, type FormStatus, type FormSubmit, type FormValues, type Gap, type HeadingLevel, type HoverCardProps, type IconButtonProps, type ImageProps, type IndicatorProps, type InputClearMessages, type InputClearProps, type InputGroupProps, type InputProps, type Item as SelectItem, type ItemGroup, type ItemSeparator, type ListEntry, type ListStatus, type MaskedInputProps, type MentionMessages, type MentionProps, type MenuActionEntry, type MenuCheckboxEntry, type MenuEntry, type MenuGroupEntry, type MenuItemContent, type MenuProps, type MenuRadioEntry, type MenuRadioOption, type MenuSeparatorEntry, type MenuSubmenuEntry, type MenubarMenu, type MenubarProps, type MessageScrollerMessages, type MessageScrollerProps, type MonthMessages, type MonthPickerProps, type NativeSelectProps, type NavigationMenuMessages, type NavigationMenuProps, type NumberInputMessages, type NumberInputProps, type OpenActions, type OpenChangeDetails, type OpenChangeReason, type OtpInputProps, type OutsideControl, type OverlayAlign, type OverlayAnchor, type OverlaySide, type OverlaySize, type PaginationMessages, type PaginationProps, type PanelSize, type PasswordInputMessages, type PasswordInputProps, type PickerPreset, type PopoverProps, type ProgressCircleProps, type ProgressProps, type PromptFileChange, type PromptInputMessages, type PromptInputProps, type PromptMessage, type Question, type QuestionAnswer, type QuestionChoice, type QuestionText, type QuestionnaireAnswers, type QuestionnaireMessages, type QuestionnaireProps, type RadioGroupProps, type RatingMessages, type RatingProps, type RejectedFile, type ResizableHandleProps, type ResizablePanelProps, type ResizableProps, type Responsive, type ScrollAlign, type ScrollAreaProps, type SearchInputProps, type SearchMessages, type SelectManyProps, type SelectMessages, type SelectOneProps, type SelectProps, type SelectSize, type SheetProps, type SheetSide, type Side, type SidebarAction, type SidebarMessages, type SidebarProps, type SidebarSeparator, type SidebarState, type SkipLinkMessages, type SkipLinkProps, type SliderMark, type SliderMessages, type SliderProps, type SliderValue, type SortableItem, type SortableListMessages, type SortableListProps, type SplitButtonMessages, type SplitButtonProps, type StandardIssue, type StandardResult, type StandardSchema, type StepperMessages, type StepperProps, type SwitchIcons, type SwitchProps, type TabNavProps, type TableOfContentsProps, type TabsProps, type TagMessages, type TagProps, type TagsInputMessages, type TagsInputProps, type TextareaProps, type TileItem, type TileLayoutMessages, type TileLayoutProps, type TilePlace, type TileSpot, type TimeMessages, type TimePickerProps, type ToastAction, type ToastApi, type ToastMessage, type ToastMessages, type ToastOptions, type ToastPosition, type ToastTone, type ToasterProps, type ToggleGroupProps, type ToggleProps, type ToggleSize, type ToggleVariant, type Tone, type ToolbarButtonProps, type ToolbarGroupProps, type ToolbarProps, type TooltipProps, type TourMessages, type TourProps, type TourStep, type TraceMessages, type TraceState, type TraceStepProps, type TreeSelectMessages, type TreeSelectProps, type TreeViewMessages, type TreeViewProps, type VirtualController, type VirtualScrollerProps, unmaskText } from '@flowact/ui';

export declare const Accordion: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    icon: PropType<"chevron" | "plus" | "none">;
    iconPosition: PropType<"start" | "end">;
    disabled: BooleanConstructor;
    keepMounted: BooleanConstructor;
    hiddenUntilFound: BooleanConstructor;
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    multiple: BooleanConstructor;
    collapsible: {
        type: BooleanConstructor;
        default: boolean;
    };
    variant: PropType<"line" | "box" | "card">;
    headingLevel: PropType<HeadingLevel>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    icon: PropType<"chevron" | "plus" | "none">;
    iconPosition: PropType<"start" | "end">;
    disabled: BooleanConstructor;
    keepMounted: BooleanConstructor;
    hiddenUntilFound: BooleanConstructor;
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    multiple: BooleanConstructor;
    collapsible: {
        type: BooleanConstructor;
        default: boolean;
    };
    variant: PropType<"line" | "box" | "card">;
    headingLevel: PropType<HeadingLevel>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string[]) => any;
}>, {
    defaultValue: readonly string[];
    disabled: boolean;
    multiple: boolean;
    keepMounted: boolean;
    collapsible: boolean;
    modelValue: readonly string[];
    hiddenUntilFound: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const AccordionItem: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    value: {
        type: StringConstructor;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    disabled: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    value: {
        type: StringConstructor;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    disabled: BooleanConstructor;
}>> & Readonly<{}>, {
    disabled: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Alert: import("./part.ts").PartComponent<{
    tone?: Exclude<import("@flowact/ui").Tone, "primary">;
    live?: "polite" | "assertive";
}>;

export declare const AlertActions: import("./part.ts").PartComponent<object>;

export declare const AlertDescription: import("./part.ts").PartComponent<object>;

export declare const AlertDialog: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    description: {
        type: StringConstructor;
        required: true;
    };
    size: PropType<"sm" | "md">;
    tone: PropType<"danger">;
    onConfirm: PropType<() => unknown>;
    messages: PropType<Partial<AlertDialogMessages>>;
    initialFocus: PropType<FocusTarget>;
    finalFocus: PropType<FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean, _details: OpenChangeDetails) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    description: {
        type: StringConstructor;
        required: true;
    };
    size: PropType<"sm" | "md">;
    tone: PropType<"danger">;
    onConfirm: PropType<() => unknown>;
    messages: PropType<Partial<AlertDialogMessages>>;
    initialFocus: PropType<FocusTarget>;
    finalFocus: PropType<FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean, _details: OpenChangeDetails) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
}, MaybeSlots<{
    trigger: TriggerSlot;
    default: object;
    media: object;
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const AlertTitle: import("./part.ts").PartComponent<object>;

export declare const AspectRatio: import("./part.ts").PartComponent<{
    ratio?: "1/1" | "4/3" | "3/4" | "16/9" | "21/9";
}>;

export declare const Attachment: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    name: {
        type: StringConstructor;
        required: true;
    };
    detail: StringConstructor;
    src: StringConstructor;
    icon: StringConstructor;
    state: PropType<AttachmentState>;
    progress: NumberConstructor;
    size: PropType<AttachmentSize>;
    orientation: PropType<"horizontal" | "vertical">;
    href: StringConstructor;
    messages: PropType<Partial<AttachmentMessages>>;
    onOpen: PropType<() => void>;
    onRemove: PropType<() => void>;
}>, () => VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    name: {
        type: StringConstructor;
        required: true;
    };
    detail: StringConstructor;
    src: StringConstructor;
    icon: StringConstructor;
    state: PropType<AttachmentState>;
    progress: NumberConstructor;
    size: PropType<AttachmentSize>;
    orientation: PropType<"horizontal" | "vertical">;
    href: StringConstructor;
    messages: PropType<Partial<AttachmentMessages>>;
    onOpen: PropType<() => void>;
    onRemove: PropType<() => void>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const AttachmentGroup: import("./part.ts").PartComponent<{
    wrap?: boolean;
    label?: string;
}>;

export declare const Avatar: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    name: {
        type: StringConstructor;
        required: true;
    };
    src: StringConstructor;
    initials: StringConstructor;
    size: PropType<AvatarSize>;
    status: PropType<AvatarStatus>;
    decorative: BooleanConstructor;
    delay: NumberConstructor;
    messages: PropType<Partial<AvatarMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    name: {
        type: StringConstructor;
        required: true;
    };
    src: StringConstructor;
    initials: StringConstructor;
    size: PropType<AvatarSize>;
    status: PropType<AvatarStatus>;
    decorative: BooleanConstructor;
    delay: NumberConstructor;
    messages: PropType<Partial<AvatarMessages>>;
}>> & Readonly<{}>, {
    decorative: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const AvatarGroup: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly AvatarItem[]>;
        required: true;
    };
    max: NumberConstructor;
    total: NumberConstructor;
    size: PropType<AvatarSize>;
    label: StringConstructor;
    messages: PropType<NonNullable<AvatarGroupProps["messages"]>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly AvatarItem[]>;
        required: true;
    };
    max: NumberConstructor;
    total: NumberConstructor;
    size: PropType<AvatarSize>;
    label: StringConstructor;
    messages: PropType<NonNullable<AvatarGroupProps["messages"]>>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Badge: import("./part.ts").PartComponent<{
    tone?: import("@flowact/ui").Tone;
    variant?: "solid" | "soft" | "outline";
    size?: "sm" | "md";
}>;

export declare const Banner: import("./part.ts").PartComponent<{
    tone?: import("@flowact/ui").Tone;
    sticky?: boolean;
    live?: "polite" | "assertive";
}>;

export declare const BannerActions: import("./part.ts").PartComponent<object>;

export declare const Breadcrumb: import("./part.ts").PartComponent<{
    label?: string;
}>;

export declare const BreadcrumbItem: import("./part.ts").PartComponent<object>;

export declare const BreadcrumbList: import("./part.ts").PartComponent<object>;

export declare const Bubble: import("./part.ts").PartComponent<{
    variant?: import("@flowact/ui").BubbleVariant;
    side?: import("@flowact/ui").Side;
}>;

export declare const BubbleGroup: import("./part.ts").PartComponent<object>;

export declare const BubbleReactions: import("./part.ts").PartComponent<{
    side?: "top" | "bottom";
    align?: import("@flowact/ui").Side;
    label?: string;
}>;

export declare const Button: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    tone: PropType<"danger">;
    type: PropType<"button" | "submit" | "reset">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    label: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, "press"[], "press", import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    tone: PropType<"danger">;
    type: PropType<"button" | "submit" | "reset">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    label: StringConstructor;
}>> & Readonly<{
    onPress?: (...args: any[]) => any;
}>, {
    disabled: boolean;
    loading: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ButtonGroup: import("./part.ts").PartComponent<{
    orientation?: "horizontal" | "vertical";
}>;

export declare const ButtonGroupText: import("./part.ts").PartComponent<object>;

export declare const ButtonLink: import("./part.ts").PartComponent<{
    variant?: import("@flowact/ui").ButtonVariant;
    size?: import("@flowact/ui").ButtonSize;
    tone?: "danger";
}>;

export declare const Calendar: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    range: BooleanConstructor;
    unit: PropType<"day" | "week">;
    min: StringConstructor;
    max: StringConstructor;
    isDateDisabled: PropType<(date: string) => boolean>;
    unbroken: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    endName: StringConstructor;
    locale: StringConstructor;
    weekStart: NumberConstructor;
    weekNumbers: BooleanConstructor;
    months: NumberConstructor;
    messages: PropType<Partial<DateMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: never) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    range: BooleanConstructor;
    unit: PropType<"day" | "week">;
    min: StringConstructor;
    max: StringConstructor;
    isDateDisabled: PropType<(date: string) => boolean>;
    unbroken: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    endName: StringConstructor;
    locale: StringConstructor;
    weekStart: NumberConstructor;
    weekNumbers: BooleanConstructor;
    months: NumberConstructor;
    messages: PropType<Partial<DateMessages>>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: never) => any;
}>, {
    range: boolean;
    defaultValue: DateValue;
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    weekNumbers: boolean;
    unbroken: boolean;
    modelValue: DateValue;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Card: import("./part.ts").PartComponent<{
    size?: "sm" | "md";
}>;

export declare const CardAction: import("./part.ts").PartComponent<object>;

export declare const CardContent: import("./part.ts").PartComponent<object>;

export declare const CardDescription: import("./part.ts").PartComponent<object>;

export declare const CardFooter: import("./part.ts").PartComponent<object>;

export declare const CardHeader: import("./part.ts").PartComponent<object>;

export declare const CardLink: import("./part.ts").PartComponent<object>;

export declare const CardMedia: import("./part.ts").PartComponent<object>;

export declare const CardTitle: import("./part.ts").PartComponent<object>;

export declare const Carousel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly any[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    itemLabel: PropType<(item: any, index: number) => string>;
    page: {
        type: NumberConstructor;
        default: undefined;
    };
    defaultPage: NumberConstructor;
    perView: PropType<NonNullable<CarouselProps["perView"]>>;
    step: {
        type: PropType<number | "auto">;
        default: number;
    };
    align: {
        type: PropType<"start" | "center" | "end">;
        default: string;
    };
    gap: PropType<Gap>;
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    loop: BooleanConstructor;
    autoplay: BooleanConstructor;
    interval: {
        type: NumberConstructor;
        default: number;
    };
    arrows: PropType<"inside" | "outside" | "none">;
    dots: {
        type: BooleanConstructor;
        default: boolean;
    };
    drag: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CarouselMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:page': (_page: number) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly any[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    itemLabel: PropType<(item: any, index: number) => string>;
    page: {
        type: NumberConstructor;
        default: undefined;
    };
    defaultPage: NumberConstructor;
    perView: PropType<NonNullable<CarouselProps["perView"]>>;
    step: {
        type: PropType<number | "auto">;
        default: number;
    };
    align: {
        type: PropType<"start" | "center" | "end">;
        default: string;
    };
    gap: PropType<Gap>;
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    loop: BooleanConstructor;
    autoplay: BooleanConstructor;
    interval: {
        type: NumberConstructor;
        default: number;
    };
    arrows: PropType<"inside" | "outside" | "none">;
    dots: {
        type: BooleanConstructor;
        default: boolean;
    };
    drag: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CarouselMessages>>;
}>> & Readonly<{
    "onUpdate:page"?: (_page: number) => any;
}>, {
    drag: boolean;
    interval: number;
    align: "end" | "center" | "start";
    orientation: "horizontal" | "vertical";
    page: number;
    step: number | "auto";
    loop: boolean;
    autoplay: boolean;
    dots: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Checkbox: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    modelValue: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultChecked: {
        type: BooleanConstructor;
        default: undefined;
    };
    indeterminate: {
        type: BooleanConstructor;
        default: undefined;
    };
    value: StringConstructor;
}>, () => VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_checked: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    modelValue: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultChecked: {
        type: BooleanConstructor;
        default: undefined;
    };
    indeterminate: {
        type: BooleanConstructor;
        default: undefined;
    };
    value: StringConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_checked: boolean) => any;
}>, {
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    defaultChecked: boolean;
    indeterminate: boolean;
    modelValue: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const CheckboxGroup: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    items: {
        type: PropType<readonly ChoiceItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    selectAll: BooleanConstructor;
    messages: PropType<Partial<CheckboxGroupMessages>>;
}>, () => VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    items: {
        type: PropType<readonly ChoiceItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    selectAll: BooleanConstructor;
    messages: PropType<Partial<CheckboxGroupMessages>>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string[]) => any;
}>, {
    defaultValue: readonly string[];
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    selectAll: boolean;
    modelValue: readonly string[];
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Code: import("./part.ts").PartComponent<object>;

export declare const CodeBlock: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    code: {
        type: StringConstructor;
        required: true;
    };
    title: StringConstructor;
    language: StringConstructor;
    tokens: PropType<readonly (readonly CodeToken[])[]>;
    html: StringConstructor;
    lineNumbers: BooleanConstructor;
    startLine: NumberConstructor;
    highlight: PropType<CodeLines>;
    added: PropType<CodeLines>;
    removed: PropType<CodeLines>;
    wrap: BooleanConstructor;
    maxRows: NumberConstructor;
    size: PropType<"sm" | "md">;
    tone: PropType<"danger">;
    copy: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CodeBlockMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    code: {
        type: StringConstructor;
        required: true;
    };
    title: StringConstructor;
    language: StringConstructor;
    tokens: PropType<readonly (readonly CodeToken[])[]>;
    html: StringConstructor;
    lineNumbers: BooleanConstructor;
    startLine: NumberConstructor;
    highlight: PropType<CodeLines>;
    added: PropType<CodeLines>;
    removed: PropType<CodeLines>;
    wrap: BooleanConstructor;
    maxRows: NumberConstructor;
    size: PropType<"sm" | "md">;
    tone: PropType<"danger">;
    copy: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CodeBlockMessages>>;
}>> & Readonly<{}>, {
    copy: boolean;
    wrap: boolean;
    lineNumbers: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Collapsible: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    icon: PropType<"chevron" | "plus" | "none">;
    iconPosition: PropType<"start" | "end">;
    disabled: BooleanConstructor;
    keepMounted: BooleanConstructor;
    hiddenUntilFound: BooleanConstructor;
    label: {
        type: StringConstructor;
        required: true;
    };
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    icon: PropType<"chevron" | "plus" | "none">;
    iconPosition: PropType<"start" | "end">;
    disabled: BooleanConstructor;
    keepMounted: BooleanConstructor;
    hiddenUntilFound: BooleanConstructor;
    label: {
        type: StringConstructor;
        required: true;
    };
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    disabled: boolean;
    keepMounted: boolean;
    hiddenUntilFound: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ColorModeSwitch: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: PropType<ColorMode>;
    defaultValue: PropType<ColorMode>;
    modes: PropType<readonly ColorMode[]>;
    iconOnly: {
        type: BooleanConstructor;
        default: boolean;
    };
    size: PropType<ToggleSize>;
    disabled: BooleanConstructor;
    target: PropType<HTMLElement>;
    messages: PropType<Partial<ColorModeMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_mode: ColorMode) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: PropType<ColorMode>;
    defaultValue: PropType<ColorMode>;
    modes: PropType<readonly ColorMode[]>;
    iconOnly: {
        type: BooleanConstructor;
        default: boolean;
    };
    size: PropType<ToggleSize>;
    disabled: BooleanConstructor;
    target: PropType<HTMLElement>;
    messages: PropType<Partial<ColorModeMessages>>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_mode: ColorMode) => any;
}>, {
    disabled: boolean;
    iconOnly: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ColorPicker: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<ColorPickerMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    format: PropType<ColorPickerFormat>;
    alpha: BooleanConstructor;
    swatches: PropType<readonly (string | ColorSwatch)[]>;
    inline: BooleanConstructor;
    clearable: BooleanConstructor;
    eyeDropper: {
        type: BooleanConstructor;
        default: boolean;
    };
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string | null) => true;
    changeEnd: (_value: string | null) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<ColorPickerMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    format: PropType<ColorPickerFormat>;
    alpha: BooleanConstructor;
    swatches: PropType<readonly (string | ColorSwatch)[]>;
    inline: BooleanConstructor;
    clearable: BooleanConstructor;
    eyeDropper: {
        type: BooleanConstructor;
        default: boolean;
    };
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string | null) => any;
    onChangeEnd?: (_value: string | null) => any;
}>, {
    invalid: boolean;
    defaultValue: string | null;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    inline: boolean;
    clearable: boolean;
    alpha: boolean;
    eyeDropper: boolean;
    modelValue: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Column: import("./part.ts").PartComponent<{
    span?: import("@flowact/ui").Responsive<import("@flowact/ui").Columns>;
}>;

export declare const Columns: import("./part.ts").PartComponent<{
    columns?: import("@flowact/ui").Responsive<import("@flowact/ui").Columns>;
    gap?: import("@flowact/ui").Responsive<import("@flowact/ui").Gap>;
}>;

export declare const Combobox: DefineSetupFnComponent<VueOne<Own<ComboboxOneProps>> | VueMany<Own<ComboboxManyProps>>>;

export declare const Command: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly CommandEntry[]>;
        required: true;
    };
    emptyItems: PropType<readonly CommandEntry[]>;
    label: {
        type: StringConstructor;
        required: true;
    };
    onSelect: PropType<(value: string, item: Item) => unknown>;
    query: StringConstructor;
    defaultQuery: StringConstructor;
    pages: PropType<readonly string[]>;
    defaultPages: PropType<readonly string[]>;
    filter: {
        type: PropType<NonNullable<CommandProps["filter"]>>;
        default: undefined;
    };
    status: PropType<"idle" | "loading" | "error">;
    onLoadMore: PropType<() => void>;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CommandMessages>>;
    linkAs: PropType<Component>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:query': (_query: string) => boolean;
    'update:pages': (_pages: string[]) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly CommandEntry[]>;
        required: true;
    };
    emptyItems: PropType<readonly CommandEntry[]>;
    label: {
        type: StringConstructor;
        required: true;
    };
    onSelect: PropType<(value: string, item: Item) => unknown>;
    query: StringConstructor;
    defaultQuery: StringConstructor;
    pages: PropType<readonly string[]>;
    defaultPages: PropType<readonly string[]>;
    filter: {
        type: PropType<NonNullable<CommandProps["filter"]>>;
        default: undefined;
    };
    status: PropType<"idle" | "loading" | "error">;
    onLoadMore: PropType<() => void>;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CommandMessages>>;
    linkAs: PropType<Component>;
}>> & Readonly<{
    "onUpdate:query"?: (_query: string) => any;
    "onUpdate:pages"?: (_pages: string[]) => any;
}>, {
    filter: NonNullable<false | "contains" | "startsWith" | "fuzzy" | ((item: {
        label: string;
        keywords?: readonly string[];
    }, query: string) => boolean | number) | undefined>;
    loop: boolean;
}, MaybeSlots<{
    item: {
        item: Item;
    };
    footer: object;
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const CommandDialog: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: BooleanConstructor;
    shortcut: {
        type: PropType<string | false>;
        default: string;
    };
    closeOnSelect: {
        type: BooleanConstructor;
        default: boolean;
    };
    items: {
        type: PropType<readonly CommandEntry[]>;
        required: true;
    };
    emptyItems: PropType<readonly CommandEntry[]>;
    label: {
        type: StringConstructor;
        required: true;
    };
    onSelect: PropType<(value: string, item: Item) => unknown>;
    query: StringConstructor;
    defaultQuery: StringConstructor;
    pages: PropType<readonly string[]>;
    defaultPages: PropType<readonly string[]>;
    filter: {
        type: PropType<NonNullable<CommandProps["filter"]>>;
        default: undefined;
    };
    status: PropType<"idle" | "loading" | "error">;
    onLoadMore: PropType<() => void>;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CommandMessages>>;
    linkAs: PropType<Component>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => true;
    'update:query': (_query: string) => boolean;
    'update:pages': (_pages: string[]) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: BooleanConstructor;
    shortcut: {
        type: PropType<string | false>;
        default: string;
    };
    closeOnSelect: {
        type: BooleanConstructor;
        default: boolean;
    };
    items: {
        type: PropType<readonly CommandEntry[]>;
        required: true;
    };
    emptyItems: PropType<readonly CommandEntry[]>;
    label: {
        type: StringConstructor;
        required: true;
    };
    onSelect: PropType<(value: string, item: Item) => unknown>;
    query: StringConstructor;
    defaultQuery: StringConstructor;
    pages: PropType<readonly string[]>;
    defaultPages: PropType<readonly string[]>;
    filter: {
        type: PropType<NonNullable<CommandProps["filter"]>>;
        default: undefined;
    };
    status: PropType<"idle" | "loading" | "error">;
    onLoadMore: PropType<() => void>;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<CommandMessages>>;
    linkAs: PropType<Component>;
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean) => any;
    "onUpdate:query"?: (_query: string) => any;
    "onUpdate:pages"?: (_pages: string[]) => any;
}>, {
    filter: NonNullable<false | "contains" | "startsWith" | "fuzzy" | ((item: {
        label: string;
        keywords?: readonly string[];
    }, query: string) => boolean | number) | undefined>;
    open: boolean;
    defaultOpen: boolean;
    loop: boolean;
    shortcut: string | false;
    closeOnSelect: boolean;
}, MaybeSlots<{
    trigger: TriggerSlot;
    item: {
        item: Item;
    };
    footer: object;
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Container: import("./part.ts").PartComponent<{
    size?: "sm" | "md" | "lg" | "full";
}>;

export declare const ContextMenu: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly MenuEntry[]>;
        required: true;
    };
    disabled: BooleanConstructor;
    linkAs: PropType<Component>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => boolean;
    select: (_value: string, _item: MenuActionEntry) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly MenuEntry[]>;
        required: true;
    };
    disabled: BooleanConstructor;
    linkAs: PropType<Component>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    onSelect?: (_value: string, _item: MenuActionEntry) => any;
    "onUpdate:open"?: (_open: boolean) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    disabled: boolean;
}, MenuSlots, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const CopyButton: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    value: {
        type: PropType<string | (() => string)>;
        required: true;
    };
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    disabled: BooleanConstructor;
    showLabel: BooleanConstructor;
    messages: PropType<Partial<CopyButtonMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    copy: (_done: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    value: {
        type: PropType<string | (() => string)>;
        required: true;
    };
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    disabled: BooleanConstructor;
    showLabel: BooleanConstructor;
    messages: PropType<Partial<CopyButtonMessages>>;
}>> & Readonly<{
    onCopy?: (_done: boolean) => any;
}>, {
    disabled: boolean;
    showLabel: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const DataList: import("./part.ts").PartComponent<{
    orientation?: "horizontal" | "vertical";
    size?: "sm" | "md" | "lg";
    divided?: boolean;
}>;

export declare const DataListItem: import("./part.ts").PartComponent<object>;

export declare const DataListLabel: import("./part.ts").PartComponent<object>;

export declare const DataListValue: import("./part.ts").PartComponent<object>;

export declare const DatePicker: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    presets: PropType<readonly PickerPreset<DateValue>[]>;
    modelValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    range: BooleanConstructor;
    unit: PropType<"day" | "week">;
    min: StringConstructor;
    max: StringConstructor;
    isDateDisabled: PropType<(date: string) => boolean>;
    unbroken: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    endName: StringConstructor;
    locale: StringConstructor;
    weekStart: NumberConstructor;
    weekNumbers: BooleanConstructor;
    months: NumberConstructor;
    messages: PropType<Partial<DateMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: never) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    presets: PropType<readonly PickerPreset<DateValue>[]>;
    modelValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<DateValue>;
        default: undefined;
    };
    range: BooleanConstructor;
    unit: PropType<"day" | "week">;
    min: StringConstructor;
    max: StringConstructor;
    isDateDisabled: PropType<(date: string) => boolean>;
    unbroken: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    endName: StringConstructor;
    locale: StringConstructor;
    weekStart: NumberConstructor;
    weekNumbers: BooleanConstructor;
    months: NumberConstructor;
    messages: PropType<Partial<DateMessages>>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: never) => any;
}>, {
    range: boolean;
    defaultValue: DateValue;
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    clearable: boolean;
    weekNumbers: boolean;
    unbroken: boolean;
    modelValue: DateValue;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const DateTimePicker: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    isDateDisabled: PropType<(date: string) => boolean>;
    isTimeDisabled: PropType<(time: string, date: string) => boolean>;
    weekStart: NumberConstructor;
    weekNumbers: BooleanConstructor;
    messages: PropType<Partial<DateTimeMessages>>;
    step: NumberConstructor;
    seconds: BooleanConstructor;
    hourCycle: PropType<12 | 24>;
    picker: {
        type: PropType<"list" | "clock" | false>;
        default: "list";
    };
    presets: PropType<readonly PickerPreset<string | null>[]>;
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    min: StringConstructor;
    max: StringConstructor;
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    locale: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string | null) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    isDateDisabled: PropType<(date: string) => boolean>;
    isTimeDisabled: PropType<(time: string, date: string) => boolean>;
    weekStart: NumberConstructor;
    weekNumbers: BooleanConstructor;
    messages: PropType<Partial<DateTimeMessages>>;
    step: NumberConstructor;
    seconds: BooleanConstructor;
    hourCycle: PropType<12 | 24>;
    picker: {
        type: PropType<"list" | "clock" | false>;
        default: "list";
    };
    presets: PropType<readonly PickerPreset<string | null>[]>;
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    min: StringConstructor;
    max: StringConstructor;
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    locale: StringConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string | null) => any;
}>, {
    defaultValue: string | null;
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    clearable: boolean;
    weekNumbers: boolean;
    picker: false | "list" | "clock";
    seconds: boolean;
    modelValue: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Dialog: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    hideTitle: BooleanConstructor;
    description: StringConstructor;
    size: PropType<OverlaySize>;
    closeButton: {
        type: BooleanConstructor;
        default: undefined;
    };
    closeOnOutsidePress: {
        type: BooleanConstructor;
        default: undefined;
    };
    modal: {
        type: BooleanConstructor;
        default: undefined;
    };
    messages: PropType<Partial<CloseMessages>>;
    initialFocus: PropType<FocusTarget>;
    finalFocus: PropType<FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean, _details: OpenChangeDetails) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    hideTitle: BooleanConstructor;
    description: StringConstructor;
    size: PropType<OverlaySize>;
    closeButton: {
        type: BooleanConstructor;
        default: undefined;
    };
    closeOnOutsidePress: {
        type: BooleanConstructor;
        default: undefined;
    };
    modal: {
        type: BooleanConstructor;
        default: undefined;
    };
    messages: PropType<Partial<CloseMessages>>;
    initialFocus: PropType<FocusTarget>;
    finalFocus: PropType<FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean, _details: OpenChangeDetails) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    hideTitle: boolean;
    closeButton: boolean;
    closeOnOutsidePress: boolean;
    modal: boolean;
}, OverlaySlots, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Direction: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    dir: PropType<Dir>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    dir: PropType<Dir>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Drawer: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    hideTitle: BooleanConstructor;
    description: StringConstructor;
    side: {
        type: PropType<SheetSide>;
        default: string;
    };
    size: PropType<OverlaySize>;
    snapPoints: PropType<readonly DrawerSnapPoint[]>;
    snapPoint: PropType<DrawerSnapPoint>;
    defaultSnapPoint: PropType<DrawerSnapPoint>;
    modalAbove: PropType<DrawerSnapPoint>;
    handle: {
        type: BooleanConstructor;
        default: boolean;
    };
    closeButton: BooleanConstructor;
    closeOnOutsidePress: {
        type: BooleanConstructor;
        default: undefined;
    };
    dismissible: {
        type: BooleanConstructor;
        default: undefined;
    };
    modal: {
        type: BooleanConstructor;
        default: undefined;
    };
    messages: PropType<Partial<DrawerMessages>>;
    initialFocus: PropType<import("@flowact/ui").FocusTarget>;
    finalFocus: PropType<import("@flowact/ui").FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean, _details: OpenChangeDetails) => true;
    'update:snapPoint': (_snapPoint: DrawerSnapPoint) => true;
    dismissAttempt: () => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    hideTitle: BooleanConstructor;
    description: StringConstructor;
    side: {
        type: PropType<SheetSide>;
        default: string;
    };
    size: PropType<OverlaySize>;
    snapPoints: PropType<readonly DrawerSnapPoint[]>;
    snapPoint: PropType<DrawerSnapPoint>;
    defaultSnapPoint: PropType<DrawerSnapPoint>;
    modalAbove: PropType<DrawerSnapPoint>;
    handle: {
        type: BooleanConstructor;
        default: boolean;
    };
    closeButton: BooleanConstructor;
    closeOnOutsidePress: {
        type: BooleanConstructor;
        default: undefined;
    };
    dismissible: {
        type: BooleanConstructor;
        default: undefined;
    };
    modal: {
        type: BooleanConstructor;
        default: undefined;
    };
    messages: PropType<Partial<DrawerMessages>>;
    initialFocus: PropType<import("@flowact/ui").FocusTarget>;
    finalFocus: PropType<import("@flowact/ui").FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean, _details: OpenChangeDetails) => any;
    "onUpdate:snapPoint"?: (_snapPoint: DrawerSnapPoint) => any;
    onDismissAttempt?: () => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    hideTitle: boolean;
    closeButton: boolean;
    closeOnOutsidePress: boolean;
    modal: boolean;
    side: SheetSide;
    dismissible: boolean;
    handle: boolean;
}, OverlaySlots, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const DropdownMenu: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    side: PropType<import("@flowact/ui").OverlaySide>;
    align: PropType<import("@flowact/ui").OverlayAlign>;
    sideOffset: NumberConstructor;
    items: {
        type: PropType<readonly MenuEntry[]>;
        required: true;
    };
    disabled: BooleanConstructor;
    linkAs: PropType<Component>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => boolean;
    select: (_value: string, _item: MenuActionEntry) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    side: PropType<import("@flowact/ui").OverlaySide>;
    align: PropType<import("@flowact/ui").OverlayAlign>;
    sideOffset: NumberConstructor;
    items: {
        type: PropType<readonly MenuEntry[]>;
        required: true;
    };
    disabled: BooleanConstructor;
    linkAs: PropType<Component>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    onSelect?: (_value: string, _item: MenuActionEntry) => any;
    "onUpdate:open"?: (_open: boolean) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    disabled: boolean;
}, MenuSlots, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Empty: import("./part.ts").PartComponent<object>;

export declare const EmptyActions: import("./part.ts").PartComponent<object>;

export declare const EmptyDescription: import("./part.ts").PartComponent<object>;

export declare const EmptyIcon: import("./part.ts").PartComponent<object>;

export declare const EmptyTitle: import("./part.ts").PartComponent<object>;

export declare const EventTimeline: import("./part.ts").PartComponent<{
    orientation?: "horizontal" | "vertical";
    align?: "start" | "end" | "alternate";
}>;

export declare const EventTimelineAside: import("./part.ts").PartComponent<object>;

export declare const EventTimelineContent: import("./part.ts").PartComponent<object>;

export declare const EventTimelineDescription: import("./part.ts").PartComponent<object>;

export declare const EventTimelineItem: import("./part.ts").PartComponent<{
    tone?: import("@flowact/ui").Tone;
}>;

export declare const EventTimelineMarker: import("./part.ts").PartComponent<object>;

export declare const EventTimelineTime: import("./part.ts").PartComponent<object>;

export declare const EventTimelineTitle: import("./part.ts").PartComponent<object>;

export declare const Field: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    error: PropType<string | readonly string[]>;
    name: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    invalid: BooleanConstructor;
    orientation: PropType<"vertical" | "horizontal" | "responsive">;
    count: BooleanConstructor;
    messages: PropType<Partial<FieldMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    error: PropType<string | readonly string[]>;
    name: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    invalid: BooleanConstructor;
    orientation: PropType<"vertical" | "horizontal" | "responsive">;
    count: BooleanConstructor;
    messages: PropType<Partial<FieldMessages>>;
}>> & Readonly<{}>, {
    invalid: boolean;
    count: boolean;
    disabled: boolean;
    required: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const FieldGroup: import("./part.ts").PartComponent<object>;

export declare const FieldSet: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    legend: {
        type: StringConstructor;
        required: true;
    };
    description: StringConstructor;
    disabled: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    legend: {
        type: StringConstructor;
        required: true;
    };
    description: StringConstructor;
    disabled: BooleanConstructor;
}>> & Readonly<{}>, {
    disabled: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const FileUpload: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<readonly File[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly File[]>;
        default: undefined;
    };
    accept: PropType<string | readonly string[]>;
    multiple: BooleanConstructor;
    maxFiles: NumberConstructor;
    maxSize: NumberConstructor;
    minSize: NumberConstructor;
    validate: PropType<(file: File) => string | undefined>;
    directory: BooleanConstructor;
    capture: PropType<"user" | "environment">;
    variant: {
        type: PropType<"dropzone" | "button">;
        default: string;
    };
    list: {
        type: BooleanConstructor;
        default: boolean;
    };
    preview: {
        type: BooleanConstructor;
        default: boolean;
    };
    fileStatus: PropType<(file: File) => FileStatus | undefined>;
    description: StringConstructor;
    name: StringConstructor;
    form: StringConstructor;
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: PropType<Partial<FileUploadMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: File[]) => true;
    reject: (_rejected: readonly RejectedFile[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<readonly File[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly File[]>;
        default: undefined;
    };
    accept: PropType<string | readonly string[]>;
    multiple: BooleanConstructor;
    maxFiles: NumberConstructor;
    maxSize: NumberConstructor;
    minSize: NumberConstructor;
    validate: PropType<(file: File) => string | undefined>;
    directory: BooleanConstructor;
    capture: PropType<"user" | "environment">;
    variant: {
        type: PropType<"dropzone" | "button">;
        default: string;
    };
    list: {
        type: BooleanConstructor;
        default: boolean;
    };
    preview: {
        type: BooleanConstructor;
        default: boolean;
    };
    fileStatus: PropType<(file: File) => FileStatus | undefined>;
    description: StringConstructor;
    name: StringConstructor;
    form: StringConstructor;
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: PropType<Partial<FileUploadMessages>>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: File[]) => any;
    onReject?: (_rejected: readonly RejectedFile[]) => any;
}>, {
    list: boolean;
    defaultValue: readonly File[];
    disabled: boolean | undefined;
    required: boolean | undefined;
    variant: "button" | "dropzone";
    multiple: boolean;
    preview: boolean;
    directory: boolean;
    modelValue: readonly File[];
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const FloatingPanel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    description: StringConstructor;
    defaultPlace: PropType<Partial<FloatingPlace>>;
    resizable: {
        type: BooleanConstructor;
        default: undefined;
    };
    minWidth: NumberConstructor;
    minHeight: NumberConstructor;
    messages: PropType<Partial<FloatingPanelMessages>>;
    initialFocus: PropType<import("@flowact/ui").FocusTarget>;
    finalFocus: PropType<import("@flowact/ui").FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean, _details: OpenChangeDetails) => true;
    placeChangeEnd: (_place: FloatingPlace) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    title: {
        type: StringConstructor;
        required: true;
    };
    description: StringConstructor;
    defaultPlace: PropType<Partial<FloatingPlace>>;
    resizable: {
        type: BooleanConstructor;
        default: undefined;
    };
    minWidth: NumberConstructor;
    minHeight: NumberConstructor;
    messages: PropType<Partial<FloatingPanelMessages>>;
    initialFocus: PropType<import("@flowact/ui").FocusTarget>;
    finalFocus: PropType<import("@flowact/ui").FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean, _details: OpenChangeDetails) => any;
    onPlaceChangeEnd?: (_place: FloatingPlace) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    resizable: boolean;
}, OverlaySlots, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Form: new <Output = FormValues>(props: FormProps<Output> & {} & import("vue").VNodeProps & import("vue").AllowedComponentProps & import("vue").ComponentCustomProps) => import("vue").CreateComponentPublicInstanceWithMixins<FormProps<Output> & {}, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, import("vue").PublicProps, {}, false, {}, SlotsType<{
    default?: (state: {
        busy: boolean;
    }) => unknown;
}>, {}, {}, string, {}, any, import("vue").ComponentProvideOptions, {
    P: {};
    B: {};
    D: {};
    C: {};
    M: {};
    Defaults: {};
}, FormProps<Output> & {}, {}, {}, {}, {}, {}>;

export declare const Heading: import("./part.ts").PartComponent<{
    size?: 1 | 2 | 3 | 4;
}>;

export declare const HoverCard: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    delay: NumberConstructor;
    closeDelay: NumberConstructor;
    arrow: BooleanConstructor;
    disabled: BooleanConstructor;
    side: import("vue").PropType<import("@flowact/ui").OverlaySide>;
    align: import("vue").PropType<import("@flowact/ui").OverlayAlign>;
    sideOffset: NumberConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    delay: NumberConstructor;
    closeDelay: NumberConstructor;
    arrow: BooleanConstructor;
    disabled: BooleanConstructor;
    side: import("vue").PropType<import("@flowact/ui").OverlaySide>;
    align: import("vue").PropType<import("@flowact/ui").OverlayAlign>;
    sideOffset: NumberConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean) => any;
}>, {
    open: boolean;
    arrow: boolean;
    defaultOpen: boolean;
    disabled: boolean;
}, MaybeSlots<{
    trigger: TriggerSlot;
    default: object;
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Icon: import("./part.ts").PartComponent<{
    size?: "sm" | "md" | "lg" | "xl";
    label?: string;
    flip?: boolean;
}>;

export declare const IconButton: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    tone: PropType<"danger">;
    type: PropType<"button" | "submit" | "reset">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, "press"[], "press", import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    tone: PropType<"danger">;
    type: PropType<"button" | "submit" | "reset">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
}>> & Readonly<{
    onPress?: (...args: any[]) => any;
}>, {
    disabled: boolean;
    loading: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type IconSource = string | Component;

export declare const Image: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    src: {
        type: StringConstructor;
        required: true;
    };
    alt: {
        type: StringConstructor;
        required: true;
    };
    fallbackSrc: StringConstructor;
    ratio: PropType<NonNullable<ImageProps["ratio"]>>;
    fit: PropType<NonNullable<ImageProps["fit"]>>;
    shape: PropType<NonNullable<ImageProps["shape"]>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    src: {
        type: StringConstructor;
        required: true;
    };
    alt: {
        type: StringConstructor;
        required: true;
    };
    fallbackSrc: StringConstructor;
    ratio: PropType<NonNullable<ImageProps["ratio"]>>;
    fit: PropType<NonNullable<ImageProps["fit"]>>;
    shape: PropType<NonNullable<ImageProps["shape"]>>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Indicator: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    count: (StringConstructor | NumberConstructor)[];
    max: NumberConstructor;
    showZero: BooleanConstructor;
    tone: PropType<Tone>;
    size: PropType<"sm" | "md">;
    position: PropType<NonNullable<IndicatorProps["position"]>>;
    shape: PropType<"square" | "circle">;
    visible: {
        type: BooleanConstructor;
        default: boolean;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    count: (StringConstructor | NumberConstructor)[];
    max: NumberConstructor;
    showZero: BooleanConstructor;
    tone: PropType<Tone>;
    size: PropType<"sm" | "md">;
    position: PropType<NonNullable<IndicatorProps["position"]>>;
    shape: PropType<"square" | "circle">;
    visible: {
        type: BooleanConstructor;
        default: boolean;
    };
}>> & Readonly<{}>, {
    visible: boolean;
    showZero: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Input: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    size: PropType<FieldSize>;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    size: PropType<FieldSize>;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    invalid: boolean;
    defaultValue: string | undefined;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    modelValue: string | undefined;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const InputClear: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    messages: PropType<Partial<InputClearMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    messages: PropType<Partial<InputClearMessages>>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const InputGroup: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    size: PropType<FieldSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    size: PropType<FieldSize>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const InputGroupAddon: import("./part.ts").PartComponent<{
    block?: boolean;
    variant?: "plain" | "solid";
}>;

export declare const Item: import("./part.ts").PartComponent<{
    variant?: "plain" | "outline" | "muted";
    size?: "xs" | "sm" | "md";
}>;

export declare const ItemActions: import("./part.ts").PartComponent<object>;

export declare const ItemContent: import("./part.ts").PartComponent<object>;

export declare const ItemDescription: import("./part.ts").PartComponent<object>;

export declare const ItemFooter: import("./part.ts").PartComponent<object>;

export declare const ItemHeader: import("./part.ts").PartComponent<object>;

export declare const ItemLink: import("./part.ts").PartComponent<object>;

export declare const ItemList: import("./part.ts").PartComponent<{
    divided?: boolean;
}>;

export declare const ItemMedia: import("./part.ts").PartComponent<{
    variant?: "plain" | "icon" | "image";
}>;

export declare const ItemTitle: import("./part.ts").PartComponent<object>;

export declare const Kbd: import("./part.ts").PartComponent<object>;

export declare const KbdGroup: import("./part.ts").PartComponent<object>;

export declare const Label: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    required: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    required: BooleanConstructor;
}>> & Readonly<{}>, {
    required: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Link: import("./part.ts").PartComponent<{
    underline?: "always" | "hover" | "none";
}>;

export declare const Marker: import("./part.ts").PartComponent<{
    variant?: "plain" | "border";
    tone?: "primary" | "danger";
    live?: "polite" | "assertive";
}>;

export declare const MaskedInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    mask: {
        type: StringConstructor;
        required: true;
    };
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    size: PropType<FieldSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    mask: {
        type: StringConstructor;
        required: true;
    };
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    size: PropType<FieldSize>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    invalid: boolean;
    defaultValue: string | undefined;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    modelValue: string | undefined;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Mention: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly Item[]>;
        required: true;
    };
    trigger: StringConstructor;
    loading: BooleanConstructor;
    messages: PropType<Partial<MentionMessages>>;
    onSearch: PropType<(query: string) => void>;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    autoResize: BooleanConstructor;
    minRows: NumberConstructor;
    maxRows: NumberConstructor;
    resize: PropType<"none" | "vertical">;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
    mention: (_item: Item) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly Item[]>;
        required: true;
    };
    trigger: StringConstructor;
    loading: BooleanConstructor;
    messages: PropType<Partial<MentionMessages>>;
    onSearch: PropType<(query: string) => void>;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    autoResize: BooleanConstructor;
    minRows: NumberConstructor;
    maxRows: NumberConstructor;
    resize: PropType<"none" | "vertical">;
}>> & Readonly<{
    onMention?: (_item: Item) => any;
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    invalid: boolean;
    autoResize: boolean;
    defaultValue: string | undefined;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    loading: boolean;
    modelValue: string | undefined;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Menubar: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    menus: {
        type: PropType<readonly MenubarMenu[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    orientation: PropType<"horizontal" | "vertical">;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    linkAs: PropType<Component>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    select: (_value: string, _item: MenuActionEntry) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    menus: {
        type: PropType<readonly MenubarMenu[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    orientation: PropType<"horizontal" | "vertical">;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    linkAs: PropType<Component>;
}>> & Readonly<{
    onSelect?: (_value: string, _item: MenuActionEntry) => any;
}>, {
    disabled: boolean;
    loop: boolean;
}, MaybeSlots<{
    item: {
        item: MenuItemContent;
    };
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Message: import("./part.ts").PartComponent<{
    side?: import("@flowact/ui").Side;
    turn?: boolean;
    busy?: boolean;
}>;

export declare const MessageActions: import("./part.ts").PartComponent<{
    reveal?: "hover" | "always";
}>;

export declare const MessageAvatar: import("./part.ts").PartComponent<{
    align?: import("@flowact/ui").Side;
}>;

export declare const MessageContent: import("./part.ts").PartComponent<object>;

export declare const MessageFooter: import("./part.ts").PartComponent<object>;

export declare const MessageGroup: import("./part.ts").PartComponent<{
    turn?: boolean;
}>;

export declare const MessageHeader: import("./part.ts").PartComponent<object>;

export declare const MessageName: import("./part.ts").PartComponent<object>;

export declare const MessageScroller: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    follow: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<MessageScrollerMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    reachStart: () => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    follow: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<MessageScrollerMessages>>;
}>> & Readonly<{
    onReachStart?: () => any;
}>, {
    follow: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const MessageStatus: import("./part.ts").PartComponent<{
    tone?: "danger";
    live?: "polite" | "assertive";
}>;

export declare const MessageTime: import("./part.ts").PartComponent<object>;

export declare const MonthPicker: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    unit: PropType<"month" | "quarter">;
    isMonthDisabled: PropType<(month: string) => boolean>;
    placeholder: StringConstructor;
    messages: PropType<Partial<MonthMessages>>;
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    min: StringConstructor;
    max: StringConstructor;
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    locale: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string | null) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    unit: PropType<"month" | "quarter">;
    isMonthDisabled: PropType<(month: string) => boolean>;
    placeholder: StringConstructor;
    messages: PropType<Partial<MonthMessages>>;
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    min: StringConstructor;
    max: StringConstructor;
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    locale: StringConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string | null) => any;
}>, {
    defaultValue: string | null;
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    clearable: boolean;
    modelValue: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const NativeSelect: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<NativeSelectProps["items"]>;
        required: true;
    };
    modelValue: StringConstructor;
    defaultValue: StringConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
    disabled: BooleanConstructor;
    required: BooleanConstructor;
    invalid: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<NativeSelectProps["items"]>;
        required: true;
    };
    modelValue: StringConstructor;
    defaultValue: StringConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
    disabled: BooleanConstructor;
    required: BooleanConstructor;
    invalid: BooleanConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    invalid: boolean;
    disabled: boolean;
    required: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type NavigationLink = Link<IconSource>;

export declare const NavigationMenu: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly NavigationMenuItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<string | null>;
        default: undefined;
    };
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    collapseBelow: {
        type: NumberConstructor;
        default: number;
    };
    openOnHover: {
        type: BooleanConstructor;
        default: boolean;
    };
    delay: NumberConstructor;
    closeDelay: NumberConstructor;
    align: PropType<"start" | "center" | "end">;
    indicator: BooleanConstructor;
    messages: PropType<Partial<NavigationMenuMessages>>;
    linkAs: PropType<Component>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    navigate: (_value: string, _event: Event) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly NavigationMenuItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<string | null>;
        default: undefined;
    };
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    collapseBelow: {
        type: NumberConstructor;
        default: number;
    };
    openOnHover: {
        type: BooleanConstructor;
        default: boolean;
    };
    delay: NumberConstructor;
    closeDelay: NumberConstructor;
    align: PropType<"start" | "center" | "end">;
    indicator: BooleanConstructor;
    messages: PropType<Partial<NavigationMenuMessages>>;
    linkAs: PropType<Component>;
}>> & Readonly<{
    onNavigate?: (_value: string, _event: Event) => any;
}>, {
    value: string | null;
    orientation: "horizontal" | "vertical";
    openOnHover: boolean;
    indicator: boolean;
    collapseBelow: number;
}, MaybeSlots<{
    panel: {
        item: NavigationMenuItem;
    };
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type NavigationMenuItem = Item<IconSource>;

export declare const NavigationMenuLink: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    href: {
        type: StringConstructor;
        required: true;
    };
    value: StringConstructor;
    label: StringConstructor;
    description: StringConstructor;
    icon: PropType<IconSource>;
    target: StringConstructor;
    as: PropType<Component>;
    top: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    href: {
        type: StringConstructor;
        required: true;
    };
    value: StringConstructor;
    label: StringConstructor;
    description: StringConstructor;
    icon: PropType<IconSource>;
    target: StringConstructor;
    as: PropType<Component>;
    top: BooleanConstructor;
}>> & Readonly<{}>, {
    top: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const NumberInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<NumberInputMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    min: NumberConstructor;
    max: NumberConstructor;
    step: NumberConstructor;
    largeStep: NumberConstructor;
    format: PropType<Intl.NumberFormatOptions>;
    locale: StringConstructor;
    prefix: StringConstructor;
    suffix: StringConstructor;
    stepper: {
        type: PropType<NonNullable<NumberInputProps["stepper"]>>;
        default: string;
    };
    wheel: BooleanConstructor;
    size: PropType<FieldSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: number | null) => true;
    changeEnd: (_value: number | null) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<NumberInputMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    min: NumberConstructor;
    max: NumberConstructor;
    step: NumberConstructor;
    largeStep: NumberConstructor;
    format: PropType<Intl.NumberFormatOptions>;
    locale: StringConstructor;
    prefix: StringConstructor;
    suffix: StringConstructor;
    stepper: {
        type: PropType<NonNullable<NumberInputProps["stepper"]>>;
        default: string;
    };
    wheel: BooleanConstructor;
    size: PropType<FieldSize>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: number | null) => any;
    onChangeEnd?: (_value: number | null) => any;
}>, {
    invalid: boolean;
    wheel: boolean;
    defaultValue: number | null;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    stepper: NonNullable<"none" | "stacked" | "sides" | undefined>;
    modelValue: number | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const OtpInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: StringConstructor;
    defaultValue: StringConstructor;
    length: NumberConstructor;
    groups: PropType<readonly number[]>;
    separator: StringConstructor;
    pattern: PropType<NonNullable<OtpInputProps["pattern"]>>;
    masked: BooleanConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
    autoComplete: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
    complete: (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: StringConstructor;
    defaultValue: StringConstructor;
    length: NumberConstructor;
    groups: PropType<readonly number[]>;
    separator: StringConstructor;
    pattern: PropType<NonNullable<OtpInputProps["pattern"]>>;
    masked: BooleanConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
    autoComplete: StringConstructor;
}>> & Readonly<{
    onComplete?: (_value: string) => any;
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    invalid: boolean;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    masked: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Pagination: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    page: {
        type: NumberConstructor;
        default: undefined;
    };
    defaultPage: NumberConstructor;
    total: NumberConstructor;
    pageSize: NumberConstructor;
    pageCount: NumberConstructor;
    siblings: {
        type: NumberConstructor;
        default: number;
    };
    boundaries: {
        type: NumberConstructor;
        default: number;
    };
    showEnds: BooleanConstructor;
    iconOnly: BooleanConstructor;
    getHref: PropType<(page: number) => string>;
    linkAs: PropType<Component>;
    size: PropType<ButtonSize>;
    disabled: BooleanConstructor;
    messages: PropType<Partial<PaginationMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    navigate: (_page: number, _event: Event) => true;
    'update:page': (_page: number) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    page: {
        type: NumberConstructor;
        default: undefined;
    };
    defaultPage: NumberConstructor;
    total: NumberConstructor;
    pageSize: NumberConstructor;
    pageCount: NumberConstructor;
    siblings: {
        type: NumberConstructor;
        default: number;
    };
    boundaries: {
        type: NumberConstructor;
        default: number;
    };
    showEnds: BooleanConstructor;
    iconOnly: BooleanConstructor;
    getHref: PropType<(page: number) => string>;
    linkAs: PropType<Component>;
    size: PropType<ButtonSize>;
    disabled: BooleanConstructor;
    messages: PropType<Partial<PaginationMessages>>;
}>> & Readonly<{
    onNavigate?: (_page: number, _event: Event) => any;
    "onUpdate:page"?: (_page: number) => any;
}>, {
    disabled: boolean;
    page: number;
    siblings: number;
    boundaries: number;
    showEnds: boolean;
    iconOnly: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const PasswordInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    size: PropType<FieldSize>;
    name: StringConstructor;
    autoComplete: PropType<"current-password" | "new-password" | "off">;
    visible: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    defaultVisible: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: PropType<Partial<PasswordInputMessages>>;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
    'update:visible': (_visible: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    size: PropType<FieldSize>;
    name: StringConstructor;
    autoComplete: PropType<"current-password" | "new-password" | "off">;
    visible: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    defaultVisible: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: PropType<Partial<PasswordInputMessages>>;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
    "onUpdate:visible"?: (_visible: boolean) => any;
}>, {
    invalid: boolean;
    visible: boolean | undefined;
    defaultVisible: boolean | undefined;
    defaultValue: string | undefined;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    modelValue: string | undefined;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Popover: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    title: StringConstructor;
    description: StringConstructor;
    arrow: BooleanConstructor;
    anchor: PropType<OverlayAnchor>;
    width: PropType<"trigger">;
    modal: BooleanConstructor;
    closeButton: BooleanConstructor;
    messages: PropType<Partial<CloseMessages>>;
    side: PropType<OverlaySide>;
    align: PropType<OverlayAlign>;
    sideOffset: NumberConstructor;
    initialFocus: PropType<import("@flowact/ui").FocusTarget>;
    finalFocus: PropType<import("@flowact/ui").FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean, _details: OpenChangeDetails) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    title: StringConstructor;
    description: StringConstructor;
    arrow: BooleanConstructor;
    anchor: PropType<OverlayAnchor>;
    width: PropType<"trigger">;
    modal: BooleanConstructor;
    closeButton: BooleanConstructor;
    messages: PropType<Partial<CloseMessages>>;
    side: PropType<OverlaySide>;
    align: PropType<OverlayAlign>;
    sideOffset: NumberConstructor;
    initialFocus: PropType<import("@flowact/ui").FocusTarget>;
    finalFocus: PropType<import("@flowact/ui").FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean, _details: OpenChangeDetails) => any;
}>, {
    open: boolean;
    arrow: boolean;
    defaultOpen: boolean;
    closeButton: boolean;
    modal: boolean;
}, MaybeSlots<{
    trigger: TriggerSlot;
    default: {
        close: () => void;
    };
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Progress: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<number | null>;
        default: null;
    };
    max: NumberConstructor;
    tone: PropType<Tone>;
    size: PropType<"sm" | "md">;
    hideLabel: BooleanConstructor;
    showValue: BooleanConstructor;
    formatValue: PropType<(value: number | null, max: number) => string>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<number | null>;
        default: null;
    };
    max: NumberConstructor;
    tone: PropType<Tone>;
    size: PropType<"sm" | "md">;
    hideLabel: BooleanConstructor;
    showValue: BooleanConstructor;
    formatValue: PropType<(value: number | null, max: number) => string>;
}>> & Readonly<{}>, {
    value: number | null;
    hideLabel: boolean;
    showValue: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ProgressCircle: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<number | null>;
        default: null;
    };
    max: NumberConstructor;
    tone: PropType<Tone>;
    size: PropType<NonNullable<ProgressCircleProps["size"]>>;
    thickness: NumberConstructor;
    showValue: BooleanConstructor;
    formatValue: PropType<(value: number | null, max: number) => string>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<number | null>;
        default: null;
    };
    max: NumberConstructor;
    tone: PropType<Tone>;
    size: PropType<NonNullable<ProgressCircleProps["size"]>>;
    thickness: NumberConstructor;
    showValue: BooleanConstructor;
    formatValue: PropType<(value: number | null, max: number) => string>;
}>> & Readonly<{}>, {
    value: number | null;
    showValue: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const PromptInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    modelValue: StringConstructor;
    defaultValue: StringConstructor;
    busy: BooleanConstructor;
    submitOn: PropType<"enter" | "mod+enter">;
    placeholder: StringConstructor;
    name: StringConstructor;
    disabled: BooleanConstructor;
    minRows: NumberConstructor;
    maxRows: NumberConstructor;
    attach: BooleanConstructor;
    files: PropType<readonly File[]>;
    defaultFiles: PropType<readonly File[]>;
    accept: PropType<string | readonly string[]>;
    maxFiles: NumberConstructor;
    maxSize: NumberConstructor;
    onSubmit: PropType<NonNullable<PromptInputProps["onSubmit"]>>;
    fileStatus: PropType<NonNullable<PromptInputProps["fileStatus"]>>;
    messages: PropType<Partial<PromptInputMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
    'update:files': (_files: File[]) => true;
    stop: () => true;
    reject: (_rejected: readonly RejectedFile[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    modelValue: StringConstructor;
    defaultValue: StringConstructor;
    busy: BooleanConstructor;
    submitOn: PropType<"enter" | "mod+enter">;
    placeholder: StringConstructor;
    name: StringConstructor;
    disabled: BooleanConstructor;
    minRows: NumberConstructor;
    maxRows: NumberConstructor;
    attach: BooleanConstructor;
    files: PropType<readonly File[]>;
    defaultFiles: PropType<readonly File[]>;
    accept: PropType<string | readonly string[]>;
    maxFiles: NumberConstructor;
    maxSize: NumberConstructor;
    onSubmit: PropType<NonNullable<PromptInputProps["onSubmit"]>>;
    fileStatus: PropType<NonNullable<PromptInputProps["fileStatus"]>>;
    messages: PropType<Partial<PromptInputMessages>>;
}>> & Readonly<{
    onStop?: () => any;
    "onUpdate:modelValue"?: (_value: string) => any;
    "onUpdate:files"?: (_files: File[]) => any;
    onReject?: (_rejected: readonly RejectedFile[]) => any;
}>, {
    disabled: boolean;
    busy: boolean;
    attach: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Prose: import("./part.ts").PartComponent<object>;

export declare const Questionnaire: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    questions: {
        type: PropType<readonly Question[]>;
        required: true;
    };
    layout: PropType<"steps" | "all">;
    modelValue: PropType<QuestionnaireAnswers>;
    defaultValue: PropType<QuestionnaireAnswers>;
    step: StringConstructor;
    defaultStep: StringConstructor;
    errors: PropType<Readonly<Record<string, string | undefined>>>;
    shortcuts: PropType<"letters" | "numbers">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    messages: PropType<Partial<QuestionnaireMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_answers: QuestionnaireAnswers) => true;
    'update:step': (_name: string) => true;
    submit: (_answers: QuestionnaireAnswers) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    questions: {
        type: PropType<readonly Question[]>;
        required: true;
    };
    layout: PropType<"steps" | "all">;
    modelValue: PropType<QuestionnaireAnswers>;
    defaultValue: PropType<QuestionnaireAnswers>;
    step: StringConstructor;
    defaultStep: StringConstructor;
    errors: PropType<Readonly<Record<string, string | undefined>>>;
    shortcuts: PropType<"letters" | "numbers">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    messages: PropType<Partial<QuestionnaireMessages>>;
}>> & Readonly<{
    onSubmit?: (_answers: Readonly<Record<string, import("@flowact/ui").QuestionAnswer>>) => any;
    "onUpdate:modelValue"?: (_answers: Readonly<Record<string, import("@flowact/ui").QuestionAnswer>>) => any;
    "onUpdate:step"?: (_name: string) => any;
}>, {
    disabled: boolean;
    loading: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const RadioGroup: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    items: {
        type: PropType<readonly ChoiceItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: PropType<string | null>;
    orientation: PropType<"vertical" | "horizontal">;
}>, () => VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    items: {
        type: PropType<readonly ChoiceItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: PropType<string | null>;
    orientation: PropType<"vertical" | "horizontal">;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    modelValue: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Rating: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: PropType<Partial<RatingMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    icon: {
        type: PropType<IconSource>;
        default: string;
    };
    max: NumberConstructor;
    step: NumberConstructor;
    clearable: BooleanConstructor;
    size: PropType<"sm" | "md" | "lg">;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: number | null) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: PropType<Partial<RatingMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<number | null>;
        default: undefined;
    };
    icon: {
        type: PropType<IconSource>;
        default: string;
    };
    max: NumberConstructor;
    step: NumberConstructor;
    clearable: BooleanConstructor;
    size: PropType<"sm" | "md" | "lg">;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: number | null) => any;
}>, {
    defaultValue: number | null;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    icon: IconSource;
    clearable: boolean;
    modelValue: number | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Resizable: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    orientation: PropType<"horizontal" | "vertical">;
    sizes: PropType<readonly number[]>;
    defaultSizes: PropType<readonly number[]>;
    disabled: BooleanConstructor;
    step: NumberConstructor;
    largeStep: NumberConstructor;
    autoSaveId: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:sizes': (_sizes: number[]) => true;
    sizesChangeEnd: (_sizes: number[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    orientation: PropType<"horizontal" | "vertical">;
    sizes: PropType<readonly number[]>;
    defaultSizes: PropType<readonly number[]>;
    disabled: BooleanConstructor;
    step: NumberConstructor;
    largeStep: NumberConstructor;
    autoSaveId: StringConstructor;
}>> & Readonly<{
    "onUpdate:sizes"?: (_sizes: number[]) => any;
    onSizesChangeEnd?: (_sizes: number[]) => any;
}>, {
    disabled: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ResizableHandle: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    grip: BooleanConstructor;
    disabled: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    grip: BooleanConstructor;
    disabled: BooleanConstructor;
}>> & Readonly<{}>, {
    disabled: boolean;
    grip: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ResizablePanel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    id: StringConstructor;
    defaultSize: PropType<PanelSize>;
    minSize: PropType<PanelSize>;
    maxSize: PropType<PanelSize>;
    collapsible: BooleanConstructor;
    collapsedSize: PropType<PanelSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    id: StringConstructor;
    defaultSize: PropType<PanelSize>;
    minSize: PropType<PanelSize>;
    maxSize: PropType<PanelSize>;
    collapsible: BooleanConstructor;
    collapsedSize: PropType<PanelSize>;
}>> & Readonly<{}>, {
    collapsible: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ScrollArea: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    axis: PropType<NonNullable<ScrollAreaProps["axis"]>>;
    scrollbars: PropType<NonNullable<ScrollAreaProps["scrollbars"]>>;
    hideDelay: NumberConstructor;
    stickToEnd: BooleanConstructor;
    fade: BooleanConstructor;
    label: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    scroll: (_event: Event) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    axis: PropType<NonNullable<ScrollAreaProps["axis"]>>;
    scrollbars: PropType<NonNullable<ScrollAreaProps["scrollbars"]>>;
    hideDelay: NumberConstructor;
    stickToEnd: BooleanConstructor;
    fade: BooleanConstructor;
    label: StringConstructor;
}>> & Readonly<{
    onScroll?: (_event: Event) => any;
}>, {
    fade: boolean;
    stickToEnd: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const SearchInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: StringConstructor;
        default: undefined;
    };
    defaultValue: {
        type: StringConstructor;
        default: undefined;
    };
    size: PropType<FieldSize>;
    disabled: {
        type: BooleanConstructor;
        default: undefined;
    };
    readOnly: {
        type: BooleanConstructor;
        default: undefined;
    };
    required: {
        type: BooleanConstructor;
        default: undefined;
    };
    invalid: BooleanConstructor;
    delay: NumberConstructor;
    loading: BooleanConstructor;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<SearchMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
    search: (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: StringConstructor;
        default: undefined;
    };
    defaultValue: {
        type: StringConstructor;
        default: undefined;
    };
    size: PropType<FieldSize>;
    disabled: {
        type: BooleanConstructor;
        default: undefined;
    };
    readOnly: {
        type: BooleanConstructor;
        default: undefined;
    };
    required: {
        type: BooleanConstructor;
        default: undefined;
    };
    invalid: BooleanConstructor;
    delay: NumberConstructor;
    loading: BooleanConstructor;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    messages: PropType<Partial<SearchMessages>>;
}>> & Readonly<{
    onSearch?: (_value: string) => any;
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    invalid: boolean;
    defaultValue: string;
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    loading: boolean;
    clearable: boolean;
    modelValue: string;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Select: DefineSetupFnComponent<VueOne<SelectOneProps> | VueMany<SelectManyProps>>;

export declare const Separator: import("./part.ts").PartComponent<{
    orientation?: "horizontal" | "vertical";
    decorative?: boolean;
    dashed?: boolean;
}>;

export declare const Sheet: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    side: {
        type: PropType<SheetSide>;
        default: string;
    };
    title: {
        type: StringConstructor;
        required: true;
    };
    hideTitle: BooleanConstructor;
    description: StringConstructor;
    size: PropType<OverlaySize>;
    closeButton: {
        type: BooleanConstructor;
        default: undefined;
    };
    closeOnOutsidePress: {
        type: BooleanConstructor;
        default: undefined;
    };
    modal: {
        type: BooleanConstructor;
        default: undefined;
    };
    messages: PropType<Partial<CloseMessages>>;
    initialFocus: PropType<FocusTarget>;
    finalFocus: PropType<FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean, _details: OpenChangeDetails) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    side: {
        type: PropType<SheetSide>;
        default: string;
    };
    title: {
        type: StringConstructor;
        required: true;
    };
    hideTitle: BooleanConstructor;
    description: StringConstructor;
    size: PropType<OverlaySize>;
    closeButton: {
        type: BooleanConstructor;
        default: undefined;
    };
    closeOnOutsidePress: {
        type: BooleanConstructor;
        default: undefined;
    };
    modal: {
        type: BooleanConstructor;
        default: undefined;
    };
    messages: PropType<Partial<CloseMessages>>;
    initialFocus: PropType<FocusTarget>;
    finalFocus: PropType<FocusTarget>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean, _details: OpenChangeDetails) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    hideTitle: boolean;
    closeButton: boolean;
    closeOnOutsidePress: boolean;
    modal: boolean;
    side: SheetSide;
}, OverlaySlots, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Shimmer: import("./part.ts").PartComponent<object>;

export declare const Sidebar: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly SidebarEntry[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<string | null>;
        default: undefined;
    };
    side: {
        type: PropType<"start" | "end">;
        default: string;
    };
    variant: PropType<"plain" | "floating" | "inset">;
    collapse: PropType<"icon" | "hide" | "none">;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: boolean;
    };
    expanded: PropType<Readonly<Record<string, boolean>>>;
    defaultExpanded: PropType<Readonly<Record<string, boolean>>>;
    resizable: BooleanConstructor;
    width: NumberConstructor;
    defaultWidth: NumberConstructor;
    minWidth: NumberConstructor;
    maxWidth: NumberConstructor;
    sheetBelow: NumberConstructor;
    shortcut: {
        type: PropType<string | false>;
        default: undefined;
    };
    loading: BooleanConstructor;
    messages: PropType<Partial<SidebarMessages>>;
    linkAs: PropType<Component>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    navigate: (_value: string, _event: Event) => true;
    'update:open': (_open: boolean) => true;
    'update:expanded': (_expanded: Record<string, boolean>) => true;
    'update:width': (_width: number) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly SidebarEntry[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    value: {
        type: PropType<string | null>;
        default: undefined;
    };
    side: {
        type: PropType<"start" | "end">;
        default: string;
    };
    variant: PropType<"plain" | "floating" | "inset">;
    collapse: PropType<"icon" | "hide" | "none">;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: boolean;
    };
    expanded: PropType<Readonly<Record<string, boolean>>>;
    defaultExpanded: PropType<Readonly<Record<string, boolean>>>;
    resizable: BooleanConstructor;
    width: NumberConstructor;
    defaultWidth: NumberConstructor;
    minWidth: NumberConstructor;
    maxWidth: NumberConstructor;
    sheetBelow: NumberConstructor;
    shortcut: {
        type: PropType<string | false>;
        default: undefined;
    };
    loading: BooleanConstructor;
    messages: PropType<Partial<SidebarMessages>>;
    linkAs: PropType<Component>;
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean) => any;
    onNavigate?: (_value: string, _event: Event) => any;
    "onUpdate:expanded"?: (_expanded: Record<string, boolean>) => any;
    "onUpdate:width"?: (_width: number) => any;
}>, {
    value: string | null;
    open: boolean;
    defaultOpen: boolean;
    loading: boolean;
    side: "end" | "start";
    shortcut: string | false;
    resizable: boolean;
}, MaybeSlots<{
    default: object;
    header: SidebarState;
    footer: SidebarState;
    extra: SidebarState;
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type SidebarEntry = Entry<IconSource>;

export type SidebarGroup = Group<IconSource>;

export type SidebarItem = Item<IconSource>;

export declare const SidebarTrigger: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    side: PropType<"start" | "end">;
    label: StringConstructor;
    variant: {
        type: PropType<ButtonVariant>;
        default: string;
    };
    size: PropType<ButtonSize>;
    disabled: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}> | null, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, "press"[], "press", import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    side: PropType<"start" | "end">;
    label: StringConstructor;
    variant: {
        type: PropType<ButtonVariant>;
        default: string;
    };
    size: PropType<ButtonSize>;
    disabled: BooleanConstructor;
}>> & Readonly<{
    onPress?: (...args: any[]) => any;
}>, {
    disabled: boolean;
    variant: ButtonVariant;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Skeleton: import("./part.ts").PartComponent<{
    shape?: "text" | "circle";
    still?: boolean;
}>;

export declare const SkipLink: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    target: {
        type: StringConstructor;
        required: true;
    };
    messages: PropType<Partial<SkipLinkMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    target: {
        type: StringConstructor;
        required: true;
    };
    messages: PropType<Partial<SkipLinkMessages>>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Slider: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    messages: PropType<Partial<SliderMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<SliderValue>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<SliderValue>;
        default: undefined;
    };
    min: NumberConstructor;
    max: NumberConstructor;
    step: NumberConstructor;
    largeStep: NumberConstructor;
    minStepsBetween: NumberConstructor;
    orientation: PropType<"horizontal" | "vertical">;
    marks: PropType<readonly (number | SliderMark)[]>;
    valueLabel: PropType<NonNullable<SliderProps["valueLabel"]>>;
    format: PropType<NonNullable<SliderProps["format"]>>;
    locale: StringConstructor;
    thumbLabels: PropType<readonly string[]>;
    size: PropType<"sm" | "md">;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: never) => true;
    changeEnd: (_value: never) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    messages: PropType<Partial<SliderMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<SliderValue>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<SliderValue>;
        default: undefined;
    };
    min: NumberConstructor;
    max: NumberConstructor;
    step: NumberConstructor;
    largeStep: NumberConstructor;
    minStepsBetween: NumberConstructor;
    orientation: PropType<"horizontal" | "vertical">;
    marks: PropType<readonly (number | SliderMark)[]>;
    valueLabel: PropType<NonNullable<SliderProps["valueLabel"]>>;
    format: PropType<NonNullable<SliderProps["format"]>>;
    locale: StringConstructor;
    thumbLabels: PropType<readonly string[]>;
    size: PropType<"sm" | "md">;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: never) => any;
    onChangeEnd?: (_value: never) => any;
}>, {
    defaultValue: SliderValue;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    modelValue: SliderValue;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const SortableList: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly SortableItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    disabled: BooleanConstructor;
    messages: PropType<Partial<SortableListMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:items': (_items: any[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly SortableItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    disabled: BooleanConstructor;
    messages: PropType<Partial<SortableListMessages>>;
}>> & Readonly<{
    "onUpdate:items"?: (_items: any[]) => any;
}>, {
    disabled: boolean;
}, MaybeSlots<{
    default: {
        item: any;
        index: number;
    };
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Spinner: import("./part.ts").PartComponent<{
    size?: "sm" | "md" | "lg";
    label?: string;
}>;

export declare const SplitButton: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly MenuEntry[]>;
        required: true;
    };
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    tone: PropType<"danger">;
    type: PropType<"button" | "submit" | "reset">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    menuDisabled: BooleanConstructor;
    messages: PropType<Partial<SplitButtonMessages>>;
    side: PropType<import("@flowact/ui").OverlaySide>;
    align: PropType<import("@flowact/ui").OverlayAlign>;
    sideOffset: NumberConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    press: () => true;
    'update:open': (_open: boolean) => true;
    select: (_value: string, _item: MenuActionEntry) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly MenuEntry[]>;
        required: true;
    };
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
    tone: PropType<"danger">;
    type: PropType<"button" | "submit" | "reset">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    menuDisabled: BooleanConstructor;
    messages: PropType<Partial<SplitButtonMessages>>;
    side: PropType<import("@flowact/ui").OverlaySide>;
    align: PropType<import("@flowact/ui").OverlayAlign>;
    sideOffset: NumberConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    onSelect?: (_value: string, _item: MenuActionEntry) => any;
    onPress?: () => any;
    "onUpdate:open"?: (_open: boolean) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    disabled: boolean;
    loading: boolean;
    menuDisabled: boolean;
}, MaybeSlots<{
    default: object;
    item: {
        item: MenuItemContent;
    };
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Stack: import("./part.ts").PartComponent<{
    direction?: import("@flowact/ui").Responsive<"row" | "column">;
    gap?: import("@flowact/ui").Responsive<import("@flowact/ui").Gap>;
    align?: "start" | "center" | "end" | "baseline";
    justify?: "center" | "end" | "between";
    wrap?: boolean;
}>;

export declare const Stat: import("./part.ts").PartComponent<{
    size?: "sm" | "md" | "lg";
}>;

export declare const StatChange: import("./part.ts").PartComponent<{
    direction?: "up" | "down";
    tone?: "success" | "danger";
}>;

export declare const StatDescription: import("./part.ts").PartComponent<object>;

export declare const StatLabel: import("./part.ts").PartComponent<object>;

export declare const StatUnit: import("./part.ts").PartComponent<object>;

export declare const StatValue: import("./part.ts").PartComponent<object>;

export type StepItem = Item<IconSource>;

export declare const StepPanel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    value: {
        type: StringConstructor;
        required: true;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    value: {
        type: StringConstructor;
        required: true;
    };
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Stepper: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly StepItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: StringConstructor;
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    linear: {
        type: BooleanConstructor;
        default: boolean;
    };
    clickable: {
        type: BooleanConstructor;
        default: boolean;
    };
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    size: PropType<"sm" | "md" | "lg">;
    labelPlacement: PropType<"end" | "bottom">;
    controls: BooleanConstructor;
    keepMounted: BooleanConstructor;
    messages: PropType<Partial<StepperMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly StepItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: StringConstructor;
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    linear: {
        type: BooleanConstructor;
        default: boolean;
    };
    clickable: {
        type: BooleanConstructor;
        default: boolean;
    };
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    size: PropType<"sm" | "md" | "lg">;
    labelPlacement: PropType<"end" | "bottom">;
    controls: BooleanConstructor;
    keepMounted: BooleanConstructor;
    messages: PropType<Partial<StepperMessages>>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    orientation: "horizontal" | "vertical";
    loop: boolean;
    keepMounted: boolean;
    linear: boolean;
    clickable: boolean;
    controls: boolean;
    modelValue: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Switch: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    modelValue: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultChecked: {
        type: BooleanConstructor;
        default: undefined;
    };
    value: StringConstructor;
    icons: {
        type: PropType<boolean | SwitchIcons>;
        default: boolean;
    };
    loading: BooleanConstructor;
}>, () => VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_checked: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    description: StringConstructor;
    size: PropType<ChoiceSize>;
    variant: PropType<ChoiceVariant>;
    name: StringConstructor;
    form: StringConstructor;
    required: BooleanConstructor;
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    modelValue: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultChecked: {
        type: BooleanConstructor;
        default: undefined;
    };
    value: StringConstructor;
    icons: {
        type: PropType<boolean | SwitchIcons>;
        default: boolean;
    };
    loading: BooleanConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_checked: boolean) => any;
}>, {
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    loading: boolean;
    icons: boolean | SwitchIcons;
    defaultChecked: boolean;
    modelValue: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type TabItem = Item<IconSource>;

export declare const TabNav: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    variant: PropType<"pill" | "underline">;
    size: PropType<"sm" | "md">;
    items: {
        type: PropType<readonly TabNavItem[]>;
        required: true;
    };
    value: {
        type: PropType<string | null>;
        default: null;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    navigate: (_value: string, _event: MouseEvent) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    variant: PropType<"pill" | "underline">;
    size: PropType<"sm" | "md">;
    items: {
        type: PropType<readonly TabNavItem[]>;
        required: true;
    };
    value: {
        type: PropType<string | null>;
        default: null;
    };
}>> & Readonly<{
    onNavigate?: (_value: string, _event: MouseEvent) => any;
}>, {
    value: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type TabNavItem = NavItem<IconSource>;

export declare const TabPanel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    value: {
        type: StringConstructor;
        required: true;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    value: {
        type: StringConstructor;
        required: true;
    };
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Table: import("./part.ts").PartComponent<{
    size?: "sm" | "md";
    sticky?: boolean;
}>;

export declare const TableBody: import("./part.ts").PartComponent<object>;

export declare const TableCaption: import("./part.ts").PartComponent<object>;

export declare const TableCell: import("./part.ts").PartComponent<{
    align?: "start" | "center" | "end";
}>;

export declare const TableFooter: import("./part.ts").PartComponent<object>;

export declare const TableHead: import("./part.ts").PartComponent<{
    align?: "start" | "center" | "end";
} & {
    sort?: "ascending" | "descending" | "none";
}>;

export declare const TableHeader: import("./part.ts").PartComponent<object>;

export declare const TableOfContents: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    target: PropType<string | HTMLElement>;
    headings: StringConstructor;
    items: PropType<readonly ContentsItem[]>;
    offset: NumberConstructor;
    label: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    navigate: (_id: string, _event: MouseEvent) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    target: PropType<string | HTMLElement>;
    headings: StringConstructor;
    items: PropType<readonly ContentsItem[]>;
    offset: NumberConstructor;
    label: StringConstructor;
}>> & Readonly<{
    onNavigate?: (_id: string, _event: MouseEvent) => any;
}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TableRow: import("./part.ts").PartComponent<{
    selected?: boolean;
}>;

export declare const TableScroll: import("./part.ts").PartComponent<{
    label?: string;
}>;

export declare const Tabs: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    variant: PropType<"pill" | "underline">;
    size: PropType<"sm" | "md">;
    items: {
        type: PropType<readonly TabItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: StringConstructor;
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    activation: {
        type: PropType<"automatic" | "manual">;
        default: string;
    };
    keepMounted: BooleanConstructor;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    variant: PropType<"pill" | "underline">;
    size: PropType<"sm" | "md">;
    items: {
        type: PropType<readonly TabItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: StringConstructor;
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    activation: {
        type: PropType<"automatic" | "manual">;
        default: string;
    };
    keepMounted: BooleanConstructor;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    orientation: "horizontal" | "vertical";
    loop: boolean;
    activation: "manual" | "automatic";
    keepMounted: boolean;
    modelValue: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Tag: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    icon: PropType<IconSource>;
    tone: PropType<Tone>;
    variant: PropType<"solid" | "soft" | "outline">;
    size: PropType<"sm" | "md" | "lg">;
    removable: BooleanConstructor;
    selectable: BooleanConstructor;
    selected: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultSelected: {
        type: BooleanConstructor;
        default: undefined;
    };
    disabled: BooleanConstructor;
    messages: PropType<Partial<TagMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    remove: () => true;
    'update:selected': (_selected: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    icon: PropType<IconSource>;
    tone: PropType<Tone>;
    variant: PropType<"solid" | "soft" | "outline">;
    size: PropType<"sm" | "md" | "lg">;
    removable: BooleanConstructor;
    selectable: BooleanConstructor;
    selected: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultSelected: {
        type: BooleanConstructor;
        default: undefined;
    };
    disabled: BooleanConstructor;
    messages: PropType<Partial<TagMessages>>;
}>> & Readonly<{
    onRemove?: () => any;
    "onUpdate:selected"?: (_selected: boolean) => any;
}>, {
    disabled: boolean;
    selected: boolean;
    removable: boolean;
    selectable: boolean;
    defaultSelected: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TagsInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<TagsInputMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    separators: PropType<readonly string[]>;
    max: NumberConstructor;
    duplicates: BooleanConstructor;
    validate: PropType<(tag: string) => boolean | string>;
    addOnBlur: {
        type: BooleanConstructor;
        default: boolean;
    };
    clearable: BooleanConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<TagsInputMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    separators: PropType<readonly string[]>;
    max: NumberConstructor;
    duplicates: BooleanConstructor;
    validate: PropType<(tag: string) => boolean | string>;
    addOnBlur: {
        type: BooleanConstructor;
        default: boolean;
    };
    clearable: BooleanConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string[]) => any;
}>, {
    invalid: boolean;
    defaultValue: readonly string[];
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    clearable: boolean;
    duplicates: boolean;
    addOnBlur: boolean;
    modelValue: readonly string[];
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Text: import("./part.ts").PartComponent<{
    size?: "xs" | "sm" | "md" | "lg";
    tone?: "muted" | "danger";
    weight?: "medium" | "bold";
    clamp?: 1 | 2 | 3 | 4 | 5 | 6;
}>;

export declare const Textarea: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    autoResize: BooleanConstructor;
    minRows: NumberConstructor;
    maxRows: NumberConstructor;
    resize: PropType<"none" | "vertical">;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    autoResize: BooleanConstructor;
    minRows: NumberConstructor;
    maxRows: NumberConstructor;
    resize: PropType<"none" | "vertical">;
    modelValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | undefined>;
        default: undefined;
    };
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string) => any;
}>, {
    invalid: boolean;
    autoResize: boolean;
    defaultValue: string | undefined;
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    modelValue: string | undefined;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TileLayout: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly TileItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    layout: PropType<readonly TilePlace[]>;
    defaultLayout: PropType<readonly TilePlace[]>;
    columns: NumberConstructor;
    rowHeight: NumberConstructor;
    readOnly: BooleanConstructor;
    messages: PropType<Partial<TileLayoutMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:layout': (_layout: TilePlace[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly TileItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    layout: PropType<readonly TilePlace[]>;
    defaultLayout: PropType<readonly TilePlace[]>;
    columns: NumberConstructor;
    rowHeight: NumberConstructor;
    readOnly: BooleanConstructor;
    messages: PropType<Partial<TileLayoutMessages>>;
}>> & Readonly<{
    "onUpdate:layout"?: (_layout: TilePlace[]) => any;
}>, {
    readOnly: boolean;
}, MaybeSlots<{
    default: {
        item: any;
    };
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TimePicker: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    isTimeDisabled: PropType<(time: string) => boolean>;
    messages: PropType<Partial<TimeMessages>>;
    step: NumberConstructor;
    seconds: BooleanConstructor;
    hourCycle: PropType<12 | 24>;
    picker: {
        type: PropType<"list" | "clock" | false>;
        default: "list";
    };
    presets: PropType<readonly PickerPreset<string | null>[]>;
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    min: StringConstructor;
    max: StringConstructor;
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    locale: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string | null) => boolean;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    isTimeDisabled: PropType<(time: string) => boolean>;
    messages: PropType<Partial<TimeMessages>>;
    step: NumberConstructor;
    seconds: BooleanConstructor;
    hourCycle: PropType<12 | 24>;
    picker: {
        type: PropType<"list" | "clock" | false>;
        default: "list";
    };
    presets: PropType<readonly PickerPreset<string | null>[]>;
    modelValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<string | null>;
        default: undefined;
    };
    min: StringConstructor;
    max: StringConstructor;
    size: PropType<"sm" | "md" | "lg">;
    clearable: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    readOnly: BooleanConstructor;
    required: BooleanConstructor;
    name: StringConstructor;
    locale: StringConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string | null) => any;
}>, {
    defaultValue: string | null;
    disabled: boolean;
    readOnly: boolean;
    required: boolean;
    clearable: boolean;
    picker: false | "list" | "clock";
    seconds: boolean;
    modelValue: string | null;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type ToastContent = string | VNode;

export declare const Toaster: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    toaster: {
        type: PropType<ToastApi<ToastContent>>;
        default: undefined;
    };
    position: PropType<ToastPosition>;
    limit: {
        type: NumberConstructor;
        default: number;
    };
    expanded: BooleanConstructor;
    shortcut: {
        type: PropType<string | false>;
        default: undefined;
    };
    messages: PropType<Partial<ToastMessages>>;
}>, () => VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    toaster: {
        type: PropType<ToastApi<ToastContent>>;
        default: undefined;
    };
    position: PropType<ToastPosition>;
    limit: {
        type: NumberConstructor;
        default: number;
    };
    expanded: BooleanConstructor;
    shortcut: {
        type: PropType<string | false>;
        default: undefined;
    };
    messages: PropType<Partial<ToastMessages>>;
}>> & Readonly<{}>, {
    expanded: boolean;
    shortcut: string | false;
    limit: number;
    toaster: ToastApi<ToastContent>;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Toggle: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultPressed: {
        type: BooleanConstructor;
        default: undefined;
    };
    variant: PropType<ToggleVariant>;
    size: PropType<ToggleSize>;
    disabled: BooleanConstructor;
    label: StringConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_pressed: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultPressed: {
        type: BooleanConstructor;
        default: undefined;
    };
    variant: PropType<ToggleVariant>;
    size: PropType<ToggleSize>;
    disabled: BooleanConstructor;
    label: StringConstructor;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_pressed: boolean) => any;
}>, {
    disabled: boolean;
    defaultPressed: boolean;
    modelValue: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ToggleGroup: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly ToggleItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    multiple: BooleanConstructor;
    emptiable: {
        type: BooleanConstructor;
        default: boolean;
    };
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    gap: PropType<NonNullable<ToggleGroupProps["gap"]>>;
    variant: PropType<NonNullable<ToggleGroupProps["variant"]>>;
    size: PropType<ToggleSize>;
    disabled: BooleanConstructor;
    iconOnly: BooleanConstructor;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly ToggleItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    multiple: BooleanConstructor;
    emptiable: {
        type: BooleanConstructor;
        default: boolean;
    };
    orientation: {
        type: PropType<"horizontal" | "vertical">;
        default: string;
    };
    gap: PropType<NonNullable<ToggleGroupProps["gap"]>>;
    variant: PropType<NonNullable<ToggleGroupProps["variant"]>>;
    size: PropType<ToggleSize>;
    disabled: BooleanConstructor;
    iconOnly: BooleanConstructor;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string[]) => any;
}>, {
    orientation: "horizontal" | "vertical";
    defaultValue: readonly string[];
    disabled: boolean;
    iconOnly: boolean;
    multiple: boolean;
    emptiable: boolean;
    loop: boolean;
    modelValue: readonly string[];
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type ToggleItem = Item<IconSource>;

export declare const Toolbar: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    orientation: PropType<"horizontal" | "vertical">;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    variant: PropType<"box" | "plain">;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    orientation: PropType<"horizontal" | "vertical">;
    loop: {
        type: BooleanConstructor;
        default: boolean;
    };
    disabled: BooleanConstructor;
    variant: PropType<"box" | "plain">;
}>> & Readonly<{}>, {
    disabled: boolean;
    loop: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ToolbarButton: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    tone: PropType<"danger">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    label: StringConstructor;
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, "press"[], "press", import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    tone: PropType<"danger">;
    disabled: BooleanConstructor;
    loading: BooleanConstructor;
    label: StringConstructor;
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
}>> & Readonly<{
    onPress?: (...args: any[]) => any;
}>, {
    disabled: boolean;
    loading: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ToolbarGroup: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    disabled: BooleanConstructor;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: StringConstructor;
    disabled: BooleanConstructor;
}>> & Readonly<{}>, {
    disabled: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ToolbarInput: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ToolbarLink: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    as: PropType<Component>;
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    as: PropType<Component>;
    variant: PropType<ButtonVariant>;
    size: PropType<ButtonSize>;
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ToolbarSeparator: import("vue").DefineComponent<{}, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Tooltip: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    text: {
        type: StringConstructor;
        required: true;
    };
    purpose: PropType<"name" | "description">;
    delay: NumberConstructor;
    closeDelay: NumberConstructor;
    arrow: BooleanConstructor;
    shortcut: StringConstructor;
    side: PropType<OverlaySide>;
    align: PropType<OverlayAlign>;
    sideOffset: NumberConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    text: {
        type: StringConstructor;
        required: true;
    };
    purpose: PropType<"name" | "description">;
    delay: NumberConstructor;
    closeDelay: NumberConstructor;
    arrow: BooleanConstructor;
    shortcut: StringConstructor;
    side: PropType<OverlaySide>;
    align: PropType<OverlayAlign>;
    sideOffset: NumberConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean) => any;
}>, {
    open: boolean;
    arrow: boolean;
    defaultOpen: boolean;
}, MaybeSlots<{
    trigger: TriggerSlot;
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Tour: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    steps: {
        type: PropType<readonly TourStep[]>;
        required: true;
    };
    step: NumberConstructor;
    defaultStep: {
        type: NumberConstructor;
        default: number;
    };
    messages: PropType<Partial<TourMessages>>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => true;
    'update:step': (_step: number) => true;
    finish: () => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    steps: {
        type: PropType<readonly TourStep[]>;
        required: true;
    };
    step: NumberConstructor;
    defaultStep: {
        type: NumberConstructor;
        default: number;
    };
    messages: PropType<Partial<TourMessages>>;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
}>> & Readonly<{
    onFinish?: () => any;
    "onUpdate:open"?: (_open: boolean) => any;
    "onUpdate:step"?: (_step: number) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    defaultStep: number;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Trace: import("./part.ts").PartComponent<object>;

export declare const TraceStep: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    state: PropType<TraceState>;
    description: StringConstructor;
    time: StringConstructor;
    icon: StringConstructor;
    href: StringConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
    autoOpen: BooleanConstructor;
    messages: PropType<Partial<TraceMessages>>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:open': (_open: boolean) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    label: {
        type: StringConstructor;
        required: true;
    };
    state: PropType<TraceState>;
    description: StringConstructor;
    time: StringConstructor;
    icon: StringConstructor;
    href: StringConstructor;
    open: {
        type: BooleanConstructor;
        default: undefined;
    };
    defaultOpen: {
        type: BooleanConstructor;
        default: undefined;
    };
    autoOpen: BooleanConstructor;
    messages: PropType<Partial<TraceMessages>>;
}>> & Readonly<{
    "onUpdate:open"?: (_open: boolean) => any;
}>, {
    open: boolean;
    defaultOpen: boolean;
    autoOpen: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TreeSelect: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<TreeSelectMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    items: {
        type: PropType<readonly TreeViewItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    multiple: BooleanConstructor;
    checkStrategy: PropType<NonNullable<TreeSelectProps["checkStrategy"]>>;
    searchable: BooleanConstructor;
    leavesOnly: BooleanConstructor;
    labelFor: PropType<(value: string) => string | undefined>;
    defaultExpanded: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    loadChildren: PropType<NonNullable<TreeSelectProps["loadChildren"]>>;
    lines: BooleanConstructor;
    clearable: BooleanConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string[]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    required: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    invalid: BooleanConstructor;
    messages: PropType<Partial<TreeSelectMessages>>;
    name: StringConstructor;
    form: StringConstructor;
    disabled: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    items: {
        type: PropType<readonly TreeViewItem[]>;
        required: true;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    multiple: BooleanConstructor;
    checkStrategy: PropType<NonNullable<TreeSelectProps["checkStrategy"]>>;
    searchable: BooleanConstructor;
    leavesOnly: BooleanConstructor;
    labelFor: PropType<(value: string) => string | undefined>;
    defaultExpanded: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    loadChildren: PropType<NonNullable<TreeSelectProps["loadChildren"]>>;
    lines: BooleanConstructor;
    clearable: BooleanConstructor;
    placeholder: StringConstructor;
    size: PropType<FieldSize>;
}>> & Readonly<{
    "onUpdate:modelValue"?: (_value: string[]) => any;
}>, {
    invalid: boolean;
    defaultValue: readonly string[];
    disabled: boolean | undefined;
    readOnly: boolean | undefined;
    required: boolean | undefined;
    clearable: boolean;
    multiple: boolean;
    defaultExpanded: readonly string[];
    lines: boolean;
    searchable: boolean;
    modelValue: readonly string[];
    leavesOnly: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TreeView: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly TreeViewItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    selection: {
        type: PropType<"single" | "multiple" | "none">;
        default: string;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    activation: {
        type: PropType<"automatic" | "manual">;
        default: string;
    };
    checkable: BooleanConstructor;
    checked: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultChecked: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    checkStrategy: {
        type: PropType<NonNullable<TreeViewProps["checkStrategy"]>>;
        default: string;
    };
    expanded: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultExpanded: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    expandOnPress: {
        type: BooleanConstructor;
        default: boolean;
    };
    loadChildren: PropType<NonNullable<TreeViewProps["loadChildren"]>>;
    current: {
        type: PropType<string | null>;
        default: undefined;
    };
    disabled: BooleanConstructor;
    keepMounted: BooleanConstructor;
    size: PropType<"sm" | "md">;
    lines: BooleanConstructor;
    name: StringConstructor;
    messages: PropType<Partial<TreeViewMessages>>;
}>, () => VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_value: string[]) => true;
    'update:checked': (_checked: string[]) => true;
    'update:expanded': (_expanded: string[]) => true;
    action: (_value: string, _event: Event | undefined) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly TreeViewItem[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    selection: {
        type: PropType<"single" | "multiple" | "none">;
        default: string;
    };
    modelValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultValue: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    activation: {
        type: PropType<"automatic" | "manual">;
        default: string;
    };
    checkable: BooleanConstructor;
    checked: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultChecked: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    checkStrategy: {
        type: PropType<NonNullable<TreeViewProps["checkStrategy"]>>;
        default: string;
    };
    expanded: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    defaultExpanded: {
        type: PropType<readonly string[]>;
        default: undefined;
    };
    expandOnPress: {
        type: BooleanConstructor;
        default: boolean;
    };
    loadChildren: PropType<NonNullable<TreeViewProps["loadChildren"]>>;
    current: {
        type: PropType<string | null>;
        default: undefined;
    };
    disabled: BooleanConstructor;
    keepMounted: BooleanConstructor;
    size: PropType<"sm" | "md">;
    lines: BooleanConstructor;
    name: StringConstructor;
    messages: PropType<Partial<TreeViewMessages>>;
}>> & Readonly<{
    onAction?: (_value: string, _event: Event | undefined) => any;
    "onUpdate:modelValue"?: (_value: string[]) => any;
    "onUpdate:checked"?: (_checked: string[]) => any;
    "onUpdate:expanded"?: (_expanded: string[]) => any;
}>, {
    expanded: readonly string[];
    defaultValue: readonly string[];
    disabled: boolean;
    current: string | null;
    checked: readonly string[];
    defaultChecked: readonly string[];
    activation: "manual" | "automatic";
    keepMounted: boolean;
    selection: "none" | "multiple" | "single";
    checkStrategy: NonNullable<"leaf" | "trunk" | "branch" | "independent" | undefined>;
    defaultExpanded: readonly string[];
    lines: boolean;
    checkable: boolean;
    expandOnPress: boolean;
    modelValue: readonly string[];
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export type TreeViewItem = Item<IconSource>;

export declare const TypingIndicator: import("./part.ts").PartComponent<{
    label?: string;
}>;

export declare const VirtualScroller: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly unknown[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    itemKey: PropType<(item: never, index: number) => string | number>;
    estimate: PropType<number | ((item: never, index: number) => number)>;
    gap: NumberConstructor;
    overscan: NumberConstructor;
    height: NumberConstructor;
    initialIndex: NumberConstructor;
    controller: PropType<VirtualController>;
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    reachEnd: () => true;
    rangeChange: (_range: {
        start: number;
        end: number;
    }) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    items: {
        type: PropType<readonly unknown[]>;
        required: true;
    };
    label: {
        type: StringConstructor;
        required: true;
    };
    itemKey: PropType<(item: never, index: number) => string | number>;
    estimate: PropType<number | ((item: never, index: number) => number)>;
    gap: NumberConstructor;
    overscan: NumberConstructor;
    height: NumberConstructor;
    initialIndex: NumberConstructor;
    controller: PropType<VirtualController>;
}>> & Readonly<{
    onReachEnd?: () => any;
    onRangeChange?: (_range: {
        start: number;
        end: number;
    }) => any;
}>, {}, MaybeSlots<{
    default: {
        item: any;
        index: number;
    };
}>, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const VisuallyHidden: import("./part.ts").PartComponent<object>;

export declare const createToaster: (options?: {
    duration?: number;
}) => ToastApi<ToastContent>;

export declare const toast: ToastApi<ToastContent>;

export declare function useClipboard(options?: ClipboardOptions): {
    readonly state: CopyState;
    copy(text: string): Promise<boolean>;
};

export declare function useDirection(): ComputedRef<Dir>;

export declare function useElementSize(): {
    readonly size: ElementSize | undefined;
    ref(el: Element | ComponentPublicInstance | null): void;
};

export declare function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormHandle<Rows>;

export declare function useOpen(initial?: boolean): {
    open: boolean;
} & OpenActions;

export declare function useShortcut(keys: MaybeRefOrGetter<string | false | undefined>, run: () => void): void;

export declare const useSidebar: () => {
    state: import("vue").ComputedRef<SidebarState>;
    toggle: () => void | undefined;
};
```
