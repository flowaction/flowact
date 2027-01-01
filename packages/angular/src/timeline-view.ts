/**
 * Angular wrapper over the framework-free Timeline view. Changes of `preset`, `date`, `selection` and `calendar` go through the
 * view's setters, so its scroll and focus survive them; `hideNonWorking` goes through the view's `update`, and `title`, `itemColor`, `canDrop`, a `readOnly` or `defaultDuration` given as a function are passed once as a stable function that calls the latest input;
 * a change of an input with none of those, a `defaultDuration` number included, recreates the view. An `fsTimelineViewItem`
 * template renders each item's content. `presetChange` and
 * `dateChange`, with `selectionChange` and `open`, are outputs; the view instance is `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange } from '@flowact/dom';
import { timelineViewFirstView } from '@flowact/first-view';
import { createTimelineView, type ItemContentContext, type TimelinePreset, type TimelineView as TimelineEngine, type TimelineViewOptions, type TimelineViewTooltipContext, type FirstViewOptions } from '@flowact/timeline-view';
import { ApplicationRef, Component, ContentChild, Directive, ElementRef, EventEmitter, Input, Output, PLATFORM_ID, TemplateRef, inject, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core';
import { createChanged, mountTemplate, liveChanged } from './templates.ts';
import { writeFirstView } from './first-view.ts';
import { useInLanguage } from './in-language.ts';
import { defined, keysOf, live as liveOf, picked, TIMELINE_VIEW } from './options.ts';

/** What an `fsTimelineViewItem` template gets: the item's record as the implicit `let-record`, and the content context by name. */
export interface TimelineViewItemContext<R> extends ItemContentContext<R> {
  readonly $implicit: R;
}

/** `<ng-template fsTimelineViewItem let-record>`: renders each item's content in its box, in place of its title. */
@Directive({ selector: 'ng-template[fsTimelineViewItem]' })
export class TimelineViewItem<R = unknown> {
  readonly template: TemplateRef<TimelineViewItemContext<R>> = inject(TemplateRef);
}

const itemContextOf = <R>(ctx: ItemContentContext<R>): TimelineViewItemContext<R> => ({ ...ctx, $implicit: ctx.record });

/** What an `fsTimelineViewTooltip` template gets: the item's record as the implicit `let-record`, and the tooltip context by name. */
export interface TimelineViewTooltipTemplateContext<R> extends TimelineViewTooltipContext<R> {
  readonly $implicit: R;
}

/** `<ng-template fsTimelineViewTooltip let-record>`: draws the description box of the item the pointer rests on or the keyboard focuses. */
@Directive({ selector: 'ng-template[fsTimelineViewTooltip]' })
export class TimelineViewTooltip<R = unknown> {
  readonly template: TemplateRef<TimelineViewTooltipTemplateContext<R>> = inject(TemplateRef);
}

const tooltipContext = <R>(ctx: TimelineViewTooltipContext<R>): TimelineViewTooltipTemplateContext<R> => ({ ...ctx, $implicit: ctx.record });

const CREATE = keysOf(TIMELINE_VIEW, 'recreate');
const LIVE = keysOf(TIMELINE_VIEW, 'live');
const UPDATE = keysOf(TIMELINE_VIEW, 'update');
const OPTIONS = keysOf(TIMELINE_VIEW, 'recreate', 'setter', 'update', 'live');

@Component({
  selector: 'fs-timeline-view',
  template: '',
  host: { '[style.display]': "'block'", '[style.height]': "'100%'" },
})
export class TimelineView<R = unknown, L = unknown, P = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  @Input() firstView?: boolean | FirstViewOptions | undefined;
  @Input({ required: true }) store!: Store<R>;
  @Input({ required: true }) fields!: TimelineViewOptions<R, L, P>['fields'];
  @Input({ required: true }) title!: (record: R) => string;
  @Input({ required: true }) lanes!: TimelineViewOptions<R, L, P>['lanes'];
  @Input() periods?: TimelineViewOptions<R, L, P>['periods'];
  @Input() preset?: TimelinePreset | undefined;
  @Input() date?: TimelineViewOptions<R, L, P>['date'];
  @Input() scaleText?: TimelineViewOptions<R, L, P>['scaleText'];
  @Input() fiscalYearStart?: number | undefined;
  @Input() weekStart?: number | undefined;
  @Input() zone?: string | undefined;
  @Input() now?: TimelineViewOptions<R, L, P>['now'];
  @Input() calendar?: TimelineViewOptions<R, L, P>['calendar'];
  @Input() hideNonWorking?: boolean | undefined;
  @Input() load?: TimelineViewOptions<R, L, P>['load'];
  @Input() maxStack?: number | undefined;
  @Input() defaultDuration?: TimelineViewOptions<R, L, P>['defaultDuration'];
  @Input() itemColor?: TimelineViewOptions<R, L, P>['itemColor'];
  @Input() readOnly?: TimelineViewOptions<R, L, P>['readOnly'];
  @Input() canDrop?: TimelineViewOptions<R, L, P>['canDrop'];
  @Input() dropIn?: TimelineViewOptions<R, L, P>['dropIn'];
  @Input() filter?: TimelineViewOptions<R, L, P>['filter'];
  @Input() undated?: boolean | undefined;
  /** Period mode when its provider has `loadPeriod`. See `TimelineViewOptions.connection`. */
  @Input() connection?: TimelineViewOptions<R, L, P>['connection'];
  @Input() locale?: string | undefined;
  @Input() hourCycle?: TimelineViewOptions<R, L, P>['hourCycle'];
  /** `Intl` calendar id of the dates and of the month and quarter presets. See `TimelineViewOptions.calendarSystem`. A change recreates the view. */
  @Input() calendarSystem?: string | undefined;
  /** Draws the built-in toolbar; default true. See `TimelineViewOptions.toolbar`. A change recreates the view. */
  @Input() toolbar?: boolean | undefined;
  @Input() label?: string | undefined;
  /** Replaces some or all of the view's `DEFAULT_MESSAGES`. A change recreates the view. */
  @Input() messages?: TimelineViewOptions<R, L, P>['messages'];
  @Input() timeEditorMessages?: TimelineViewOptions<R, L, P>['timeEditorMessages'];
  /** The editor's date grid. See `TimelineViewOptions.dateGrid`. A change recreates the view. */
  @Input() dateGrid?: TimelineViewOptions<R, L, P>['dateGrid'];
  /** The date and time inputs as the suite's own sections. See `TimelineViewOptions.segmentedInput`. A change recreates the view. */
  @Input() segmentedInput?: TimelineViewOptions<R, L, P>['segmentedInput'];
  @Input() icons?: TimelineViewOptions<R, L, P>['icons'];
  /** Controlled selection. See `TimelineViewOptions.selection`. */
  @Input() selection?: readonly Id[] | undefined;

  @Output() readonly presetChange = new EventEmitter<TimelinePreset>();
  @Output() readonly dateChange: EventEmitter<ReturnType<TimelineEngine['getDate']>> = new EventEmitter();
  @Output() readonly selectionChange = new EventEmitter<SelectionChange>();
  @Output() readonly open = new EventEmitter<OpenInfo<R>>();
  @Output() readonly menu: EventEmitter<MenuInfo<R>> = new EventEmitter();

  /** Read when the view is created. */
  @ContentChild(TimelineViewItem) item?: TimelineViewItem<R>;
  /** Read when the view is created. */
  @ContentChild(TimelineViewTooltip) tooltip?: TimelineViewTooltip<R>;

  /** The view instance, from view init until destroy. */
  engine: TimelineEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('timelineView', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.make();
  });
  private readonly appRef = inject(ApplicationRef);

  ngAfterViewInit(): void {
    if (this.browser) this.make();
    else if (this.firstView) writeFirstView(this.host, timelineViewFirstView(defined(this.filled, OPTIONS), this.firstView));
  }

  ngOnChanges(changes: SimpleChanges): void {
    const view = this.engine;
    if (!view) return;
    if (CREATE.some((k) => createChanged(changes[k])) || LIVE.some((k) => liveChanged(changes[k]))) {
      this.ngOnDestroy();
      this.make();
      return;
    }
    // One draw for a change of an option or a new inline function; none for any other change detection.
    if ([...UPDATE, ...LIVE].some((k) => changes[k])) view.update(picked(this, UPDATE));
    // An input that follows the user's navigation through presetChange or dateChange is already shown.
    if (changes['preset'] && this.preset !== undefined && this.preset !== view.getPreset()) view.setPreset(this.preset);
    if (changes['date'] && this.date !== undefined && this.date !== view.getDate()) view.setDate(this.date);
    // A change that builds the same calendar again passes a new object; the view reads what it holds.
    if (changes['calendar']) view.setCalendars({ ...(this.calendar && { calendar: this.calendar }) });
    if (changes['filter']) view.setFilter(this.filter);
    if (changes['selection'] && this.selection) view.setSelection(this.selection);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private make(): void {
    const template = this.item?.template;
    const tip = this.tooltip?.template;
    this.engine = createTimelineView<R, L, P>(this.host, {
      ...defined(this.filled, OPTIONS),
      ...liveOf(() => this, LIVE),
      ...(template && {
        itemContent: (el: HTMLElement, ctx: ItemContentContext<R>) => {
          const view = mountTemplate(this.appRef, template, el, itemContextOf(ctx));
          return { update: (next: ItemContentContext<R>) => view.update(itemContextOf(next)), destroy: view.destroy };
        },
      }),
      ...(tip && {
        tooltip: (box: HTMLElement, ctx: TimelineViewTooltipContext<R>) => {
          const view = mountTemplate(this.appRef, tip, box, tooltipContext(ctx));
          return { update: (next: TimelineViewTooltipContext<R>) => view.update(tooltipContext(next)), destroy: view.destroy };
        },
      }),
      onPresetChange: (p) => this.presetChange.emit(p),
      onDateChange: (d) => this.dateChange.emit(d),
      onSelectionChange: (c) => this.selectionChange.emit(c),
      onOpen: (o) => this.open.emit(o),
      ...(this.menu.observed && { onMenu: (m) => this.menu.emit(m) }),
    });
  }
}
