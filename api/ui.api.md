# @flowact/ui API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export declare const ACCORDION_CSS: string;

export declare const ALERT_DIALOG_MESSAGES: AlertDialogMessages;

export declare const ARROW_CLASS = "fs-btn fs-carousel-arrow";

export declare const ARROW_LOOK: Attrs;

export declare const ATTACHMENT_CSS: string;

export declare const ATTACHMENT_MESSAGES: AttachmentMessages;

export declare const ATTACHMENT_STYLE: readonly string[];

export declare const AVATAR_GROUP_MESSAGES: AvatarGroupMessages;

export declare const AVATAR_MESSAGES: AvatarMessages;

export declare const AVATAR_STYLE: readonly [
    string,
    string
];

export interface AccordionItemProps {
    value: string;
    label: string;
    disabled?: boolean;
}

export interface AccordionProps {
    value?: readonly string[];
    defaultValue?: readonly string[];
    onChange?: (value: string[]) => void;
    multiple?: boolean;
    collapsible?: boolean;
    disabled?: boolean;
    variant?: 'line' | 'box' | 'card';
    headingLevel?: HeadingLevel;
    icon?: 'chevron' | 'plus' | 'none';
    iconPosition?: 'start' | 'end';
    keepMounted?: boolean;
    hiddenUntilFound?: boolean;
}

export declare const AlertActionsPart: Part<object>;

export declare const AlertDescriptionPart: Part<object>;

export interface AlertDialogMessages {
    cancel: string;
    confirm: string;
}

export interface AlertDialogProps extends WindowOpenProps {
    title: string;
    description: string;
    size?: 'sm' | 'md';
    tone?: 'danger';
    onConfirm?: () => unknown;
    initialFocus?: FocusTarget;
    finalFocus?: FocusTarget;
    messages?: Partial<AlertDialogMessages>;
}

export declare const AlertPart: Part<{
    tone?: Exclude<Tone, "primary">;
    live?: "polite" | "assertive";
}>;

export declare const AlertTitlePart: Part<object>;

export declare const AspectRatioPart: Part<{
    ratio?: "1/1" | "4/3" | "3/4" | "16/9" | "21/9";
}>;

export declare const AttachmentGroupPart: Part<{
    wrap?: boolean;
    label?: string;
}>;

export interface AttachmentMessages {
    uploading: (percent: number | undefined) => string;
    processing: string;
    error: string;
    remove: (name: string) => string;
}

export interface AttachmentProps {
    name: string;
    detail?: string;
    src?: string;
    icon?: string;
    state?: AttachmentState;
    progress?: number;
    size?: AttachmentSize;
    orientation?: 'horizontal' | 'vertical';
    href?: string;
    messages?: Partial<AttachmentMessages>;
}

export type AttachmentSize = 'xs' | 'sm' | 'md';

export type AttachmentState = 'idle' | 'uploading' | 'processing' | 'done' | 'error';

export interface AttachmentView {
    readonly class: string;
    readonly attrs: Attrs;
    readonly name: string;
    readonly detail: string;
    readonly bar: Attrs | undefined;
    readonly icon: string;
    readonly remove: string;
}

export type Attrs = Readonly<Record<string, string | true | undefined>>;

export interface AvatarGroupMessages {
    more: (count: number) => string;
}

export interface AvatarGroupProps {
    items: readonly AvatarItem[];
    max?: number;
    total?: number;
    size?: AvatarSize;
    label?: string;
    messages?: Partial<AvatarGroupMessages & AvatarMessages>;
}

export type AvatarItem = Pick<AvatarProps, 'name' | 'src' | 'initials' | 'status'>;

export type AvatarMessages = Record<AvatarStatus, string>;

export interface AvatarProps {
    name: string;
    src?: string;
    initials?: string;
    size?: AvatarSize;
    status?: AvatarStatus;
    decorative?: boolean;
    delay?: number;
    messages?: Partial<AvatarMessages>;
}

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg';

export type AvatarStatus = 'online' | 'away' | 'busy' | 'offline';

export declare const BUBBLE_CSS: string;

export declare const BUTTON_CSS: string;

export declare const BUTTON_PROPS: readonly [
    "variant",
    "size",
    "tone",
    "type",
    "disabled",
    "loading",
    "label"
];

export declare const BadgePart: Part<{
    tone?: Tone;
    look?: "solid" | "soft" | "outline";
    size?: "sm" | "md";
}>;

export declare const BannerActionsPart: Part<object>;

export declare const BannerPart: Part<{
    tone?: Tone;
    sticky?: boolean;
    live?: "polite" | "assertive";
}>;

export declare const BreadcrumbItemPart: Part<object>;

export declare const BreadcrumbListPart: Part<object>;

export declare const BreadcrumbPart: Part<{
    label?: string;
}>;

export declare const BubbleGroupPart: Part<object>;

export declare const BubblePart: Part<{
    variant?: BubbleVariant;
    side?: Side;
}>;

export declare const BubbleReactionsPart: Part<{
    side?: "top" | "bottom";
    align?: Side;
    label?: string;
}>;

export type BubbleVariant = 'primary' | 'secondary' | 'muted' | 'tinted' | 'outline' | 'ghost' | 'danger';

export declare const ButtonGroupPart: Part<{
    orientation?: "horizontal" | "vertical";
}>;

export declare const ButtonGroupTextPart: Part<object>;

export declare const ButtonLinkPart: Part<{
    variant?: ButtonVariant;
    size?: ButtonSize;
    tone?: "danger";
}>;

export interface ButtonProps {
    variant?: ButtonVariant;
    size?: ButtonSize;
    tone?: 'danger';
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
    loading?: boolean;
}

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'link';

export declare const CAROUSEL_MESSAGES: CarouselMessages;

export declare const CAROUSEL_STYLE: readonly string[];

export declare const CHAT_CLASS: {
    readonly root: "fs-chat";
    readonly view: "fs-chat-view";
    readonly rows: "fs-chat-rows";
    readonly end: "fs-btn fs-chat-end";
};

export declare const CHAT_CSS: string;

export declare const CHECKBOX_GROUP_MESSAGES: CheckboxGroupMessages;

export declare const CHOICE_STYLE: readonly [
    string,
    string,
    string
];

export declare const CLASS: {
    readonly button: "fs-btn";
    readonly selectRoot: "fs-select-root";
    readonly select: "fs-field fs-select";
    readonly chevron: "fs-select-chev";
    readonly list: "fs-pop fs-pop-menu fs-menu fs-select-list";
    readonly option: "fs-item";
    readonly optionLabel: "fs-item-label";
    readonly optionEnd: "fs-item-end";
    readonly dialog: "fs-dialog fs-dialog-layer";
    readonly title: "fs-card-title";
};

export declare const CLOSE_MESSAGES: CloseMessages;

export declare const CODE_BLOCK_STYLE: readonly string[];

export declare const COLOR_MODE_MESSAGES: ColorModeMessages;

export declare const COLOR_MODE_PROPS: readonly [
    "value",
    "defaultValue",
    "onChange",
    "modes",
    "iconOnly",
    "size",
    "disabled",
    "target",
    "messages"
];

export declare const COLOR_PICKER_CSS: string;

export declare const COLOR_PICKER_MESSAGES: ColorPickerMessages;

export declare const COMBOBOX_CSS: readonly string[];

export declare const COMBOBOX_MESSAGES: ComboboxMessages;

export declare const COMMAND_CLASS: {
    readonly root: "fs-command";
    readonly head: "fs-command-head";
    readonly input: "fs-command-input";
    readonly list: "fs-menu fs-command-list";
    readonly item: "fs-item fs-command-item";
    readonly status: "fs-command-status";
    readonly foot: "fs-command-foot";
};

export declare const COMMAND_MESSAGES: CommandMessages;

export declare const CONTENTS_CLASS: {
    readonly root: "fs-contents";
    readonly list: "fs-contents-list";
    readonly link: "fs-contents-link";
};

export declare const CONTENTS_LABEL = "On this page";

export declare const CONTENTS_START: ContentsState;

export declare const COPY_BUTTON_MESSAGES: CopyButtonMessages;

export declare const COPY_BUTTON_STYLE: readonly string[];

export type CalendarProps = DateOptions & DateBinding;

export declare const CardActionPart: Part<object>;

export declare const CardContentPart: Part<object>;

export declare const CardDescriptionPart: Part<object>;

export declare const CardFooterPart: Part<object>;

export declare const CardHeaderPart: Part<object>;

export declare const CardLinkPart: Part<object>;

export declare const CardMediaPart: Part<object>;

export declare const CardPart: Part<{
    size?: "sm" | "md";
}>;

export declare const CardTitlePart: Part<object>;

export interface CarouselMessages {
    carousel: string;
    slide: string;
    position: (slide: number, count: number) => string;
    previous: string;
    next: string;
    play: string;
    pause: string;
    pages: string;
    page: (page: number) => string;
}

export interface CarouselProps<T = unknown> {
    items: readonly T[];
    label: string;
    itemLabel?: (item: T, index: number) => string;
    page?: number;
    defaultPage?: number;
    onPageChange?: (page: number) => void;
    perView?: Responsive<1 | 2 | 3 | 4 | 5 | 6>;
    step?: number | 'auto';
    align?: 'start' | 'center' | 'end';
    gap?: Gap;
    orientation?: 'horizontal' | 'vertical';
    loop?: boolean;
    autoplay?: boolean;
    interval?: number;
    arrows?: 'inside' | 'outside' | 'none';
    dots?: boolean;
    drag?: boolean;
    messages?: Partial<CarouselMessages>;
}

export interface CheckboxGroupMessages {
    selectAll: string;
}

export interface CheckboxGroupProps extends ChoiceGroupProps {
    value?: readonly string[];
    defaultValue?: readonly string[];
    selectAll?: boolean;
    messages?: Partial<CheckboxGroupMessages>;
    onChange?: (value: string[]) => void;
}

export interface CheckboxProps extends ChoiceProps {
    checked?: boolean;
    defaultChecked?: boolean;
    indeterminate?: boolean;
    value?: string;
    onChange?: (checked: boolean) => void;
}

export type Checked<Output> = {
    readonly value: Output;
    readonly errors?: undefined;
} | {
    readonly errors: Record<string, string[]>;
};

export interface ChoiceFormProps {
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
}

export interface ChoiceGroupProps extends ChoiceFormProps {
    items: readonly ChoiceItem[];
    label?: string;
    description?: string;
    size?: ChoiceSize;
    variant?: ChoiceVariant;
}

export interface ChoiceItem {
    readonly value: string;
    readonly label: string;
    readonly description?: string;
    readonly disabled?: boolean;
}

export interface ChoiceProps extends ChoiceFormProps {
    label?: string;
    description?: string;
    size?: ChoiceSize;
    variant?: ChoiceVariant;
}

export type ChoiceSize = 'sm' | 'md';

export type ChoiceVariant = 'plain' | 'card';

export interface ChoiceView {
    readonly key: string;
    readonly input: Attrs;
    readonly checked: boolean;
    readonly label: string;
    readonly description: string | undefined;
    readonly descriptionId: string;
    readonly shortcut: string | undefined;
}

export interface ClipboardOptions {
    messages?: Partial<Pick<CopyButtonMessages, 'copied' | 'failed'>>;
}

export interface CloseMessages {
    close: string;
}

export interface CodeBlockMessages extends CopyButtonMessages {
    code: string;
}

export interface CodeBlockProps {
    code: string;
    title?: string;
    language?: string;
    tokens?: readonly (readonly CodeToken[])[];
    html?: string;
    lineNumbers?: boolean;
    startLine?: number;
    highlight?: CodeLines;
    added?: CodeLines;
    removed?: CodeLines;
    wrap?: boolean;
    maxRows?: number;
    size?: 'sm' | 'md';
    tone?: 'danger';
    copy?: boolean;
    messages?: Partial<CodeBlockMessages>;
}

export interface CodeLine {
    readonly attrs: Attrs;
    readonly tokens: readonly CodeToken[];
    readonly html: string | undefined;
}

export type CodeLines = readonly number[] | string;

export declare const CodePart: Part<object>;

export interface CodeToken {
    readonly text: string;
    readonly class?: string;
    readonly color?: string;
}

export interface CodeView {
    readonly root: Attrs;
    readonly pre: Attrs;
    readonly head: boolean;
    readonly lines: readonly CodeLine[];
}

export interface CollapsibleProps {
    label: string;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    disabled?: boolean;
    icon?: 'chevron' | 'plus' | 'none';
    iconPosition?: 'start' | 'end';
    keepMounted?: boolean;
    hiddenUntilFound?: boolean;
}

export interface ColorHandle {
    update(): void;
    stop(): void;
}

export type ColorMode = 'system' | 'light' | 'dark';

export interface ColorModeMessages extends Record<ColorMode, string> {
    label: string;
}

export interface ColorModeSwitchProps {
    value?: ColorMode;
    defaultValue?: ColorMode;
    onChange?: (mode: ColorMode) => void;
    modes?: readonly ColorMode[];
    iconOnly?: boolean;
    size?: ToggleSize;
    disabled?: boolean;
    target?: HTMLElement;
    messages?: Partial<ColorModeMessages>;
}

export type ColorPickerFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';

export interface ColorPickerMessages {
    color: string;
    placeholder: string;
    area: string;
    hue: string;
    alpha: string;
    text: string;
    swatches: string;
    eyeDropper: string;
    clear: string;
}

export interface ColorPickerProps {
    value?: string | null;
    defaultValue?: string | null;
    format?: ColorPickerFormat;
    alpha?: boolean;
    swatches?: readonly (string | ColorSwatch)[];
    inline?: boolean;
    clearable?: boolean;
    eyeDropper?: boolean;
    placeholder?: string;
    size?: FieldSize;
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    invalid?: boolean;
    messages?: Partial<ColorPickerMessages>;
}

export interface ColorSwatch {
    readonly value: string;
    readonly label?: string;
}

export declare const ColumnPart: Part<{
    span?: Responsive<Columns>;
}>;

export type Columns = 1 | 2 | 3 | 4 | 5 | 6 | 8 | 12;

export declare const ColumnsPart: Part<{
    columns?: Responsive<Columns>;
    gap?: Responsive<Gap>;
}>;

export interface ComboboxManyProps extends ComboboxOptions, ManyValues {
    maxSelected?: number;
    keepQuery?: boolean;
}

export interface ComboboxMessages {
    clear: string;
    open: string;
    remove: (label: string) => string;
    removed: (label: string) => string;
    loading: string;
    empty: string;
    error: string;
    results: (count: number) => string;
    create: (text: string) => string;
    createError: (text: string) => string;
    creating: string;
}

export interface ComboboxOneProps extends ComboboxOptions, OneValue {
}

export interface ComboboxOptions extends SelectOptions {
    query?: string;
    onQueryChange?: (query: string) => void;
    onSearch?: (text: string) => void;
    filter?: false | 'contains' | 'startsWith' | ((item: Item, query: string) => boolean);
    status?: ListStatus;
    onLoadMore?: () => void;
    onCreate?: (text: string) => unknown;
    freeText?: boolean;
    messages?: Partial<ComboboxMessages>;
}

export type ComboboxProps = ComboboxOneProps | ComboboxManyProps;

export interface CommandDialogProps extends CommandProps, OpenProps {
    shortcut?: string | false;
    closeOnSelect?: boolean;
}

export type CommandEntry = CommandItem | CommandGroup | CommandSeparator;

export interface CommandGroup {
    readonly type: 'group';
    readonly label: string;
    readonly items: readonly CommandItem[];
}

export interface CommandItem {
    readonly type?: 'item';
    readonly value: string;
    readonly label: string;
    readonly icon?: string;
    readonly description?: string;
    readonly keywords?: readonly string[];
    readonly shortcut?: string;
    readonly disabled?: boolean;
    readonly href?: string;
    readonly target?: string;
    readonly items?: readonly CommandEntry[];
    readonly onSelect?: () => unknown;
}

export interface CommandMessages {
    placeholder: string;
    empty: string;
    loading: string;
    error: string;
    back: string;
}

export interface CommandProps {
    items: readonly CommandEntry[];
    emptyItems?: readonly CommandEntry[];
    label: string;
    onSelect?: (value: string, item: CommandItem) => unknown;
    query?: string;
    defaultQuery?: string;
    onQueryChange?: (query: string) => void;
    pages?: readonly string[];
    defaultPages?: readonly string[];
    onPagesChange?: (pages: string[]) => void;
    filter?: 'fuzzy' | 'contains' | 'startsWith' | false | ((item: {
        label: string;
        keywords?: readonly string[];
    }, query: string) => boolean | number);
    status?: 'idle' | 'loading' | 'error';
    onLoadMore?: () => void;
    loop?: boolean;
    messages?: Partial<CommandMessages>;
}

export interface CommandSeparator {
    readonly type: 'separator';
}

export declare const ContainerPart: Part<{
    size?: "sm" | "md" | "lg" | "full";
}>;

export interface ContentsItem {
    readonly id: string;
    readonly label: string;
    readonly depth?: number;
}

export type ContentsOptions = {
    readonly [K in 'target' | 'headings' | 'items' | 'offset']?: TableOfContentsProps[K] | undefined;
};

export interface ContentsState {
    readonly items: readonly ContentsItem[];
    readonly current: string | undefined;
}

export interface Copier {
    copy(text: string, button?: Element): Promise<boolean>;
    press(button: HTMLElement): Promise<void>;
    stop(): void;
}

export interface CopyButtonMessages {
    copy: string;
    copied: string;
    failed: string;
}

export interface CopyButtonProps {
    value: string | (() => string);
    variant?: ButtonVariant;
    size?: ButtonSize;
    disabled?: boolean;
    showLabel?: boolean;
    messages?: Partial<CopyButtonMessages>;
}

export type CopyState = 'idle' | 'copied' | 'failed';

export declare const DATE_MESSAGES: DateMessages;

export declare const DATE_PROPS: readonly [
    "range",
    "value",
    "defaultValue",
    "onChange",
    "min",
    "max",
    "isDateDisabled",
    "unbroken",
    "disabled",
    "readOnly",
    "required",
    "name",
    "endName",
    "locale",
    "weekStart",
    "weekNumbers",
    "months",
    "messages",
    "size",
    "clearable",
    "presets",
    "step",
    "seconds",
    "hourCycle",
    "picker",
    "isTimeDisabled",
    "isMonthDisabled",
    "placeholder"
];

export declare const DATE_TIME_MESSAGES: DateTimeMessages;

export declare const DIALOG_CLASS: {
    readonly dialog: "fs-dialog fs-dialog-layer fs-window";
    readonly sheet: "fs-dialog fs-dialog-layer fs-window fs-sheet";
    readonly head: "fs-window-head";
    readonly title: "fs-card-title fs-window-title";
    readonly hidden: "fs-sr";
    readonly description: "fs-window-desc";
    readonly media: "fs-window-media";
    readonly body: "fs-window-body";
    readonly foot: "fs-window-foot";
    readonly close: "fs-btn fs-window-close";
};

export declare const DIRECTION_CSS = ".fs-direction{display:contents}";

export declare const DRAWER_CLASS: {
    readonly drawer: "fs-dialog fs-window fs-drawer";
    readonly backdrop: "fs-drawer-backdrop";
    readonly handle: "fs-drawer-handle";
};

export declare const DRAWER_MESSAGES: DrawerMessages;

export declare const DataListItemPart: Part<object>;

export declare const DataListLabelPart: Part<object>;

export declare const DataListPart: Part<{
    orientation?: "horizontal" | "vertical";
    size?: "sm" | "md" | "lg";
    divided?: boolean;
}>;

export declare const DataListValuePart: Part<object>;

export type DateBinding = {
    range?: false;
    value?: string | null;
    defaultValue?: string | null;
    onChange?: (value: string | null) => void;
} | {
    range: true;
    value?: DateRange | null;
    defaultValue?: DateRange | null;
    onChange?: (value: DateRange | null) => void;
};

export interface DateHandle {
    update(state: DateState): void;
    focus(): void;
    destroy(): void;
}

export type DateMessages = Pick<TimeEditorMessages, 'incomplete' | 'emptySegment' | 'start' | 'end' | 'endBeforeStart' | 'rangeDays' | 'clear' | 'pickDate' | 'pickRange' | 'pickEnd' | 'picked' | 'pickedRange' | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week' | 'shortcuts'> & {
    date: string;
    unavailable: string;
};

export interface DateOptions {
    min?: string;
    max?: string;
    isDateDisabled?: (date: string) => boolean;
    unbroken?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    name?: string;
    endName?: string;
    locale?: string;
    weekStart?: number;
    weekNumbers?: boolean;
    months?: number;
    messages?: Partial<DateMessages>;
}

export interface DatePickerOptions extends DateOptions {
    size?: 'sm' | 'md' | 'lg';
    clearable?: boolean;
}

export type DatePickerProps = DatePickerOptions & ((Extract<DateBinding, {
    range: true;
}> & {
    presets?: readonly PickerPreset<DateRange | null>[];
}) | (Exclude<DateBinding, {
    range: true;
}> & {
    presets?: readonly PickerPreset<string | null>[];
}));

export interface DateRange {
    readonly start: string | null;
    readonly end: string | null;
}

export interface DateState extends DatePickerOptions {
    range?: boolean;
    value?: DateValue | undefined;
    defaultValue?: DateValue | undefined;
    onChange?: ((value: DateValue) => void) | undefined;
    presets?: readonly PickerPreset<DateValue>[] | undefined;
    aria?: Attrs | undefined;
}

export type DateTimeMessages = Omit<TimeMessages, 'time'> & Pick<DateMessages, 'pickDate' | 'picked' | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week'> & {
    dateTime: string;
};

export interface DateTimePickerProps extends Shared {
    min?: string;
    max?: string;
    isDateDisabled?: (date: string) => boolean;
    isTimeDisabled?: (time: string, date: string) => boolean;
    weekStart?: number;
    weekNumbers?: boolean;
    messages?: Partial<DateTimeMessages>;
}

export type DateValue = string | DateRange | null;

export interface DialogProps extends WindowOpenProps {
    title: string;
    hideTitle?: boolean;
    description?: string;
    size?: OverlaySize;
    closeButton?: boolean;
    closeOnOutsidePress?: boolean;
    modal?: boolean;
    initialFocus?: FocusTarget;
    finalFocus?: FocusTarget;
    messages?: Partial<CloseMessages>;
}

export type Dir = 'ltr' | 'rtl';

export interface DirectionProps {
    dir?: Dir;
}

export interface DrawerMessages extends CloseMessages {
    resize: string;
}

export interface DrawerProps extends WindowOpenProps {
    title: string;
    hideTitle?: boolean;
    description?: string;
    side?: SheetSide;
    size?: OverlaySize;
    snapPoints?: readonly DrawerSnapPoint[];
    snapPoint?: DrawerSnapPoint;
    defaultSnapPoint?: DrawerSnapPoint;
    onSnapPointChange?: (snapPoint: DrawerSnapPoint) => void;
    modalAbove?: DrawerSnapPoint;
    handle?: boolean;
    closeButton?: boolean;
    closeOnOutsidePress?: boolean;
    dismissible?: boolean;
    onDismissAttempt?: () => void;
    modal?: boolean;
    initialFocus?: FocusTarget;
    finalFocus?: FocusTarget;
    messages?: Partial<DrawerMessages>;
}

export type DrawerSnapPoint = number | 'content' | `${number}px` | `${number}rem` | `${number}%`;

export interface DrawnMark {
    readonly key: number;
    readonly label: string | undefined;
    readonly at: string;
}

export interface ElementSize {
    readonly width: number;
    readonly height: number;
}

export declare const EmptyActionsPart: Part<object>;

export declare const EmptyDescriptionPart: Part<object>;

export declare const EmptyIconPart: Part<object>;

export declare const EmptyPart: Part<object>;

export declare const EmptyTitlePart: Part<object>;

export declare const EventTimelineAsidePart: Part<object>;

export declare const EventTimelineContentPart: Part<object>;

export declare const EventTimelineDescriptionPart: Part<object>;

export declare const EventTimelineItemPart: Part<{
    tone?: Tone;
}>;

export declare const EventTimelineMarkerPart: Part<object>;

export declare const EventTimelinePart: Part<{
    orientation?: "horizontal" | "vertical";
    align?: "start" | "end" | "alternate";
}>;

export declare const EventTimelineTimePart: Part<object>;

export declare const EventTimelineTitlePart: Part<object>;

export declare const FIELD_CLASS: {
    readonly root: "fs-form-item fs-form-field";
    readonly label: "fs-label";
    readonly help: "fs-help";
    readonly count: "fs-help is-num";
    readonly error: "fs-help is-error";
    readonly set: "fs-fieldset";
    readonly legend: "fs-legend";
};

export declare const FIELD_MESSAGES: FieldMessages;

export declare const FIELD_START: FieldState;

export declare const FILE_UPLOAD_CSS: string;

export declare const FILE_UPLOAD_MESSAGES: FileUploadMessages;

export declare const FLOATING_PANEL_MESSAGES: FloatingPanelMessages;

export declare const FORM_CLASS: {
    readonly form: "fs-form";
    readonly errors: "fs-form-errors";
};

export declare const FORM_CSS: string;

export declare const FORM_FIELD_CSS: string;

export declare const FORM_START: FormState;

export declare const FieldGroupPart: Part<object>;

export type FieldMessage = string | ((control: Control) => string);

export interface FieldMessages {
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

export interface FieldProps {
    label?: string;
    description?: string;
    error?: string | readonly string[] | undefined;
    name?: string;
    required?: boolean;
    disabled?: boolean;
    invalid?: boolean;
    orientation?: 'vertical' | 'horizontal' | 'responsive';
    count?: boolean;
    messages?: Partial<FieldMessages>;
}

export interface FieldSetProps {
    legend: string;
    description?: string;
    disabled?: boolean;
}

export type FieldSize = 'sm' | 'md' | 'lg';

export interface FieldState {
    readonly errors: readonly string[];
    readonly count: string;
}

export type FileRefusal = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files' | 'duplicate-file' | (string & {});

export type FileRejectionReason = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files';

export interface FileRow {
    readonly file: File;
    readonly name: string;
    readonly size: string;
    readonly remove: string;
    readonly progress: number | null | undefined;
    readonly progressName: string;
    readonly error: string | undefined;
    readonly note: string | undefined;
}

export interface FileStatus {
    readonly progress?: number | null;
    readonly error?: string;
    readonly done?: boolean;
}

export interface FileUploadMessages {
    drop: string;
    browse: string;
    files: string;
    remove: (name: string) => string;
    progress: (name: string) => string;
    done: string;
    size: (bytes: number) => string;
    wrongType: (accept: string) => string;
    tooLarge: (max: string) => string;
    tooSmall: (min: string) => string;
    tooMany: (max: number) => string;
    duplicate: string;
    added: (count: number) => string;
    removed: (name: string) => string;
}

export interface FileUploadProps {
    value?: readonly File[];
    defaultValue?: readonly File[];
    accept?: string | readonly string[];
    multiple?: boolean;
    maxFiles?: number;
    maxSize?: number;
    minSize?: number;
    validate?: (file: File) => string | undefined;
    directory?: boolean;
    capture?: 'user' | 'environment';
    variant?: 'dropzone' | 'button';
    list?: boolean;
    preview?: boolean;
    statusOf?: (file: File) => FileStatus | undefined;
    hint?: string;
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    messages?: Partial<FileUploadMessages>;
}

export interface FloatingPanelMessages {
    close: string;
    move: string;
    resize: string;
    hint: string;
    placed: (place: FloatingPlace) => string;
}

export interface FloatingPanelProps extends WindowOpenProps {
    title: string;
    description?: string;
    defaultPlace?: Partial<FloatingPlace>;
    onPlaceChange?: (place: FloatingPlace) => void;
    resizable?: boolean;
    minWidth?: number;
    minHeight?: number;
    initialFocus?: FocusTarget;
    finalFocus?: FocusTarget;
    messages?: Partial<FloatingPanelMessages>;
}

export interface FloatingPlace {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export type FloatingState = {
    readonly [K in 'defaultPlace' | 'onPlaceChange' | 'resizable' | 'minWidth' | 'minHeight' | 'messages']?: FloatingPanelProps[K] | undefined;
};

export type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

export interface FormActions<Rows extends FormRows = FormRows> extends FormLink {
    add<Name extends keyof Rows & string>(name: Name, value: Rows[Name][number], at?: number): void;
    remove(name: keyof Rows & string, at: number): void;
    move(name: keyof Rows & string, from: number, to: number): void;
    reset(): void;
    keep(): void;
}

export interface FormEntry {
    readonly root: HTMLElement;
    name(): string | undefined;
    native(): string | undefined;
    set(errors: readonly string[]): void;
}

export type FormErrors = Readonly<Record<string, string | readonly string[] | undefined>>;

export type FormHandle<Rows extends FormRows = FormRows> = FormStatus<Rows> & FormActions<Rows>;

export interface FormHub {
    readonly entries: Set<FormEntry>;
    paint?: () => void;
}

export interface FormLink {
    attach(form: HTMLFormElement, moved: (name: string) => void): () => void;
}

export interface FormOptions<Rows extends FormRows = FormRows> {
    rows?: Rows;
}

export interface FormProps<Output = FormValues> {
    schema?: StandardSchema<unknown, Output>;
    errors?: FormErrors;
    validateOn?: 'submit' | 'blur' | 'change';
    onSubmit?: (values: Output, submit: FormSubmit) => FormErrors | void | Promise<FormErrors | void>;
    onBusyChange?: (busy: boolean) => void;
    form?: FormLink;
}

export interface FormRow<Value = object> {
    readonly key: string;
    readonly value: Value;
}

export type FormRows = Readonly<Record<string, readonly object[]>>;

export interface FormState {
    readonly busy: boolean;
    readonly rest: readonly string[];
}

export interface FormStatus<Rows extends FormRows = FormRows> {
    readonly dirty: boolean;
    readonly changed: readonly string[];
    readonly visited: readonly string[];
    readonly rows: {
        readonly [Name in keyof Rows]: readonly FormRow<Rows[Name][number]>[];
    };
}

export interface FormStore<Rows extends FormRows = FormRows> extends FormActions<Rows> {
    read(): FormStatus<Rows>;
    subscribe(changed: () => void): () => void;
}

export interface FormSubmit {
    readonly data: FormData;
    readonly form: HTMLFormElement;
}

export type FormValues = Record<string, unknown>;

export type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export declare const HeadingPart: Part<{
    size?: 1 | 2 | 3 | 4;
}>;

export interface HoverCardProps extends OpenProps, PlacementProps {
    delay?: number;
    closeDelay?: number;
    arrow?: boolean;
    disabled?: boolean;
}

export declare const IMAGE_CSS: string;

export declare const INDICATOR_STYLE: readonly string[];

export declare const INNER_BUTTON: Attrs;

export declare const INPUT_CLASS: {
    readonly input: "fs-field fs-input";
    readonly textarea: "fs-field fs-input fs-textarea";
    readonly group: "fs-field fs-input-group";
    readonly bare: "fs-input";
    readonly button: "fs-btn";
};

export declare const INPUT_CLEAR_MESSAGES: InputClearMessages;

export declare const INPUT_CSS: string;

export declare const INPUT_GROUP_CSS: string;

export interface IconButtonProps extends ButtonProps {
    label: string;
}

export declare const IconPart: Part<{
    size?: "sm" | "md" | "lg" | "xl";
    label?: string;
    flip?: boolean;
}>;

export interface ImageProps {
    src: string;
    alt: string;
    fallbackSrc?: string;
    ratio?: '1/1' | '4/3' | '3/4' | '16/9' | '21/9';
    fit?: 'cover' | 'contain';
    shape?: 'rounded' | 'square' | 'circle';
}

export interface IndicatorProps {
    label: string;
    count?: number | string;
    max?: number;
    showZero?: boolean;
    tone?: Tone;
    size?: 'sm' | 'md';
    placement?: 'top-end' | 'top-start' | 'bottom-end' | 'bottom-start';
    shape?: 'square' | 'circle';
    visible?: boolean;
}

export interface IndicatorView {
    readonly shown: boolean;
    readonly text: string;
    readonly attrs: Attrs;
}

export interface InputClearMessages {
    clear: string;
}

export interface InputClearProps {
    messages?: Partial<InputClearMessages>;
}

export declare const InputGroupAddonPart: Part<{
    block?: boolean;
    look?: "plain" | "solid";
}>;

export interface InputGroupProps {
    size?: FieldSize;
}

export interface InputProps extends TextProps {
    size?: FieldSize;
}

export interface Item {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
    readonly icon?: string;
    readonly description?: string;
    readonly keywords?: readonly string[];
}

export declare const ItemActionsPart: Part<object>;

export declare const ItemContentPart: Part<object>;

export declare const ItemDescriptionPart: Part<object>;

export declare const ItemFooterPart: Part<object>;

export interface ItemGroup {
    readonly type: 'group';
    readonly label: string;
    readonly items: readonly Item[];
}

export declare const ItemHeaderPart: Part<object>;

export declare const ItemLinkPart: Part<object>;

export declare const ItemListPart: Part<{
    divided?: boolean;
}>;

export declare const ItemMediaPart: Part<{
    variant?: "plain" | "icon" | "image";
}>;

export declare const ItemPart: Part<{
    variant?: "plain" | "outline" | "muted";
    size?: "xs" | "sm" | "md";
}>;

export interface ItemSeparator {
    readonly type: 'separator';
}

export declare const ItemTitlePart: Part<object>;

export declare const KbdGroupPart: Part<object>;

export declare const KbdPart: Part<object>;

export declare const LABEL_CSS = ".fs-label[data-required]::after{content:\" *\";content:\" *\" / \"\";color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}.fs-label[data-disabled]{opacity:.5}";

export interface LibraryToaster<Content> {
    (options: LibraryOptions<Content>): string;
    update(id: string, options: LibraryOptions<Content>): boolean;
    dismiss(id?: string): void;
    toasts(): readonly {
        readonly id: string;
        readonly type: LibraryType;
    }[];
}

export declare const LinkPart: Part<{
    underline?: "always" | "hover" | "none";
}>;

export type ListEntry = Item | ItemGroup | ItemSeparator;

export interface ListRow {
    readonly key: string;
    readonly type: 'item' | 'group' | 'separator';
    readonly label: string;
    readonly items: readonly Item[];
}

export type ListStatus = 'idle' | 'loading' | 'error';

export type Loose<T> = {
    readonly [K in keyof T]?: T[K] | undefined;
};

export declare const MARKER_CSS: string;

export declare const MENTION_CLASS = "fs-mention";

export declare const MENTION_CSS: string;

export declare const MENTION_MESSAGES: MentionMessages;

export declare const MENUBAR_STYLE: readonly string[];

export declare const MENU_CLASS: {
    readonly menu: "fs-pop fs-pop-menu fs-menu fs-menu-list";
    readonly item: "fs-item";
    readonly danger: "fs-item is-danger";
    readonly icon: "fs-item-icon";
    readonly label: "fs-item-label";
    readonly shortcut: "fs-item-hint";
    readonly end: "fs-item-end";
    readonly group: "fs-menu-group";
    readonly groupLabel: "fs-menu-label";
    readonly separator: "fs-menu-sep";
};

export declare const MESSAGE_CSS: string;

export declare const MESSAGE_SCROLLER_MESSAGES: MessageScrollerMessages;

export declare const MONTH_MESSAGES: MonthMessages;

export interface ManyValues {
    multiple: true;
    value?: readonly string[];
    defaultValue?: readonly string[];
    onChange?: (value: string[]) => void;
}

export declare const MarkerPart: Part<{
    variant?: "plain" | "border";
    tone?: "primary" | "danger";
    live?: "polite" | "assertive";
}>;

export interface MaskedInputProps extends InputProps {
    mask: string;
}

export interface MentionEvents {
    onSearch?: ((query: string) => void) | undefined;
    onMention?: ((item: Item) => void) | undefined;
}

export interface MentionHandle {
    update(state: MentionState): void;
    destroy(): void;
}

export interface MentionMessages {
    list: string;
    none: string;
    loading: string;
    count: (count: number) => string;
}

export interface MentionProps extends TextareaProps {
    items: readonly Item[];
    trigger?: string;
    loading?: boolean;
    messages?: Partial<MentionMessages>;
}

export type MentionState = Pick<MentionProps, 'items' | 'trigger' | 'loading' | 'messages'> & MentionEvents;

export interface MenuActionEntry extends MenuItemContent {
    type?: 'item';
    value?: string;
    tone?: 'danger';
    href?: string;
    target?: string;
    closeOnSelect?: boolean;
    onSelect?: (event: Event) => unknown;
}

export interface MenuCheckboxEntry extends MenuItemContent {
    type: 'checkbox';
    value?: string;
    checked?: boolean;
    defaultChecked?: boolean;
    onCheckedChange?: (checked: boolean) => void;
    closeOnSelect?: boolean;
}

export type MenuEntry = MenuActionEntry | MenuCheckboxEntry | MenuRadioEntry | MenuGroupEntry | MenuSubmenuEntry | MenuSeparatorEntry;

export interface MenuGroupEntry {
    type: 'group';
    label?: string;
    items: readonly MenuEntry[];
}

export interface MenuItemContent {
    label: string;
    icon?: string;
    shortcut?: string;
    disabled?: boolean;
}

export interface MenuProps extends OpenProps, PlacementProps {
    items: readonly MenuEntry[];
    onSelect?: (value: string, item: MenuActionEntry) => void;
    disabled?: boolean;
}

export interface MenuRadioEntry {
    type: 'radio';
    label?: string;
    value?: string | null;
    defaultValue?: string;
    onChange?: (value: string) => void;
    options: readonly MenuRadioOption[];
    closeOnSelect?: boolean;
}

export interface MenuRadioOption extends MenuItemContent {
    value: string;
}

export interface MenuSeparatorEntry {
    type: 'separator';
}

export interface MenuSubmenuEntry extends Omit<MenuItemContent, 'shortcut'> {
    type: 'submenu';
    items: readonly MenuEntry[];
}

export interface MenubarMenu {
    label: string;
    items: readonly MenuEntry[];
    disabled?: boolean;
}

export interface MenubarProps {
    menus: readonly MenubarMenu[];
    label: string;
    orientation?: 'horizontal' | 'vertical';
    loop?: boolean;
    disabled?: boolean;
    onSelect?: (value: string, item: MenuActionEntry) => void;
}

export declare const MessageActionsPart: Part<{
    reveal?: "hover" | "always";
}>;

export declare const MessageAvatarPart: Part<{
    align?: Side;
}>;

export declare const MessageContentPart: Part<object>;

export declare const MessageFooterPart: Part<object>;

export declare const MessageGroupPart: Part<{
    turn?: boolean;
}>;

export declare const MessageHeaderPart: Part<object>;

export declare const MessageNamePart: Part<object>;

export declare const MessagePart: Part<{
    side?: Side;
    turn?: boolean;
    busy?: boolean;
}>;

export interface MessageScrollerMessages {
    label: string;
    toEnd: string;
    unread: (count: number) => string;
}

export interface MessageScrollerProps {
    follow?: boolean;
    onReachStart?: () => void;
    messages?: Partial<MessageScrollerMessages>;
}

export declare const MessageStatusPart: Part<{
    tone?: "danger";
    live?: "polite" | "assertive";
}>;

export declare const MessageTimePart: Part<object>;

export interface MonthMessages {
    month: string;
    placeholder: string;
    clear: (label: string) => string;
    pickMonth: (label: string) => string;
    previousYear: string;
    nextYear: string;
    year: string;
    unavailable: string;
}

export interface MonthPickerProps {
    value?: string | null;
    defaultValue?: string | null;
    onChange?: (value: string | null) => void;
    min?: string;
    max?: string;
    isMonthDisabled?: (month: string) => boolean;
    placeholder?: string;
    size?: 'sm' | 'md' | 'lg';
    clearable?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    name?: string;
    locale?: string;
    messages?: Partial<MonthMessages>;
}

export interface Mounted {
    update(): void;
    stop(): void;
}

export declare const NATIVE_SELECT_CLASS = "fs-field fs-native-select";

export declare const NATIVE_SELECT_CSS: string;

export declare const NAVIGATION_CLASS: {
    readonly root: "fs-nav";
    readonly list: "fs-nav-list";
    readonly item: "fs-nav-item";
    readonly trigger: "fs-btn fs-nav-top";
    readonly chevron: "fs-nav-chev";
    readonly viewport: "fs-pop fs-nav-view";
    readonly content: "fs-nav-panel";
    readonly body: "fs-nav-body";
    readonly links: "fs-nav-links";
    readonly link: "fs-nav-link";
    readonly text: "fs-nav-text";
    readonly description: "fs-nav-desc";
    readonly indicator: "fs-nav-line";
    readonly fold: "fs-nav-fold";
};

export declare const NAVIGATION_MESSAGES: NavigationMenuMessages;

export declare const NAVIGATION_STYLE: readonly string[];

export declare const NO_COLOR = "#fe0000";

export declare const NUMBER_BUTTON: Attrs;

export declare const NUMBER_INPUT_CSS: string;

export declare const NUMBER_INPUT_MESSAGES: NumberInputMessages;

export interface NativeSelectProps {
    items: readonly (Item | OptionGroup)[];
    value?: string;
    defaultValue?: string;
    placeholder?: string;
    size?: FieldSize;
    disabled?: boolean;
    required?: boolean;
    invalid?: boolean;
}

export interface NavigationLink<Icon = string> {
    readonly label: string;
    readonly href: string;
    readonly value?: string;
    readonly description?: string;
    readonly icon?: Icon;
    readonly target?: string;
}

export interface NavigationMenuItem<Icon = string> {
    readonly label: string;
    readonly value?: string;
    readonly href?: string;
    readonly target?: string;
    readonly icon?: Icon;
    readonly disabled?: boolean;
    readonly links?: readonly NavigationLink<Icon>[];
    readonly columns?: 1 | 2 | 3;
    readonly panel?: boolean;
}

export interface NavigationMenuMessages {
    more: (label: string) => string;
}

export interface NavigationMenuProps<Icon = string> {
    items: readonly NavigationMenuItem<Icon>[];
    label: string;
    value?: string | null;
    onNavigate?: (value: string, event: Event) => void;
    orientation?: 'horizontal' | 'vertical';
    collapseBelow?: number;
    openOnHover?: boolean;
    delay?: number;
    closeDelay?: number;
    align?: 'start' | 'center' | 'end';
    indicator?: boolean;
    messages?: Partial<NavigationMenuMessages>;
}

export interface NumberInputMessages {
    increase: string;
    decrease: string;
}

export interface NumberInputProps {
    value?: number | null;
    defaultValue?: number | null;
    min?: number;
    max?: number;
    step?: number;
    largeStep?: number;
    format?: Intl.NumberFormatOptions;
    locale?: string;
    prefix?: string;
    suffix?: string;
    stepper?: 'stacked' | 'sides' | 'none';
    wheel?: boolean;
    size?: FieldSize;
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    invalid?: boolean;
    messages?: Partial<NumberInputMessages>;
}

export declare const OTP_INPUT_CSS: string;

export interface OneValue {
    multiple?: false;
    value?: string | null;
    defaultValue?: string | null;
    onChange?: (value: string | null) => void;
}

export interface OpenActions {
    setOpen(open: boolean): void;
    show(): void;
    hide(): void;
    toggle(): void;
}

export interface OpenChangeDetails {
    readonly reason: OpenChangeReason;
}

export type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';

export interface OpenProps {
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
}

export interface OtpInputProps {
    value?: string;
    defaultValue?: string;
    length?: number;
    groups?: readonly number[];
    separator?: string;
    pattern?: 'digits' | 'letters' | 'alphanumeric' | RegExp;
    masked?: boolean;
    placeholder?: string;
    size?: FieldSize;
    autoComplete?: string;
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    invalid?: boolean;
}

export type OverlayAlign = 'start' | 'center' | 'end';

export type OverlayAnchor = string | HTMLElement | {
    x: number;
    y: number;
} | {
    getBoundingClientRect: () => DOMRect;
};

export type OverlaySide = 'top' | 'bottom' | 'start' | 'end';

export type OverlaySize = 'sm' | 'md' | 'lg' | 'full';

export declare const PAGE_CLASS = "fs-btn fs-page";

export declare const PAGINATION_CSS: string;

export declare const PAGINATION_MESSAGES: PaginationMessages;

export declare const PASSWORD_INPUT_MESSAGES: PasswordInputMessages;

export declare const POPOVER_CLASS: {
    readonly popover: "fs-pop fs-pop-content fs-popover";
    readonly body: "fs-popover-body";
    readonly title: "fs-pop-title fs-popover-title";
    readonly description: "fs-pop-desc fs-popover-desc";
    readonly close: "fs-btn fs-popover-close";
    readonly arrow: "fs-arrow";
    readonly tooltip: "fs-tooltip fs-tooltip-box";
    readonly shortcut: "fs-kbd";
};

export declare const PROGRESS_CIRCLE_CSS: string;

export declare const PROGRESS_CSS: string;

export declare const PROMPT_INPUT_MESSAGES: Omit<PromptInputMessages, keyof AttachmentMessages>;

export declare const PROMPT_INPUT_STYLE: readonly string[];

export interface PaginationMessages {
    label: string;
    page: (page: number) => string;
    first: string;
    previous: string;
    previousText: string;
    next: string;
    nextText: string;
    last: string;
    status: (page: number, pageCount: number) => string;
}

export interface PaginationProps {
    page?: number;
    defaultPage?: number;
    total?: number;
    pageSize?: number;
    pageCount?: number;
    siblings?: number;
    boundaries?: number;
    showEnds?: boolean;
    iconOnly?: boolean;
    getHref?: (page: number) => string;
    onNavigate?: (page: number, event: Event) => void;
    size?: ButtonSize;
    disabled?: boolean;
    messages?: Partial<PaginationMessages>;
}

export type PanelSize = number | `${number}%` | `${number}px` | `${number}rem`;

export interface Part<P extends object = object> {
    readonly tag: string;
    readonly class: string;
    readonly data: readonly (keyof P & string)[];
    readonly own: readonly (keyof P & string)[];
    readonly css: readonly string[];
    readonly attrs?: (props: P) => Attrs;
}

export type PartProps<T> = T extends Part<infer P> ? P : never;

export interface PasswordInputMessages {
    show: string;
}

export interface PasswordInputProps extends InputProps {
    name?: string;
    autoComplete?: 'current-password' | 'new-password' | 'off';
    visible?: boolean;
    defaultVisible?: boolean;
    messages?: Partial<PasswordInputMessages>;
}

export interface PickerPreset<V> {
    readonly label: string;
    readonly value: V | ((now: string) => V);
}

export interface PlacementProps {
    side?: OverlaySide;
    align?: OverlayAlign;
    sideOffset?: number;
}

export interface PopoverProps extends WindowOpenProps, PlacementProps {
    title?: string;
    description?: string;
    arrow?: boolean;
    anchor?: OverlayAnchor;
    width?: 'trigger';
    modal?: boolean;
    closeButton?: boolean;
    initialFocus?: FocusTarget;
    finalFocus?: FocusTarget;
    messages?: Partial<CloseMessages>;
}

export interface ProgressCircleProps extends Omit<ProgressProps, 'size' | 'hideLabel' | 'showValue' | 'label'> {
    label: string;
    size?: 'sm' | 'md' | 'lg' | 'xl' | number;
    thickness?: number;
    showValue?: boolean;
}

export interface ProgressCircleView {
    readonly root: Attrs;
    readonly svg: Attrs;
    readonly track: Attrs;
    readonly bar: Attrs;
    readonly text: string;
}

export interface ProgressProps {
    label: string;
    value: number | null;
    max?: number;
    tone?: Tone;
    size?: 'sm' | 'md';
    hideLabel?: boolean;
    showValue?: boolean;
    formatValue?: (value: number | null, max: number) => string;
}

export interface ProgressView {
    readonly bar: Attrs;
    readonly text: string;
    readonly head: boolean;
}

export interface PromptFileChange {
    readonly added: readonly File[];
    readonly removed: readonly File[];
    readonly rejected: readonly RejectedFile[];
}

export interface PromptFiles {
    getValue(): readonly File[];
    setValue(files: readonly File[]): unknown;
    clear(): unknown;
}

export interface PromptInputMessages extends AttachmentMessages {
    send: string;
    stop: string;
    attach: string;
    files: string;
    detail: (file: File) => string;
    changed: (change: PromptFileChange) => string;
}

export interface PromptInputProps {
    label: string;
    value?: string;
    defaultValue?: string;
    onChange?: (value: string) => void;
    onSubmit?: (message: PromptMessage) => void | Promise<unknown>;
    busy?: boolean;
    onStop?: () => void;
    submitOn?: 'enter' | 'mod+enter';
    placeholder?: string;
    name?: string;
    disabled?: boolean;
    minRows?: number;
    maxRows?: number;
    attach?: boolean;
    files?: readonly File[];
    defaultFiles?: readonly File[];
    onFilesChange?: (files: File[]) => void;
    accept?: string;
    maxFiles?: number;
    maxSize?: number;
    onReject?: (rejected: readonly RejectedFile[]) => void;
    fileState?: (file: File) => Pick<AttachmentProps, 'state' | 'progress' | 'detail'> | undefined;
    messages?: Partial<PromptInputMessages>;
}

export interface PromptMessage {
    readonly text: string;
    readonly files: readonly File[];
}

export interface PromptText {
    getValue(): string;
    setValue(value: string): unknown;
    clear(): unknown;
    focus(): void;
}

export declare const ProsePart: Part<object>;

export declare const QUESTIONNAIRE_MESSAGES: QuestionnaireMessages;

export declare const QUESTIONNAIRE_STYLE: readonly string[];

export interface Question {
    readonly name: string;
    readonly title: string;
    readonly description?: string;
    readonly choices?: readonly QuestionChoice[];
    readonly multiple?: boolean;
    readonly text?: boolean | QuestionText;
    readonly required?: boolean;
}

export interface QuestionAnswer {
    readonly choices: readonly string[];
    readonly text: string;
}

export interface QuestionChoice {
    readonly value: string;
    readonly label: string;
    readonly description?: string;
    readonly disabled?: boolean;
}

export interface QuestionText {
    readonly label?: string;
    readonly placeholder?: string;
    readonly multiline?: boolean;
}

export interface QuestionView {
    readonly key: string;
    readonly attrs: Attrs;
    readonly title: string;
    readonly titleId: string;
    readonly titleClass: string;
    readonly description: string | undefined;
    readonly descriptionId: string;
    readonly choices: readonly ChoiceView[];
    readonly text: {
        readonly attrs: Attrs;
        readonly value: string;
        readonly label: string | undefined;
        readonly multiline: boolean;
    } | undefined;
    readonly error: string | undefined;
    readonly errorId: string;
}

export type QuestionnaireAnswers = Readonly<Record<string, QuestionAnswer>>;

export interface QuestionnaireHandle {
    update(): void;
    back(): void;
    stop(): void;
}

export interface QuestionnaireMessages {
    back: string;
    next: string;
    skip: string;
    submit: string;
    progress: (current: number, total: number) => string;
    required: string;
    other: string;
}

export interface QuestionnaireProps {
    questions: readonly Question[];
    layout?: 'steps' | 'all';
    value?: QuestionnaireAnswers;
    defaultValue?: QuestionnaireAnswers;
    onChange?: (answers: QuestionnaireAnswers) => void;
    step?: string;
    defaultStep?: string;
    onStepChange?: (name: string) => void;
    errors?: Readonly<Record<string, string | undefined>>;
    shortcuts?: 'letters' | 'numbers';
    disabled?: boolean;
    loading?: boolean;
    onSubmit?: (answers: QuestionnaireAnswers) => void;
    messages?: Partial<QuestionnaireMessages>;
}

export interface QuestionnaireState {
    readonly answers: QuestionnaireAnswers;
    readonly step: string | undefined;
    readonly missing: readonly string[];
}

export interface QuestionnaireView {
    readonly progress: {
        readonly text: string;
        readonly bar: Attrs;
    } | undefined;
    readonly questions: readonly QuestionView[];
    readonly back: {
        readonly attrs: Attrs;
        readonly text: string;
    } | undefined;
    readonly next: {
        readonly attrs: Attrs;
        readonly text: string;
        readonly loading: boolean;
    };
}

export declare const RATING_CSS: string;

export declare const RATING_MESSAGES: RatingMessages;

export declare const RESIZABLE_CLASS: {
    readonly root: "fs-resizable";
    readonly panel: "fs-resizable-panel";
    readonly handle: "fs-resizable-handle";
    readonly grip: "fs-resizable-grip";
};

export declare const RESIZABLE_STYLE: readonly string[];

export interface RadioGroupProps extends ChoiceGroupProps {
    orientation?: 'vertical' | 'horizontal';
    value?: string | null;
    defaultValue?: string | null;
    onChange?: (value: string) => void;
}

export interface RatingMessages {
    score: (value: number, max: number, readOnly: boolean) => string;
}

export interface RatingProps {
    value?: number | null;
    defaultValue?: number | null;
    max?: number;
    step?: number;
    clearable?: boolean;
    size?: 'sm' | 'md' | 'lg';
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    messages?: Partial<RatingMessages>;
}

export interface RefusedFile {
    readonly file: File;
    readonly reasons: readonly FileRefusal[];
}

export interface RejectedFile {
    readonly file: File;
    readonly reasons: readonly (FileRejectionReason | (string & {}))[];
}

export interface ResizableHandleProps {
    label: string;
    grip?: boolean;
    disabled?: boolean;
}

export interface ResizablePanelProps {
    id?: string;
    defaultSize?: PanelSize;
    minSize?: PanelSize;
    maxSize?: PanelSize;
    collapsible?: boolean;
    collapsedSize?: PanelSize;
}

export interface ResizableProps {
    orientation?: 'horizontal' | 'vertical';
    sizes?: readonly number[];
    defaultSizes?: readonly number[];
    onSizesChange?: (sizes: number[]) => void;
    onSizesCommit?: (sizes: number[]) => void;
    disabled?: boolean;
    step?: number;
    largeStep?: number;
    autoSaveId?: string;
}

export type Responsive<T> = T | {
    readonly base?: T;
    readonly sm?: T;
    readonly md?: T;
    readonly lg?: T;
};

export declare const SEARCH_MESSAGES: SearchMessages;

export declare const SELECT_CSS: string;

export declare const SELECT_MESSAGES: SelectMessages;

export declare const SHIMMER_CSS: string;

export declare const SIDEBAR_CLASS: {
    readonly shell: "fs-shell";
    readonly main: "fs-shell-main";
    readonly side: "fs-side";
    readonly head: "fs-side-head";
    readonly body: "fs-side-body";
    readonly foot: "fs-side-foot";
    readonly group: "fs-side-group";
    readonly groupHead: "fs-side-group-head";
    readonly groupLabel: "fs-side-label";
    readonly list: "fs-side-list";
    readonly item: "fs-side-item";
    readonly row: "fs-side-row";
    readonly text: "fs-side-text";
    readonly letter: "fs-side-letter";
    readonly badge: "fs-side-badge";
    readonly chevron: "fs-side-chev";
    readonly fold: "fs-btn fs-side-fold";
    readonly action: "fs-side-action";
    readonly quiet: "fs-side-action is-quiet";
    readonly separator: "fs-side-sep";
    readonly rail: "fs-side-rail";
    readonly loading: "fs-side-loading";
};

export declare const SIDEBAR_ICON = "M9 3v18M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z";

export declare const SIDEBAR_MESSAGES: SidebarMessages;

export declare const SIDEBAR_STYLE: readonly string[];

export declare const SIDEBAR_WIDTH = 256;

export declare const SKELETON_ROWS: readonly number[];

export declare const SKIP_LINK_CLASS = "fs-skip-link";

export declare const SKIP_LINK_MESSAGES: SkipLinkMessages;

export declare const SLIDER_CSS: string;

export declare const SLIDER_MESSAGES: SliderMessages;

export declare const SORTABLE_LIST_CLASS: {
    readonly root: "fs-sortable-box";
    readonly list: "fs-sortable";
    readonly row: "fs-sortable-row";
    readonly handle: "fs-btn fs-sortable-handle";
    readonly body: "fs-sortable-body";
};

export declare const SORTABLE_LIST_CSS: string;

export declare const SORTABLE_LIST_MESSAGES: SortableListMessages;

export declare const SPLIT_BUTTON_MESSAGES: SplitButtonMessages;

export declare const SPLIT_CLASS: {
    readonly group: "fs-group fs-split";
    readonly more: "fs-split-more";
};

export declare const STAR = "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z";

export declare const STEPPER_MESSAGES: StepperMessages;

export declare const STEPPER_STYLE: readonly string[];

export declare const STORE_CSS: string;

export type Say = (text: string) => void;

export type ScrollAlign = 'auto' | 'start' | 'center' | 'end';

export interface ScrollApi {
    isSticking(): boolean;
    isAtEnd(): boolean;
    scrollToEnd(options: {
        behavior: 'instant' | 'smooth';
    }): void;
}

export interface ScrollAreaProps {
    axis?: 'vertical' | 'horizontal' | 'both';
    scrollbars?: 'hover' | 'scroll' | 'auto' | 'always' | 'native';
    hideDelay?: number;
    stickToEnd?: boolean;
    fade?: boolean;
    label?: string;
}

export interface SearchInputProps extends InputProps {
    onSearch?: (value: string) => void;
    delay?: number;
    loading?: boolean;
    clearable?: boolean;
    messages?: Partial<SearchMessages>;
}

export interface SearchMessages extends InputClearMessages {
    search: string;
    loading: string;
}

export interface SelectManyProps extends SelectOnly, ManyValues {
    maxLabels?: number;
}

export interface SelectMessages {
    placeholder: string;
    clear: string;
    more: (count: number) => string;
}

export interface SelectOneProps extends SelectOnly, OneValue {
}

export interface SelectOptions {
    items: readonly ListEntry[];
    aria?: Attrs;
    placeholder?: string;
    size?: SelectSize;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
    clearable?: boolean;
    name?: string;
    form?: string;
    labelFor?: (value: string) => string | undefined;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
}

export type SelectProps = SelectOneProps | SelectManyProps;

export type SelectSize = 'sm' | 'md' | 'lg';

export declare const SeparatorPart: Part<{
    orientation?: "horizontal" | "vertical";
    decorative?: boolean;
    dashed?: boolean;
}>;

export interface SheetProps extends DialogProps {
    side?: SheetSide;
}

export type SheetSide = 'start' | 'end' | 'top' | 'bottom';

export declare const ShimmerPart: Part<object>;

export type Side = 'start' | 'end';

export interface SidebarAction {
    readonly label: string;
    readonly icon?: string;
    readonly onPress?: () => void;
    readonly items?: readonly MenuEntry[];
    readonly quiet?: boolean;
}

export type SidebarEntry<Icon = string> = SidebarItem<Icon> | SidebarGroup<Icon> | SidebarSeparator;

export interface SidebarGroup<Icon = string> {
    readonly type: 'group';
    readonly label: string;
    readonly value?: string;
    readonly items: readonly SidebarItem<Icon>[];
    readonly collapsible?: boolean;
    readonly defaultExpanded?: boolean;
    readonly action?: SidebarAction;
}

export interface SidebarHost {
    read(): SidebarSize & {
        [Key in 'side' | 'collapse' | 'shortcut' | 'sheetBelow']?: SidebarProps[Key] | undefined;
    } & {
        open: boolean;
    };
    narrow(narrow: boolean): void;
    toggle(): void;
    open(open: boolean): void;
    resize(width: number): void;
}

export interface SidebarItem<Icon = string> {
    readonly type?: 'item';
    readonly value: string;
    readonly label: string;
    readonly icon?: Icon;
    readonly href?: string;
    readonly target?: string;
    readonly badge?: string | number;
    readonly disabled?: boolean;
    readonly action?: SidebarAction;
    readonly items?: readonly SidebarItem<Icon>[];
    readonly defaultExpanded?: boolean;
    readonly onSelect?: () => void;
}

export interface SidebarMessages {
    toggle: string;
    resize: string;
    expand: (label: string) => string;
    loading: string;
    close: string;
}

export interface SidebarProps<Icon = string> {
    items: readonly SidebarEntry<Icon>[];
    label: string;
    value?: string | null;
    onNavigate?: (value: string, event: Event) => void;
    side?: 'start' | 'end';
    variant?: 'plain' | 'floating' | 'inset';
    collapse?: 'icon' | 'hide' | 'none';
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    expanded?: Readonly<Record<string, boolean>>;
    defaultExpanded?: Readonly<Record<string, boolean>>;
    onExpandedChange?: (expanded: Record<string, boolean>) => void;
    resizable?: boolean;
    width?: number;
    defaultWidth?: number;
    onWidthChange?: (width: number) => void;
    minWidth?: number;
    maxWidth?: number;
    sheetBelow?: number;
    shortcut?: string | false;
    loading?: boolean;
    messages?: Partial<SidebarMessages>;
}

export interface SidebarSeparator {
    readonly type: 'separator';
}

export interface SidebarSize {
    width?: number | undefined;
    minWidth?: number | undefined;
    maxWidth?: number | undefined;
}

export interface SidebarState {
    readonly open: boolean;
    readonly narrow: boolean;
}

export declare const SkeletonPart: Part<{
    shape?: "text" | "circle";
    still?: boolean;
}>;

export interface SkipLinkMessages {
    skip: string;
}

export interface SkipLinkProps {
    target: string;
    messages?: Partial<SkipLinkMessages>;
}

export interface SliderMark {
    readonly value: number;
    readonly label?: string;
}

export interface SliderMessages {
    start: string;
    end: string;
}

export interface SliderProps {
    value?: SliderValue;
    defaultValue?: SliderValue;
    min?: number;
    max?: number;
    step?: number;
    largeStep?: number;
    minStepsBetween?: number;
    orientation?: 'horizontal' | 'vertical';
    marks?: readonly (number | SliderMark)[];
    valueLabel?: 'none' | 'text' | 'thumb' | 'always';
    format?: Intl.NumberFormatOptions | ((value: number) => string);
    locale?: string;
    thumbLabels?: readonly string[];
    size?: 'sm' | 'md';
    name?: string;
    form?: string;
    disabled?: boolean;
    readOnly?: boolean;
    messages?: Partial<SliderMessages>;
}

export type SliderValue = number | readonly number[];

export interface SortableHandle {
    update(state: SortableListState): void;
    destroy(): void;
}

export interface SortableItem {
    readonly value: string;
    readonly label: string;
    readonly disabled?: boolean;
}

export interface SortableListMessages {
    move: (label: string) => string;
    hint: string;
    lifted: (label: string, position: number, count: number) => string;
    moved: (label: string, position: number, count: number) => string;
    dropped: (label: string, position: number, count: number) => string;
    canceled: (label: string) => string;
}

export interface SortableListProps<T extends SortableItem = SortableItem> {
    items: readonly T[];
    label: string;
    disabled?: boolean;
    messages?: Partial<SortableListMessages>;
}

export type SortableListState = Omit<SortableListProps, 'label'> & {
    onChange: (items: SortableItem[]) => void;
};

export declare const SpinnerPart: Part<{
    size?: "sm" | "md" | "lg";
    label?: string;
}>;

export interface SplitButtonMessages {
    more: string;
}

export interface SplitButtonProps extends ButtonProps, OpenProps, PlacementProps {
    items: readonly MenuEntry[];
    onSelect?: (value: string, item: MenuActionEntry) => void;
    menuDisabled?: boolean;
    messages?: Partial<SplitButtonMessages>;
}

export declare const StackPart: Part<{
    direction?: Responsive<"row" | "column">;
    gap?: Responsive<Gap>;
    align?: "start" | "center" | "end" | "baseline";
    justify?: "center" | "end" | "between";
    wrap?: boolean;
}>;

export interface StandardIssue {
    readonly message: string;
    readonly path?: readonly (PropertyKey | {
        readonly key: PropertyKey;
    })[] | undefined;
}

export type StandardResult<Output> = {
    readonly value: Output;
    readonly issues?: undefined;
} | {
    readonly issues: readonly StandardIssue[];
};

export interface StandardSchema<Input = unknown, Output = Input> {
    readonly '~standard': {
        readonly version: 1;
        readonly vendor: string;
        readonly validate: (value: unknown) => StandardResult<Output> | Promise<StandardResult<Output>>;
        readonly types?: {
            readonly input: Input;
            readonly output: Output;
        } | undefined;
    };
}

export declare const StatChangePart: Part<{
    direction?: "up" | "down";
    tone?: "success" | "danger";
}>;

export declare const StatDescriptionPart: Part<object>;

export declare const StatLabelPart: Part<object>;

export declare const StatPart: Part<{
    size?: "sm" | "md" | "lg";
}>;

export declare const StatUnitPart: Part<object>;

export declare const StatValuePart: Part<object>;

export interface StepItem<Icon = string> {
    readonly value: string;
    readonly label: string;
    readonly description?: string;
    readonly icon?: Icon;
    readonly completed?: boolean;
    readonly invalid?: boolean;
    readonly optional?: boolean;
    readonly loading?: boolean;
    readonly disabled?: boolean;
}

export interface StepperMessages {
    completed: string;
    invalid: string;
    optional: string;
    loading: string;
    previous: string;
    next: string;
}

export interface StepperProps<Icon = string> {
    items: readonly StepItem<Icon>[];
    label: string;
    value?: string | null;
    defaultValue?: string;
    onChange?: (value: string) => void;
    orientation?: 'horizontal' | 'vertical';
    linear?: boolean;
    clickable?: boolean;
    loop?: boolean;
    size?: 'sm' | 'md' | 'lg';
    labelPlacement?: 'end' | 'bottom';
    controls?: boolean;
    keepMounted?: boolean;
    messages?: Partial<StepperMessages>;
}

export interface SwitchIcons {
    readonly on: string;
    readonly off: string;
}

export interface SwitchProps extends ChoiceProps {
    checked?: boolean;
    defaultChecked?: boolean;
    value?: string;
    icons?: boolean | SwitchIcons;
    loading?: boolean;
    onChange?: (checked: boolean) => void;
}

export declare const TABS_STYLE: readonly string[];

export declare const TAGS_INPUT_CLASS = "fs-field fs-input-group fs-tags";

export declare const TAGS_INPUT_CSS: string;

export declare const TAGS_INPUT_MESSAGES: TagsInputMessages;

export declare const TAGS_INPUT_PROPS: readonly [
    "value",
    "defaultValue",
    "onChange",
    "separators",
    "max",
    "duplicates",
    "validate",
    "addOnBlur",
    "clearable",
    "placeholder",
    "size",
    "name",
    "form",
    "required",
    "disabled",
    "readOnly",
    "invalid",
    "messages"
];

export declare const TAG_MESSAGES: TagMessages;

export declare const TAG_STYLE: readonly string[];

export declare const TIME_MESSAGES: TimeMessages;

export declare const TOAST_CLASS = "fs-toast";

export declare const TOAST_CSS: string;

export declare const TOAST_MESSAGES: ToastMessages;

export declare const TOGGLE_CLASS = "fs-btn fs-toggle";

export declare const TOGGLE_STYLE: readonly string[];

export declare const TOOLBAR_CLASS: {
    readonly root: "fs-toolbar fs-tools";
    readonly group: "fs-tools-group";
    readonly separator: "fs-tools-sep";
    readonly input: "fs-field fs-input fs-tools-input";
    readonly link: "fs-btn";
};

export declare const TOOLBAR_STYLE: readonly string[];

export declare const TOUR_CLASS: {
    readonly root: "fs-tour";
    readonly foot: "fs-tour-foot";
    readonly progress: "fs-tour-progress";
};

export declare const TOUR_MESSAGES: TourMessages;

export declare const TRACE_CSS: string;

export declare const TRACE_MESSAGES: TraceMessages;

export declare const TREE_SELECT_CLASS: {
    readonly root: "fs-tree-select";
    readonly field: "fs-field fs-input-group fs-tree-select-field";
    readonly input: "fs-input";
    readonly popup: "fs-tree-select-pop";
};

export declare const TREE_SELECT_CSS: string;

export declare const TREE_SELECT_MESSAGES: Pick<TreeSelectMessages, 'placeholder' | 'options' | 'clear'>;

export declare const TREE_VIEW_MESSAGES: TreeViewMessages;

export declare const TREE_VIEW_STYLE: readonly string[];

export interface TabItem<Icon = string> {
    readonly value: string;
    readonly label: string;
    readonly icon?: Icon;
    readonly count?: number | string;
    readonly disabled?: boolean;
}

export interface TabNavItem<Icon = string> extends TabItem<Icon> {
    readonly href: string;
}

export interface TabNavProps<Icon = string> extends TabsLook {
    items: readonly TabNavItem<Icon>[];
    label: string;
    value: string | null;
    onNavigate?: (value: string, event: MouseEvent) => void;
}

export declare const TableBodyPart: Part<object>;

export declare const TableCaptionPart: Part<object>;

export declare const TableCellPart: Part<Align>;

export declare const TableFooterPart: Part<object>;

export declare const TableHeadPart: Part<Align & {
    sort?: "ascending" | "descending" | "none";
}>;

export declare const TableHeaderPart: Part<object>;

export interface TableOfContentsProps {
    target?: string | HTMLElement;
    headings?: string;
    items?: readonly ContentsItem[];
    offset?: number;
    label?: string;
    onNavigate?: (id: string, event: MouseEvent) => void;
}

export declare const TablePart: Part<{
    size?: "sm" | "md";
    sticky?: boolean;
}>;

export declare const TableRowPart: Part<{
    selected?: boolean;
}>;

export declare const TableScrollPart: Part<{
    label?: string;
}>;

export interface TabsProps<Icon = string> extends TabsLook {
    items: readonly TabItem<Icon>[];
    label: string;
    value?: string | null;
    defaultValue?: string;
    onChange?: (value: string) => void;
    orientation?: 'horizontal' | 'vertical';
    activation?: 'automatic' | 'manual';
    keepMounted?: boolean;
    loop?: boolean;
}

export interface TagMessages {
    remove: (label: string) => string;
}

export interface TagProps<Icon = string> {
    label: string;
    icon?: Icon;
    tone?: Tone;
    look?: 'solid' | 'soft' | 'outline';
    size?: 'sm' | 'md' | 'lg';
    removable?: boolean;
    onRemove?: () => void;
    selectable?: boolean;
    selected?: boolean;
    defaultSelected?: boolean;
    onChange?: (selected: boolean) => void;
    disabled?: boolean;
    messages?: Partial<TagMessages>;
}

export interface TagsHandle {
    update(state: TagsInputState): void;
    destroy(): void;
}

export interface TagsInputMessages {
    tags: string;
    remove: (tag: string) => string;
    clear: string;
    added: (tag: string) => string;
    removed: (tag: string) => string;
    duplicate: (tag: string) => string;
    full: (max: number) => string;
    refused: (tag: string) => string;
}

export interface TagsInputProps {
    value?: readonly string[];
    defaultValue?: readonly string[];
    separators?: readonly string[];
    max?: number;
    duplicates?: boolean;
    validate?: (tag: string) => boolean | string;
    addOnBlur?: boolean;
    clearable?: boolean;
    placeholder?: string;
    size?: FieldSize;
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    invalid?: boolean;
    messages?: Partial<TagsInputMessages>;
}

export interface TagsInputState extends TagsInputProps {
    onChange?: ((value: string[]) => void) | undefined;
}

export declare const TextPart: Part<{
    size?: "xs" | "sm" | "md" | "lg";
    tone?: "muted" | "danger";
    weight?: "medium" | "bold";
    clamp?: 1 | 2 | 3 | 4 | 5 | 6;
}>;

export interface TextProps {
    value?: string;
    defaultValue?: string;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
}

export interface TextareaProps extends TextProps {
    autoResize?: boolean;
    minRows?: number;
    maxRows?: number;
    resize?: 'none' | 'vertical';
}

export type TimeMessages = Pick<TimeEditorMessages, 'incomplete' | 'emptySegment' | 'clear' | 'pickTime' | 'hours' | 'minutes' | 'dayPeriod' | 'setTime' | 'shortcuts'> & {
    time: string;
    unavailable: string;
};

export interface TimePickerProps extends Shared {
    min?: string;
    max?: string;
    isTimeDisabled?: (time: string) => boolean;
    messages?: Partial<TimeMessages>;
}

export interface ToastAction<Content = string> {
    label: Content;
    onPress?: () => unknown;
    href?: string;
}

export interface ToastApi<Content = string> {
    (title: Content, options?: ToastOptions<Content>): string;
    (options: ToastOptions<Content>): string;
    info(title: Content, options?: ToastOptions<Content>): string;
    success(title: Content, options?: ToastOptions<Content>): string;
    warning(title: Content, options?: ToastOptions<Content>): string;
    danger(title: Content, options?: ToastOptions<Content>): string;
    loading(title: Content, options?: ToastOptions<Content>): string;
    promise<Value>(promise: Promise<Value> | (() => Promise<Value>), messages: {
        loading: Content | ToastOptions<Content>;
        success?: ToastMessage<Content, Value>;
        danger?: ToastMessage<Content, unknown>;
    }): string;
    update(id: string, options: ToastOptions<Content>): boolean;
    dismiss(id?: string): void;
}

export type ToastMessage<Content, Value> = Content | ToastOptions<Content> | ((value: Value) => Content | ToastOptions<Content>);

export interface ToastMessages {
    region: string;
    close: string;
    pending: string;
}

export interface ToastOptions<Content = string> {
    id?: string;
    title?: Content;
    description?: Content | undefined;
    tone?: ToastTone;
    duration?: number;
    action?: ToastAction<Content> | undefined;
    dismissible?: boolean;
    onDismiss?: () => void;
}

export type ToastPosition = 'top-start' | 'top-center' | 'top-end' | 'bottom-start' | 'bottom-center' | 'bottom-end';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger' | 'loading';

export interface ToasterProps {
    position?: ToastPosition;
    limit?: number;
    expanded?: boolean;
    shortcut?: string | null;
    messages?: Partial<ToastMessages>;
}

export interface ToggleGroupProps<Icon = string> {
    items: readonly ToggleItem<Icon>[];
    label: string;
    value?: readonly string[];
    defaultValue?: readonly string[];
    onChange?: (value: string[]) => void;
    multiple?: boolean;
    emptiable?: boolean;
    orientation?: 'horizontal' | 'vertical';
    spacing?: 0 | 1 | 2 | 3 | 4;
    variant?: ToggleVariant | 'segmented';
    size?: ToggleSize;
    disabled?: boolean;
    iconOnly?: boolean;
    loop?: boolean;
}

export interface ToggleItem<Icon = string> {
    readonly value: string;
    readonly label: string;
    readonly icon?: Icon;
    readonly disabled?: boolean;
}

export interface ToggleProps {
    pressed?: boolean;
    defaultPressed?: boolean;
    onChange?: (pressed: boolean) => void;
    variant?: ToggleVariant;
    size?: ToggleSize;
    disabled?: boolean;
    label?: string;
}

export type ToggleSize = 'sm' | 'md' | 'lg';

export type ToggleVariant = 'ghost' | 'outline';

export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface ToolbarButtonProps extends Omit<ButtonProps, 'type'> {
    label?: string;
}

export interface ToolbarGroupProps {
    label?: string;
    disabled?: boolean;
}

export interface ToolbarProps {
    label: string;
    orientation?: 'horizontal' | 'vertical';
    loop?: boolean;
    disabled?: boolean;
    variant?: 'box' | 'plain';
}

export interface TooltipProps extends OpenProps, PlacementProps {
    text: string;
    purpose?: 'name' | 'description';
    delay?: number;
    closeDelay?: number;
    arrow?: boolean;
    shortcut?: string;
}

export interface TourMessages {
    previous: string;
    next: string;
    done: string;
    close: string;
    progress: (step: number, count: number) => string;
}

export interface TourProps extends OpenProps {
    steps: readonly TourStep[];
    step?: number;
    defaultStep?: number;
    onStepChange?: (step: number) => void;
    onFinish?: () => void;
    messages?: Partial<TourMessages>;
}

export interface TourStep {
    readonly target?: FocusTarget;
    readonly title: string;
    readonly description?: string;
    readonly side?: OverlaySide;
    readonly align?: OverlayAlign;
}

export type TraceMessages = Record<TraceState, string>;

export declare const TracePart: Part<object>;

export type TraceState = 'pending' | 'running' | 'done' | 'error';

export interface TraceStepProps {
    label: string;
    state?: TraceState;
    description?: string;
    time?: string;
    icon?: string;
    href?: string;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    autoOpen?: boolean;
    messages?: Partial<TraceMessages>;
}

export interface TreeSelectHandle {
    readonly id: string;
    update(): void;
    destroy(): void;
}

export interface TreeSelectMessages extends TreeViewMessages {
    placeholder: string;
    options: string;
    clear: string;
}

export interface TreeSelectProps<Icon = string> extends Pick<TreeViewProps<Icon>, 'items' | 'checkStrategy' | 'defaultExpanded' | 'loadChildren' | 'lines'> {
    value?: readonly string[];
    defaultValue?: readonly string[];
    multiple?: boolean;
    leavesOnly?: boolean;
    labelFor?: (value: string) => string | undefined;
    clearable?: boolean;
    placeholder?: string;
    size?: FieldSize;
    name?: string;
    form?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    invalid?: boolean;
    messages?: Partial<TreeSelectMessages>;
}

export interface TreeSelectState {
    readonly values: readonly string[];
    readonly text: string;
    readonly open: boolean;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly required?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
}

export interface TreeViewItem<Icon = string> {
    readonly value: string;
    readonly label: string;
    readonly icon?: Icon;
    readonly disabled?: boolean;
    readonly href?: string;
    readonly children?: readonly TreeViewItem<Icon>[];
}

export interface TreeViewMessages {
    expanded: string;
    collapsed: string;
    loading: (label: string) => string;
    loadFailed: (label: string) => string;
    failed: string;
}

export interface TreeViewProps<Icon = string> {
    items: readonly TreeViewItem<Icon>[];
    label: string;
    selection?: 'single' | 'multiple' | 'none';
    value?: readonly string[];
    defaultValue?: readonly string[];
    onChange?: (value: string[]) => void;
    activation?: 'automatic' | 'manual';
    checkable?: boolean;
    checked?: readonly string[];
    defaultChecked?: readonly string[];
    onCheckedChange?: (checked: string[]) => void;
    checkStrategy?: 'leaf' | 'trunk' | 'branch' | 'independent';
    expanded?: readonly string[];
    defaultExpanded?: readonly string[];
    onExpandedChange?: (expanded: string[]) => void;
    expandOnPress?: boolean;
    loadChildren?: (value: string, options: {
        signal: AbortSignal;
    }) => void | Promise<unknown>;
    current?: string | null;
    onAction?: (value: string, event: Event | undefined) => void;
    disabled?: boolean;
    keepMounted?: boolean;
    size?: 'sm' | 'md';
    lines?: boolean;
    name?: string;
    messages?: Partial<TreeViewMessages>;
}

export declare const TypingIndicatorPart: Part<{
    label?: string;
}>;

export declare const VIRTUAL_CLASS: {
    readonly root: "fs-virtual";
    readonly canvas: "fs-virtual-canvas";
    readonly row: "fs-virtual-row";
};

export declare const VIRTUAL_PROPS: readonly [
    "items",
    "label",
    "itemKey",
    "estimate",
    "gap",
    "overscan",
    "height",
    "initialIndex",
    "onEndReached",
    "onRangeChange",
    "controller"
];

export type ValueProps = OneValue | ManyValues;

export interface VirtualController {
    scrollToIndex(index: number, options?: {
        align?: ScrollAlign;
    }): void;
    readonly range: {
        readonly start: number;
        readonly end: number;
    } | null;
}

export interface VirtualHandle<T> {
    update(props: VirtualScrollerProps<T>): void;
    destroy(): void;
}

export interface VirtualScrollerProps<T> {
    items: readonly T[];
    label: string;
    itemKey?: (item: T, index: number) => string | number;
    estimate?: number | ((item: T, index: number) => number);
    gap?: number;
    overscan?: number;
    height?: number;
    initialIndex?: number;
    onEndReached?: () => void;
    onRangeChange?: (range: {
        start: number;
        end: number;
    }) => void;
    controller?: VirtualController;
}

export declare const VisuallyHiddenPart: Part<object>;

export interface WindowOpenProps extends Omit<OpenProps, 'onOpenChange'> {
    onOpenChange?: (open: boolean, details: OpenChangeDetails) => void;
}

export declare const accordionClass: (variant: AccordionProps["variant"]) => string;

export declare const adoptAttachment: (el: Element | null | undefined) => void;

export declare const adoptDateStyle: (el: Element | null | undefined) => void;

export declare const adoptPrompt: (el: Element | null | undefined) => void;

export declare function adoptUiStyle(el: Element | null | undefined): void;

export declare function adoptWith(...css: readonly string[]): (el: Element | null | undefined) => void;

export declare function applyColorMode(mode: ColorMode, target?: HTMLElement): void;

export declare const ariaLabel: (aria: Attrs | undefined) => string | undefined;

export declare const asList: (error: string | readonly string[] | undefined) => readonly string[];

export declare function attachmentView(props: Loose<AttachmentProps>): AttachmentView;

export declare function avatarAttrs(props: Omit<AvatarProps, 'src' | 'delay'>): Attrs;

export declare function avatarGroup(props: AvatarGroupProps): {
    shown: readonly AvatarItem[];
    rest: number;
    more: string;
};

export declare const boxAnchor: (box: () => Element | null | undefined) => {
    getBoundingClientRect: () => DOMRect;
};

export declare function buttonAttrs(props: ButtonProps & Partial<Pick<IconButtonProps, 'label'>>): Attrs;

export declare function buttonLook(props: {
    variant?: ButtonVariant;
    size?: ButtonSize;
    tone?: 'danger';
}): Attrs;

export declare const carouselAttrs: (props: Pick<CarouselProps, "arrows">) => Attrs;

export declare const carouselClass: (orientation: CarouselProps["orientation"]) => string;

export declare const carouselRow: (props: Pick<CarouselProps, "perView" | "gap">) => Attrs;

export declare const checkFile: (props: Pick<FileUploadProps, "validate" | "multiple" | "directory">, current: () => readonly File[], pathOf: (file: File) => string) => (file: File, { accepted }: {
    accepted: readonly File[];
}) => string | undefined;

export declare function checkSchema<Output>(schema: StandardSchema<unknown, Output>, value: unknown): Checked<Output> | Promise<Checked<Output>>;

export declare const choiceClass: (variant: ChoiceVariant | undefined) => string;

export declare const choicesClass: (orientation?: RadioGroupProps["orientation"]) => string;

export declare function chooseItem(item: MenuActionEntry, event: Event, onSelect: ((value: string, item: MenuActionEntry) => void) | undefined): unknown;

export declare const chosenIcon: (items: readonly ListEntry[], value: unknown) => string | undefined;

export declare const closeAttrs: (messages: Partial<CloseMessages> | undefined) => Attrs;

export declare function codeView(props: Loose<CodeBlockProps>): CodeView;

export declare const colorFormat: (format: ColorPickerFormat | undefined) => "hex" | "srgb" | "hsl" | "oklch";

export declare function colorModeItems(props: {
    modes?: readonly ColorMode[] | undefined;
    messages?: Partial<ColorModeMessages> | undefined;
}): readonly ToggleItem[];

export declare const comboboxAnnouncement: (messages: Partial<ComboboxMessages> | undefined) => (change: {
    type: string;
    label?: string;
}) => string | null;

export declare const comboboxClass: {
    readonly root: "fs-combo-root";
    readonly box: "fs-field fs-combo";
    readonly chips: "fs-combo-chips";
    readonly chip: "fs-badge fs-combo-chip";
    readonly list: "fs-pop fs-pop-menu fs-select-list";
};

export declare function comboboxStatus(state: {
    status: ListStatus;
    count: number;
}, freeText: boolean | undefined, messages: Partial<ComboboxMessages> | undefined): {
    text: string;
    quiet: boolean;
    loading: boolean;
};

export declare const commandRows: (items: unknown) => readonly CommandEntry[];

export declare const commandStatus: (status: CommandProps["status"], messages: Partial<CommandMessages> | undefined) => string;

export declare const contentsAttrs: (item: ContentsItem, current: string | undefined) => Attrs;

export declare const controlAttrs: (props: {
    aria?: Attrs | undefined;
    invalid?: boolean | undefined;
    size?: SelectSize | undefined;
}) => Attrs;

export declare function controlError(el: Control, messages: Partial<FieldMessages> | undefined): string | undefined;

export declare function copyView(props: Look, state: CopyState): {
    attrs: Attrs;
    mark: string;
    text: string | undefined;
};

export declare function createCopier(read: () => {
    value?: CopyButtonProps['value'];
    messages?: CopyButtonProps['messages'] | undefined;
}, draw: (state: CopyState) => void, say: (text: string) => void, onCopy?: (done: boolean) => void): Copier;

export declare function createFloating(read: () => FloatingState): {
    mount(slot: HTMLElement): () => void;
};

export declare function createForm<Rows extends FormRows = FormRows>(options?: FormOptions<Rows>): FormStore<Rows>;

export declare function createStore(root: HTMLElement, multiple: boolean, focus: () => void): HTMLSelectElement;

export declare function createVirtualController(): VirtualController;

export declare const drawerAttrs: (props: {
    size?: OverlaySize | undefined;
    snapPoints?: readonly DrawerSnapPoint[] | undefined;
}) => Attrs;

export declare const entryKey: (entry: SidebarEntry<unknown>, index: number) => string;

export declare function fieldError(root: Element | null | undefined, messages: Partial<FieldMessages> | undefined): string | undefined;

export declare function fileDetail(file: {
    readonly name: string;
    readonly size: number;
}): string;

export declare const fileKey: (file: File) => string;

export declare function fileRow(file: File, props: Pick<FileUploadProps, 'statusOf' | 'messages'>): FileRow;

export declare function fillStore(store: HTMLSelectElement, values: readonly string[]): void;

export declare const firstRows: (count: number) => readonly number[];

export declare const firstValue: (props: Pick<NativeSelectProps, "value" | "defaultValue" | "placeholder">) => string | undefined;

export declare function fitCode(el: HTMLElement | null | undefined, rows: number | undefined): void;

export declare function fitRows(el: HTMLElement | null | undefined, props: Pick<TextareaProps, 'minRows' | 'maxRows'>): void;

export declare function flyoutEntries(item: SidebarItem<unknown>, go: Go): readonly MenuEntry[];

export declare function focusInside(root: HTMLElement, to?: (options?: FocusOptions) => void | undefined): () => void;

export declare function formValues(form: HTMLFormElement, data?: FormData): FormValues;

export declare const fromTreeValue: (value: string | string[] | null | undefined) => string[];

export declare const given: <T extends object>(props: T) => {
    [K in keyof T]?: Exclude<T[K], undefined>;
};

export declare function goPage(page: number, event: Event | undefined, onNavigate: PaginationProps['onNavigate']): void;

export declare function groupAttrs(id: string, props: Pick<ChoiceGroupProps, 'label' | 'description'>, aria?: Attrs): Attrs;

export declare const handleAttrs: (props: {
    label: string;
}) => Attrs;

export declare const handleMoves: (snapPoints: readonly DrawerSnapPoint[] | undefined) => boolean;

export declare const hasPanel: (item: NavigationMenuItem<unknown>) => boolean;

export declare const holdsPage: (item: NavigationMenuItem<unknown>, value: string | null | undefined) => Attrs;

export declare function hubOf(form: HTMLFormElement): FormHub;

export declare const idList: (...ids: readonly (string | false | null | undefined)[]) => string | undefined;

export declare const imageAttrs: (props: Pick<ImageProps, "ratio" | "fit" | "shape" | "fallbackSrc">) => Attrs;

export declare function indicatorView(props: Omit<IndicatorProps, 'label'>): IndicatorView;

export declare function initialsOf(name: string): string;

export declare const inputAttrs: (props: {
    size?: FieldSize | undefined;
    invalid?: boolean | undefined;
}) => Attrs;

export declare const isCurrent: (item: SidebarItem<unknown>, value: string | null | undefined, icons: boolean) => boolean;

export declare function isExpanded(entry: SidebarItem<unknown> | SidebarGroup<unknown>, value: string | null | undefined, chosen: Readonly<Record<string, boolean>> | undefined): boolean;

export declare const isGroup: (item: Item | OptionGroup) => item is OptionGroup;

export declare const keepFocus: (event: Pick<Event, "preventDefault">) => void;

export declare function keepTyped(props: Pick<NumberInputProps, 'step' | 'min' | 'max' | 'format' | 'locale'>, next: number | null, change: NumberChange, parse: (text: string, locale?: string, format?: Intl.NumberFormatOptions) => number | null, pageLocale: (el: Element) => string | undefined): boolean;

export declare const keepsFocus: (event: FocusEvent) => boolean;

export declare const labelOf: (props: {
    items: readonly ListEntry[];
    labelFor?: SelectOptions["labelFor"] | undefined;
}) => ((value: string) => string) | undefined;

export declare const listRows: (entries: readonly ListEntry[]) => ListRow[];

export declare function listenShortcut(keys: () => string | false | undefined, matches: (event: KeyboardEvent, shortcut: string) => boolean, run: () => void): () => void;

export declare const maskAttrs: (mask: string) => {
    inputMode: "numeric" | undefined;
    pattern: string;
};

export declare const maskText: (text: string, mask: string) => string;

export declare function mentionAt(text: string, trigger: string): {
    at: number;
    query: string;
} | undefined;

export declare const mentionsFor: (items: readonly Item[], query: string) => readonly Item[];

export declare const menuKey: (item: MenuActionEntry | MenuCheckboxEntry) => string;

export declare const menubarTrigger: Attrs;

export declare const mountAlert: (el: Element | null | undefined) => void;

export declare function mountButton(el: Element | null | undefined): void;

export declare function mountCalendar(root: HTMLElement, first: DateState): DateHandle;

export declare const mountCheck: (el: Element | null | undefined) => void;

export declare const mountChevron: (el: Element | null | undefined) => void;

export declare function mountClear(el: Element | null | undefined): void;

export declare function mountClip(el: Element | null | undefined): void;

export declare const mountClose: (el: Element | null | undefined) => void;

export declare function mountColor(root: HTMLElement, read: () => {
    value: string | null;
    required: boolean;
    disabled: boolean;
    form: string | undefined;
}, reset: () => void): ColorHandle;

export declare function mountCombobox(root: HTMLElement): () => void;

export declare function mountCommand(el: Element | null | undefined): void;

export declare function mountContents(nav: HTMLElement, read: () => ContentsOptions, show: (state: ContentsState) => void): {
    update(): void;
    press(id: string): void;
    stop(): void;
};

export declare function mountCopy(el: Element | null | undefined): void;

export declare const mountDatePicker: (root: HTMLElement, first: DateState) => DateHandle;

export declare const mountDateTimePicker: (root: HTMLElement, first: DateState) => DateHandle;

export declare const mountDialog: (el: Element | null | undefined) => void;

export declare function mountDrawer(el: Element | null | undefined): void;

export declare function mountEye(el: Element | null | undefined): void;

export declare function mountField(root: HTMLElement, read: () => Pick<FieldProps, 'name' | 'required' | 'count' | 'messages'>, show: (state: FieldState) => void): Mounted;

export declare function mountFileIcon(source: string): (el: Element | null | undefined) => void;

export declare function mountForm<Output>(form: HTMLFormElement, read: () => FormProps<Output>, show: (state: FormState) => void): Mounted;

export declare const mountGrip: Mount;

export declare function mountImage(root: HTMLElement): () => void;

export declare function mountMask(input: HTMLInputElement, read: () => string): () => void;

export declare function mountMention(root: HTMLElement, first: MentionState): MentionHandle;

export declare const mountMenu: (el: Element | null | undefined) => void;

export declare function mountMessageScroller(root: HTMLElement, api: ScrollApi, say: Say, read: () => Pick<MessageScrollerProps, 'follow' | 'onReachStart' | 'messages'>): Mounted;

export declare const mountMinus: Mount;

export declare function mountMonthPicker(root: HTMLElement, given: DateState): DateHandle;

export declare const mountMore: Mount;

export declare function mountNativeSelect(el: HTMLSelectElement, read: () => Pick<NativeSelectProps, 'value' | 'defaultValue' | 'placeholder'>, change: (value: string) => void): () => void;

export declare const mountNext: (el: Element | null | undefined) => void;

export declare const mountPause: (el: Element | null | undefined) => void;

export declare const mountPipette: (el: Element | null | undefined) => void;

export declare const mountPlay: (el: Element | null | undefined) => void;

export declare const mountPlus: Mount;

export declare const mountPopover: (el: Element | null | undefined) => void;

export declare function mountPreview(file: File): (el: Element | null | undefined) => void;

export declare const mountPrevious: (el: Element | null | undefined) => void;

export declare function mountQuestionnaire(form: HTMLFormElement, read: () => Loose<QuestionnaireProps>, draw: (state: QuestionnaireState) => void): QuestionnaireHandle;

export declare const mountScrollArea: (el: Element | null | undefined) => void;

export declare const mountSearch: (el: Element | null | undefined) => void;

export declare function mountSelect(root: HTMLElement): () => void;

export declare function mountSend(el: Element | null | undefined): void;

export declare const mountShortcut: (shortcut: string, format: (shortcut: string) => string, aria: (shortcut: string) => string) => (el: Element | null | undefined) => void;

export declare function mountSidebar(shell: HTMLElement, host: SidebarHost, matches: (event: KeyboardEvent, shortcut: string) => boolean): () => void;

export declare const mountSkipLink: (el: Element | null | undefined) => void;

export declare function mountSortable(box: HTMLElement, first: SortableListState): SortableHandle;

export declare const mountSplit: (el: Element | null | undefined) => void;

export declare function mountSvg(source: string): Mount;

export declare function mountTabNav(nav: HTMLElement): () => void;

export declare function mountTagsInput(root: HTMLElement, first: TagsInputState): TagsHandle;

export declare function mountThumbnail(file: File, pictures: boolean): (el: Element | null | undefined) => void;

export declare const mountTimePicker: (root: HTMLElement, first: DateState) => DateHandle;

export declare function mountToast(el: Element | null | undefined): void;

export declare function mountTour(el: HTMLElement): {
    update(step: TourStep | undefined): void;
    stop(): void;
};

export declare function mountTraceMark(state: TraceState | undefined, source: string | undefined): (el: Element | null | undefined) => void;

export declare function mountTreeForm(root: HTMLElement, read: () => {
    name: string | undefined;
    values: readonly string[];
    disabled: boolean;
}, reset: () => void): () => void;

export declare function mountTreeSelect(root: HTMLElement, read: () => TreeSelectState, on: {
    open: (open: boolean) => void;
    reset: () => void;
}): TreeSelectHandle;

export declare const mountUpload: (el: Element | null | undefined) => void;

export declare function mountVirtual<T>(root: HTMLElement, first: VirtualScrollerProps<T>, draw: (rows: readonly number[]) => void): VirtualHandle<T>;

export declare function moveItem<T>(list: readonly T[], from: number, to: number): T[];

export declare function navigate(event: Event, value: string, onNavigate: ((value: string, event: Event) => void) | undefined): void;

export declare const navigationKey: (item: {
    value?: string | undefined;
    href?: string | undefined;
    label?: string | undefined;
}) => string;

export declare const navigationTop: Attrs;

export declare const numberFormat: (props: Pick<NumberInputProps, "step" | "format">) => Intl.NumberFormatOptions | undefined;

export declare function onReset(root: HTMLElement, form: () => HTMLFormElement | null | undefined, run: () => void): () => void;

export declare const openActions: (read: () => boolean, setOpen: (open: boolean) => void) => OpenActions;

export declare const openDetails: (details: {
    readonly reason: string;
} | undefined) => OpenChangeDetails;

export declare const otpChar: (props: Pick<OtpInputProps, "masked" | "placeholder">, char: string | null) => string;

export declare function otpGroups(props: Pick<OtpInputProps, 'length' | 'groups'>): number[][];

export declare const ownName: (id: string, aria: Readonly<Record<string, unknown>>) => Attrs;

export declare const ownsKey: (event: KeyboardEvent) => boolean;

export declare const pageCountOf: (props: Pick<PaginationProps, "pageCount" | "total" | "pageSize">) => number;

export declare const pageDir: () => Dir;

export declare const pageLook: (size: ButtonSize | undefined, icon: boolean) => Attrs;

export declare function partAttrs<P extends object>(spec: Part<P>, props: P): Attrs;

export declare function partRest<P extends object>(spec: Part<P>, props: P): Record<string, unknown>;

export declare const placement: (props: PlacementProps & {
    arrow?: boolean | undefined;
}) => PlacementProps;

export declare function plainPress(event: Event): boolean;

export declare function pressBox(event: Pick<Event, 'target' | 'currentTarget'>, text: PromptText): void;

export declare function pressButton(event: Pick<Event, 'currentTarget' | 'preventDefault'>, props: ButtonProps, onPress: (() => void) | undefined): void;

export declare function pressContents(id: string, event: MouseEvent, onNavigate: TableOfContentsProps['onNavigate'], press: (id: string) => void): void;

export declare function pressPages(event: Event, page: number, onNavigate: PaginationProps['onNavigate']): void;

export declare function pressSend(event: MouseEvent, text: PromptText, files: PromptFiles, props: Pick<Loose<PromptInputProps>, 'busy' | 'disabled' | 'onSubmit' | 'onStop' | 'fileState'>, sending: (on: boolean) => void): void;

export declare function pressSidebarItem(item: SidebarItem<unknown>, event: Event, onNavigate: SidebarProps['onNavigate']): boolean;

export declare function pressTabLink(event: MouseEvent, item: TabNavItem<unknown>, onNavigate: TabNavProps['onNavigate']): void;

export declare function progressCircleView(props: ProgressCircleProps): ProgressCircleView;

export declare function progressView(props: ProgressProps): ProgressView;

export declare const promptBlocked: (props: Pick<Loose<PromptInputProps>, "fileState">, text: string, files: readonly File[], sending: boolean) => boolean;

export declare const promptChanged: (change: PromptFileChange & {
    readonly reason: string;
}, messages: Partial<PromptInputMessages> | undefined) => string | null;

export declare function promptFile(file: File, props: Pick<Loose<PromptInputProps>, 'fileState' | 'messages'>): Loose<AttachmentProps> & {
    readonly preview: File | undefined;
};

export declare function promptSend(props: Pick<Loose<PromptInputProps>, 'busy' | 'disabled' | 'messages'>, blocked: boolean): {
    attrs: Attrs;
    mark: string;
};

export declare const promptWords: (messages: Partial<PromptInputMessages> | undefined) => typeof PROMPT_INPUT_MESSAGES;

export declare const questionnaireStart: (props: Loose<QuestionnaireProps>) => QuestionnaireState;

export declare function questionnaireView(id: string, props: Loose<QuestionnaireProps>, state: QuestionnaireState): QuestionnaireView;

export declare const railAttrs: (props: SidebarSize & {
    messages?: Partial<SidebarMessages> | undefined;
    controls: string;
}) => Attrs;

export declare function ratingNames<Rest extends object>(props: Pick<Loose<RatingProps>, 'messages' | 'readOnly'>, rest: Rest): {
    rest: Rest;
    score: (value: number, max: number) => string;
};

export declare function refusalText(refused: RefusedFile, props: Limits): string;

export declare const removeName: (label: string, messages: Partial<TagMessages> | undefined) => string;

export declare function removeTag(from: EventTarget | null, remove: () => void): void;

export declare const rowAttrs: (index: number, count: number) => Attrs;

export declare const rowKey: <T>(props: Pick<VirtualScrollerProps<T>, "items" | "itemKey">, index: number) => string | number;

export declare function runCommand(props: Pick<CommandProps, 'items' | 'emptyItems'>, value: string, onSelect: ((value: string, item: CommandItem, own?: unknown) => unknown) | undefined): unknown;

export declare const safeHref: <T extends string | undefined>(href: T) => T;

export declare function scrollAxes(props: ScrollAreaProps): readonly ('vertical' | 'horizontal')[];

export declare const scrollViewAttrs: (props: {
    label?: string | undefined;
}) => Attrs;

export declare function searchReporter(report: (text: string) => void): {
    changed: (query: string, change: {
        reason: string;
        composing: boolean;
    }) => void;
    opened: () => void;
};

export declare function searcher(read: () => {
    delay?: number | undefined;
    clearable?: boolean | undefined;
    onSearch?: ((value: string) => void) | undefined;
}): {
    changed(value: string): void;
    key(event: KeyboardEvent): void;
    stop: () => void;
};

export declare function sendPrompt(text: PromptText, files: PromptFiles, props: Pick<Loose<PromptInputProps>, 'busy' | 'disabled' | 'onSubmit' | 'fileState'>, sending: (on: boolean) => void): void;

export declare const shellAttrs: (props: {
    side?: SidebarProps["side"] | undefined;
    variant?: SidebarProps["variant"] | undefined;
    collapse?: SidebarProps["collapse"] | undefined;
    sheetBelow?: number | undefined;
    open: boolean;
    narrow: boolean;
}) => Attrs;

export declare const sidebarName: (item: Pick<SidebarItem<unknown>, "label" | "badge">) => string;

export declare const sidebarRowAttrs: (item: SidebarItem<unknown>, current: boolean) => Attrs;

export declare const sidebarState: (props: {
    open: boolean;
    collapse?: SidebarProps["collapse"] | undefined;
}) => "open" | "icon" | "hidden";

export declare function sizeRef(changed: (size: ElementSize | undefined) => void): (el: Element | null) => () => void;

export declare function skip(event: Event, target: string): void;

export declare const skipLinkAttrs: (target: string) => Attrs;

export declare const sliderEntries: (input: HTMLInputElement) => string[] | undefined;

export declare function sliderMarks(props: Pick<SliderProps, 'marks' | 'min' | 'max'>): DrawnMark[];

export declare const sortableHandleAttrs: (item: SortableItem, messages: Partial<SortableListMessages> | undefined) => Attrs;

export declare function splitControl(rest: Readonly<Record<string, unknown>>): {
    control: Attrs;
    root: Record<string, unknown>;
};

export declare function splitImage(rest: Readonly<Record<string, unknown>>): {
    img: Record<string, unknown>;
    root: Record<string, unknown>;
};

export declare const stepClass: (item: StepItem<unknown>) => string;

export declare function stepNote(item: StepItem<unknown>, messages: Partial<StepperMessages> | undefined): {
    text: string | undefined;
    spoken: string | undefined;
};

export declare const stepNumber: (item: StepItem<unknown>, index: number, clickable: boolean | undefined) => string | undefined;

export declare const stepperAttrs: (props: Pick<StepperProps, "label" | "size">) => Attrs;

export declare const stepperClass: (props: Pick<StepperProps, "orientation" | "labelPlacement">) => string;

export declare function submitAs(root: HTMLElement, values: (input: HTMLInputElement) => readonly string[] | undefined): () => void;

export declare const submitFilled: (root: HTMLElement) => (() => void);

export declare const swatchList: (swatches: ColorPickerProps["swatches"]) => {
    value: string;
    label: string;
}[];

export declare const tabLinkAttrs: (item: TabNavItem<unknown>, value: string | null) => Attrs;

export declare function tabPicks(root: HTMLElement): () => void;

export declare const tabsAttrs: (props: TabsLook & {
    label: string;
}) => Attrs;

export declare const tabsClass: (orientation: TabsProps["orientation"]) => string;

export declare const tagAttrs: (props: Pick<TagProps, "tone" | "look" | "size">) => Attrs;

export declare const tagClass: (disabled: boolean | undefined) => string;

export declare function tagKey(event: KeyboardEvent, props: Pick<TagProps, 'removable' | 'disabled'>, remove: () => void): void;

export declare const textareaAttrs: (props: Pick<TextareaProps, "autoResize" | "resize" | "invalid">) => Attrs;

export declare function thumbLabel(props: Pick<SliderProps, 'thumbLabels' | 'messages'>, index: number, count: number): string | undefined;

export declare const thumbText: (text: string, index: number) => string;

export declare const thumbsOf: (value: SliderValue | undefined) => number[];

export declare const toTreeValue: (selection: TreeViewProps["selection"], value: readonly string[] | undefined) => string | string[] | null | undefined;

export declare function toastApi<Content>(queue: LibraryToaster<Content>): ToastApi<Content>;

export declare const toastIcon: (tone: ToastTone | undefined) => ((el: Element | null | undefined) => void);

export declare const toastIconClass: (tone: ToastTone) => string;

export declare const toastRegionClass: (position?: ToastPosition) => string;

export declare function toastSide(position?: ToastPosition): {
    side: 'top' | 'bottom';
    align: 'start' | 'center' | 'end';
};

export declare const toastTone: (type: LibraryType) => ToastTone | undefined;

export declare const toggleAttrs: (props: Pick<ToggleProps, "variant" | "size" | "label">) => Attrs;

export declare const toggleGroupAttrs: (props: Group) => Attrs;

export declare const toggleGroupClass: (props: Group) => string;

export declare function toggleItemAttrs(props: Group, item: ToggleItem<unknown>): Attrs;

export declare const toggleItemClass: (props: Group) => string;

export declare const toolLinkAttrs: (props: Pick<ButtonProps, "variant" | "size">) => Attrs;

export declare const toolLook: <P extends Pick<ButtonProps, "variant" | "size">>(props: P) => P & Required<Pick<ButtonProps, "variant" | "size">>;

export declare const toolbarAttrs: (props: Pick<ToolbarProps, "label" | "variant">) => Attrs;

export declare const tooltipType: (purpose: TooltipProps["purpose"]) => "label" | "description" | undefined;

export declare const tourStays: (open: boolean, details: OpenChangeDetails) => boolean;

export declare function tourTarget(step: TourStep | undefined): HTMLElement | undefined;

export declare function tourView(steps: readonly TourStep[], index: number, messages: Partial<TourMessages> | undefined): {
    at: number;
    step: TourStep | undefined;
    words: {
        previous: string;
        next: string;
        done: string;
        close: string;
        progress: (step: number, count: number) => string;
    };
    first: boolean;
    last: boolean;
    progress: string;
    anchor: OverlayAnchor | undefined;
};

export declare const traceOpen: (props: Loose<TraceStepProps>, chosen: boolean | undefined) => boolean;

export declare const traceStepClass: (state: TraceState | undefined) => string;

export declare const traceWord: (props: Loose<TraceStepProps>) => string;

export declare function trackActiveOption(root: HTMLElement): () => void;

export declare function trackTriggerWidth(root: HTMLElement, box?: Element | null): () => void;

export declare const treeAnnouncement: (messages: Partial<TreeViewMessages> | undefined) => ({ type, label }: {
    type: "expanded" | "collapsed" | "loading" | "load-failed";
    label: string;
}) => string;

export declare const treeClass: (lines: boolean | undefined) => string;

export declare function treeItemOf<Icon>(items: readonly TreeViewItem<Icon>[], value: string, above?: readonly string[]): {
    item: TreeViewItem<Icon>;
    above: readonly string[];
} | undefined;

export declare const treeSelectAttrs: (open: boolean, invalid: boolean | undefined) => Attrs;

export declare const treeSelectExpanded: (items: readonly TreeViewItem<unknown>[], values: readonly string[], more: readonly string[] | undefined) => string[];

export declare const treeSelectTakes: (props: {
    items: readonly TreeViewItem<unknown>[];
    leavesOnly?: boolean | undefined;
}, value: string) => boolean;

export declare const treeSelectText: (props: {
    items: readonly TreeViewItem<unknown>[];
    labelFor?: TreeSelectProps["labelFor"] | undefined;
}, values: readonly string[]) => string;

export declare function triggerIcons(icon: AccordionProps['icon'], position: AccordionProps['iconPosition']): readonly {
    readonly name: 'chevron' | 'plus' | 'minus';
    readonly class: string;
}[];

export declare const unmaskText: (text: string, mask: string) => string;

export declare function uploadButton<Own extends object>(own: Own, browse: string): Own & Attrs;

export declare function uploadNews(change: {
    added: readonly File[];
    removed: readonly File[];
    rejected: readonly RefusedFile[];
    reason: string;
}, props: Limits): string | null;

export declare const virtualAttrs: (label: string) => Attrs;

export declare function watchNarrow(below: number, changed: (narrow: boolean) => void): () => void;

export declare function watchPageDir(changed: () => void): () => void;

export declare function watchSize(el: Element, changed: (size: ElementSize) => void): () => void;

export declare const windowAttrs: (props: {
    size?: OverlaySize | undefined;
    side?: SheetSide | undefined;
    tone?: "danger" | undefined;
}) => Attrs;
```
