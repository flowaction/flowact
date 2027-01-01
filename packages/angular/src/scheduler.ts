/**
 * Angular wrapper over the framework-free scheduler. Changes of `view`, `date`, `selection`, `collapsed`, `calendar` and `filter` go through the
 * scheduler's setters, so its scroll and focus survive them; `title`, `create`, `now`, `blocked`, `readOnly`, `canDrop` and `canLink` are passed once as a stable function that calls the latest input, so a new inline function is one redraw at most;
 * a change of an input with neither recreates the scheduler, except `groups.onHiddenChange`, which is called from the latest input. An
 * `<ng-template fsSchedulerEvent let-record>` child renders each event's content as a view
 * attached to the application, and an `editor` component renders in the event editor dialog. `viewChange` and
 * `dateChange`, with `selectionChange`, `collapsedChange` and `open`, are outputs; the scheduler instance is `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange } from '@flowact/dom';
import { schedulerFirstView } from '@flowact/first-view';
import {
  createScheduler,
  type CollapsedRows,
  type EventContentContext,
  type EventEditorContext,
  type EventEditorFactory,
  type EventFields,
  type EventWriter,
  type Scheduler as SchedulerEngine,
  type SchedulerOptions,
  type SchedulerResourceContext,
  type SchedulerTooltipContext,
  type SchedulerView,
  type FirstViewOptions,
} from '@flowact/scheduler';
import {
  ApplicationRef,
  Component,
  ContentChild,
  Directive,
  ElementRef,
  EventEmitter,
  Injector,
  Input,
  Output,
  TemplateRef,
  PLATFORM_ID,
  inject,
  type AfterViewInit,
  type OnChanges,
  type OnDestroy,
  type SimpleChange,
  type SimpleChanges,
  type Type,
} from '@angular/core';
import { createChanged, dialogEditor, mountTemplate, liveChanged } from './templates.ts';
import { writeFirstView } from './first-view.ts';
import { useInLanguage } from './in-language.ts';
import { defined, keysOf, live as liveOf, same, SCHEDULER } from './options.ts';

/** What an `fsSchedulerEvent` template gets: the event's record as the implicit `let-record`, and the content context by name. */
export interface SchedulerEventContext<R> extends EventContentContext<R> {
  readonly $implicit: R;
}

/** `<ng-template fsSchedulerEvent let-record>`: renders each event's content in every view, in place of its title and time. */
@Directive({ selector: 'ng-template[fsSchedulerEvent]' })
export class SchedulerEvent<R = unknown> {
  readonly template: TemplateRef<SchedulerEventContext<R>> = inject(TemplateRef);
}

/** What an `fsSchedulerResource` template gets: the resource as the implicit `let-resource`, and the content context by name. */
export interface SchedulerResourceTemplateContext<U> extends SchedulerResourceContext<U> {
  readonly $implicit: U;
}

/** `<ng-template fsSchedulerResource let-resource>`: renders a resource in its row or column header, in place of its name. */
@Directive({ selector: 'ng-template[fsSchedulerResource]' })
export class SchedulerResource<U = unknown> {
  readonly template: TemplateRef<SchedulerResourceTemplateContext<U>> = inject(TemplateRef);
}

const resourceContextOf = <U>(ctx: SchedulerResourceContext<U>): SchedulerResourceTemplateContext<U> => ({ ...ctx, $implicit: ctx.resource });

const contextOf = <R>(ctx: EventContentContext<R>): SchedulerEventContext<R> => ({ ...ctx, $implicit: ctx.record });

/** What an `fsSchedulerTooltip` template gets: the event's record as the implicit `let-record`, and the tooltip context by name. */
export interface SchedulerTooltipTemplateContext<R> extends SchedulerTooltipContext<R> {
  readonly $implicit: R;
}

/** `<ng-template fsSchedulerTooltip let-record>`: draws the description box of the event the pointer rests on or the keyboard focuses. */
@Directive({ selector: 'ng-template[fsSchedulerTooltip]' })
export class SchedulerTooltip<R = unknown> {
  readonly template: TemplateRef<SchedulerTooltipTemplateContext<R>> = inject(TemplateRef);
}

const tooltipContextOf = <R>(ctx: SchedulerTooltipContext<R>): SchedulerTooltipTemplateContext<R> => ({ ...ctx, $implicit: ctx.record });

const CREATE = keysOf(SCHEDULER, 'recreate');
const LIVE = keysOf(SCHEDULER, 'live');
const OPTIONS = keysOf(SCHEDULER, 'recreate', 'setter', 'live');
/** What of `groups` recreates the scheduler: all but `onHiddenChange`. */
const groupParts = (g: SchedulerOptions<unknown>['groups']): unknown[] => [g?.field, g?.list, g?.hidden, g?.color];
const recreates = (k: string, change: SimpleChange | undefined): boolean => {
  if (!change) return false;
  if (k !== 'groups') return createChanged(change);
  const next = groupParts(change.currentValue);
  return groupParts(change.previousValue).some((v, i) => !same(v, next[i]));
};

@Component({
  selector: 'fs-scheduler',
  template: '',
  host: { '[style.display]': "'block'", '[style.height]': "'100%'" },
})
export class Scheduler<R = unknown, U = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  @Input() firstView?: boolean | FirstViewOptions | undefined;
  @Input({ required: true }) store!: Store<R>;
  @Input({ required: true }) fields!: EventFields<R>;
  @Input({ required: true }) writer!: EventWriter<R>;
  @Input({ required: true }) title!: (record: R) => string;
  @Input() create?: SchedulerOptions<R, U>['create'];
  @Input() view?: SchedulerView | undefined;
  @Input() views?: SchedulerOptions<R, U>['views'];
  @Input() date?: SchedulerOptions<R, U>['date'];
  @Input() weekStart?: SchedulerOptions<R, U>['weekStart'];
  @Input() hiddenWeekdays?: SchedulerOptions<R, U>['hiddenWeekdays'];
  @Input() period?: SchedulerOptions<R, U>['period'];
  /** The range and the cells of the `resource-period` view. See `SchedulerOptions.resourcePeriod`. */
  @Input() resourcePeriod?: SchedulerOptions<R, U>['resourcePeriod'];
  /** The days and the columns of the `units-period` view. See `SchedulerOptions.unitsPeriod`. */
  @Input() unitsPeriod?: SchedulerOptions<R, U>['unitsPeriod'];
  @Input() zone?: string | undefined;
  @Input() now?: SchedulerOptions<R, U>['now'];
  @Input() snapMinutes?: number | undefined;
  @Input() hourHeight?: number | undefined;
  @Input() minEventWidth?: number | undefined;
  @Input() scrollHour?: number | undefined;
  @Input() hours?: SchedulerOptions<R, U>['hours'];
  @Input() narrow?: SchedulerOptions<R, U>['narrow'];
  @Input() calendar?: SchedulerOptions<R, U>['calendar'];
  @Input() blocked?: SchedulerOptions<R, U>['blocked'];
  @Input() readOnly?: SchedulerOptions<R, U>['readOnly'];
  @Input() canDrop?: SchedulerOptions<R, U>['canDrop'];
  @Input() canLink?: SchedulerOptions<R, U>['canLink'];
  @Input() dropIn?: SchedulerOptions<R, U>['dropIn'];
  @Input() maxLanes?: number | undefined;
  @Input() maxAllDayLanes?: number | undefined;
  @Input() agendaDays?: number | undefined;
  @Input() monthWeeks?: number | undefined;
  @Input() turnAtEdge?: SchedulerOptions<R, U>['turnAtEdge'];
  @Input() gridView?: SchedulerOptions<R, U>['gridView'];
  @Input() monthList?: SchedulerOptions<R, U>['monthList'];
  /** Links between events. See `SchedulerOptions.links`. A change recreates the scheduler. */
  @Input() links?: SchedulerOptions<R, U>['links'];
  @Input() locale?: string | undefined;
  /** Hour cycle of times and `Intl` calendar id of the month, grid and year views and of date text. A change recreates the scheduler. */
  @Input() hourCycle?: SchedulerOptions<R, U>['hourCycle'];
  @Input() calendarSystem?: string | undefined;
  /** Draws the built-in toolbar; default true. See `SchedulerOptions.toolbar`. A change recreates the scheduler. */
  @Input() toolbar?: boolean | undefined;
  @Input() label?: string | undefined;
  /** Replaces some or all of the scheduler's `DEFAULT_MESSAGES`. A change recreates the scheduler. */
  @Input() messages?: SchedulerOptions<R, U>['messages'];
  @Input() icons?: SchedulerOptions<R, U>['icons'];
  @Input() timeEditorMessages?: SchedulerOptions<R, U>['timeEditorMessages'];
  /** The default editor's date grid. See `SchedulerOptions.dateGrid`. A change recreates the scheduler. */
  @Input() dateGrid?: SchedulerOptions<R, U>['dateGrid'];
  /** The date and time inputs as the suite's own sections. See `SchedulerOptions.segmentedInput`. A change recreates the scheduler. */
  @Input() segmentedInput?: SchedulerOptions<R, U>['segmentedInput'];
  @Input() resources?: SchedulerOptions<R, U>['resources'];
  /** The folded resource groups. See `SchedulerOptions.collapsed`. */
  @Input() collapsed?: SchedulerOptions<R, U>['collapsed'];
  @Input() groups?: SchedulerOptions<R, U>['groups'];
  @Input() member?: SchedulerOptions<R, U>['member'];
  /** Shows only the records it answers true for. See `SchedulerOptions.filter`. */
  @Input() filter?: SchedulerOptions<R, U>['filter'];
  /** Period mode when its provider has `loadPeriod`. See `SchedulerOptions.connection`. */
  @Input() connection?: SchedulerOptions<R, U>['connection'];
  /** Controlled selection. See `SchedulerOptions.selection`. */
  @Input() selection?: readonly Id[] | undefined;
  /**
   * Replaces the default event editor with a component that gets the inputs it declares of `record` and `occurrence` and
   * emits every new draft, a patch of the record, from its `change` output. Read when the scheduler is created.
   */
  @Input() editor?: Type<unknown> | undefined;
  /** Replaces the default event editor with the core factory, `SchedulerOptions.editor`. Ignored when `editor` is set. Read when the scheduler is created. */
  @Input() editorFactory?: EventEditorFactory<R> | undefined;

  @Output() readonly viewChange = new EventEmitter<SchedulerView>();
  @Output() readonly dateChange: EventEmitter<ReturnType<SchedulerEngine['getDate']>> = new EventEmitter();
  @Output() readonly selectionChange = new EventEmitter<SelectionChange>();
  @Output() readonly linkSelectionChange = new EventEmitter<{ readonly ids: readonly string[] }>();
  @Output() readonly collapsedChange = new EventEmitter<CollapsedRows>();
  @Output() readonly open = new EventEmitter<OpenInfo<R>>();
  @Output() readonly menu: EventEmitter<MenuInfo<R>> = new EventEmitter();

  /** Read when the scheduler is created. */
  @ContentChild(SchedulerEvent) event?: SchedulerEvent<R>;
  /** Read when the scheduler is created. */
  @ContentChild(SchedulerResource) resource?: SchedulerResource<U>;
  /** Read when the scheduler is created. */
  @ContentChild(SchedulerTooltip) tooltip?: SchedulerTooltip<R>;

  /** The scheduler instance, from view init until destroy. */
  engine: SchedulerEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('scheduler', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.make();
  });
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(Injector);

  ngAfterViewInit(): void {
    if (this.browser) this.make();
    else if (this.firstView) writeFirstView(this.host, schedulerFirstView(defined(this.filled, OPTIONS), this.firstView));
  }

  ngOnChanges(changes: SimpleChanges): void {
    const scheduler = this.engine;
    if (!scheduler) return;
    if (CREATE.some((k) => recreates(k, changes[k])) || LIVE.some((k) => liveChanged(changes[k]))) {
      this.ngOnDestroy();
      this.make();
      return;
    }
    // One draw for a change of an option or a new inline function; none for any other change detection.
    if (LIVE.some((k) => changes[k])) scheduler.update();
    // An input that follows the user's navigation through viewChange or dateChange is already shown.
    if (changes['view'] && this.view !== undefined && this.view !== scheduler.getView()) scheduler.setView(this.view);
    if (changes['date'] && this.date !== undefined && this.date !== scheduler.getDate()) scheduler.setDate(this.date);
    // A change that builds the same calendar again passes a new object; the scheduler reads what it holds.
    // The resource calendars come with `resources`, which recreates.
    if (changes['calendar'] || changes['resources']) scheduler.setCalendars({ ...(this.calendar && { calendar: this.calendar }), ...(this.resources?.calendars && { calendars: this.resources.calendars }) });
    if (changes['selection'] && this.selection) scheduler.setSelection(this.selection);
    if (changes['collapsed'] && this.collapsed) scheduler.setCollapsed(this.collapsed);
    if (changes['filter']) scheduler.setFilter(this.filter);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  /** Not `create`: that name is the `create` input. */
  private make(): void {
    const { editor, editorFactory, appRef, groups } = this;
    const template = this.event?.template;
    const resource = this.resource?.template;
    const tip = this.tooltip?.template;
    this.engine = createScheduler<R, U>(this.host, {
      ...defined(this.filled, OPTIONS),
      ...liveOf(() => this, LIVE),
      ...(editor ? { editor: dialogEditor<R, EventEditorContext<R>>(appRef, this.injector, editor) } : editorFactory && { editor: editorFactory }),
      ...(template && {
        eventContent: (el, ctx) => {
          const view = mountTemplate(appRef, template, el, contextOf(ctx));
          return { update: (next) => view.update(contextOf(next)), destroy: view.destroy };
        },
      }),
      ...(resource && {
        resourceContent: (el, ctx) => {
          const view = mountTemplate(appRef, resource, el, resourceContextOf(ctx));
          return { update: (next) => view.update(resourceContextOf(next)), destroy: view.destroy };
        },
      }),
      ...(tip && {
        tooltip: (box, ctx) => {
          const view = mountTemplate(appRef, tip, box, tooltipContextOf(ctx));
          return { update: (next) => view.update(tooltipContextOf(next)), destroy: view.destroy };
        },
      }),
      ...(groups && { groups: { ...groups, onHiddenChange: (hidden) => this.groups?.onHiddenChange?.(hidden) } }),
      onViewChange: (v) => this.viewChange.emit(v),
      onDateChange: (d) => this.dateChange.emit(d),
      onSelectionChange: (c) => this.selectionChange.emit(c),
      onLinkSelectionChange: (c) => this.linkSelectionChange.emit(c),
      onCollapsedChange: (c) => this.collapsedChange.emit(c),
      onOpen: (o) => this.open.emit(o),
      ...(this.menu.observed && { onMenu: (m) => this.menu.emit(m) }),
    });
  }
}
