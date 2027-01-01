/**
 * Angular wrapper over the framework-free Gantt. Changes of `zoom`, `columnState`, `selection`, `markers`, `layers`,
 * `alternative`, `baselines`, `calendar` and `calendars` go through the Gantt's setters, so its scroll, collapse state, and focus survive them; `critical`, `slack`, `constraints`,
 * `conflictChoices`, `hideNonWorking`, `readOnly`, `today` and `project` go through its `update`, and `barColor` and
 * `create` are passed once as a stable function that calls the latest input, so a new inline function is one redraw at
 * most; a change of an input with none of those, `columns` included, recreates the Gantt. An `<ng-template fsGridCell="<column id>">` child
 * renders that column's cells of the task grid, as in `fs-grid`. `columnStateChange`, `zoomChange`, `selectionChange`, `linkSelectionChange`, `loadSelectionChange`, `collapsedChange`, `open` and `menu` are
 * outputs; the Gantt instance is `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange } from '@flowact/dom';
import { ganttFirstView } from '@flowact/first-view';
import { createGantt, type BarContentContext, type CollapsedRows, type Gantt as GanttEngine, type GanttFields, type GanttOptions, type GanttTooltipContext, type FirstViewOptions, type LoadSelection } from '@flowact/gantt';
import type { ColumnDef, ColumnState } from '@flowact/grid';
import {
  ApplicationRef,
  Component,
  ContentChild,
  ContentChildren,
  Directive,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  QueryList,
  PLATFORM_ID,
  TemplateRef,
  inject,
  type AfterViewInit,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
} from '@angular/core';
import { createChanged, GridCell, mountTemplate, liveChanged, templateColumns } from './templates.ts';
import { writeFirstView } from './first-view.ts';
import { useInLanguage } from './in-language.ts';
import { defined, GANTT, keysOf, live as liveOf, picked } from './options.ts';

/** What an `fsGanttBar` template gets: the task's record as the implicit `let-record`, and the content context by name. */
export interface GanttBarContext<R> extends BarContentContext<R> {
  readonly $implicit: R;
}

/** `<ng-template fsGanttBar let-record>`: draws the content of every bar, in place of the empty bar. */
@Directive({ selector: 'ng-template[fsGanttBar]' })
export class GanttBar<R = unknown> {
  readonly template: TemplateRef<GanttBarContext<R>> = inject(TemplateRef);
}

const barContext = <R>(ctx: BarContentContext<R>): GanttBarContext<R> => ({ ...ctx, $implicit: ctx.record });

/** What an `fsGanttTooltip` template gets: the task's record as the implicit `let-record`, and the tooltip context by name. */
export interface GanttTooltipTemplateContext<R> extends GanttTooltipContext<R> {
  readonly $implicit: R;
}

/** `<ng-template fsGanttTooltip let-record>`: draws the description box of the bar the pointer rests on or the keyboard focuses. */
@Directive({ selector: 'ng-template[fsGanttTooltip]' })
export class GanttTooltip<R = unknown> {
  readonly template: TemplateRef<GanttTooltipTemplateContext<R>> = inject(TemplateRef);
}

const tooltipContext = <R>(ctx: GanttTooltipContext<R>): GanttTooltipTemplateContext<R> => ({ ...ctx, $implicit: ctx.record });

const CREATE = keysOf(GANTT, 'recreate');
const LIVE = keysOf(GANTT, 'live');
const UPDATE = keysOf(GANTT, 'update');
const OPTIONS = keysOf(GANTT, 'recreate', 'setter', 'update', 'live').filter((k) => k !== 'columns');

@Component({
  selector: 'fs-gantt',
  template: '',
  host: { '[style.display]': "'block'", '[style.height]': "'100%'" },
})
export class Gantt<R = unknown, U = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  /**
   * The rows in the first HTML of a server render, as a table that the view replaces when it starts. `true`, or `{ rows, nonce }`: at most `rows` of them, default 50, and the CSP nonce of the table's `<style>`. Default none.
   */
  @Input() firstView?: boolean | FirstViewOptions | undefined;
  @Input({ required: true }) store!: Store<R>;
  @Input({ required: true }) fields!: GanttFields<R>;
  @Input({ required: true }) calendar!: GanttOptions<R, U>['calendar'];
  @Input() calendars?: GanttOptions<R, U>['calendars'];
  @Input() resources?: GanttOptions<R, U>['resources'];
  @Input() inheritCalendar?: boolean | undefined;
  @Input({ required: true }) columns!: readonly ColumnDef<R>[];
  @Input() treeColumn?: string | undefined;
  @Input() headerFilters?: boolean | undefined;
  @Input() columnState?: ColumnState | undefined;
  /** `gridCalculated()`, made once. See `GanttOptions.calculatedColumns`. A change recreates the Gantt. */
  @Input() calculatedColumns?: GanttOptions<R, U>['calculatedColumns'];
  /** `gridBands()`. See `GanttOptions.bands`. A change recreates the Gantt. */
  @Input() bands?: GanttOptions<R, U>['bands'];
  /** Controlled selection. See `GanttOptions.selection`. */
  @Input() selection?: readonly Id[] | undefined;
  @Input() collapsed?: GanttOptions<R, U>['collapsed'];
  @Input() label?: string | undefined;
  @Input() rowHeight?: number | undefined;
  @Input() zoom?: string | undefined;
  @Input() zoomLevels?: GanttOptions<R, U>['zoomLevels'];
  @Input() scaleText?: GanttOptions<R>['scaleText'];
  @Input() fiscalYearStart?: number | undefined;
  @Input() weekStart?: number | undefined;
  /** The task grid's date grid. See `GanttOptions.dateGrid`. A change recreates the Gantt. */
  @Input() dateGrid?: GanttOptions<R, U>['dateGrid'];
  /** The date and time inputs as the suite's own sections. See `GanttOptions.segmentedInput`. A change recreates the Gantt. */
  @Input() segmentedInput?: GanttOptions<R, U>['segmentedInput'];
  @Input() hideNonWorking?: boolean | undefined;
  @Input() progressLine?: boolean | undefined;
  @Input() statusDates?: GanttOptions<R>['statusDates'] | undefined;
  @Input() stickyParents?: boolean | undefined;
  @Input() linkSelection?: boolean | undefined;
  @Input() loadSelection?: boolean | undefined;
  @Input() rowShading?: boolean | undefined;
  @Input() timeRange?: GanttOptions<R>['timeRange'] | undefined;
  @Input() decimalDuration?: GanttOptions<R, U>['decimalDuration'];
  @Input() workDay?: GanttOptions<R, U>['workDay'];
  @Input() gridWidth?: number | undefined;
  @Input() critical?: GanttOptions<R, U>['critical'];
  @Input() slack?: boolean | undefined;
  @Input() constraints?: boolean | undefined;
  @Input() unloaded?: GanttOptions<R, U>['unloaded'];
  @Input() conflictChoices?: boolean | undefined;
  @Input() project?: GanttOptions<R, U>['project'];
  @Input() now?: GanttOptions<R, U>['now'];
  /** `false` hides the today line. */
  @Input() today?: boolean | undefined;
  /** Where the work was last reported, drawn as a line with the work each bar has done. */
  @Input() statusDate?: GanttOptions<R, U>['statusDate'];
  @Input() markers?: GanttOptions<R, U>['markers'];
  @Input() layers?: GanttOptions<R, U>['layers'];
  @Input() alternative?: GanttOptions<R, U>['alternative'];
  @Input() baselines?: GanttOptions<R, U>['baselines'];
  @Input() zone?: string | undefined;
  /** The scale and date cells' locale. See `GanttOptions.locale`. A change recreates the Gantt. */
  @Input() locale?: string | undefined;
  @Input() hourCycle?: GanttOptions<R, U>['hourCycle'];
  @Input() calendarSystem?: string | undefined;
  /** Replaces some or all of the Gantt's `DEFAULT_MESSAGES`. A change recreates the Gantt. */
  @Input() messages?: GanttOptions<R, U>['messages'];
  @Input() icons?: GanttOptions<R, U>['icons'];
  @Input() gridMessages?: GanttOptions<R, U>['gridMessages'];
  @Input() timeEditorMessages?: GanttOptions<R, U>['timeEditorMessages'];
  @Input() readOnly?: GanttOptions<R, U>['readOnly'];
  @Input() canDrop?: GanttOptions<R, U>['canDrop'];
  @Input() dropIn?: GanttOptions<R, U>['dropIn'];
  @Input() barColor?: GanttOptions<R, U>['barColor'];
  @Input() scheduler?: GanttOptions<R, U>['scheduler'];
  @Input() summaryDates?: GanttOptions<R, U>['summaryDates'];
  @Input() groupBy?: GanttOptions<R, U>['groupBy'];
  @Input() defaultDuration?: number | undefined;
  @Input() create?: GanttOptions<R, U>['create'];
  /** Fills the task detail dialog: `taskEditor`, or a factory of the app. See `GanttOptions.editor`. Read when the Gantt is created. */
  @Input() editor?: GanttOptions<R, U>['editor'];
  /** Buttons to the bars out of view: `ganttBarJumps`. See `GanttOptions.barJumps`. A change recreates the Gantt. */
  @Input() barJumps?: GanttOptions<R, U>['barJumps'];
  /** Keeps the content of a long bar in view. See `GanttOptions.stickyContent`. A change recreates the Gantt. */
  @Input() stickyContent?: boolean | undefined;
  /** The whole plan small over the chart: `ganttOverview()`, made once. See `GanttOptions.overview`. A change recreates the Gantt. */
  @Input() overview?: GanttOptions<R, U>['overview'];
  /** Rows of totals under the chart: `ganttTotals([...])`, made once. See `GanttOptions.totals`. A change recreates the Gantt. */
  @Input() totals?: GanttOptions<R, U>['totals'];
  /** Copy, cut and paste of whole tasks: `taskClipboard`. See `GanttOptions.clipboard`. */
  @Input() clipboard?: GanttOptions<R, U>['clipboard'];
  @Input() createCopy?: GanttOptions<R, U>['createCopy'];
  /** Branch loading when its provider has `loadRows`. See `GanttOptions.connection`. */
  @Input() connection?: GanttOptions<R, U>['connection'];

  @Output() readonly columnStateChange = new EventEmitter<ColumnState>();
  @Output() readonly zoomChange = new EventEmitter<string>();
  @Output() readonly selectionChange = new EventEmitter<SelectionChange>();
  @Output() readonly linkSelectionChange = new EventEmitter<SelectionChange>();
  @Output() readonly loadSelectionChange = new EventEmitter<LoadSelection | null>();
  @Output() readonly collapsedChange = new EventEmitter<CollapsedRows>();
  @Output() readonly open = new EventEmitter<OpenInfo<R>>();
  /** A right click, a long press, or Shift+F10 on a task. Whether it is bound is read when the view is created. */
  @Output() readonly menu: EventEmitter<MenuInfo<R>> = new EventEmitter();

  @ContentChildren(GridCell) cells?: QueryList<GridCell<R>>;
  @ContentChild(GanttBar) bar?: GanttBar<R>;
  @ContentChild(GanttTooltip) tooltip?: GanttTooltip<R>;

  /** The Gantt instance, from view init until destroy. */
  engine: GanttEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('gantt', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.make();
  });
  private readonly appRef = inject(ApplicationRef);

  ngAfterViewInit(): void {
    if (this.browser) this.make();
    else if (this.firstView) writeFirstView(this.host, ganttFirstView({ ...defined(this.filled, OPTIONS), columns: this.columns }, this.firstView));
  }

  ngOnChanges(changes: SimpleChanges): void {
    const gantt = this.engine;
    if (!gantt) return;
    if (CREATE.some((k) => createChanged(changes[k])) || LIVE.some((k) => liveChanged(changes[k]))) {
      this.ngOnDestroy();
      this.make();
      return;
    }
    // One draw for a change of an option or a new inline function; none for any other change detection.
    // Only the changed keys: `unloaded` handed over at all, the same function too, counts the schedule again.
    if ([...UPDATE, ...LIVE].some((k) => changes[k])) gantt.update(picked(this, UPDATE.filter((k) => changes[k])));
    if (changes['zoom'] && this.zoom !== undefined) gantt.setZoom(this.zoom);
    if (changes['columnState'] && this.columnState) gantt.setColumnState(this.columnState);
    if (changes['selection'] && this.selection) gantt.setSelection(this.selection);
    if (changes['collapsed'] && this.collapsed) gantt.setCollapsed(this.collapsed);
    if (changes['markers']) gantt.setMarkers(this.markers ?? []);
    if (changes['statusDate']) gantt.setStatusDate(this.statusDate ?? null);
    if (changes['layers']) gantt.setLayers(this.layers ?? []);
    if (changes['alternative']) gantt.setAlternative(this.alternative ?? null);
    if (changes['baselines']) gantt.setBaselines(this.baselines);
    // By value in the Gantt, so a new WorkCalendar on every change detection redraws nothing.
    if (changes['calendar'] || changes['calendars']) gantt.setCalendars({ calendar: this.calendar, ...(this.calendars && { calendars: this.calendars }) });
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  /** Not `create`: that name is the `create` input. */
  private make(): void {
    const template = this.bar?.template;
    const tip = this.tooltip?.template;
    this.engine = createGantt<R, U>(this.host, {
      ...defined(this.filled, OPTIONS),
      ...liveOf(() => this, LIVE),
      ...(template && {
        barContent: (el: HTMLElement, ctx: BarContentContext<R>) => {
          const view = mountTemplate(this.appRef, template, el, barContext(ctx));
          return { update: (next: BarContentContext<R>) => view.update(barContext(next)), destroy: view.destroy };
        },
      }),
      ...(tip && {
        tooltip: (box: HTMLElement, ctx: GanttTooltipContext<R>) => {
          const view = mountTemplate(this.appRef, tip, box, tooltipContext(ctx));
          return { update: (next: GanttTooltipContext<R>) => view.update(tooltipContext(next)), destroy: view.destroy };
        },
      }),
      ...(this.editor && { editor: this.editor }),
      columns: templateColumns(this.appRef, this.columns, this.cells),
      onColumnStateChange: (s) => this.columnStateChange.emit(s),
      onZoomChange: (z) => this.zoomChange.emit(z),
      onSelectionChange: (c) => this.selectionChange.emit(c),
      onCollapsedChange: (c) => this.collapsedChange.emit(c),
      onLinkSelectionChange: (c) => this.linkSelectionChange.emit(c),
      onLoadSelectionChange: (c) => this.loadSelectionChange.emit(c),
      onOpen: (o) => this.open.emit(o),
      ...(this.menu.observed && { onMenu: (m) => this.menu.emit(m) }),
    });
  }
}
