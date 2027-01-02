# @flowact/ui-angular API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { checkSchema, connectControl, createVirtualController, fileDetail, formValues, maskText, ownsKey, type AccordionItemProps, type AccordionProps, type AlertDialogMessages, type AlertDialogProps, type AttachmentMessages, type AttachmentProps, type AttachmentSize, type AttachmentState, type Attrs, type AvatarGroupMessages, type AvatarGroupProps, type AvatarItem, type AvatarMessages, type AvatarProps, type AvatarSize, type AvatarStatus, type BubbleVariant, type ButtonProps, type ButtonSize, type ButtonVariant, type CalendarProps, type CarouselMessages, type CarouselProps, type CheckboxGroupMessages, type CheckboxGroupProps, type CheckboxProps, type Checked, type ChoiceItem, type ChoiceSize, type ChoiceVariant, type ClipboardOptions, type CloseMessages, type CodeBlockMessages, type CodeBlockProps, type CodeLines, type CodeToken, type CollapsibleProps, type ColorMode, type ColorModeMessages, type ColorModeSwitchProps, type ColorPickerFormat, type ColorPickerMessages, type ColorPickerProps, type ColorSwatch, type Columns as ColumnCount, type ComboboxMessages, type ComboboxProps, type CommandDialogProps, type CommandEntry, type CommandGroup, type CommandItem, type CommandMessages, type CommandProps, type CommandSeparator, type ConnectedControl, type ContentsItem, type CopyButtonMessages, type CopyButtonProps, type CopyState, type DateMessages, type DateOptions, type DatePickerOptions, type DatePickerProps, type DateRange, type DateTimeMessages, type DateTimePickerProps, type DialogProps, type Dir, type DirectionProps, type DrawerMessages, type DrawerProps, type DrawerSnapPoint, type ElementSize, type FieldMessage, type FieldMessages, type FieldProps, type FieldSetProps, type FieldSize, type FileRejectionReason, type FileStatus, type FileUploadMessages, type FileUploadProps, type FloatingPanelMessages, type FloatingPanelProps, type FloatingPlace, type FocusTarget, type FormActions, type FormErrors, type FormHandle, type FormLink, type FormOptions, type FormProps, type FormRow, type FormRows, type FormStatus, type FormSubmit, type FormValues, type Gap, type HeadingLevel, type HoverCardProps, type IconButtonProps, type ImageProps, type IndicatorProps, type InputClearMessages, type InputClearProps, type InputGroupProps, type InputProps, type Item as SelectItem, type ItemGroup, type ItemSeparator, type ListEntry, type ListStatus, type MaskedInputProps, type MentionMessages, type MentionProps, type MenuActionEntry, type MenuCheckboxEntry, type MenuEntry, type MenuGroupEntry, type MenuItemContent, type MenuProps, type MenuRadioEntry, type MenuRadioOption, type MenuSeparatorEntry, type MenuSubmenuEntry, type MenubarMenu, type MenubarProps, type MessageScrollerMessages, type MessageScrollerProps, type MonthMessages, type MonthPickerProps, type NativeSelectProps, type NavigationMenuMessages, type NavigationMenuProps, type NumberInputMessages, type NumberInputProps, type OpenActions, type OpenChangeDetails, type OpenChangeReason, type OtpInputProps, type OutsideControl, type OverlayAlign, type OverlayAnchor, type OverlaySide, type OverlaySize, type PaginationMessages, type PaginationProps, type PanelSize, type PasswordInputMessages, type PasswordInputProps, type PickerPreset, type PopoverProps, type ProgressCircleProps, type ProgressProps, type PromptFileChange, type PromptInputMessages, type PromptInputProps, type PromptMessage, type Question, type QuestionAnswer, type QuestionChoice, type QuestionText, type QuestionnaireAnswers, type QuestionnaireMessages, type QuestionnaireProps, type RadioGroupProps, type RatingMessages, type RatingProps, type RejectedFile, type ResizableHandleProps, type ResizablePanelProps, type ResizableProps, type Responsive, type ScrollAlign, type ScrollAreaProps, type SearchInputProps, type SearchMessages, type SelectMessages, type SelectProps, type SelectSize, type SheetProps, type SheetSide, type Side, type SidebarAction, type SidebarMessages, type SidebarProps, type SidebarSeparator, type SidebarState, type SkipLinkMessages, type SkipLinkProps, type SliderMark, type SliderMessages, type SliderProps, type SliderValue, type SortableItem, type SortableListMessages, type SortableListProps, type SplitButtonMessages, type SplitButtonProps, type StandardIssue, type StandardResult, type StandardSchema, type StepperMessages, type StepperProps, type SwitchIcons, type SwitchProps, type TabNavProps, type TableOfContentsProps, type TabsProps, type TagMessages, type TagProps, type TagsInputMessages, type TagsInputProps, type TextareaProps, type TileItem, type TileLayoutMessages, type TileLayoutProps, type TilePlace, type TileSpot, type TimeMessages, type TimePickerProps, type ToastAction, type ToastApi, type ToastMessage, type ToastMessages, type ToastOptions, type ToastPosition, type ToastTone, type ToasterProps, type ToggleGroupProps, type ToggleProps, type ToggleSize, type ToggleVariant, type Tone, type ToolbarButtonProps, type ToolbarGroupProps, type ToolbarProps, type TooltipProps, type TourMessages, type TourProps, type TourStep, type TraceMessages, type TraceState, type TraceStepProps, type TreeSelectMessages, type TreeSelectProps, type TreeViewMessages, type TreeViewProps, type VirtualController, type VirtualScrollerProps, unmaskText } from '@flowact/ui';

export declare class Accordion extends Panels {
    readonly value: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly multiple: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly collapsible: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly variant: import("@angular/core").InputSignal<"line" | "box" | "card" | undefined>;
    readonly headingLevel: import("@angular/core").InputSignalWithTransform<HeadingLevel, string | HeadingLevel>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string[]>;
    protected readonly items: import("@angular/core").Signal<readonly AccordionItem[]>;
    protected readonly css: import("@angular/core").Signal<string>;
}

export declare class AccordionItem {
    readonly value: import("@angular/core").InputSignal<string>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly content: TemplateRef<unknown>;
}

export declare class Alert {
    readonly tone: import("@angular/core").InputSignal<"info" | "success" | "warning" | "danger" | undefined>;
    readonly live: import("@angular/core").InputSignal<"polite" | "assertive" | undefined>;
    constructor();
}

export declare class AlertActions {
    constructor();
}

export declare class AlertDescription {
    constructor();
}

export declare class AlertDialog extends FocusOverlay {
    readonly title: import("@angular/core").InputSignal<string>;
    readonly description: import("@angular/core").InputSignal<string>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md">;
    readonly tone: import("@angular/core").InputSignal<"danger" | undefined>;
    readonly onConfirm: import("@angular/core").InputSignal<(() => unknown) | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<AlertDialogMessages> | undefined>;
    protected readonly told: Signal<Partial<AlertDialogMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly root: Signal<unknown>;
    protected readonly words: Signal<{
        cancel: string;
        confirm: string;
    }>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly adopt: (el: Element | null | undefined) => void;
    protected run(): Promise<unknown>;
}

export declare class AlertTitle {
    constructor();
}

export declare class AspectRatio {
    readonly ratio: import("@angular/core").InputSignal<"1/1" | "4/3" | "3/4" | "21/9" | "16/9" | undefined>;
    constructor();
}

export declare class Attachment {
    readonly name: import("@angular/core").InputSignal<string>;
    readonly detail: import("@angular/core").InputSignal<string | undefined>;
    readonly src: import("@angular/core").InputSignal<string | undefined>;
    readonly icon: import("@angular/core").InputSignal<string | undefined>;
    readonly state: import("@angular/core").InputSignal<AttachmentState | undefined>;
    readonly progress: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly size: import("@angular/core").InputSignal<AttachmentSize | undefined>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | undefined>;
    readonly href: import("@angular/core").InputSignal<string | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<AttachmentMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<AttachmentMessages> | undefined>;
    readonly openable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly removable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly open: import("@angular/core").OutputEmitterRef<void>;
    readonly remove: import("@angular/core").OutputEmitterRef<void>;
    protected readonly props: import("@angular/core").Signal<{
        name: string;
        detail: string | undefined;
        src: string | undefined;
        icon: string | undefined;
        state: AttachmentState | undefined;
        progress: number | undefined;
        size: AttachmentSize | undefined;
        orientation: "horizontal" | "vertical" | undefined;
        href: string | undefined;
        messages: Partial<AttachmentMessages> | undefined;
    }>;
    protected readonly view: import("@angular/core").Signal<import("@flowact/ui/internal").AttachmentView>;
    protected readonly button: Readonly<Record<string, string | true | undefined>>;
    protected readonly cross: (el: Element | null | undefined) => void;
    constructor();
}

export declare class AttachmentGroup {
    readonly wrap: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    constructor();
}

export declare class Avatar {
    readonly name: import("@angular/core").InputSignal<string>;
    readonly src: import("@angular/core").InputSignal<string | undefined>;
    readonly initials: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<AvatarSize | undefined>;
    readonly status: import("@angular/core").InputSignal<AvatarStatus | undefined>;
    readonly decorative: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly delay: import("@angular/core").InputSignal<number | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<AvatarMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<AvatarMessages> | undefined>;
    protected readonly letters: import("@angular/core").Signal<string>;
    constructor();
}

export declare class AvatarGroup {
    readonly items: import("@angular/core").InputSignal<readonly AvatarItem[]>;
    readonly max: import("@angular/core").InputSignal<number | undefined>;
    readonly total: import("@angular/core").InputSignal<number | undefined>;
    readonly size: import("@angular/core").InputSignal<AvatarSize | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<import("@flowact/ui").AvatarGroupMessages & AvatarMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<{
        more: (count: number) => string;
        offline: string;
        online: string;
        busy: string;
        away: string;
    }> | undefined>;
    protected readonly group: import("@angular/core").Signal<{
        shown: readonly AvatarItem[];
        rest: number;
        more: string;
    }>;
    constructor();
}

export declare class Badge {
    readonly tone: import("@angular/core").InputSignal<import("@flowact/ui").Tone | undefined>;
    readonly variant: import("@angular/core").InputSignal<"solid" | "outline" | "soft" | undefined>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    constructor();
}

export declare class Banner {
    readonly tone: import("@angular/core").InputSignal<import("@flowact/ui").Tone | undefined>;
    readonly sticky: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly live: import("@angular/core").InputSignal<"polite" | "assertive" | undefined>;
    constructor();
}

export declare class BannerActions {
    constructor();
}

export declare class Breadcrumb {
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    constructor();
}

export declare class BreadcrumbItem {
    constructor();
}

export declare class BreadcrumbList {
    constructor();
}

export declare class Bubble {
    readonly variant: import("@angular/core").InputSignal<import("@flowact/ui").BubbleVariant | undefined>;
    readonly side: import("@angular/core").InputSignal<import("@flowact/ui").Side | undefined>;
    constructor();
}

export declare class BubbleGroup {
    constructor();
}

export declare class BubbleReactions {
    readonly side: import("@angular/core").InputSignal<"top" | "bottom" | undefined>;
    readonly align: import("@angular/core").InputSignal<import("@flowact/ui").Side | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    constructor();
}

export declare class Button {
    readonly variant: import("@angular/core").InputSignal<ButtonVariant | undefined>;
    readonly size: import("@angular/core").InputSignal<ButtonSize | undefined>;
    readonly tone: import("@angular/core").InputSignal<"danger" | undefined>;
    readonly type: import("@angular/core").InputSignal<"reset" | "submit" | "button" | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly press: import("@angular/core").OutputEmitterRef<void>;
    protected readonly css: string;
    constructor();
    private props;
    protected click(event: Event): void;
}

export declare class ButtonGroup {
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | undefined>;
    constructor();
}

export declare class ButtonGroupText {
    constructor();
}

export declare class ButtonLink {
    readonly variant: import("@angular/core").InputSignal<import("@flowact/ui").ButtonVariant | undefined>;
    readonly size: import("@angular/core").InputSignal<import("@flowact/ui").ButtonSize | undefined>;
    readonly tone: import("@angular/core").InputSignal<"danger" | undefined>;
    constructor();
}

export declare class Calendar extends DateField {
    protected mount(root: HTMLElement, state: DateState): DateHandle;
}

export declare class Card {
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    constructor();
}

export declare class CardAction {
    constructor();
}

export declare class CardContent {
    constructor();
}

export declare class CardDescription {
    constructor();
}

export declare class CardFooter {
    constructor();
}

export declare class CardHeader {
    constructor();
}

export declare class CardLink {
    constructor();
}

export declare class CardMedia {
    constructor();
}

export declare class CardTitle {
    constructor();
}

export declare class Carousel<T> {
    readonly items: import("@angular/core").InputSignal<readonly T[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly itemLabel: import("@angular/core").InputSignal<((item: T, index: number) => string) | undefined>;
    readonly page: import("@angular/core").InputSignal<number | undefined>;
    readonly defaultPage: import("@angular/core").InputSignal<number | undefined>;
    readonly perView: import("@angular/core").InputSignal<import("@flowact/ui").Responsive<2 | 1 | 3 | 6 | 5 | 4> | undefined>;
    readonly step: import("@angular/core").InputSignal<number | "auto">;
    readonly align: import("@angular/core").InputSignal<"end" | "center" | "start">;
    readonly gap: import("@angular/core").InputSignal<Gap | undefined>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical">;
    readonly loop: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly autoplay: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly interval: import("@angular/core").InputSignal<number>;
    readonly arrows: import("@angular/core").InputSignal<"outside" | "none" | "inside">;
    readonly dots: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly drag: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<CarouselMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<CarouselMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly pageChange: import("@angular/core").OutputEmitterRef<number>;
    protected readonly slide: import("@angular/core").Signal<CarouselSlide | undefined>;
    protected readonly texts: import("@angular/core").Signal<{
        carousel: string;
        slide: string;
        position: (slide: number, count: number) => string;
        previous: string;
        next: string;
        play: string;
        pause: string;
        pages: string;
        page: (page: number) => string;
    }>;
    protected readonly css: import("@angular/core").Signal<string>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly row: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly look: Attrs;
    protected readonly arrowClass: string;
    protected readonly previousIcon: (el: Element) => void;
    protected readonly nextIcon: (el: Element) => void;
    protected readonly playIcon: (el: Element) => void;
    protected readonly pauseIcon: (el: Element) => void;
    constructor();
    protected name(item: T, index: number): string;
    protected pages(count: number | null): number[];
}

export declare class CarouselSlide {
    readonly content: TemplateRef<unknown>;
}

export declare class Checkbox extends ChoiceInputs {
    readonly indeterminate: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly parent: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    protected readonly check: (el: Element | null | undefined) => void;
    protected readonly minus: (el: Element | null | undefined) => void;
    protected readonly holds: import("@angular/core").Signal<boolean>;
    protected readonly held: import("@angular/core").WritableSignal<boolean | undefined>;
    protected change(next: boolean): void;
}

export declare class CheckboxGroup extends GroupInputs {
    protected readonly css: string;
    readonly value: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly selectAll: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<CheckboxGroupMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<CheckboxGroupMessages> | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string[]>;
    protected readonly now: import("@angular/core").Signal<readonly string[] | undefined>;
    protected readonly all: import("@angular/core").Signal<string[]>;
    protected readonly allLabel: import("@angular/core").Signal<string>;
}

export declare class Code {
    constructor();
}

export declare class CodeBlock {
    readonly code: import("@angular/core").InputSignal<string>;
    readonly title: import("@angular/core").InputSignal<string | undefined>;
    readonly language: import("@angular/core").InputSignal<string | undefined>;
    readonly tokens: import("@angular/core").InputSignal<readonly (readonly CodeToken[])[] | undefined>;
    readonly html: import("@angular/core").InputSignal<string | undefined>;
    readonly lineNumbers: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly startLine: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly highlight: import("@angular/core").InputSignal<CodeLines | undefined>;
    readonly added: import("@angular/core").InputSignal<CodeLines | undefined>;
    readonly removed: import("@angular/core").InputSignal<CodeLines | undefined>;
    readonly wrap: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly maxRows: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    readonly tone: import("@angular/core").InputSignal<"danger" | undefined>;
    readonly copy: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<CodeBlockMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<CodeBlockMessages> | undefined>;
    private readonly pre;
    protected readonly view: import("@angular/core").Signal<import("@flowact/ui/internal").CodeView>;
    constructor();
}

export declare class Collapsible extends Panels {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly open: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
}

export declare class ColorModeSwitch {
    readonly value: import("@angular/core").InputSignal<ColorMode | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<ColorMode | undefined>;
    readonly modes: import("@angular/core").InputSignal<readonly ColorMode[] | undefined>;
    readonly iconOnly: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly size: import("@angular/core").InputSignal<ToggleSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly target: import("@angular/core").InputSignal<HTMLElement | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<ColorModeMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<ColorModeMessages> | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<ColorMode>;
    private readonly own;
    protected readonly mode: import("@angular/core").Signal<ColorMode | undefined>;
    protected readonly items: import("@angular/core").Signal<readonly import("@flowact/ui").ToggleItem<string>[]>;
    protected readonly label: string;
    constructor();
    protected pick([next]: string[]): void;
}

export declare class ColorPicker extends FormControlInputs {
    readonly value: import("@angular/core").InputSignal<string | null | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | null>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string | null>;
    readonly changeEnd: import("@angular/core").OutputEmitterRef<string | null>;
    readonly format: import("@angular/core").InputSignal<ColorPickerFormat | undefined>;
    readonly alpha: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly swatches: import("@angular/core").InputSignal<readonly (string | ColorSwatch)[] | undefined>;
    readonly inline: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly eyeDropper: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<ColorPickerMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<ColorPickerMessages> | undefined>;
    private readonly now;
    private readonly kept;
    protected readonly current: import("@angular/core").Signal<string | null>;
    protected readonly none: import("@angular/core").Signal<boolean>;
    protected readonly words: import("@angular/core").Signal<ColorPickerMessages>;
    protected readonly text: import("@angular/core").Signal<string>;
    protected readonly written: import("@angular/core").Signal<"hex" | "srgb" | "hsl" | "oklch">;
    protected readonly presets: import("@angular/core").Signal<{
        value: string;
        label: string;
    }[]>;
    protected readonly look: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly start: string;
    protected readonly small: Readonly<Record<string, string | true | undefined>>;
    protected readonly pipette: (el: Element | null | undefined) => void;
    protected readonly cross: typeof mountClear;
    protected readonly chevron: (el: Element | null | undefined) => void;
    constructor();
    protected change({ value, reason }: {
        value: string;
        reason: string;
    }): void;
    protected clear(): void;
    private put;
}

export declare class Column {
    readonly span: import("@angular/core").InputSignal<import("@flowact/ui").Responsive<import("@flowact/ui").Columns> | undefined>;
    constructor();
}

export declare class Columns {
    readonly columns: import("@angular/core").InputSignal<import("@flowact/ui").Responsive<import("@flowact/ui").Columns> | undefined>;
    readonly gap: import("@angular/core").InputSignal<import("@flowact/ui").Responsive<import("@flowact/ui").Gap> | undefined>;
    constructor();
}

export declare class Combobox<M extends boolean = false> extends FormValue {
    readonly items: import("@angular/core").InputSignal<readonly ListEntry[]>;
    readonly multiple: import("@angular/core").InputSignal<M | undefined>;
    readonly value: import("@angular/core").InputSignal<ValueIn<M> | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<ValueIn<M> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>> | undefined>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<SelectSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly readOnly: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly name: import("@angular/core").InputSignal<string | undefined>;
    readonly form: import("@angular/core").InputSignal<string | undefined>;
    readonly labelFor: import("@angular/core").InputSignal<((value: string) => string | undefined) | undefined>;
    readonly open: import("@angular/core").InputSignal<boolean | undefined>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly query: import("@angular/core").InputSignal<string | undefined>;
    readonly filter: import("@angular/core").InputSignal<false | "contains" | "startsWith" | ((item: Item, query: string) => boolean) | undefined>;
    readonly status: import("@angular/core").InputSignal<ListStatus | undefined>;
    readonly onCreate: import("@angular/core").InputSignal<((text: string) => unknown) | undefined>;
    readonly freeText: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly maxSelected: import("@angular/core").InputSignal<number | undefined>;
    readonly keepQuery: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly messages: import("@angular/core").InputSignal<Partial<ComboboxMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<ComboboxMessages> | undefined>;
    readonly id: import("@angular/core").InputSignal<string | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly labelledby: import("@angular/core").InputSignal<string | undefined>;
    readonly describedby: import("@angular/core").InputSignal<string | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<ValueOut<M>>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    readonly queryChange: import("@angular/core").OutputEmitterRef<string>;
    readonly search: import("@angular/core").OutputEmitterRef<string>;
    readonly loadMore: import("@angular/core").OutputEmitterRef<void>;
    private readonly now;
    private readonly picked;
    private readonly injector;
    protected readonly held: import("@angular/core").Signal<unknown>;
    protected readonly words: import("@angular/core").Signal<{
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
    }>;
    protected readonly toLabel: import("@angular/core").Signal<((value: string) => string) | undefined>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly listAttrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly announcement: import("@angular/core").Signal<(change: {
        type: string;
        label?: string;
    }) => string | null>;
    protected readonly highlight: import("@angular/core").Signal<boolean | "selected">;
    protected readonly search_: {
        changed: (query: string, change: {
            reason: string;
            composing: boolean;
        }) => void;
        opened: () => void;
    };
    protected readonly statusLine: (state: {
        status: ListStatus;
        count: number;
    }) => {
        text: string;
        quiet: boolean;
        loading: boolean;
    };
    protected readonly rows: (items: unknown) => import("@flowact/ui/internal").ListRow[];
    protected readonly icons: (value: unknown) => string[];
    protected readonly iconOf: (item: Item) => string[];
    protected readonly asItems: (items: unknown) => readonly Item[];
    protected readonly asValues: (values: unknown) => readonly string[];
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly chevron: (el: Element | null | undefined) => void;
    protected readonly check: (el: Element | null | undefined) => void;
    protected readonly x: (el: Element | null | undefined) => void;
    protected readonly plus: (el: Element | null | undefined) => void;
    protected readonly itemIcon: typeof mountSvg;
    protected readonly anchor: {
        getBoundingClientRect: () => DOMRect;
    };
    constructor();
    protected change(value: unknown): void;
    protected opened(open: boolean): void;
    protected create(event: {
        query: string;
        waitUntil: (promise: Promise<unknown>) => void;
    }): void;
}

export declare class Command extends CommandBase {
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly controller: object;
    protected readonly words: Signal<{
        placeholder: string;
        empty: string;
        loading: string;
        error: string;
        back: string;
    }>;
    protected readonly note: Signal<string>;
    protected readonly back: Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly rows: (items: unknown) => readonly CommandEntry[];
    protected readonly adopt: typeof mountCommand;
    protected readonly search: (el: Element | null | undefined) => void;
    protected readonly previous: (el: Element | null | undefined) => void;
    protected leave(): void;
    protected run(chosen: {
        value: string;
        waitUntil: (work: Promise<unknown>) => void;
    }): void;
}

export declare class CommandDialog extends CommandBase {
    readonly open: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    readonly shortcut: import("@angular/core").InputSignal<string | false>;
    readonly closeOnSelect: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    private readonly own;
    protected readonly shows: Signal<boolean>;
    private readonly dialog;
    readonly root: Signal<unknown>;
    readonly opensWith: "press";
    protected readonly run: (value: string, item: Item, own?: unknown) => unknown;
    constructor();
    triggerOff(): boolean;
    protected change(next: boolean): void;
}

export declare class Container {
    readonly size: import("@angular/core").InputSignal<"full" | "sm" | "md" | "lg" | undefined>;
    constructor();
}

export declare class ContextMenu extends MenuBase {
    readonly opensWith = "context";
    readonly root: Signal<unknown>;
    protected readonly place: () => undefined;
}

export declare class CopyButton {
    readonly value: import("@angular/core").InputSignal<string | (() => string)>;
    readonly variant: import("@angular/core").InputSignal<ButtonVariant | undefined>;
    readonly size: import("@angular/core").InputSignal<ButtonSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly showLabel: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<CopyButtonMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<CopyButtonMessages> | undefined>;
    readonly copy: import("@angular/core").OutputEmitterRef<boolean>;
    private readonly state;
    protected readonly view: import("@angular/core").Signal<{
        attrs: import("@flowact/ui").Attrs;
        mark: string;
        text: string | undefined;
    }>;
    protected readonly css: string;
    protected readonly marks: typeof mountCopy;
    protected readonly press: () => void;
    constructor();
}

export declare class DataList {
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | undefined>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | undefined>;
    readonly divided: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class DataListItem {
    constructor();
}

export declare class DataListLabel {
    constructor();
}

export declare class DataListValue {
    constructor();
}

export declare class DatePicker extends DateField {
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | undefined>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly presets: import("@angular/core").InputSignal<readonly PickerPreset<DateValue>[] | undefined>;
    protected mount(root: HTMLElement, state: DateState): DateHandle;
    protected more(): DateState;
}

export declare class DateTimePicker extends Timed<DateTimeMessages> {
    readonly isDateDisabled: import("@angular/core").InputSignal<((date: string) => boolean) | undefined>;
    readonly isTimeDisabled: import("@angular/core").InputSignal<((time: string, date: string) => boolean) | undefined>;
    readonly weekStart: import("@angular/core").InputSignal<number | undefined>;
    readonly weekNumbers: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    protected set(): SetKey;
    protected mount(root: HTMLElement, state: DateState): DateHandle;
    protected more(): DateState;
}

export declare class Dialog extends Window {
    readonly root: Signal<unknown>;
    protected look(): string;
    protected side(): null;
}

export declare class Direction {
    readonly dir: import("@angular/core").InputSignal<Dir | undefined>;
    private readonly around;
    readonly current: Signal<Dir | undefined>;
    constructor();
}

export declare class Drawer extends FocusOverlay {
    readonly title: import("@angular/core").InputSignal<string>;
    readonly hideTitle: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly description: import("@angular/core").InputSignal<string | undefined>;
    readonly side: import("@angular/core").InputSignal<SheetSide>;
    readonly size: import("@angular/core").InputSignal<OverlaySize | undefined>;
    readonly snapPoints: import("@angular/core").InputSignal<readonly DrawerSnapPoint[] | undefined>;
    readonly snapPoint: import("@angular/core").InputSignal<DrawerSnapPoint | undefined>;
    readonly defaultSnapPoint: import("@angular/core").InputSignal<DrawerSnapPoint | undefined>;
    readonly snapPointChange: import("@angular/core").OutputEmitterRef<DrawerSnapPoint>;
    readonly modalAbove: import("@angular/core").InputSignal<DrawerSnapPoint | undefined>;
    readonly handle: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly closeButton: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly closeOnOutsidePress: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly dismissible: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly dismissAttempt: import("@angular/core").OutputEmitterRef<void>;
    readonly modal: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<DrawerMessages> | undefined>;
    protected readonly told: Signal<Partial<DrawerMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly root: Signal<unknown>;
    protected readonly look: Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly moves: Signal<boolean>;
    protected readonly closing: Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly part: Readonly<Record<string, string>>;
    protected readonly resize: string;
    protected readonly controller: object;
    protected readonly adopt: typeof mountDrawer;
    protected readonly cross: (el: Element | null | undefined) => void;
    close(): void;
}

export declare class DropdownMenu extends MenuBase {
    readonly side: import("@angular/core").InputSignal<OverlaySide | undefined>;
    readonly align: import("@angular/core").InputSignal<OverlayAlign>;
    readonly sideOffset: import("@angular/core").InputSignal<number | undefined>;
    readonly root: Signal<unknown>;
    protected readonly place: Signal<import("@flowact/ui").PlacementProps>;
}

export declare class Empty {
    constructor();
}

export declare class EmptyActions {
    constructor();
}

export declare class EmptyDescription {
    constructor();
}

export declare class EmptyIcon {
    constructor();
}

export declare class EmptyTitle {
    constructor();
}

export declare class EventTimeline {
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | undefined>;
    readonly align: import("@angular/core").InputSignal<"end" | "start" | "alternate" | undefined>;
    constructor();
}

export declare class EventTimelineAside {
    constructor();
}

export declare class EventTimelineContent {
    constructor();
}

export declare class EventTimelineDescription {
    constructor();
}

export declare class EventTimelineItem {
    readonly tone: import("@angular/core").InputSignal<import("@flowact/ui").Tone | undefined>;
    constructor();
}

export declare class EventTimelineMarker {
    constructor();
}

export declare class EventTimelineTime {
    constructor();
}

export declare class EventTimelineTitle {
    constructor();
}

export declare class Field {
    readonly label: import("@angular/core").InputSignal<string | TemplateRef<unknown> | undefined>;
    readonly description: import("@angular/core").InputSignal<string | TemplateRef<unknown> | undefined>;
    readonly error: import("@angular/core").InputSignal<string | readonly string[] | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly invalid: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | "responsive" | undefined>;
    readonly count: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<FieldMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<FieldMessages> | undefined>;
    protected readonly found: import("@angular/core").WritableSignal<import("@flowact/ui/internal").FieldState>;
    protected readonly errors: import("@angular/core").Signal<readonly string[]>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly alert: (el: Element | null | undefined) => void;
    private readonly element;
    constructor();
    protected template(value: unknown): TemplateRef<unknown> | undefined;
    protected words(state: (() => {
        message: string;
    }) | void): string;
}

export declare class FieldGroup {
    constructor();
}

export declare class FieldSet {
    readonly legend: import("@angular/core").InputSignal<string>;
    readonly description: import("@angular/core").InputSignal<string | undefined>;
    protected readonly css: Readonly<Record<string, string>>;
    constructor();
}

export declare class FileUpload extends FormControlInputs {
    readonly value: import("@angular/core").InputSignal<readonly File[] | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<readonly File[] | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<File[]>;
    readonly reject: import("@angular/core").OutputEmitterRef<readonly RejectedFile[]>;
    readonly accept: import("@angular/core").InputSignal<string | readonly string[] | undefined>;
    readonly multiple: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly maxFiles: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly maxSize: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly minSize: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly validate: import("@angular/core").InputSignal<((file: File) => string | undefined) | undefined>;
    readonly directory: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly capture: import("@angular/core").InputSignal<"user" | "environment" | undefined>;
    readonly variant: import("@angular/core").InputSignal<"button" | "dropzone">;
    readonly list: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly preview: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly fileStatus: import("@angular/core").InputSignal<((file: File) => FileStatus | undefined) | undefined>;
    readonly description: import("@angular/core").InputSignal<string | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<FileUploadMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<FileUploadMessages> | undefined>;
    protected readonly now: import("@angular/core").Signal<readonly File[] | undefined>;
    protected readonly refused: import("@angular/core").WritableSignal<readonly RejectedFile[]>;
    protected readonly words: import("@angular/core").Signal<FileUploadMessages>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    private readonly limits;
    protected readonly news: (change: Parameters<typeof uploadNews>[0]) => string | null;
    protected readonly controller: object;
    protected readonly check: import("@angular/core").Signal<(file: File, { accepted }: {
        accepted: readonly File[];
    }) => string | undefined>;
    protected readonly small: Readonly<Record<string, string | true | undefined>>;
    protected readonly mark: (el: Element | null | undefined) => void;
    protected readonly cross: (el: Element | null | undefined) => void;
    protected readonly key: (file: File) => string;
    constructor();
    protected picture(file: File): (el: Element | null | undefined) => void;
    protected row(file: File): import("@flowact/ui/internal").FileRow;
    protected why(one: RejectedFile): string;
    protected take(files: File[]): void;
    protected leave(refused: RejectedFile[]): void;
}

export declare class FloatingPanel extends Window {
    readonly defaultPlace: import("@angular/core").InputSignal<Partial<FloatingPlace> | undefined>;
    readonly placeChangeEnd: import("@angular/core").OutputEmitterRef<FloatingPlace>;
    readonly resizable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly minWidth: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly minHeight: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly modal: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly closeOnOutsidePress: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<FloatingPanelMessages> | undefined>;
    protected readonly told: Signal<Partial<FloatingPanelMessages> | undefined>;
    readonly root: Signal<unknown>;
    protected readonly tools: ((el: HTMLElement) => () => void) | undefined;
    protected look(): string;
    protected side(): null;
}

export declare class Form<Output = FormValues> {
    readonly schema: import("@angular/core").InputSignal<StandardSchema<unknown, Output> | undefined>;
    readonly errors: import("@angular/core").InputSignal<Readonly<Record<string, string | readonly string[] | undefined>> | undefined>;
    readonly validateOn: import("@angular/core").InputSignal<"blur" | "change" | "submit" | undefined>;
    readonly onSubmit: import("@angular/core").InputSignal<((values: Output, submit: import("@flowact/ui").FormSubmit) => FormErrors | void | Promise<FormErrors | void>) | undefined>;
    readonly form: import("@angular/core").InputSignal<FormLink | undefined>;
    readonly busyChange: import("@angular/core").OutputEmitterRef<boolean>;
    protected readonly state: import("@angular/core").WritableSignal<import("@flowact/ui/internal").FormState>;
    constructor();
}

export type FormSignals<Rows extends FormRows = FormRows> = {
    readonly [Name in keyof FormStatus<Rows>]: Signal<FormStatus<Rows>[Name]>;
} & FormActions<Rows>;

export declare class FsAttrs {
    readonly fsAttrs: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    constructor();
}

export declare class FsMount {
    readonly fsMount: import("@angular/core").InputSignal<(el: HTMLElement) => void>;
    constructor();
}

export declare class Heading {
    readonly size: import("@angular/core").InputSignal<2 | 1 | 3 | 4 | undefined>;
    constructor();
}

export declare class HoverCard extends Overlay {
    readonly side: import("@angular/core").InputSignal<OverlaySide | undefined>;
    readonly align: import("@angular/core").InputSignal<OverlayAlign | undefined>;
    readonly sideOffset: import("@angular/core").InputSignal<number | undefined>;
    readonly delay: import("@angular/core").InputSignal<number | undefined>;
    readonly closeDelay: import("@angular/core").InputSignal<number | undefined>;
    readonly arrow: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly root: Signal<unknown>;
    protected readonly place: Signal<import("@flowact/ui").PlacementProps>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly adopt: (el: Element | null | undefined) => void;
}

export declare class Icon {
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | "xl" | undefined>;
    readonly flip: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    constructor();
}

export type IconSource = string | TemplateRef<unknown>;

export declare class Image {
    readonly src: import("@angular/core").InputSignal<string>;
    readonly alt: import("@angular/core").InputSignal<string>;
    readonly fallbackSrc: import("@angular/core").InputSignal<string | undefined>;
    readonly ratio: import("@angular/core").InputSignal<"1/1" | "4/3" | "3/4" | "21/9" | "16/9" | undefined>;
    readonly fit: import("@angular/core").InputSignal<"cover" | "contain" | undefined>;
    readonly shape: import("@angular/core").InputSignal<"circle" | "rounded" | "square" | undefined>;
    readonly srcset: import("@angular/core").InputSignal<string | undefined>;
    readonly sizes: import("@angular/core").InputSignal<string | undefined>;
    readonly loading: import("@angular/core").InputSignal<"lazy" | "eager" | undefined>;
    readonly width: import("@angular/core").InputSignal<string | number | undefined>;
    readonly height: import("@angular/core").InputSignal<string | number | undefined>;
    readonly placeholder: import("@angular/core").InputSignal<TemplateRef<unknown> | undefined>;
    readonly fallback: import("@angular/core").InputSignal<TemplateRef<unknown> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly look: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    constructor();
}

export declare class Indicator {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly count: import("@angular/core").InputSignal<string | number | undefined>;
    readonly max: import("@angular/core").InputSignal<number | undefined>;
    readonly showZero: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly tone: import("@angular/core").InputSignal<Tone | undefined>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    readonly position: import("@angular/core").InputSignal<"top-start" | "top-end" | "bottom-start" | "bottom-end" | undefined>;
    readonly shape: import("@angular/core").InputSignal<"circle" | "square" | undefined>;
    readonly visible: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    protected readonly view: import("@angular/core").Signal<import("@flowact/ui/internal").IndicatorView>;
    constructor();
}

export declare class Input extends NativeText {
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    constructor();
}

export declare class InputClear {
    readonly messages: import("@angular/core").InputSignal<Partial<InputClearMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<InputClearMessages> | undefined>;
    protected readonly cross: typeof mountClear;
    constructor();
}

export declare class InputGroup {
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    constructor();
}

export declare class InputGroupAddon {
    readonly block: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly variant: import("@angular/core").InputSignal<"solid" | "plain" | undefined>;
    constructor();
}

export declare class Item {
    readonly variant: import("@angular/core").InputSignal<"outline" | "muted" | "plain" | undefined>;
    readonly size: import("@angular/core").InputSignal<"xs" | "sm" | "md" | undefined>;
    constructor();
}

export declare class ItemActions {
    constructor();
}

export declare class ItemContent {
    constructor();
}

export declare class ItemDescription {
    constructor();
}

export declare class ItemFooter {
    constructor();
}

export declare class ItemHeader {
    constructor();
}

export declare class ItemLink {
    constructor();
}

export declare class ItemList {
    readonly divided: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class ItemMedia {
    readonly variant: import("@angular/core").InputSignal<"image" | "icon" | "plain" | undefined>;
    constructor();
}

export declare class ItemTitle {
    constructor();
}

export declare class Kbd {
    constructor();
}

export declare class KbdGroup {
    constructor();
}

export declare class Label {
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    constructor();
}

export declare class Link {
    readonly underline: import("@angular/core").InputSignal<"always" | "none" | "hover" | undefined>;
    constructor();
}

export declare class Marker {
    readonly variant: import("@angular/core").InputSignal<"border" | "plain" | undefined>;
    readonly tone: import("@angular/core").InputSignal<"primary" | "danger" | undefined>;
    readonly live: import("@angular/core").InputSignal<"polite" | "assertive" | undefined>;
    constructor();
}

export declare class MaskedInput implements AfterViewChecked {
    readonly mask: import("@angular/core").InputSignal<string>;
    private readonly element;
    constructor();
    ngAfterViewChecked(): void;
    protected attrs(): ReturnType<typeof maskAttrs>;
}

export declare class Mention extends FormControlInputs {
    readonly items: import("@angular/core").InputSignal<readonly Item[]>;
    readonly trigger: import("@angular/core").InputSignal<string | undefined>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<MentionMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<MentionMessages> | undefined>;
    readonly search: import("@angular/core").InputSignal<((query: string) => void) | undefined>;
    readonly mention: import("@angular/core").OutputEmitterRef<Item>;
    readonly value: import("@angular/core").InputSignal<string | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly autoResize: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly minRows: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly maxRows: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly resize: import("@angular/core").InputSignal<"vertical" | "none" | undefined>;
    protected readonly now: import("@angular/core").Signal<string | undefined>;
    protected readonly css: string;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    private readonly root;
    constructor();
}

export declare class Menubar {
    readonly menus: import("@angular/core").InputSignal<readonly MenubarMenu[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly itemTemplate: import("@angular/core").InputSignal<TemplateRef<{
        $implicit: MenuItemContent;
    }> | undefined>;
    readonly select: import("@angular/core").OutputEmitterRef<{
        value: string;
        item: MenuActionEntry;
    }>;
    protected readonly css: string;
    protected readonly look: Readonly<Record<string, string | true | undefined>>;
    protected readonly place: object;
    protected readonly choose: (value: string, item: MenuActionEntry) => void;
    constructor();
}

export declare class Message {
    readonly side: import("@angular/core").InputSignal<import("@flowact/ui").Side | undefined>;
    readonly turn: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly busy: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class MessageActions {
    readonly reveal: import("@angular/core").InputSignal<"always" | "hover" | undefined>;
    constructor();
}

export declare class MessageAvatar {
    readonly align: import("@angular/core").InputSignal<import("@flowact/ui").Side | undefined>;
    constructor();
}

export declare class MessageContent {
    constructor();
}

export declare class MessageFooter {
    constructor();
}

export declare class MessageGroup {
    readonly turn: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class MessageHeader {
    constructor();
}

export declare class MessageName {
    constructor();
}

export declare class MessageScroller {
    readonly follow: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<MessageScrollerMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<MessageScrollerMessages> | undefined>;
    readonly reachStart: import("@angular/core").OutputEmitterRef<void>;
    protected readonly controller: ScrollApi;
    protected readonly css: Readonly<Record<keyof typeof CHAT_CLASS, string>>;
    protected readonly label: string;
    constructor();
}

export declare class MessageStatus {
    readonly tone: import("@angular/core").InputSignal<"danger" | undefined>;
    readonly live: import("@angular/core").InputSignal<"polite" | "assertive" | undefined>;
    constructor();
}

export declare class MessageTime {
    constructor();
}

export declare class MonthPicker extends Sized<MonthMessages> {
    readonly unit: import("@angular/core").InputSignal<"month" | "quarter" | undefined>;
    readonly isMonthDisabled: import("@angular/core").InputSignal<((month: string) => boolean) | undefined>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    protected set(): SetKey;
    protected mount(root: HTMLElement, state: DateState): DateHandle;
    protected more(): DateState;
}

export declare class NativeSelect extends FormValue {
    readonly items: import("@angular/core").InputSignal<readonly (Item | (import("@flowact/ui").ItemGroup & {
        readonly disabled?: boolean;
    }))[]>;
    readonly value: import("@angular/core").InputSignal<string | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly name: import("@angular/core").InputSignal<string | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    private readonly now;
    private readonly select;
    protected readonly groups: import("@angular/core").Signal<({
        label: string;
        items: readonly Item[];
        disabled: boolean;
    } | {
        label: undefined;
        items: Item[];
        disabled: boolean;
    })[]>;
    protected readonly first: import("@angular/core").Signal<string | undefined>;
    protected readonly css: string;
    protected readonly chevron: (el: Element | null | undefined) => void;
    constructor();
    private props;
    protected look(): Attrs;
    protected attrs(): Attrs;
}

export type NavigationLink = Link<IconSource>;

export declare class NavigationMenu {
    readonly items: import("@angular/core").InputSignal<readonly NavigationMenuItem[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<string | null | undefined>;
    readonly navigate: import("@angular/core").OutputEmitterRef<{
        value: string;
        event: Event;
    }>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical">;
    readonly collapseBelow: import("@angular/core").InputSignal<number>;
    readonly openOnHover: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly delay: import("@angular/core").InputSignal<number | undefined>;
    readonly closeDelay: import("@angular/core").InputSignal<number | undefined>;
    readonly align: import("@angular/core").InputSignal<"end" | "center" | "start" | undefined>;
    readonly indicator: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<NavigationMenuMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<NavigationMenuMessages> | undefined>;
    readonly panelTemplate: import("@angular/core").InputSignal<TemplateRef<{
        $implicit: NavigationMenuItem;
    }> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly narrow: import("@angular/core").WritableSignal<boolean>;
    protected readonly named: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly place: import("@angular/core").Signal<{
        align?: "end" | "center" | "start" | undefined;
        sideOffset: number;
    }>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly look: Readonly<Record<string, string | true | undefined>>;
    protected readonly key: (item: {
        value?: string | undefined;
        href?: string | undefined;
        label?: string | undefined;
    }) => string;
    protected readonly panel: (item: Item<unknown>) => boolean;
    protected readonly chevron: (el: Element | null | undefined) => void;
    protected readonly adopt: (el: Element | null | undefined) => void;
    constructor();
    go(event: Event, value: string): void;
    protected own(item: NavigationMenuItem): Attrs;
}

export type NavigationMenuItem = Item<IconSource>;

export declare class NavigationMenuLink {
    readonly href: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<string | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly description: import("@angular/core").InputSignal<string | undefined>;
    readonly icon: import("@angular/core").InputSignal<IconSource | undefined>;
    readonly target: import("@angular/core").InputSignal<string | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly menu: NavigationMenu | null;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly key: import("@angular/core").Signal<string>;
}

export declare class NumberInput extends FormControlInputs {
    readonly value: import("@angular/core").InputSignal<number | null | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<number | null | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<number | null>;
    readonly changeEnd: import("@angular/core").OutputEmitterRef<number | null>;
    readonly min: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly max: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly step: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly largeStep: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly format: import("@angular/core").InputSignal<Intl.NumberFormatOptions | undefined>;
    readonly locale: import("@angular/core").InputSignal<string | undefined>;
    protected readonly region: import("@angular/core").Signal<string | undefined>;
    readonly prefix: import("@angular/core").InputSignal<string | undefined>;
    readonly suffix: import("@angular/core").InputSignal<string | undefined>;
    readonly stepper: import("@angular/core").InputSignal<NonNullable<"none" | "stacked" | "sides" | undefined>>;
    readonly wheel: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<NumberInputMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<NumberInputMessages> | undefined>;
    protected readonly now: import("@angular/core").Signal<number | null | undefined>;
    protected readonly words: import("@angular/core").Signal<NumberInputMessages>;
    protected readonly look: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    private readonly own;
    protected readonly shown: import("@angular/core").Signal<Intl.NumberFormatOptions | undefined>;
    protected readonly button: Readonly<Record<string, string | true | undefined>>;
    protected readonly chevron: (el: Element | null | undefined) => void;
    protected readonly minus: (el: Element | null | undefined) => void;
    protected readonly plus: (el: Element | null | undefined) => void;
    constructor();
    protected keep(change: Parameters<typeof keepTyped>[2] & {
        readonly value: number | null;
    }): void;
}

export declare class OtpInput extends FormControlInputs {
    readonly value: import("@angular/core").InputSignal<string | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    readonly complete: import("@angular/core").OutputEmitterRef<string>;
    readonly length: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly groups: import("@angular/core").InputSignal<readonly number[] | undefined>;
    readonly separator: import("@angular/core").InputSignal<string | undefined>;
    readonly pattern: import("@angular/core").InputSignal<RegExp | "digits" | "letters" | "alphanumeric" | undefined>;
    readonly masked: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly autoComplete: import("@angular/core").InputSignal<string>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    protected readonly now: import("@angular/core").Signal<string | undefined>;
    protected readonly boxes: import("@angular/core").Signal<number[][]>;
    protected readonly length_: import("@angular/core").Signal<number>;
    protected readonly look: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    constructor();
    protected text(name: string): string | undefined;
    protected char(char: string | null): string;
}

export declare abstract class Overlay {
    readonly open: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    abstract readonly root: Signal<unknown>;
    readonly opensWith: 'press' | 'context';
    triggerOff(): boolean;
}

export declare class Pagination {
    readonly page: import("@angular/core").InputSignal<number | undefined>;
    readonly defaultPage: import("@angular/core").InputSignal<number | undefined>;
    readonly total: import("@angular/core").InputSignal<number | undefined>;
    readonly pageSize: import("@angular/core").InputSignal<number | undefined>;
    readonly pageCount: import("@angular/core").InputSignal<number | undefined>;
    readonly siblings: import("@angular/core").InputSignal<number>;
    readonly boundaries: import("@angular/core").InputSignal<number>;
    readonly showEnds: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly iconOnly: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly getHref: import("@angular/core").InputSignal<((page: number) => string) | undefined>;
    readonly size: import("@angular/core").InputSignal<ButtonSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<PaginationMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<PaginationMessages> | undefined>;
    readonly pageChange: import("@angular/core").OutputEmitterRef<number>;
    readonly navigate: import("@angular/core").OutputEmitterRef<{
        value: number;
        event: Event;
    }>;
    protected readonly texts: import("@angular/core").Signal<{
        label: string;
        page: (page: number) => string;
        first: string;
        previous: string;
        previousText: string;
        next: string;
        nextText: string;
        last: string;
        status: (page: number, pageCount: number) => string;
    }>;
    protected readonly count: import("@angular/core").Signal<number>;
    protected readonly look: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly endLook: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly stepLook: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly stepClass: import("@angular/core").Signal<string>;
    protected readonly go: (page: number, event?: Event) => void;
    protected readonly press: (event: Event, page: number) => void;
    protected readonly pageClass: string;
    protected readonly endClass: string;
    protected readonly adopt: (el: Element) => void;
    protected readonly previousIcon: (el: Element) => void;
    protected readonly nextIcon: (el: Element) => void;
}

export declare class PasswordInput extends FormValue {
    readonly value: import("@angular/core").InputSignal<string | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    readonly visible: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly defaultVisible: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly visibleChange: import("@angular/core").OutputEmitterRef<boolean>;
    readonly autoComplete: import("@angular/core").InputSignal<NonNullable<"current-password" | "new-password" | "off" | undefined>>;
    readonly name: import("@angular/core").InputSignal<string | undefined>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly readOnly: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<PasswordInputMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<PasswordInputMessages> | undefined>;
    protected readonly now: import("@angular/core").Signal<string | undefined>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly button: Readonly<Record<string, string | true | undefined>>;
    protected readonly show: string;
    protected readonly eye: typeof mountEye;
    protected look(): Attrs;
    protected attrs(): Attrs;
}

export declare class Popover extends FocusOverlay {
    readonly title: import("@angular/core").InputSignal<string | undefined>;
    readonly description: import("@angular/core").InputSignal<string | undefined>;
    readonly side: import("@angular/core").InputSignal<OverlaySide | undefined>;
    readonly align: import("@angular/core").InputSignal<OverlayAlign | undefined>;
    readonly sideOffset: import("@angular/core").InputSignal<number | undefined>;
    readonly arrow: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly anchor: import("@angular/core").InputSignal<OverlayAnchor | undefined>;
    readonly width: import("@angular/core").InputSignal<"trigger" | undefined>;
    readonly modal: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly closeButton: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<CloseMessages> | undefined>;
    protected readonly told: Signal<Partial<CloseMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly root: Signal<unknown>;
    protected readonly place: Signal<{
        anchor: OverlayAnchor | undefined;
        initialFocus: import("@flowact/ui").FocusTarget | undefined;
        finalFocus: import("@flowact/ui").FocusTarget | undefined;
        side?: OverlaySide;
        align?: OverlayAlign;
        sideOffset?: number;
    }>;
    protected readonly closing: Signal<{
        'data-size': string;
    }>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly controller: object;
    protected readonly adopt: (el: Element | null | undefined) => void;
    protected readonly cross: (el: Element | null | undefined) => void;
    close(): void;
}

export declare class Progress {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<number | null>;
    readonly max: import("@angular/core").InputSignal<number | undefined>;
    readonly tone: import("@angular/core").InputSignal<Tone | undefined>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    readonly hideLabel: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly showValue: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly formatValue: import("@angular/core").InputSignal<((value: number | null, max: number) => string) | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly view: import("@angular/core").Signal<import("@flowact/ui/internal").ProgressView>;
    protected readonly bar: import("@angular/core").Signal<{
        [x: string]: string | true | undefined;
    }>;
    protected readonly adopt: (el: Element) => void;
}

export declare class ProgressCircle {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<number | null>;
    readonly max: import("@angular/core").InputSignal<number | undefined>;
    readonly tone: import("@angular/core").InputSignal<Tone | undefined>;
    readonly size: import("@angular/core").InputSignal<number | "sm" | "md" | "lg" | "xl" | undefined>;
    readonly thickness: import("@angular/core").InputSignal<number | undefined>;
    readonly showValue: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly formatValue: import("@angular/core").InputSignal<((value: number | null, max: number) => string) | undefined>;
    protected readonly view: import("@angular/core").Signal<import("@flowact/ui/internal").ProgressCircleView>;
    constructor();
}

export declare class PromptInput {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<string | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly busy: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly submitOn: import("@angular/core").InputSignal<"enter" | "mod+enter">;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly name: import("@angular/core").InputSignal<string | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly minRows: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly maxRows: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly attach: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly files: import("@angular/core").InputSignal<readonly File[] | undefined>;
    readonly defaultFiles: import("@angular/core").InputSignal<readonly File[] | undefined>;
    readonly accept: import("@angular/core").InputSignal<string | readonly string[] | undefined>;
    readonly maxFiles: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly maxSize: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly fileStatus: import("@angular/core").InputSignal<((file: File) => import("@flowact/ui").FileStatus | undefined) | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<PromptInputMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<{
        stop: string;
        detail: (file: File) => string;
        changed: (change: import("@flowact/ui").PromptFileChange) => string;
        files: string;
        send: string;
        attach: string;
        uploading: (percent: number | undefined) => string;
        processing: string;
        error: string;
        remove: (name: string) => string;
    }> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    readonly filesChange: import("@angular/core").OutputEmitterRef<File[]>;
    readonly onSubmit: import("@angular/core").InputSignal<((message: PromptMessage) => void | Promise<unknown>) | undefined>;
    readonly submit: import("@angular/core").OutputEmitterRef<PromptMessage>;
    readonly stop: import("@angular/core").OutputEmitterRef<void>;
    readonly reject: import("@angular/core").OutputEmitterRef<readonly RejectedFile[]>;
    protected readonly text: PromptText;
    protected readonly picked: PromptFiles;
    private readonly typed;
    private readonly held;
    private readonly sending;
    private readonly wait;
    protected readonly words: import("@angular/core").Signal<Omit<PromptInputMessages, keyof import("@flowact/ui").AttachmentMessages>>;
    protected readonly send: import("@angular/core").Signal<{
        attrs: Attrs;
        mark: string;
    }>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly css: string;
    protected readonly button: Readonly<Record<string, string | true | undefined>>;
    protected readonly adopt: (el: Element | null | undefined) => void;
    protected readonly cross: (el: Element | null | undefined) => void;
    protected readonly clip: typeof mountClip;
    protected readonly marks: typeof mountSend;
    protected readonly keep: (event: Pick<Event, "preventDefault">) => void;
    protected readonly announcement: (change: Parameters<typeof promptChanged>[0]) => string | null;
    constructor();
    private props;
    protected item(file: File): {
        props: Loose<import("@flowact/ui").AttachmentProps> & {
            readonly preview: File | undefined;
        };
        view: import("@flowact/ui/internal").AttachmentView;
    };
    protected type(value: string): void;
    protected hold(files: File[]): void;
    protected enter(): void;
    protected press(event: MouseEvent): void;
    protected box(event: Event): void;
}

export declare class Prose {
    constructor();
}

export declare class Questionnaire {
    readonly questions: import("@angular/core").InputSignal<readonly Question[]>;
    readonly layout: import("@angular/core").InputSignal<"all" | "steps" | undefined>;
    readonly value: import("@angular/core").InputSignal<Readonly<Record<string, import("@flowact/ui").QuestionAnswer>> | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<Readonly<Record<string, import("@flowact/ui").QuestionAnswer>> | undefined>;
    readonly step: import("@angular/core").InputSignal<string | undefined>;
    readonly defaultStep: import("@angular/core").InputSignal<string | undefined>;
    readonly errors: import("@angular/core").InputSignal<Readonly<Record<string, string | undefined>> | undefined>;
    readonly shortcuts: import("@angular/core").InputSignal<"letters" | "numbers" | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<QuestionnaireMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<QuestionnaireMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<Readonly<Record<string, import("@flowact/ui").QuestionAnswer>>>;
    readonly stepChange: import("@angular/core").OutputEmitterRef<string>;
    readonly submit: import("@angular/core").OutputEmitterRef<Readonly<Record<string, import("@flowact/ui").QuestionAnswer>>>;
    private readonly id;
    private readonly drawn;
    private readonly state;
    protected readonly view: import("@angular/core").Signal<import("@flowact/ui/internal").QuestionnaireView>;
    protected readonly css: string;
    private handle;
    constructor();
    private props;
    protected goBack(): void;
}

export declare class RadioGroup extends GroupInputs {
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | undefined>;
    readonly value: import("@angular/core").InputSignal<string | null | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | null | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    protected readonly now: import("@angular/core").Signal<string | null | undefined>;
    protected readonly css: import("@angular/core").Signal<string>;
    protected readonly row: import("@angular/core").Signal<string>;
    protected pick(value: string | null): void;
}

export declare class Rating extends FormControlInputs {
    readonly value: import("@angular/core").InputSignal<number | null | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<number | null | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<number | null>;
    readonly icon: import("@angular/core").InputSignal<IconSource>;
    readonly max: import("@angular/core").InputSignalWithTransform<number, unknown>;
    readonly step: import("@angular/core").InputSignalWithTransform<number, unknown>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<RatingMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<RatingMessages> | undefined>;
    protected readonly now: import("@angular/core").Signal<number | null | undefined>;
    private readonly names;
    protected readonly score: import("@angular/core").Signal<(value: number, max: number) => string>;
    protected readonly attrs: import("@angular/core").Signal<{
        [x: string]: string | true | undefined;
    }>;
    constructor();
}

export declare class Resizable {
    readonly sizesChangeEnd: import("@angular/core").OutputEmitterRef<number[]>;
    constructor();
}

export declare class ResizableHandle {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly grip: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    protected readonly dots: (el: Element | null | undefined) => void;
    constructor();
}

export declare class ResizablePanel {
}

export declare class ScrollArea {
    readonly axis: import("@angular/core").InputSignal<NonNullable<"horizontal" | "vertical" | "both" | undefined> | undefined>;
    readonly scrollbars: import("@angular/core").InputSignal<"auto" | "scroll" | "always" | "hover" | "native" | undefined>;
    readonly hideDelay: import("@angular/core").InputSignal<number | undefined>;
    readonly stickToEnd: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly fade: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly scrolled: import("@angular/core").OutputEmitterRef<Event>;
    protected readonly kind: import("@angular/core").Signal<"auto" | "scroll" | "always" | "hover" | undefined>;
    protected readonly bars: import("@angular/core").Signal<readonly ("horizontal" | "vertical")[]>;
    protected readonly view: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly adopt: (el: Element | null | undefined) => void;
}

export declare class SearchInput extends FormValue {
    readonly value: import("@angular/core").InputSignal<string | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    readonly search: import("@angular/core").OutputEmitterRef<string>;
    readonly delay: import("@angular/core").InputSignal<number | undefined>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly name: import("@angular/core").InputSignal<string | undefined>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly readOnly: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly messages: import("@angular/core").InputSignal<Partial<SearchMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<SearchMessages> | undefined>;
    protected readonly now: import("@angular/core").Signal<string | undefined>;
    protected readonly glass: (el: Element | null | undefined) => void;
    protected readonly text: import("@angular/core").Signal<SearchMessages>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    private readonly searcher;
    constructor();
    protected changed(value: string): void;
    protected key(event: KeyboardEvent): void;
}

export declare class Select<M extends boolean = false> extends FormValue {
    readonly items: import("@angular/core").InputSignal<readonly ListEntry[]>;
    readonly multiple: import("@angular/core").InputSignal<M | undefined>;
    readonly value: import("@angular/core").InputSignal<ValueIn<M> | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<ValueIn<M> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>> | undefined>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<SelectSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly readOnly: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly name: import("@angular/core").InputSignal<string | undefined>;
    readonly form: import("@angular/core").InputSignal<string | undefined>;
    readonly labelFor: import("@angular/core").InputSignal<((value: string) => string | undefined) | undefined>;
    readonly open: import("@angular/core").InputSignal<boolean | undefined>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly autoComplete: import("@angular/core").InputSignal<string | undefined>;
    readonly alignItemWithTrigger: import("@angular/core").InputSignalWithTransform<boolean | undefined, Flag>;
    readonly maxLabels: import("@angular/core").InputSignal<number | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<SelectMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<SelectMessages> | undefined>;
    readonly id: import("@angular/core").InputSignal<string | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly labelledby: import("@angular/core").InputSignal<string | undefined>;
    readonly describedby: import("@angular/core").InputSignal<string | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<ValueOut<M>>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    protected readonly now: import("@angular/core").Signal<unknown>;
    protected readonly words: import("@angular/core").Signal<{
        placeholder: string;
        clear: string;
        more: (count: number) => string;
    }>;
    protected readonly toLabel: import("@angular/core").Signal<((value: string) => string) | undefined>;
    protected readonly rows: import("@angular/core").Signal<import("@flowact/ui/internal").ListRow[]>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly listAttrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly icons: (value: unknown) => string[];
    protected readonly iconOf: (item: Item) => string[];
    protected readonly asItems: (items: unknown) => readonly Item[];
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly chevron: (el: Element | null | undefined) => void;
    protected readonly check: (el: Element | null | undefined) => void;
    protected readonly x: (el: Element | null | undefined) => void;
    protected readonly itemIcon: typeof mountSvg;
    constructor();
}

export declare class Separator {
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | undefined>;
    readonly dashed: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly decorative: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class Sheet extends Window {
    readonly side: import("@angular/core").InputSignal<SheetSide>;
    readonly root: Signal<unknown>;
    protected look(): string;
}

export declare class Shimmer {
    constructor();
}

export declare class Sidebar {
    readonly items: import("@angular/core").InputSignal<readonly SidebarEntry[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<string | null | undefined>;
    readonly navigate: import("@angular/core").OutputEmitterRef<{
        value: string;
        event: Event;
    }>;
    readonly side: import("@angular/core").InputSignal<"end" | "start">;
    readonly variant: import("@angular/core").InputSignal<"plain" | "floating" | "inset" | undefined>;
    readonly collapse: import("@angular/core").InputSignal<"hide" | "none" | "icon" | undefined>;
    readonly open: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    readonly expanded: import("@angular/core").InputSignal<Readonly<Record<string, boolean>> | undefined>;
    readonly defaultExpanded: import("@angular/core").InputSignal<Readonly<Record<string, boolean>> | undefined>;
    readonly expandedChange: import("@angular/core").OutputEmitterRef<Record<string, boolean>>;
    readonly resizable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly width: import("@angular/core").InputSignal<number | undefined>;
    readonly defaultWidth: import("@angular/core").InputSignal<number | undefined>;
    readonly widthChange: import("@angular/core").OutputEmitterRef<number>;
    readonly minWidth: import("@angular/core").InputSignal<number | undefined>;
    readonly maxWidth: import("@angular/core").InputSignal<number | undefined>;
    readonly sheetBelow: import("@angular/core").InputSignal<number | undefined>;
    readonly shortcut: import("@angular/core").InputSignal<string | false | undefined>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<SidebarMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<SidebarMessages> | undefined>;
    protected readonly header: import("@angular/core").Signal<SidebarHeader | undefined>;
    protected readonly footer: import("@angular/core").Signal<SidebarFooter | undefined>;
    protected readonly extra: import("@angular/core").Signal<SidebarExtra | undefined>;
    readonly outer: Sidebar | null;
    readonly id: string;
    readonly words: import("@angular/core").Signal<{
        toggle: string;
        resize: string;
        expand: (label: string) => string;
        loading: string;
        close: string;
    }>;
    private readonly ownOpen;
    private readonly ownExpanded;
    private readonly ownWidth;
    protected readonly narrow: import("@angular/core").WritableSignal<boolean>;
    protected readonly sheet: import("@angular/core").WritableSignal<boolean>;
    protected readonly flyout: import("@angular/core").WritableSignal<string | undefined>;
    private readonly isOpen;
    private readonly chosen;
    protected readonly size: import("@angular/core").Signal<{
        width: number;
        minWidth: number | undefined;
        maxWidth: number | undefined;
    }>;
    protected readonly icons: import("@angular/core").Signal<boolean>;
    protected readonly away: import("@angular/core").Signal<"end" | "start">;
    protected readonly shown: import("@angular/core").Signal<SidebarState>;
    protected readonly rail: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    readonly state: import("@angular/core").Signal<SidebarState>;
    protected readonly blocks: import("@angular/core").Signal<{
        key: string;
        rows?: SidebarItem[];
        group?: SidebarGroup;
    }[]>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly more: (el: Element | null | undefined) => void;
    protected readonly nameOf: (item: Pick<Item<unknown>, "label" | "badge">) => string;
    protected readonly bones: readonly number[];
    constructor();
    toggle(): void;
    private change;
    protected fold(key: string, next: boolean): void;
    protected readonly go: (item: Item<unknown>, event: Event) => void;
    protected press(event: Event, item: SidebarItem): void;
    protected shows(entry: SidebarItem | SidebarGroup): boolean;
    protected folds(item: SidebarItem): boolean;
    protected current(item: SidebarItem): boolean;
    protected idOf(entry: SidebarItem | SidebarGroup): string;
    protected attrs(item: SidebarItem): Attrs;
    protected under(item: SidebarItem): readonly import("@flowact/ui").MenuEntry[];
}

export type SidebarEntry = Entry<IconSource>;

export declare class SidebarExtra {
    readonly content: TemplateRef<{
        $implicit: SidebarState;
    }>;
}

export declare class SidebarFooter {
    readonly content: TemplateRef<{
        $implicit: SidebarState;
    }>;
}

export type SidebarGroup = Group<IconSource>;

export declare class SidebarHeader {
    readonly content: TemplateRef<{
        $implicit: SidebarState;
    }>;
}

export type SidebarItem = Item<IconSource>;

export declare class SidebarTrigger {
    readonly side: import("@angular/core").InputSignal<"end" | "start" | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly variant: import("@angular/core").InputSignal<ButtonVariant>;
    readonly size: import("@angular/core").InputSignal<ButtonSize | undefined>;
    readonly press: import("@angular/core").OutputEmitterRef<void>;
    protected readonly panel: (el: Element | null | undefined) => void;
    private readonly nearest;
    private readonly around;
    constructor();
    private look;
    protected click(event: Event): void;
}

export declare class Skeleton {
    readonly shape: import("@angular/core").InputSignal<"circle" | "text" | undefined>;
    readonly still: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class SkipLink {
    readonly target: import("@angular/core").InputSignal<string>;
    readonly messages: import("@angular/core").InputSignal<Partial<SkipLinkMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<SkipLinkMessages> | undefined>;
    protected readonly text: string;
    constructor();
    protected go(event: Event): void;
}

export declare class Slider<V extends Value = number> extends FormControlInputs {
    readonly value: import("@angular/core").InputSignal<V | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<V | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<V>;
    readonly changeEnd: import("@angular/core").OutputEmitterRef<V>;
    readonly min: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly max: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly step: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly largeStep: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly minStepsBetween: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical" | undefined>;
    readonly marks: import("@angular/core").InputSignal<readonly (number | SliderMark)[] | undefined>;
    readonly valueLabel: import("@angular/core").InputSignal<"text" | "always" | "none" | "thumb" | undefined>;
    readonly format: import("@angular/core").InputSignal<Intl.NumberFormatOptions | ((value: number) => string) | undefined>;
    readonly locale: import("@angular/core").InputSignal<string | undefined>;
    protected readonly region: import("@angular/core").Signal<string | undefined>;
    readonly thumbLabels: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<SliderMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<SliderMessages> | undefined>;
    protected readonly now: import("@angular/core").Signal<Value | undefined>;
    protected readonly first: import("@angular/core").Signal<number | V | undefined>;
    protected readonly thumbs: import("@angular/core").Signal<number[]>;
    protected readonly drawn: import("@angular/core").Signal<import("@flowact/ui/internal").DrawnMark[]>;
    protected readonly bubble: import("@angular/core").Signal<boolean>;
    protected readonly part: (text: string, index: number) => string;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    constructor();
    protected named(name: string): string | undefined;
    protected label(index: number): string | undefined;
}

export declare class SortableList<T extends SortableItem> {
    readonly items: import("@angular/core").InputSignal<readonly T[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<SortableListMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<SortableListMessages> | undefined>;
    readonly itemsChange: import("@angular/core").OutputEmitterRef<T[]>;
    protected readonly template: import("@angular/core").Signal<TemplateRef<{
        $implicit: T;
        index: number;
    }> | undefined>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly grip: (el: Element | null | undefined) => void;
    private readonly root;
    constructor();
    protected attrs(item: T): Attrs;
}

export declare class Spinner {
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    constructor();
}

export declare class SplitButton {
    readonly items: import("@angular/core").InputSignal<readonly MenuEntry[]>;
    readonly variant: import("@angular/core").InputSignal<ButtonVariant | undefined>;
    readonly size: import("@angular/core").InputSignal<ButtonSize | undefined>;
    readonly tone: import("@angular/core").InputSignal<"danger" | undefined>;
    readonly type: import("@angular/core").InputSignal<"reset" | "submit" | "button" | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly menuDisabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly side: import("@angular/core").InputSignal<OverlaySide | undefined>;
    readonly align: import("@angular/core").InputSignal<OverlayAlign>;
    readonly sideOffset: import("@angular/core").InputSignal<number | undefined>;
    readonly open: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly itemTemplate: import("@angular/core").InputSignal<TemplateRef<{
        $implicit: MenuItemContent;
    }> | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<SplitButtonMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<SplitButtonMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly press: import("@angular/core").OutputEmitterRef<void>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    readonly select: import("@angular/core").OutputEmitterRef<{
        value: string;
        item: MenuActionEntry;
    }>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly more: string;
    protected readonly adopt: (el: Element | null | undefined) => void;
    protected readonly chevron: (el: Element | null | undefined) => void;
    protected readonly off: import("@angular/core").Signal<boolean>;
}

export declare class Stack {
    readonly direction: import("@angular/core").InputSignal<import("@flowact/ui").Responsive<"column" | "row"> | undefined>;
    readonly gap: import("@angular/core").InputSignal<import("@flowact/ui").Responsive<import("@flowact/ui").Gap> | undefined>;
    readonly align: import("@angular/core").InputSignal<"end" | "center" | "start" | "baseline" | undefined>;
    readonly justify: import("@angular/core").InputSignal<"end" | "center" | "between" | undefined>;
    readonly wrap: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class Stat {
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | undefined>;
    constructor();
}

export declare class StatChange {
    readonly direction: import("@angular/core").InputSignal<"up" | "down" | undefined>;
    readonly tone: import("@angular/core").InputSignal<"success" | "danger" | undefined>;
    constructor();
}

export declare class StatDescription {
    constructor();
}

export declare class StatLabel {
    constructor();
}

export declare class StatUnit {
    constructor();
}

export declare class StatValue {
    constructor();
}

export type StepItem = Item<IconSource>;

export declare class StepPanel {
    readonly value: import("@angular/core").InputSignal<string>;
    readonly content: TemplateRef<unknown>;
}

export declare class Stepper {
    readonly items: import("@angular/core").InputSignal<readonly StepItem[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<string | null | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical">;
    readonly linear: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly clickable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly loop: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | undefined>;
    readonly labelPlacement: import("@angular/core").InputSignal<"end" | "bottom" | undefined>;
    readonly controls: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly keepMounted: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<StepperMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<StepperMessages> | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    protected readonly panels: import("@angular/core").Signal<readonly StepPanel[]>;
    protected readonly texts: import("@angular/core").Signal<{
        completed: string;
        invalid: string;
        optional: string;
        loading: string;
        previous: string;
        next: string;
    }>;
    protected readonly css: import("@angular/core").Signal<string>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly quiet: Attrs;
    protected readonly strong: Attrs;
    protected readonly check: (el: Element) => void;
    protected readonly alert: (el: Element) => void;
    protected readonly stepCss: (item: StepItem) => string;
    constructor();
    protected readonly number: (item: Item<unknown>, index: number, clickable: boolean | undefined) => string | undefined;
    protected note(item: StepItem): ReturnType<typeof stepNote>;
    protected pick(value: string | null): void;
}

export declare class Switch extends ChoiceInputs {
    readonly icons: import("@angular/core").InputSignalWithTransform<boolean | SwitchIcons, boolean | "" | SwitchIcons>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    protected readonly drawn: import("@angular/core").Signal<{
        on: (el: Element | null | undefined) => void;
        off: (el: Element | null | undefined) => void;
    } | null>;
}

export type TabItem = Item<IconSource>;

export declare class TabNav extends Look {
    readonly items: import("@angular/core").InputSignal<readonly TabNavItem[]>;
    readonly value: import("@angular/core").InputSignal<string | null>;
    readonly navigate: import("@angular/core").OutputEmitterRef<{
        value: string;
        event: MouseEvent;
    }>;
    private readonly nav;
    constructor();
    protected link(item: TabNavItem): Attrs;
    protected press(event: MouseEvent, item: TabNavItem): void;
}

export type TabNavItem = NavItem<IconSource>;

export declare class TabPanel {
    readonly value: import("@angular/core").InputSignal<string>;
    readonly content: TemplateRef<unknown>;
}

export declare class Table {
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    readonly sticky: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class TableBody {
    constructor();
}

export declare class TableCaption {
    constructor();
}

export declare class TableCell {
    readonly align: import("@angular/core").InputSignal<"end" | "center" | "start" | undefined>;
    constructor();
}

export declare class TableFooter {
    constructor();
}

export declare class TableHead {
    readonly align: import("@angular/core").InputSignal<"end" | "center" | "start" | undefined>;
    readonly sort: import("@angular/core").InputSignal<"none" | "ascending" | "descending" | undefined>;
    constructor();
}

export declare class TableHeader {
    constructor();
}

export declare class TableOfContents {
    readonly target: import("@angular/core").InputSignal<string | HTMLElement | undefined>;
    readonly headings: import("@angular/core").InputSignal<string | undefined>;
    readonly items: import("@angular/core").InputSignal<readonly ContentsItem[] | undefined>;
    readonly offset: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    private readonly words;
    protected readonly name: import("@angular/core").Signal<string>;
    readonly navigate: import("@angular/core").OutputEmitterRef<{
        id: string;
        event: MouseEvent;
    }>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly rows: import("@angular/core").Signal<readonly ContentsItem[]>;
    private readonly state;
    private readonly nav;
    private handle;
    constructor();
    protected link(item: ContentsItem): Attrs;
    protected press(event: MouseEvent, id: string): void;
}

export declare class TableRow {
    readonly selected: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    constructor();
}

export declare class TableScroll {
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    constructor();
}

export declare class Tabs extends Look {
    readonly items: import("@angular/core").InputSignal<readonly TabItem[]>;
    readonly value: import("@angular/core").InputSignal<string | null | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<string | undefined>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical">;
    readonly activation: import("@angular/core").InputSignal<"manual" | "automatic">;
    readonly keepMounted: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly loop: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string>;
    protected readonly panels: import("@angular/core").Signal<readonly TabPanel[]>;
    protected readonly css: import("@angular/core").Signal<string>;
    private readonly list;
    constructor();
    protected pick(value: string | null): void;
}

export declare class Tag {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly icon: import("@angular/core").InputSignal<IconSource | undefined>;
    readonly tone: import("@angular/core").InputSignal<Tone | undefined>;
    readonly variant: import("@angular/core").InputSignal<"solid" | "outline" | "soft" | undefined>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | "lg" | undefined>;
    readonly removable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly selectable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly selected: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly defaultSelected: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<TagMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<TagMessages> | undefined>;
    readonly remove: import("@angular/core").OutputEmitterRef<void>;
    readonly selectedChange: import("@angular/core").OutputEmitterRef<boolean>;
    protected readonly css: import("@angular/core").Signal<string>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly name: import("@angular/core").Signal<string>;
    protected readonly check: (el: Element) => void;
    protected readonly cross: (el: Element) => void;
    constructor();
    protected take(event: Event): void;
    protected key(event: KeyboardEvent): void;
}

export declare class TagsInput extends FormControlInputs {
    readonly value: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string[]>;
    readonly separators: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly max: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly duplicates: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly validate: import("@angular/core").InputSignal<((tag: string) => boolean | string) | undefined>;
    readonly addOnBlur: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<TagsInputMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<TagsInputMessages> | undefined>;
    private readonly now;
    protected readonly css: string;
    protected readonly look: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    private readonly root;
    constructor();
}

export declare class Text {
    readonly size: import("@angular/core").InputSignal<"xs" | "sm" | "md" | "lg" | undefined>;
    readonly tone: import("@angular/core").InputSignal<"danger" | "muted" | undefined>;
    readonly weight: import("@angular/core").InputSignal<"medium" | "bold" | undefined>;
    readonly clamp: import("@angular/core").InputSignal<2 | 1 | 3 | 6 | 5 | 4 | undefined>;
    constructor();
}

export declare class Textarea extends NativeText {
    readonly autoResize: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly minRows: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly maxRows: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly resize: import("@angular/core").InputSignal<"vertical" | "none" | undefined>;
    constructor();
}

export declare class TileLayout<T extends TileItem> {
    readonly items: import("@angular/core").InputSignal<readonly T[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly layout: import("@angular/core").InputSignal<readonly TilePlace[] | undefined>;
    readonly defaultLayout: import("@angular/core").InputSignal<readonly TilePlace[] | undefined>;
    readonly layoutChange: import("@angular/core").OutputEmitterRef<TilePlace[]>;
    readonly columns: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly rowHeight: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly readOnly: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<TileLayoutMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<TileLayoutMessages> | undefined>;
    protected readonly template: import("@angular/core").Signal<TemplateRef<{
        $implicit: T;
    }> | undefined>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly grip: (el: Element | null | undefined) => void;
    protected readonly more: (el: Element | null | undefined) => void;
    private readonly own;
    protected readonly drawn: import("@angular/core").Signal<{
        layout: TilePlace[];
        cards: {
            item: T;
            place: TilePlace;
        }[];
    }>;
    protected readonly lines: import("@angular/core").Signal<Record<string, string>>;
    protected readonly entries: import("@angular/core").Signal<MenuEntry[]>;
    private readonly root;
    private handle;
    constructor();
    protected attrs(item: T): Attrs;
    protected arrange(item: T): string;
    protected step(item: T, step: string): void;
}

export declare class TimePicker extends Timed<TimeMessages> {
    readonly isTimeDisabled: import("@angular/core").InputSignal<((time: string) => boolean) | undefined>;
    protected set(): SetKey;
    protected mount(root: HTMLElement, state: DateState): DateHandle;
    protected more(): DateState;
}

export type ToastContent = string | TemplateRef<unknown>;

export declare class Toaster {
    readonly toaster: import("@angular/core").InputSignal<ToastApi<ToastContent>>;
    readonly position: import("@angular/core").InputSignal<ToastPosition | undefined>;
    readonly limit: import("@angular/core").InputSignal<number>;
    readonly expanded: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly shortcut: import("@angular/core").InputSignal<string | false>;
    readonly messages: import("@angular/core").InputSignal<Partial<ToastMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<ToastMessages> | undefined>;
    protected readonly texts: import("@angular/core").Signal<{
        region: string;
        close: string;
        pending: string;
    }>;
    protected readonly shown: import("@angular/core").Signal<object>;
    protected readonly side: import("@angular/core").Signal<{
        side: "top" | "bottom";
        align: "start" | "center" | "end";
    }>;
    protected readonly cls: import("@angular/core").Signal<string>;
    protected readonly toastClass: string;
    protected readonly button: string;
    protected readonly actionLook: Attrs;
    protected readonly closeLook: Attrs;
    protected readonly adopt: (el: Element) => void;
    protected readonly closeIcon: (el: Element) => void;
    protected readonly icon: (tone: ToastTone) => (el: Element) => void;
    protected readonly iconClass: (tone: ToastTone) => string;
    protected toneOf(item: {
        type: Parameters<typeof toastTone>[0];
    }): readonly ToastTone[];
}

export declare class Toggle {
    readonly pressed: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly defaultPressed: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly variant: import("@angular/core").InputSignal<ToggleVariant | undefined>;
    readonly size: import("@angular/core").InputSignal<ToggleSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly pressedChange: import("@angular/core").OutputEmitterRef<boolean>;
    protected readonly css: string;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    constructor();
}

export declare class ToggleGroup extends FormValue {
    readonly items: import("@angular/core").InputSignal<readonly ToggleItem[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly value: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly multiple: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly emptiable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly orientation: import("@angular/core").InputSignal<"horizontal" | "vertical">;
    readonly gap: import("@angular/core").InputSignal<0 | 2 | 1 | 3 | 4 | undefined>;
    readonly variant: import("@angular/core").InputSignal<ToggleVariant | "segmented" | undefined>;
    readonly size: import("@angular/core").InputSignal<ToggleSize | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly iconOnly: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly loop: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string[]>;
    protected readonly now: import("@angular/core").Signal<readonly string[] | undefined>;
    private readonly look;
    protected readonly css: import("@angular/core").Signal<string>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly itemCss: import("@angular/core").Signal<string>;
    protected readonly check: (el: Element | null | undefined) => void;
    constructor();
    protected itemAttrs(item: ToggleItem): Attrs;
}

export type ToggleItem = Item<IconSource>;

export declare class Toolbar {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly variant: import("@angular/core").InputSignal<"box" | "plain" | undefined>;
    constructor();
}

export declare class ToolbarButton {
    readonly variant: import("@angular/core").InputSignal<ButtonVariant | undefined>;
    readonly size: import("@angular/core").InputSignal<ButtonSize | undefined>;
    readonly tone: import("@angular/core").InputSignal<"danger" | undefined>;
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    readonly loading: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly press: import("@angular/core").OutputEmitterRef<void>;
    constructor();
    private props;
    protected click(event: Event): void;
}

export declare class ToolbarGroup {
    readonly label: import("@angular/core").InputSignal<string | undefined>;
}

export declare class ToolbarInput {
    readonly label: import("@angular/core").InputSignal<string>;
}

export declare class ToolbarLink {
    readonly variant: import("@angular/core").InputSignal<ButtonVariant | undefined>;
    readonly size: import("@angular/core").InputSignal<ButtonSize | undefined>;
    constructor();
}

export declare class ToolbarSeparator {
}

export declare class Tooltip extends Overlay {
    readonly text: import("@angular/core").InputSignal<string>;
    readonly purpose: import("@angular/core").InputSignal<"name" | "description" | undefined>;
    readonly side: import("@angular/core").InputSignal<OverlaySide | undefined>;
    readonly align: import("@angular/core").InputSignal<OverlayAlign | undefined>;
    readonly sideOffset: import("@angular/core").InputSignal<number | undefined>;
    readonly delay: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly closeDelay: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly arrow: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly shortcut: import("@angular/core").InputSignal<string | undefined>;
    readonly root: Signal<unknown>;
    protected readonly kind: Signal<"label" | "description" | undefined>;
    protected readonly place: Signal<import("@flowact/ui").PlacementProps>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly adopt: (el: Element | null | undefined) => void;
}

export declare class Tour {
    readonly steps: import("@angular/core").InputSignal<readonly TourStep[]>;
    readonly step: import("@angular/core").InputSignalWithTransform<number | undefined, unknown>;
    readonly defaultStep: import("@angular/core").InputSignalWithTransform<number, unknown>;
    readonly stepChange: import("@angular/core").OutputEmitterRef<number>;
    readonly finish: import("@angular/core").OutputEmitterRef<void>;
    readonly open: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, unknown>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    readonly messages: import("@angular/core").InputSignal<Partial<TourMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<TourMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    private readonly ownOpen;
    private readonly ownStep;
    private readonly handle;
    protected readonly shown: import("@angular/core").Signal<boolean>;
    protected readonly view: import("@angular/core").Signal<{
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
        anchor: import("@flowact/ui").OverlayAnchor | undefined;
    }>;
    protected readonly place: import("@angular/core").Signal<{
        anchor: import("@flowact/ui").OverlayAnchor | undefined;
        side?: import("@flowact/ui").OverlaySide;
        align?: import("@flowact/ui").OverlayAlign;
        sideOffset?: number;
    }>;
    protected readonly closing: import("@angular/core").Signal<{
        'data-size': string;
    }>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly adopt: (el: Element | null | undefined) => void;
    protected readonly cross: (el: Element | null | undefined) => void;
    protected readonly lit: (el: HTMLElement) => () => void;
    constructor();
    protected ask(change: {
        readonly value: boolean;
        readonly reason: string;
        cancel: () => void;
    }): void;
    protected go(next: number): void;
    protected next(): void;
    private change;
}

export declare class Trace {
    constructor();
}

export declare class TraceDetail {
    readonly content: TemplateRef<unknown>;
}

export declare class TraceStep {
    readonly label: import("@angular/core").InputSignal<string>;
    readonly state: import("@angular/core").InputSignal<TraceState | undefined>;
    readonly description: import("@angular/core").InputSignal<string | undefined>;
    readonly time: import("@angular/core").InputSignal<string | undefined>;
    readonly icon: import("@angular/core").InputSignal<string | undefined>;
    readonly href: import("@angular/core").InputSignal<string | undefined>;
    readonly open: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly defaultOpen: import("@angular/core").InputSignalWithTransform<boolean | undefined, boolean | "" | undefined>;
    readonly autoOpen: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<TraceMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<TraceMessages> | undefined>;
    readonly openChange: import("@angular/core").OutputEmitterRef<boolean>;
    protected readonly detail: import("@angular/core").Signal<TraceDetail | undefined>;
    private readonly chosen;
    protected readonly shown: import("@angular/core").Signal<boolean>;
    protected readonly word: import("@angular/core").Signal<string>;
    protected readonly mark: import("@angular/core").Signal<(el: Element | null | undefined) => void>;
    protected readonly css: import("@angular/core").Signal<string>;
    protected readonly chevron: (el: Element | null | undefined) => void;
    protected choose(open: boolean): void;
}

export declare class TreeSelect extends FormControlInputs {
    readonly items: import("@angular/core").InputSignal<readonly TreeViewItem[]>;
    readonly value: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<readonly string[]>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string[]>;
    readonly multiple: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly checkStrategy: import("@angular/core").InputSignal<NonNullable<"leaf" | "trunk" | "branch" | "independent" | undefined>>;
    readonly searchable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly leavesOnly: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly labelFor: import("@angular/core").InputSignal<((value: string) => string | undefined) | undefined>;
    readonly defaultExpanded: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly loadChildren: import("@angular/core").InputSignal<((value: string, options: {
        signal: AbortSignal;
    }) => void | Promise<unknown>) | undefined>;
    readonly lines: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly clearable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly placeholder: import("@angular/core").InputSignal<string | undefined>;
    readonly size: import("@angular/core").InputSignal<FieldSize | undefined>;
    readonly required: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly messages: import("@angular/core").InputSignal<Partial<TreeSelectMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<{
        empty: string;
        search: string;
        placeholder: string;
        clear: string;
        results: (count: number) => string;
        options: string;
        expanded: string;
        collapsed: string;
        loading: (label: string) => string;
        loadFailed: (label: string) => string;
        failed: string;
    }> | undefined>;
    private readonly now;
    private readonly kept;
    protected readonly open: import("@angular/core").WritableSignal<boolean>;
    protected readonly query: import("@angular/core").WritableSignal<string>;
    protected readonly found: import("@angular/core").Signal<import("@flowact/ui/internal").TreeSearch<import("./item-icon.ts").IconSource> | undefined>;
    protected readonly merges: import("@angular/core").Signal<boolean>;
    protected readonly status: import("@angular/core").Signal<string>;
    protected readonly keys: typeof mountTreeSearch;
    protected readonly glass: (el: Element | null | undefined) => void;
    protected readonly current: import("@angular/core").Signal<readonly string[]>;
    protected readonly words: import("@angular/core").Signal<{
        empty: string;
        search: string;
        placeholder: string;
        clear: string;
        results: (count: number) => string;
        options: string;
        expanded?: string;
        collapsed?: string;
        loading?: (label: string) => string;
        loadFailed?: (label: string) => string;
        failed?: string;
    }>;
    protected readonly text: import("@angular/core").Signal<string>;
    protected readonly look: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly css: Readonly<Record<string, string>>;
    protected readonly popup: string;
    protected readonly body: string;
    protected tree: string;
    protected readonly small: Readonly<Record<string, string | true | undefined>>;
    protected readonly cross: typeof mountClear;
    protected readonly chevron: (el: Element | null | undefined) => void;
    protected readonly adopt: (el: Element | null | undefined) => void;
    private readonly root;
    protected readonly place: object;
    constructor();
    protected expanded(): string[];
    protected put(next: readonly string[]): void;
    protected check(next: string[]): void;
    protected choose(next: string[]): void;
    protected act(one: string): void;
    protected clear(): void;
    private takes;
    private control;
}

export declare class TreeView {
    readonly items: import("@angular/core").InputSignal<readonly TreeViewItem[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly selection: import("@angular/core").InputSignal<"none" | "multiple" | "single">;
    readonly value: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultValue: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly activation: import("@angular/core").InputSignal<"manual" | "automatic">;
    readonly checkable: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly checked: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultChecked: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly checkStrategy: import("@angular/core").InputSignal<NonNullable<"leaf" | "trunk" | "branch" | "independent" | undefined>>;
    readonly expanded: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly defaultExpanded: import("@angular/core").InputSignal<readonly string[] | undefined>;
    readonly expandOnPress: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly loadChildren: import("@angular/core").InputSignal<((value: string, options: {
        signal: AbortSignal;
    }) => void | Promise<unknown>) | undefined>;
    readonly current: import("@angular/core").InputSignal<string | null | undefined>;
    readonly disabled: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly keepMounted: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly size: import("@angular/core").InputSignal<"sm" | "md" | undefined>;
    readonly lines: import("@angular/core").InputSignalWithTransform<boolean, unknown>;
    readonly name: import("@angular/core").InputSignal<string | undefined>;
    readonly messages: import("@angular/core").InputSignal<Partial<TreeViewMessages> | undefined>;
    protected readonly told: import("@angular/core").Signal<Partial<TreeViewMessages> | undefined>;
    readonly aria: import("@angular/core").InputSignal<Readonly<Record<string, string | true | undefined>>>;
    readonly valueChange: import("@angular/core").OutputEmitterRef<string[]>;
    readonly checkedChange: import("@angular/core").OutputEmitterRef<string[]>;
    readonly expandedChange: import("@angular/core").OutputEmitterRef<string[]>;
    readonly action: import("@angular/core").OutputEmitterRef<{
        value: string;
        event: Event | undefined;
    }>;
    protected readonly controller: ReturnType<typeof createTreeController>;
    protected readonly css: import("@angular/core").Signal<string>;
    protected readonly attrs: import("@angular/core").Signal<Readonly<Record<string, string | true | undefined>>>;
    protected readonly single: import("@angular/core").Signal<string | string[] | null | undefined>;
    protected readonly first: import("@angular/core").Signal<string | string[] | null | undefined>;
    protected readonly failed: import("@angular/core").Signal<string>;
    protected readonly announcement: import("@angular/core").Signal<({ type, label }: {
        type: "expanded" | "collapsed" | "loading" | "load-failed";
        label: string;
    }) => string>;
    protected readonly list: typeof fromTreeValue;
    private readonly tree;
    constructor();
}

export type TreeViewItem = Item<IconSource>;

export declare class Trigger implements OnInit {
    readonly fsTrigger: import("@angular/core").InputSignal<Overlay | readonly Overlay[]>;
    private readonly injector;
    private readonly element;
    ngOnInit(): void;
}

export declare class TypingIndicator {
    readonly label: import("@angular/core").InputSignal<string | undefined>;
    constructor();
}

export declare class VirtualScroller<T> {
    readonly items: import("@angular/core").InputSignal<readonly T[]>;
    readonly label: import("@angular/core").InputSignal<string>;
    readonly itemKey: import("@angular/core").InputSignal<((item: T, index: number) => string | number) | undefined>;
    readonly estimate: import("@angular/core").InputSignal<number | ((item: T, index: number) => number) | undefined>;
    readonly gap: import("@angular/core").InputSignal<number | undefined>;
    readonly overscan: import("@angular/core").InputSignal<number | undefined>;
    readonly height: import("@angular/core").InputSignal<number | undefined>;
    readonly initialIndex: import("@angular/core").InputSignal<number | undefined>;
    readonly controller: import("@angular/core").InputSignal<VirtualController | undefined>;
    readonly reachEnd: import("@angular/core").OutputEmitterRef<void>;
    readonly rangeChange: import("@angular/core").OutputEmitterRef<{
        start: number;
        end: number;
    }>;
    protected readonly template: import("@angular/core").Signal<TemplateRef<{
        $implicit: T;
        index: number;
    }>>;
    protected readonly css: Readonly<Record<string, string>>;
    private readonly rows;
    protected readonly shown: import("@angular/core").Signal<{
        index: number;
        item: T;
        key: string | number;
    }[]>;
    constructor();
    protected attrs(index: number): Attrs;
}

export declare class VisuallyHidden {
    constructor();
}

export declare const createToaster: (options?: {
    duration?: number;
}) => ToastApi<ToastContent>;

export declare const toast: ToastApi<ToastContent>;

export declare function useClipboard(options?: ClipboardOptions): {
    readonly state: Signal<CopyState>;
    copy(text: string): Promise<boolean>;
};

export declare function useDirection(): Signal<Dir>;

export declare function useElementSize(): {
    readonly size: Signal<ElementSize | undefined>;
    ref(el: Element): () => void;
};

export declare function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormSignals<Rows>;

export declare function useOpen(initial?: boolean): {
    readonly open: WritableSignal<boolean>;
} & OpenActions;

export declare function useShortcut(keys: string | false | undefined | (() => string | false | undefined), run: () => void): void;
```
