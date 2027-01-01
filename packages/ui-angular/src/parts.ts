// Generated from packages/ui/src/parts.ts. Edit that file, not this one.
import { ButtonLinkPart, ButtonGroupPart, ButtonGroupTextPart, LinkPart, IconPart, SpinnerPart, SeparatorPart, KbdPart, KbdGroupPart, VisuallyHiddenPart, HeadingPart, TextPart, CodePart, ProsePart, StackPart, ColumnsPart, ColumnPart, ContainerPart, AspectRatioPart, BadgePart, CardPart, CardHeaderPart, CardTitlePart, CardDescriptionPart, CardActionPart, CardContentPart, CardFooterPart, CardMediaPart, CardLinkPart, EmptyPart, EmptyIconPart, EmptyTitlePart, EmptyDescriptionPart, EmptyActionsPart, AlertPart, AlertTitlePart, AlertDescriptionPart, AlertActionsPart, BannerPart, BannerActionsPart, SkeletonPart, TableScrollPart, TablePart, TableCaptionPart, TableHeaderPart, TableBodyPart, TableFooterPart, TableRowPart, TableHeadPart, TableCellPart, BreadcrumbPart, BreadcrumbListPart, BreadcrumbItemPart, FieldGroupPart, InputGroupAddonPart, ItemListPart, ItemPart, ItemMediaPart, ItemContentPart, ItemTitlePart, ItemDescriptionPart, ItemActionsPart, ItemHeaderPart, ItemFooterPart, ItemLinkPart, DataListPart, DataListItemPart, DataListLabelPart, DataListValuePart, StatPart, StatLabelPart, StatValuePart, StatUnitPart, StatChangePart, StatDescriptionPart, EventTimelinePart, EventTimelineItemPart, EventTimelineMarkerPart, EventTimelineContentPart, EventTimelineTitlePart, EventTimelineTimePart, EventTimelineDescriptionPart, EventTimelineAsidePart, MessagePart, MessageAvatarPart, MessageContentPart, MessageHeaderPart, MessageNamePart, MessageTimePart, MessageFooterPart, MessageStatusPart, MessageActionsPart, MessageGroupPart, BubblePart, BubbleGroupPart, BubbleReactionsPart, MarkerPart, ShimmerPart, TypingIndicatorPart, AttachmentGroupPart, TracePart, type PartProps } from '@flowact/ui/internal';
import { Directive, input } from '@angular/core';
import { drawPart, flag, given } from './part.ts';

@Directive({ selector: '[fsButtonLink]' })
export class ButtonLink {
  readonly variant = input<PartProps<typeof ButtonLinkPart>['variant']>();
  readonly size = input<PartProps<typeof ButtonLinkPart>['size']>();
  readonly tone = input<PartProps<typeof ButtonLinkPart>['tone']>();

  constructor() {
    drawPart<PartProps<typeof ButtonLinkPart>>(ButtonLinkPart, () => given({ variant: this.variant(), size: this.size(), tone: this.tone() }));
  }
}

@Directive({ selector: '[fsButtonGroup]' })
export class ButtonGroup {
  readonly orientation = input<PartProps<typeof ButtonGroupPart>['orientation']>();

  constructor() {
    drawPart<PartProps<typeof ButtonGroupPart>>(ButtonGroupPart, () => given({ orientation: this.orientation() }));
  }
}

@Directive({ selector: '[fsButtonGroupText]' })
export class ButtonGroupText {
  constructor() {
    drawPart<PartProps<typeof ButtonGroupTextPart>>(ButtonGroupTextPart, () => ({}));
  }
}

@Directive({ selector: '[fsLink]' })
export class Link {
  readonly underline = input<PartProps<typeof LinkPart>['underline']>();

  constructor() {
    drawPart<PartProps<typeof LinkPart>>(LinkPart, () => given({ underline: this.underline() }));
  }
}

@Directive({ selector: '[fsIcon]' })
export class Icon {
  readonly size = input<PartProps<typeof IconPart>['size']>();
  readonly flip = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });
  readonly label = input<PartProps<typeof IconPart>['label']>();

  constructor() {
    drawPart<PartProps<typeof IconPart>>(IconPart, () => given({ size: this.size(), flip: this.flip(), label: this.label() }));
  }
}

@Directive({ selector: '[fsSpinner]' })
export class Spinner {
  readonly size = input<PartProps<typeof SpinnerPart>['size']>();
  readonly label = input<PartProps<typeof SpinnerPart>['label']>();

  constructor() {
    drawPart<PartProps<typeof SpinnerPart>>(SpinnerPart, () => given({ size: this.size(), label: this.label() }));
  }
}

@Directive({ selector: '[fsSeparator]' })
export class Separator {
  readonly orientation = input<PartProps<typeof SeparatorPart>['orientation']>();
  readonly dashed = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });
  readonly decorative = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof SeparatorPart>>(SeparatorPart, () => given({ orientation: this.orientation(), dashed: this.dashed(), decorative: this.decorative() }));
  }
}

@Directive({ selector: '[fsKbd]' })
export class Kbd {
  constructor() {
    drawPart<PartProps<typeof KbdPart>>(KbdPart, () => ({}));
  }
}

@Directive({ selector: '[fsKbdGroup]' })
export class KbdGroup {
  constructor() {
    drawPart<PartProps<typeof KbdGroupPart>>(KbdGroupPart, () => ({}));
  }
}

@Directive({ selector: '[fsVisuallyHidden]' })
export class VisuallyHidden {
  constructor() {
    drawPart<PartProps<typeof VisuallyHiddenPart>>(VisuallyHiddenPart, () => ({}));
  }
}

@Directive({ selector: '[fsHeading]' })
export class Heading {
  readonly size = input<PartProps<typeof HeadingPart>['size']>();

  constructor() {
    drawPart<PartProps<typeof HeadingPart>>(HeadingPart, () => given({ size: this.size() }));
  }
}

@Directive({ selector: '[fsText]' })
export class Text {
  readonly size = input<PartProps<typeof TextPart>['size']>();
  readonly tone = input<PartProps<typeof TextPart>['tone']>();
  readonly weight = input<PartProps<typeof TextPart>['weight']>();
  readonly clamp = input<PartProps<typeof TextPart>['clamp']>();

  constructor() {
    drawPart<PartProps<typeof TextPart>>(TextPart, () => given({ size: this.size(), tone: this.tone(), weight: this.weight(), clamp: this.clamp() }));
  }
}

@Directive({ selector: '[fsCode]' })
export class Code {
  constructor() {
    drawPart<PartProps<typeof CodePart>>(CodePart, () => ({}));
  }
}

@Directive({ selector: '[fsProse]' })
export class Prose {
  constructor() {
    drawPart<PartProps<typeof ProsePart>>(ProsePart, () => ({}));
  }
}

@Directive({ selector: '[fsStack]', host: { '[attr.align]': 'null' } })
export class Stack {
  readonly direction = input<PartProps<typeof StackPart>['direction']>();
  readonly gap = input<PartProps<typeof StackPart>['gap']>();
  readonly align = input<PartProps<typeof StackPart>['align']>();
  readonly justify = input<PartProps<typeof StackPart>['justify']>();
  readonly wrap = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof StackPart>>(StackPart, () => given({ direction: this.direction(), gap: this.gap(), align: this.align(), justify: this.justify(), wrap: this.wrap() }));
  }
}

@Directive({ selector: '[fsColumns]' })
export class Columns {
  readonly columns = input<PartProps<typeof ColumnsPart>['columns']>();
  readonly gap = input<PartProps<typeof ColumnsPart>['gap']>();

  constructor() {
    drawPart<PartProps<typeof ColumnsPart>>(ColumnsPart, () => given({ columns: this.columns(), gap: this.gap() }));
  }
}

@Directive({ selector: '[fsColumn]' })
export class Column {
  readonly span = input<PartProps<typeof ColumnPart>['span']>();

  constructor() {
    drawPart<PartProps<typeof ColumnPart>>(ColumnPart, () => given({ span: this.span() }));
  }
}

@Directive({ selector: '[fsContainer]' })
export class Container {
  readonly size = input<PartProps<typeof ContainerPart>['size']>();

  constructor() {
    drawPart<PartProps<typeof ContainerPart>>(ContainerPart, () => given({ size: this.size() }));
  }
}

@Directive({ selector: '[fsAspectRatio]' })
export class AspectRatio {
  readonly ratio = input<PartProps<typeof AspectRatioPart>['ratio']>();

  constructor() {
    drawPart<PartProps<typeof AspectRatioPart>>(AspectRatioPart, () => given({ ratio: this.ratio() }));
  }
}

@Directive({ selector: '[fsBadge]' })
export class Badge {
  readonly tone = input<PartProps<typeof BadgePart>['tone']>();
  readonly variant = input<PartProps<typeof BadgePart>['variant']>();
  readonly size = input<PartProps<typeof BadgePart>['size']>();

  constructor() {
    drawPart<PartProps<typeof BadgePart>>(BadgePart, () => given({ tone: this.tone(), variant: this.variant(), size: this.size() }));
  }
}

@Directive({ selector: '[fsCard]' })
export class Card {
  readonly size = input<PartProps<typeof CardPart>['size']>();

  constructor() {
    drawPart<PartProps<typeof CardPart>>(CardPart, () => given({ size: this.size() }));
  }
}

@Directive({ selector: '[fsCardHeader]' })
export class CardHeader {
  constructor() {
    drawPart<PartProps<typeof CardHeaderPart>>(CardHeaderPart, () => ({}));
  }
}

@Directive({ selector: '[fsCardTitle]' })
export class CardTitle {
  constructor() {
    drawPart<PartProps<typeof CardTitlePart>>(CardTitlePart, () => ({}));
  }
}

@Directive({ selector: '[fsCardDescription]' })
export class CardDescription {
  constructor() {
    drawPart<PartProps<typeof CardDescriptionPart>>(CardDescriptionPart, () => ({}));
  }
}

@Directive({ selector: '[fsCardAction]' })
export class CardAction {
  constructor() {
    drawPart<PartProps<typeof CardActionPart>>(CardActionPart, () => ({}));
  }
}

@Directive({ selector: '[fsCardContent]' })
export class CardContent {
  constructor() {
    drawPart<PartProps<typeof CardContentPart>>(CardContentPart, () => ({}));
  }
}

@Directive({ selector: '[fsCardFooter]' })
export class CardFooter {
  constructor() {
    drawPart<PartProps<typeof CardFooterPart>>(CardFooterPart, () => ({}));
  }
}

@Directive({ selector: '[fsCardMedia]' })
export class CardMedia {
  constructor() {
    drawPart<PartProps<typeof CardMediaPart>>(CardMediaPart, () => ({}));
  }
}

@Directive({ selector: '[fsCardLink]' })
export class CardLink {
  constructor() {
    drawPart<PartProps<typeof CardLinkPart>>(CardLinkPart, () => ({}));
  }
}

@Directive({ selector: '[fsEmpty]' })
export class Empty {
  constructor() {
    drawPart<PartProps<typeof EmptyPart>>(EmptyPart, () => ({}));
  }
}

@Directive({ selector: '[fsEmptyIcon]' })
export class EmptyIcon {
  constructor() {
    drawPart<PartProps<typeof EmptyIconPart>>(EmptyIconPart, () => ({}));
  }
}

@Directive({ selector: '[fsEmptyTitle]' })
export class EmptyTitle {
  constructor() {
    drawPart<PartProps<typeof EmptyTitlePart>>(EmptyTitlePart, () => ({}));
  }
}

@Directive({ selector: '[fsEmptyDescription]' })
export class EmptyDescription {
  constructor() {
    drawPart<PartProps<typeof EmptyDescriptionPart>>(EmptyDescriptionPart, () => ({}));
  }
}

@Directive({ selector: '[fsEmptyActions]' })
export class EmptyActions {
  constructor() {
    drawPart<PartProps<typeof EmptyActionsPart>>(EmptyActionsPart, () => ({}));
  }
}

@Directive({ selector: '[fsAlert]' })
export class Alert {
  readonly tone = input<PartProps<typeof AlertPart>['tone']>();
  readonly live = input<PartProps<typeof AlertPart>['live']>();

  constructor() {
    drawPart<PartProps<typeof AlertPart>>(AlertPart, () => given({ tone: this.tone(), live: this.live() }));
  }
}

@Directive({ selector: '[fsAlertTitle]' })
export class AlertTitle {
  constructor() {
    drawPart<PartProps<typeof AlertTitlePart>>(AlertTitlePart, () => ({}));
  }
}

@Directive({ selector: '[fsAlertDescription]' })
export class AlertDescription {
  constructor() {
    drawPart<PartProps<typeof AlertDescriptionPart>>(AlertDescriptionPart, () => ({}));
  }
}

@Directive({ selector: '[fsAlertActions]' })
export class AlertActions {
  constructor() {
    drawPart<PartProps<typeof AlertActionsPart>>(AlertActionsPart, () => ({}));
  }
}

@Directive({ selector: '[fsBanner]' })
export class Banner {
  readonly tone = input<PartProps<typeof BannerPart>['tone']>();
  readonly sticky = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });
  readonly live = input<PartProps<typeof BannerPart>['live']>();

  constructor() {
    drawPart<PartProps<typeof BannerPart>>(BannerPart, () => given({ tone: this.tone(), sticky: this.sticky(), live: this.live() }));
  }
}

@Directive({ selector: '[fsBannerActions]' })
export class BannerActions {
  constructor() {
    drawPart<PartProps<typeof BannerActionsPart>>(BannerActionsPart, () => ({}));
  }
}

@Directive({ selector: '[fsSkeleton]' })
export class Skeleton {
  readonly shape = input<PartProps<typeof SkeletonPart>['shape']>();
  readonly still = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof SkeletonPart>>(SkeletonPart, () => given({ shape: this.shape(), still: this.still() }));
  }
}

@Directive({ selector: '[fsTableScroll]' })
export class TableScroll {
  readonly label = input<PartProps<typeof TableScrollPart>['label']>();

  constructor() {
    drawPart<PartProps<typeof TableScrollPart>>(TableScrollPart, () => given({ label: this.label() }));
  }
}

@Directive({ selector: '[fsTable]' })
export class Table {
  readonly size = input<PartProps<typeof TablePart>['size']>();
  readonly sticky = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof TablePart>>(TablePart, () => given({ size: this.size(), sticky: this.sticky() }));
  }
}

@Directive({ selector: '[fsTableCaption]' })
export class TableCaption {
  constructor() {
    drawPart<PartProps<typeof TableCaptionPart>>(TableCaptionPart, () => ({}));
  }
}

@Directive({ selector: '[fsTableHeader]' })
export class TableHeader {
  constructor() {
    drawPart<PartProps<typeof TableHeaderPart>>(TableHeaderPart, () => ({}));
  }
}

@Directive({ selector: '[fsTableBody]' })
export class TableBody {
  constructor() {
    drawPart<PartProps<typeof TableBodyPart>>(TableBodyPart, () => ({}));
  }
}

@Directive({ selector: '[fsTableFooter]' })
export class TableFooter {
  constructor() {
    drawPart<PartProps<typeof TableFooterPart>>(TableFooterPart, () => ({}));
  }
}

@Directive({ selector: '[fsTableRow]' })
export class TableRow {
  readonly selected = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof TableRowPart>>(TableRowPart, () => given({ selected: this.selected() }));
  }
}

@Directive({ selector: '[fsTableHead]', host: { '[attr.align]': 'null' } })
export class TableHead {
  readonly align = input<PartProps<typeof TableHeadPart>['align']>();
  readonly sort = input<PartProps<typeof TableHeadPart>['sort']>();

  constructor() {
    drawPart<PartProps<typeof TableHeadPart>>(TableHeadPart, () => given({ align: this.align(), sort: this.sort() }));
  }
}

@Directive({ selector: '[fsTableCell]', host: { '[attr.align]': 'null' } })
export class TableCell {
  readonly align = input<PartProps<typeof TableCellPart>['align']>();

  constructor() {
    drawPart<PartProps<typeof TableCellPart>>(TableCellPart, () => given({ align: this.align() }));
  }
}

@Directive({ selector: '[fsBreadcrumb]' })
export class Breadcrumb {
  readonly label = input<PartProps<typeof BreadcrumbPart>['label']>();

  constructor() {
    drawPart<PartProps<typeof BreadcrumbPart>>(BreadcrumbPart, () => given({ label: this.label() }));
  }
}

@Directive({ selector: '[fsBreadcrumbList]' })
export class BreadcrumbList {
  constructor() {
    drawPart<PartProps<typeof BreadcrumbListPart>>(BreadcrumbListPart, () => ({}));
  }
}

@Directive({ selector: '[fsBreadcrumbItem]' })
export class BreadcrumbItem {
  constructor() {
    drawPart<PartProps<typeof BreadcrumbItemPart>>(BreadcrumbItemPart, () => ({}));
  }
}

@Directive({ selector: '[fsFieldGroup]' })
export class FieldGroup {
  constructor() {
    drawPart<PartProps<typeof FieldGroupPart>>(FieldGroupPart, () => ({}));
  }
}

@Directive({ selector: '[fsInputGroupAddon]' })
export class InputGroupAddon {
  readonly block = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });
  readonly variant = input<PartProps<typeof InputGroupAddonPart>['variant']>();

  constructor() {
    drawPart<PartProps<typeof InputGroupAddonPart>>(InputGroupAddonPart, () => given({ block: this.block(), variant: this.variant() }));
  }
}

@Directive({ selector: '[fsItemList]' })
export class ItemList {
  readonly divided = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof ItemListPart>>(ItemListPart, () => given({ divided: this.divided() }));
  }
}

@Directive({ selector: '[fsItem]' })
export class Item {
  readonly variant = input<PartProps<typeof ItemPart>['variant']>();
  readonly size = input<PartProps<typeof ItemPart>['size']>();

  constructor() {
    drawPart<PartProps<typeof ItemPart>>(ItemPart, () => given({ variant: this.variant(), size: this.size() }));
  }
}

@Directive({ selector: '[fsItemMedia]' })
export class ItemMedia {
  readonly variant = input<PartProps<typeof ItemMediaPart>['variant']>();

  constructor() {
    drawPart<PartProps<typeof ItemMediaPart>>(ItemMediaPart, () => given({ variant: this.variant() }));
  }
}

@Directive({ selector: '[fsItemContent]' })
export class ItemContent {
  constructor() {
    drawPart<PartProps<typeof ItemContentPart>>(ItemContentPart, () => ({}));
  }
}

@Directive({ selector: '[fsItemTitle]' })
export class ItemTitle {
  constructor() {
    drawPart<PartProps<typeof ItemTitlePart>>(ItemTitlePart, () => ({}));
  }
}

@Directive({ selector: '[fsItemDescription]' })
export class ItemDescription {
  constructor() {
    drawPart<PartProps<typeof ItemDescriptionPart>>(ItemDescriptionPart, () => ({}));
  }
}

@Directive({ selector: '[fsItemActions]' })
export class ItemActions {
  constructor() {
    drawPart<PartProps<typeof ItemActionsPart>>(ItemActionsPart, () => ({}));
  }
}

@Directive({ selector: '[fsItemHeader]' })
export class ItemHeader {
  constructor() {
    drawPart<PartProps<typeof ItemHeaderPart>>(ItemHeaderPart, () => ({}));
  }
}

@Directive({ selector: '[fsItemFooter]' })
export class ItemFooter {
  constructor() {
    drawPart<PartProps<typeof ItemFooterPart>>(ItemFooterPart, () => ({}));
  }
}

@Directive({ selector: '[fsItemLink]' })
export class ItemLink {
  constructor() {
    drawPart<PartProps<typeof ItemLinkPart>>(ItemLinkPart, () => ({}));
  }
}

@Directive({ selector: '[fsDataList]' })
export class DataList {
  readonly orientation = input<PartProps<typeof DataListPart>['orientation']>();
  readonly size = input<PartProps<typeof DataListPart>['size']>();
  readonly divided = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof DataListPart>>(DataListPart, () => given({ orientation: this.orientation(), size: this.size(), divided: this.divided() }));
  }
}

@Directive({ selector: '[fsDataListItem]' })
export class DataListItem {
  constructor() {
    drawPart<PartProps<typeof DataListItemPart>>(DataListItemPart, () => ({}));
  }
}

@Directive({ selector: '[fsDataListLabel]' })
export class DataListLabel {
  constructor() {
    drawPart<PartProps<typeof DataListLabelPart>>(DataListLabelPart, () => ({}));
  }
}

@Directive({ selector: '[fsDataListValue]' })
export class DataListValue {
  constructor() {
    drawPart<PartProps<typeof DataListValuePart>>(DataListValuePart, () => ({}));
  }
}

@Directive({ selector: '[fsStat]' })
export class Stat {
  readonly size = input<PartProps<typeof StatPart>['size']>();

  constructor() {
    drawPart<PartProps<typeof StatPart>>(StatPart, () => given({ size: this.size() }));
  }
}

@Directive({ selector: '[fsStatLabel]' })
export class StatLabel {
  constructor() {
    drawPart<PartProps<typeof StatLabelPart>>(StatLabelPart, () => ({}));
  }
}

@Directive({ selector: '[fsStatValue]' })
export class StatValue {
  constructor() {
    drawPart<PartProps<typeof StatValuePart>>(StatValuePart, () => ({}));
  }
}

@Directive({ selector: '[fsStatUnit]' })
export class StatUnit {
  constructor() {
    drawPart<PartProps<typeof StatUnitPart>>(StatUnitPart, () => ({}));
  }
}

@Directive({ selector: '[fsStatChange]' })
export class StatChange {
  readonly direction = input<PartProps<typeof StatChangePart>['direction']>();
  readonly tone = input<PartProps<typeof StatChangePart>['tone']>();

  constructor() {
    drawPart<PartProps<typeof StatChangePart>>(StatChangePart, () => given({ direction: this.direction(), tone: this.tone() }));
  }
}

@Directive({ selector: '[fsStatDescription]' })
export class StatDescription {
  constructor() {
    drawPart<PartProps<typeof StatDescriptionPart>>(StatDescriptionPart, () => ({}));
  }
}

@Directive({ selector: '[fsEventTimeline]', host: { '[attr.align]': 'null' } })
export class EventTimeline {
  readonly orientation = input<PartProps<typeof EventTimelinePart>['orientation']>();
  readonly align = input<PartProps<typeof EventTimelinePart>['align']>();

  constructor() {
    drawPart<PartProps<typeof EventTimelinePart>>(EventTimelinePart, () => given({ orientation: this.orientation(), align: this.align() }));
  }
}

@Directive({ selector: '[fsEventTimelineItem]' })
export class EventTimelineItem {
  readonly tone = input<PartProps<typeof EventTimelineItemPart>['tone']>();

  constructor() {
    drawPart<PartProps<typeof EventTimelineItemPart>>(EventTimelineItemPart, () => given({ tone: this.tone() }));
  }
}

@Directive({ selector: '[fsEventTimelineMarker]' })
export class EventTimelineMarker {
  constructor() {
    drawPart<PartProps<typeof EventTimelineMarkerPart>>(EventTimelineMarkerPart, () => ({}));
  }
}

@Directive({ selector: '[fsEventTimelineContent]' })
export class EventTimelineContent {
  constructor() {
    drawPart<PartProps<typeof EventTimelineContentPart>>(EventTimelineContentPart, () => ({}));
  }
}

@Directive({ selector: '[fsEventTimelineTitle]' })
export class EventTimelineTitle {
  constructor() {
    drawPart<PartProps<typeof EventTimelineTitlePart>>(EventTimelineTitlePart, () => ({}));
  }
}

@Directive({ selector: '[fsEventTimelineTime]' })
export class EventTimelineTime {
  constructor() {
    drawPart<PartProps<typeof EventTimelineTimePart>>(EventTimelineTimePart, () => ({}));
  }
}

@Directive({ selector: '[fsEventTimelineDescription]' })
export class EventTimelineDescription {
  constructor() {
    drawPart<PartProps<typeof EventTimelineDescriptionPart>>(EventTimelineDescriptionPart, () => ({}));
  }
}

@Directive({ selector: '[fsEventTimelineAside]' })
export class EventTimelineAside {
  constructor() {
    drawPart<PartProps<typeof EventTimelineAsidePart>>(EventTimelineAsidePart, () => ({}));
  }
}

@Directive({ selector: '[fsMessage]' })
export class Message {
  readonly side = input<PartProps<typeof MessagePart>['side']>();
  readonly turn = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });
  readonly busy = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof MessagePart>>(MessagePart, () => given({ side: this.side(), turn: this.turn(), busy: this.busy() }));
  }
}

@Directive({ selector: '[fsMessageAvatar]', host: { '[attr.align]': 'null' } })
export class MessageAvatar {
  readonly align = input<PartProps<typeof MessageAvatarPart>['align']>();

  constructor() {
    drawPart<PartProps<typeof MessageAvatarPart>>(MessageAvatarPart, () => given({ align: this.align() }));
  }
}

@Directive({ selector: '[fsMessageContent]' })
export class MessageContent {
  constructor() {
    drawPart<PartProps<typeof MessageContentPart>>(MessageContentPart, () => ({}));
  }
}

@Directive({ selector: '[fsMessageHeader]' })
export class MessageHeader {
  constructor() {
    drawPart<PartProps<typeof MessageHeaderPart>>(MessageHeaderPart, () => ({}));
  }
}

@Directive({ selector: '[fsMessageName]' })
export class MessageName {
  constructor() {
    drawPart<PartProps<typeof MessageNamePart>>(MessageNamePart, () => ({}));
  }
}

@Directive({ selector: '[fsMessageTime]' })
export class MessageTime {
  constructor() {
    drawPart<PartProps<typeof MessageTimePart>>(MessageTimePart, () => ({}));
  }
}

@Directive({ selector: '[fsMessageFooter]' })
export class MessageFooter {
  constructor() {
    drawPart<PartProps<typeof MessageFooterPart>>(MessageFooterPart, () => ({}));
  }
}

@Directive({ selector: '[fsMessageStatus]' })
export class MessageStatus {
  readonly tone = input<PartProps<typeof MessageStatusPart>['tone']>();
  readonly live = input<PartProps<typeof MessageStatusPart>['live']>();

  constructor() {
    drawPart<PartProps<typeof MessageStatusPart>>(MessageStatusPart, () => given({ tone: this.tone(), live: this.live() }));
  }
}

@Directive({ selector: '[fsMessageActions]' })
export class MessageActions {
  readonly reveal = input<PartProps<typeof MessageActionsPart>['reveal']>();

  constructor() {
    drawPart<PartProps<typeof MessageActionsPart>>(MessageActionsPart, () => given({ reveal: this.reveal() }));
  }
}

@Directive({ selector: '[fsMessageGroup]' })
export class MessageGroup {
  readonly turn = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });

  constructor() {
    drawPart<PartProps<typeof MessageGroupPart>>(MessageGroupPart, () => given({ turn: this.turn() }));
  }
}

@Directive({ selector: '[fsBubble]' })
export class Bubble {
  readonly variant = input<PartProps<typeof BubblePart>['variant']>();
  readonly side = input<PartProps<typeof BubblePart>['side']>();

  constructor() {
    drawPart<PartProps<typeof BubblePart>>(BubblePart, () => given({ variant: this.variant(), side: this.side() }));
  }
}

@Directive({ selector: '[fsBubbleGroup]' })
export class BubbleGroup {
  constructor() {
    drawPart<PartProps<typeof BubbleGroupPart>>(BubbleGroupPart, () => ({}));
  }
}

@Directive({ selector: '[fsBubbleReactions]', host: { '[attr.align]': 'null' } })
export class BubbleReactions {
  readonly side = input<PartProps<typeof BubbleReactionsPart>['side']>();
  readonly align = input<PartProps<typeof BubbleReactionsPart>['align']>();
  readonly label = input<PartProps<typeof BubbleReactionsPart>['label']>();

  constructor() {
    drawPart<PartProps<typeof BubbleReactionsPart>>(BubbleReactionsPart, () => given({ side: this.side(), align: this.align(), label: this.label() }));
  }
}

@Directive({ selector: '[fsMarker]' })
export class Marker {
  readonly variant = input<PartProps<typeof MarkerPart>['variant']>();
  readonly tone = input<PartProps<typeof MarkerPart>['tone']>();
  readonly live = input<PartProps<typeof MarkerPart>['live']>();

  constructor() {
    drawPart<PartProps<typeof MarkerPart>>(MarkerPart, () => given({ variant: this.variant(), tone: this.tone(), live: this.live() }));
  }
}

@Directive({ selector: '[fsShimmer]' })
export class Shimmer {
  constructor() {
    drawPart<PartProps<typeof ShimmerPart>>(ShimmerPart, () => ({}));
  }
}

@Directive({ selector: '[fsTypingIndicator]' })
export class TypingIndicator {
  readonly label = input<PartProps<typeof TypingIndicatorPart>['label']>();

  constructor() {
    drawPart<PartProps<typeof TypingIndicatorPart>>(TypingIndicatorPart, () => given({ label: this.label() }));
  }
}

@Directive({ selector: '[fsAttachmentGroup]' })
export class AttachmentGroup {
  readonly wrap = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: (value) => (value === undefined ? undefined : flag(value)) });
  readonly label = input<PartProps<typeof AttachmentGroupPart>['label']>();

  constructor() {
    drawPart<PartProps<typeof AttachmentGroupPart>>(AttachmentGroupPart, () => given({ wrap: this.wrap(), label: this.label() }));
  }
}

@Directive({ selector: '[fsTrace]' })
export class Trace {
  constructor() {
    drawPart<PartProps<typeof TracePart>>(TracePart, () => ({}));
  }
}
