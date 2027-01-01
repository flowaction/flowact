/**
 * Angular wrapper over the framework-free plot. The inputs with a setter that one change detection changes go to the
 * plot's `update` together, so axes and the series on them change as one; `overlay` calls the latest input on each
 * draw; the core's `onHiddenChange` is the `hiddenChange` output, and its `onLegendClick` the `legendClick` output when
 * that has a listener at creation, since it makes the legend items buttons; the plot's `onHighlightChange` emits
 * `highlightChange`; a change of any other input recreates the plot. The `zoomedChange` and `brush` outputs emit the
 * core's `onZoomChange` and `onBrush`, so `[(zoomed)]` binds the views both ways. An `<ng-template fsPlotTooltip let-tip>`
 * child renders the tooltip's content as a view attached to the application, and `tooltipItemChange` emits each item
 * the user shows, so `[(tooltipItem)]` binds both ways. The `press` output emits each press on a mark, when it has a
 * listener at creation. Series come from the kind factories of `@flowact/chart`. The plot instance is `engine`.
 */
import { createPlot, type Plot as PlotEngine, type PlotItem, type PlotLegend, type PlotLegendClick, type PlotOptions, type TooltipContext } from '@flowact/chart';
import { ApplicationRef, Component, ContentChild, Directive, ElementRef, EventEmitter, Input, Output, TemplateRef, PLATFORM_ID, inject, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core';
import { createChanged, mountTemplate } from './templates.ts';
import { useInLanguage } from './in-language.ts';
import { PLOT, defined, keysOf, picked } from './options.ts';

/** What an `fsPlotTooltip` template gets: the tooltip's context as the implicit `let-tip`, and its members by name. */
export interface PlotTooltipContext extends TooltipContext {
  readonly $implicit: TooltipContext;
}

/** `<ng-template fsPlotTooltip let-tip>`: renders the tooltip's content. Read when the plot is created. */
@Directive({ selector: 'ng-template[fsPlotTooltip]' })
export class PlotTooltip {
  readonly template: TemplateRef<PlotTooltipContext> = inject(TemplateRef);
}

const CREATE = keysOf(PLOT, 'recreate');
const OPTIONS = keysOf(PLOT, 'recreate', 'setter');
const SET = keysOf(PLOT, 'setter');

@Component({
  selector: 'fs-plot',
  template: '',
  host: { '[style.display]': "'block'" },
})
export class Plot<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) series!: PlotOptions<R>['series'];
  @Input() dataset?: PlotOptions<R>['dataset'];
  @Input() x?: PlotOptions<R>['x'];
  @Input() y?: PlotOptions<R>['y'];
  @Input() rotation?: PlotOptions<R>['rotation'];
  @Input() radius?: PlotOptions<R>['radius'];
  @Input() label?: string | undefined;
  @Input() locale?: string | undefined;
  /** Replaces some or all of `DEFAULT_PLOT_MESSAGES`. A change recreates the plot. */
  @Input() messages?: PlotOptions<R>['messages'];
  /** Texts of the series kinds and the toolbar, under the `messages` each of them has itself. A change recreates the plot. */
  @Input() partMessages?: PlotOptions<R>['partMessages'];
  @Input() icons?: PlotOptions<R>['icons'];
  @Input() loading?: boolean | undefined;
  @Input() legend?: boolean | PlotLegend | undefined;
  @Input() overlay?: PlotOptions<R>['overlay'];
  @Input() hidden?: PlotOptions<R>['hidden'];
  /** The core's `onHiddenChange`. */
  @Output() readonly hiddenChange: EventEmitter<readonly (string | PlotItem)[]> = new EventEmitter();
  /** The core's `onLegendClick`, passed when the output has a listener at creation. */
  @Output() readonly legendClick: EventEmitter<PlotLegendClick> = new EventEmitter();
  /** `referenceLine`, `referenceArea`, `referencePoint` values. A change recreates the plot. */
  @Input() references?: PlotOptions<R>['references'];
  /** `plotToolbar(...)`. A change recreates the plot. */
  @Input() toolbar?: PlotOptions<R>['toolbar'];
  /** `plotCanvas()`: draws the series on one canvas past its limits. A change recreates the plot. */
  @Input() renderer?: PlotOptions<R>['renderer'];
  /** `plotZoom()`: runs the axes' `zoom` and `brush`. A change recreates the plot. */
  @Input() zoom?: PlotOptions<R>['zoom'];
  @Input() zoomed?: PlotOptions<R>['zoomed'];
  /** The core's `onZoomChange`, named as the `zoomed` input's change so `[(zoomed)]` binds both ways. */
  @Output('zoomedChange') readonly zoomedChanged: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onZoomChange']>>[0]> = new EventEmitter();
  /** The core's `onBrush`. */
  @Output('brush') readonly brushed: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onBrush']>>[0]> = new EventEmitter();
  /** `plotHighlight(options)`: lights a highlighted point and fades the rest. A change recreates the plot. */
  @Input() highlight?: PlotOptions<R>['highlight'];
  @Input() highlighted?: PlotItem | null | undefined;
  @Output() readonly highlightChange = new EventEmitter<PlotItem | null>();
  /** `plotAnimation()`: animates the first draw and each change. A change goes to the plot's update. */
  @Input() animation?: PlotOptions<R>['animation'];
  /** `plotTooltip()`. A change recreates the plot. */
  @Input() tooltip?: PlotOptions<R>['tooltip'];
  /** The item whose tooltip shows; null shows none. */
  @Input() tooltipItem?: PlotItem | null | undefined;
  /** `plotCursor()`: the same one in several plots shows where the reader is in all of them. */
  @Input() cursor?: PlotOptions<R>['cursor'];
  /** `plotDrill(options)`: a press on a mark opens the level under it. A change recreates the plot. */
  @Input() drill?: PlotOptions<R>['drill'];
  /** The path to the level shown. */
  @Input() drilled?: PlotOptions<R>['drilled'];
  /** The core's `onDrillChange`, named as the `drilled` input's change so `[(drilled)]` binds both ways. */
  @Output() readonly drilledChange: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onDrillChange']>>[0]> = new EventEmitter();
  /** The core's `onTooltipItemChange`. */
  @Output() readonly tooltipItemChange = new EventEmitter<PlotItem | null>();
  /** The core's `onPress`, passed when the output has a listener at creation. */
  @Output() readonly press: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onPress']>>[0]> = new EventEmitter();
  /** The core's `onMenu`, passed when the output has a listener at creation. */
  @Output() readonly menu: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onMenu']>>[0]> = new EventEmitter();

  @ContentChild(PlotTooltip) tooltipTemplate?: PlotTooltip;

  /** The plot instance, from view init until destroy. */
  engine: PlotEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('plot', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.make();
  });
  private readonly appRef = inject(ApplicationRef);
  private tip: ReturnType<typeof mountTemplate<PlotTooltipContext>> | undefined;

  ngAfterViewInit(): void {
    if (this.browser) this.make();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.engine) return;
    if (CREATE.some((k) => createChanged(changes[k]))) {
      this.ngOnDestroy();
      this.make();
      return;
    }
    const changed = SET.filter((k) => changes[k]);
    if (changed.length > 0) this.engine.update(picked(this, changed));
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
    this.tip?.destroy();
    this.tip = undefined;
  }

  private make(): void {
    const el = this.host.ownerDocument.createElement('div');
    const template = this.tooltipTemplate?.template;
    this.engine = createPlot<R>(this.host, {
      ...defined(this.filled, OPTIONS),
      overlay: (layout) => this.overlay?.(layout) ?? [],
      onHiddenChange: (hidden) => this.hiddenChange.emit(hidden),
      ...(this.legendClick.observed && { onLegendClick: (item: PlotLegendClick) => this.legendClick.emit(item) }),
      onZoomChange: (zoom) => this.zoomedChanged.emit(zoom),
      onBrush: (range) => this.brushed.emit(range),
      onHighlightChange: (item) => this.highlightChange.emit(item),
      onTooltipItemChange: (item) => this.tooltipItemChange.emit(item),
      onDrillChange: (path) => this.drilledChange.emit(path),
      ...(this.press.observed && { onPress: (press: Parameters<NonNullable<PlotOptions<R>['onPress']>>[0]) => this.press.emit(press) }),
      ...(this.menu.observed && { onMenu: (menu: Parameters<NonNullable<PlotOptions<R>['onMenu']>>[0]) => this.menu.emit(menu) }),
      ...(template && {
        tooltipContent: (ctx: TooltipContext) => {
          const context = { ...ctx, $implicit: ctx };
          if (this.tip) this.tip.update(context);
          else this.tip = mountTemplate(this.appRef, template, el, context);
          return el;
        },
      }),
    });
  }
}
