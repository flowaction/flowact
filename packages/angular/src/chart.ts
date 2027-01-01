/**
 * Angular wrapper over the framework-free chart. Changes of `data`, `areas`, and `rangeButtons` go through the chart's
 * setters, so a pressed range button survives them; a change of any other input recreates the chart. The `brush`
 * output emits each brush selection, beside the `brush` input that turns brushing on, and the `press` output each press
 * on a mark, when it has a listener at creation. The chart instance is `engine`.
 */
import { createChart, type Chart as ChartEngine, type ChartOptions } from '@flowact/chart';
import { Component, ElementRef, EventEmitter, Input, Output, PLATFORM_ID, inject, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core';
import { useInLanguage } from './in-language.ts';
import { CHART, defined, keysOf, live as liveOf, liveKey, same } from './options.ts';

const CREATE = keysOf(CHART, 'recreate');
const LIVE = keysOf(CHART, 'live');
const OPTIONS = keysOf(CHART, 'recreate', 'setter');

@Component({
  selector: 'fs-chart',
  template: '',
  host: { '[style.display]': "'block'" },
})
export class Chart<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) data!: ChartOptions<R>['data'];
  @Input() zone?: string | undefined;
  @Input() locale?: string | undefined;
  @Input() hourCycle?: ChartOptions<R>['hourCycle'];
  @Input() calendarSystem?: string | undefined;
  @Input() weekStart?: number | undefined;
  @Input() label?: string | undefined;
  /** Replaces some or all of the chart's `DEFAULT_MESSAGES`. A change recreates the chart. */
  @Input() messages?: ChartOptions<R>['messages'];
  @Input() icons?: ChartOptions<R>['icons'];
  @Input() now?: ChartOptions<R>['now'];
  /** `false` hides the today line. */
  @Input() today?: boolean | undefined;
  @Input() areas?: ChartOptions<R>['areas'];
  @Input() rangeButtons?: ChartOptions<R>['rangeButtons'];
  @Input() zoom?: boolean | undefined;
  @Input() brush?: boolean | undefined;
  /** The core's `onBrush`. Named `brush` in templates, as the core's `onX` callbacks are `x` outputs. */
  @Output('brush') readonly brushed: EventEmitter<Parameters<NonNullable<ChartOptions<R>['onBrush']>>[0]> = new EventEmitter();
  /** The core's `onPress`, passed when the output has a listener at creation. */
  @Output() readonly press: EventEmitter<Parameters<NonNullable<ChartOptions<R>['onPress']>>[0]> = new EventEmitter();
  /** The core's `onMenu`, passed when the output has a listener at creation. */
  @Output() readonly menu: EventEmitter<Parameters<NonNullable<ChartOptions<R>['onMenu']>>[0]> = new EventEmitter();

  /** The chart instance, from view init until destroy. */
  engine: ChartEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('chart', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.make();
  });

  ngAfterViewInit(): void {
    if (this.browser) this.make();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.engine) return;
    // `createChanged` of grid.ts, read here so a chart-only app carries no grid: an input built again with the content it had is no change.
    if (CREATE.some((k) => changes[k] && !same(changes[k].previousValue, changes[k].currentValue)) || LIVE.some((k) => changes[k] && liveKey(changes[k].previousValue) !== liveKey(changes[k].currentValue))) {
      this.ngOnDestroy();
      this.make();
      return;
    }
    if (changes['data']) this.engine.setData(this.data);
    if (changes['areas']) this.engine.setAreas(this.areas ?? []);
    if (changes['rangeButtons']) this.engine.setRangeButtons(this.rangeButtons ?? []);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private make(): void {
    this.engine = createChart<R>(this.host, {
      ...defined(this.filled, OPTIONS),
      ...liveOf(() => this, LIVE),
      onBrush: (range) => this.brushed.emit(range),
      ...(this.press.observed && { onPress: (press: Parameters<NonNullable<ChartOptions<R>['onPress']>>[0]) => this.press.emit(press) }),
      ...(this.menu.observed && { onMenu: (menu: Parameters<NonNullable<ChartOptions<R>['onMenu']>>[0]) => this.menu.emit(menu) }),
    });
  }
}
