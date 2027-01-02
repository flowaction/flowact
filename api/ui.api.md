# @flowact/ui API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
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

export type BubbleVariant = 'primary' | 'secondary' | 'muted' | 'tinted' | 'outline' | 'ghost' | 'danger';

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

export type CalendarProps = DateOptions & DateBinding;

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

export type CodeLines = readonly number[] | string;

export interface CodeToken {
    readonly text: string;
    readonly class?: string;
    readonly color?: string;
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

export type Columns = 1 | 2 | 3 | 4 | 5 | 6 | 8 | 12;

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

export interface ConnectedControl {
    changed(): void;
    destroy(): void;
}

export interface ContentsItem {
    readonly id: string;
    readonly label: string;
    readonly depth?: number;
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

export type DateBinding = {
    range?: false;
    unit?: 'day' | 'week';
    value?: string | null;
    defaultValue?: string | null;
    onChange?: (value: string | null) => void;
} | {
    range: true;
    unit?: undefined;
    value?: DateRange | null;
    defaultValue?: DateRange | null;
    onChange?: (value: DateRange | null) => void;
};

export type DateMessages = Pick<TimeEditorMessages, 'incomplete' | 'emptySegment' | 'start' | 'end' | 'endBeforeStart' | 'rangeDays' | 'clear' | 'pickDate' | 'pickRange' | 'pickEnd' | 'picked' | 'pickedRange' | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week' | 'shortcuts'> & {
    date: string;
    weekOf: (week: number, year: number) => string;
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

export interface ElementSize {
    readonly width: number;
    readonly height: number;
}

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

export type FileRejectionReason = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files' | 'duplicate-file' | (string & {});

export interface FileStatus {
    readonly state?: AttachmentState;
    readonly progress?: number | null;
    readonly detail?: string;
}

export interface FileUploadMessages {
    drop: string;
    browse: string;
    files: string;
    remove: (name: string) => string;
    progress: (name: string) => string;
    processing: string;
    done: string;
    error: string;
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
    fileStatus?: (file: File) => FileStatus | undefined;
    description?: string;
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
    onPlaceChangeEnd?: (place: FloatingPlace) => void;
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

export type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

export interface FormActions<Rows extends FormRows = FormRows> extends FormLink {
    add<Name extends keyof Rows & string>(name: Name, value: Rows[Name][number], at?: number): void;
    remove(name: keyof Rows & string, at: number): void;
    move(name: keyof Rows & string, from: number, to: number): void;
    reset(): void;
    keep(): void;
}

export type FormErrors = Readonly<Record<string, string | readonly string[] | undefined>>;

export type FormHandle<Rows extends FormRows = FormRows> = FormStatus<Rows> & FormActions<Rows>;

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

export interface FormStatus<Rows extends FormRows = FormRows> {
    readonly dirty: boolean;
    readonly changed: readonly string[];
    readonly visited: readonly string[];
    readonly rows: {
        readonly [Name in keyof Rows]: readonly FormRow<Rows[Name][number]>[];
    };
}

export interface FormSubmit {
    readonly data: FormData;
    readonly form: HTMLFormElement;
}

export type FormValues = Record<string, unknown>;

export type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12;

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface HoverCardProps extends OpenProps, PlacementProps {
    delay?: number;
    closeDelay?: number;
    arrow?: boolean;
    disabled?: boolean;
}

export interface IconButtonProps extends ButtonProps {
    label: string;
}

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
    position?: 'top-end' | 'top-start' | 'bottom-end' | 'bottom-start';
    shape?: 'square' | 'circle';
    visible?: boolean;
}

export interface InputClearMessages {
    clear: string;
}

export interface InputClearProps {
    messages?: Partial<InputClearMessages>;
}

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

export interface ItemGroup {
    readonly type: 'group';
    readonly label: string;
    readonly items: readonly Item[];
}

export interface ItemSeparator {
    readonly type: 'separator';
}

export type ListEntry = Item | ItemGroup | ItemSeparator;

export type ListStatus = 'idle' | 'loading' | 'error';

export interface ManyValues {
    multiple: true;
    value?: readonly string[];
    defaultValue?: readonly string[];
    onChange?: (value: string[]) => void;
}

export interface MaskedInputProps extends InputProps {
    mask: string;
}

export interface MentionEvents {
    onSearch?: ((query: string) => void) | undefined;
    onMention?: ((item: Item) => void) | undefined;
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
    onChange?: (checked: boolean) => void;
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
    items: readonly MenuRadioOption[];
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

export interface MonthMessages {
    month: string;
    placeholder: string;
    clear: (label: string) => string;
    pickMonth: (label: string) => string;
    previousYear: string;
    nextYear: string;
    year: string;
    quarter: (quarter: number, year: string) => string;
    unavailable: string;
}

export interface MonthPickerProps {
    unit?: 'month' | 'quarter';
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

export interface OutsideControl {
    readonly el: HTMLElement;
    read(): string;
    write(value: string): void;
    setDisabled(disabled: boolean): void;
    focus?(): void;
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

export interface PromptFileChange {
    readonly added: readonly File[];
    readonly removed: readonly File[];
    readonly rejected: readonly RejectedFile[];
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
    accept?: string | readonly string[];
    maxFiles?: number;
    maxSize?: number;
    onReject?: (rejected: readonly RejectedFile[]) => void;
    fileStatus?: (file: File) => FileStatus | undefined;
    messages?: Partial<PromptInputMessages>;
}

export interface PromptMessage {
    readonly text: string;
    readonly files: readonly File[];
}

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

export type QuestionnaireAnswers = Readonly<Record<string, QuestionAnswer>>;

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

export interface RejectedFile {
    readonly file: File;
    readonly reasons: readonly FileRejectionReason[];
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
    onSizesChangeEnd?: (sizes: number[]) => void;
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

export declare const SELECT_MESSAGES: SelectMessages;

export type ScrollAlign = 'auto' | 'start' | 'center' | 'end';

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

export interface SheetProps extends DialogProps {
    side?: SheetSide;
}

export type SheetSide = 'start' | 'end' | 'top' | 'bottom';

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

export interface SidebarState {
    readonly open: boolean;
    readonly narrow: boolean;
}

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

export interface SplitButtonMessages {
    more: string;
}

export interface SplitButtonProps extends ButtonProps, OpenProps, PlacementProps {
    items: readonly MenuEntry[];
    onSelect?: (value: string, item: MenuActionEntry) => void;
    menuDisabled?: boolean;
    messages?: Partial<SplitButtonMessages>;
}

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

export interface TableOfContentsProps {
    target?: string | HTMLElement;
    headings?: string;
    items?: readonly ContentsItem[];
    offset?: number;
    label?: string;
    onNavigate?: (id: string, event: MouseEvent) => void;
}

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
    variant?: 'solid' | 'soft' | 'outline';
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

export interface TileItem {
    readonly id: string;
    readonly label: string;
    readonly fixed?: boolean;
    readonly minWidth?: number;
    readonly minHeight?: number;
}

export interface TileLayoutMessages {
    move: (label: string) => string;
    hint: string;
    arrange: (label: string) => string;
    moveLeft: string;
    moveRight: string;
    moveUp: string;
    moveDown: string;
    wider: string;
    narrower: string;
    taller: string;
    shorter: string;
    lifted: (label: string, at: TileSpot) => string;
    moved: (label: string, at: TileSpot) => string;
    resized: (label: string, at: TileSpot) => string;
    dropped: (label: string, at: TileSpot) => string;
    canceled: (label: string) => string;
    blocked: (label: string) => string;
}

export interface TileLayoutProps<T extends TileItem = TileItem> {
    items: readonly T[];
    label: string;
    layout?: readonly TilePlace[];
    defaultLayout?: readonly TilePlace[];
    onLayoutChange?: (layout: TilePlace[]) => void;
    columns?: number;
    rowHeight?: number;
    readOnly?: boolean;
    messages?: Partial<TileLayoutMessages>;
}

export interface TilePlace {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface TileSpot {
    readonly column: number;
    readonly row: number;
    readonly width: number;
    readonly height: number;
    readonly columns: number;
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
    shortcut?: string | false;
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
    gap?: 0 | 1 | 2 | 3 | 4;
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

export interface TreeSelectMessages extends TreeViewMessages {
    placeholder: string;
    options: string;
    clear: string;
    search: string;
    results: (count: number) => string;
    empty: string;
}

export interface TreeSelectProps<Icon = string> extends Pick<TreeViewProps<Icon>, 'items' | 'checkStrategy' | 'defaultExpanded' | 'loadChildren' | 'lines'> {
    value?: readonly string[];
    defaultValue?: readonly string[];
    multiple?: boolean;
    searchable?: boolean;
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

export interface VirtualController {
    scrollToIndex(index: number, options?: {
        align?: ScrollAlign;
    }): void;
    readonly range: {
        readonly start: number;
        readonly end: number;
    } | null;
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
    onReachEnd?: () => void;
    onRangeChange?: (range: {
        start: number;
        end: number;
    }) => void;
    controller?: VirtualController;
}

export interface WindowOpenProps extends Omit<OpenProps, 'onOpenChange'> {
    onOpenChange?: (open: boolean, details: OpenChangeDetails) => void;
}

export declare function adoptUiStyle(el: Element | null | undefined): void;

export declare const ariaLabel: (aria: Attrs | undefined) => string | undefined;

export declare function buttonAttrs(props: ButtonProps & Partial<Pick<IconButtonProps, 'label'>>): Attrs;

export declare function checkSchema<Output>(schema: StandardSchema<unknown, Output>, value: unknown): Checked<Output> | Promise<Checked<Output>>;

export declare function connectControl(control: OutsideControl): ConnectedControl;

export declare function createVirtualController(): VirtualController;

export declare function fileDetail(file: {
    readonly name: string;
    readonly size: number;
}): string;

export declare function formValues(form: HTMLFormElement, data?: FormData): FormValues;

export declare const maskText: (text: string, mask: string) => string;

export declare const mountCheck: (el: Element | null | undefined) => void;

export declare const mountChevron: (el: Element | null | undefined) => void;

export declare function mountSelect(root: HTMLElement): () => void;

export declare const ownsKey: (event: KeyboardEvent) => boolean;

export declare function pressButton(event: Pick<Event, 'currentTarget' | 'preventDefault'>, props: ButtonProps, onPress: (() => void) | undefined): void;

export declare function tabPicks(root: HTMLElement): () => void;

export declare function trackActiveOption(root: HTMLElement): () => void;

export declare function trackTriggerWidth(root: HTMLElement, box?: Element | null): () => void;

export declare const unmaskText: (text: string, mask: string) => string;
```
