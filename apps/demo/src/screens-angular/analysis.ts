/**
 * Four weeks of deliveries: a chart by day, the causes, the hours of the week, a pivot, and the records under them. A
 * press on a bar, a slice or a cell narrows the table and the pivot, and an edited cell changes every chart.
 */
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { Grid, Plot } from '@flowact/angular';
import { gridPivot } from '@flowact/grid';
import {
  Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Empty, EmptyTitle, Heading, SearchInput, Select, Skeleton, Stack, Stat, StatLabel, StatUnit, StatValue, Tag, ToggleGroup,
} from '@flowact/ui-angular';
import {
  all, BY_CAUSE, BY_DAY, BY_HOUR, CARRIER_ITEMS, COLUMNS, COUNT_Y, DAY_X, DEPOT_ITEMS, HIGHLIGHT, HOUR_X, HOUR_Y, lastDays, PERIODS, pickHour, pickText, PIVOT, PIVOT_TEXT, queryOf, store, summary, TOOLTIP, viewOf, type Pick,
} from '../screens/analysis-data.ts';

/** A chart in a card. Its content belongs under an `@if`, as it is made while the card loads as well. */
@Component({
  selector: 'demo-chart-card',
  imports: [Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton],
  template: `
    <div fsCard size="sm" [id]="name()">
      <div fsCardHeader><h2 fsCardTitle>{{ heading() }}</h2><p fsCardDescription>{{ note() }}</p></div>
      <div fsCardContent class="analysis-chart">
        @if (loading()) {<div fsSkeleton [style.height]="'100%'"></div>}
        <ng-content />
      </div>
    </div>
  `,
  host: { '[style.display]': "'contents'" },
})
export class ChartCard {
  readonly name = input.required<string>();
  readonly heading = input.required<string>();
  readonly note = input.required<string>();
  readonly loading = input.required<boolean>();
}

// `fs-search-input` has no box of its own for a class, so the div around it sets its width.
@Component({
  selector: 'main[demoAnalysis]',
  imports: [Button, ChartCard, Empty, EmptyTitle, Grid, Heading, Plot, SearchInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Tag, ToggleGroup],
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <h1 fsHeading [size]="1">Deliveries</h1>
      <div fsStack direction="row" [gap]="6" align="center" wrap class="work-stats">
        <dl fsStat><dt fsStatLabel>Deliveries</dt><dd fsStatValue id="analysis-count">{{ stats().count }}</dd></dl>
        <dl fsStat><dt fsStatLabel>In time</dt><dd fsStatValue id="analysis-time">{{ stats().inTime }}<span fsStatUnit>%</span></dd></dl>
        <dl fsStat><dt fsStatLabel>Average delay</dt><dd fsStatValue id="analysis-delay">{{ stats().delay }}<span fsStatUnit>min</span></dd></dl>
        <dl fsStat><dt fsStatLabel>Cost each</dt><dd fsStatValue id="analysis-cost">{{ stats().cost }}</dd></dl>
      </div>
    </div>
    <div fsStack direction="row" [gap]="2" align="center" wrap>
      <fs-toggle-group label="Period" [items]="periods" [value]="weeks()" (valueChange)="weeks.set($event); pick.set(null)" variant="segmented" [emptiable]="false" />
      <fs-select aria-label="Depot" [items]="depots" placeholder="Every depot" clearable [(value)]="depot" />
      <fs-select aria-label="Carrier" [items]="carriers" placeholder="Every carrier" clearable [(value)]="carrier" />
      @if (pick(); as one) {<fs-tag id="analysis-pick" [label]="pickText(one)" removable (remove)="pick.set(null)" />}
      <span class="work-space"></span>
      <button fsButton [disabled]="!stats().canUndo" (press)="store.undo()">Undo</button>
      <button fsButton [disabled]="!stats().canRedo" (press)="store.redo()">Redo</button>
    </div>
    <div class="analysis-charts" [attr.aria-busy]="loading()">
      <demo-chart-card name="by-day" heading="By day" note="Press a bar to see that day" [loading]="loading()">
        @if (!loading()) {
          <fs-plot [dataset]="stats().byDay" [series]="daySeries" [x]="dayX" [y]="countY" [highlight]="highlight" (press)="pickDay($event.index)" [tooltip]="tooltip" label="Deliveries by day" locale="en-US" />
        }
      </demo-chart-card>
      <demo-chart-card name="by-cause" heading="Why late" note="Press a part to see its deliveries" [loading]="loading()">
        @if (!loading()) {
          @if (stats().byCause.length) {
            <fs-plot [dataset]="stats().byCause" [series]="causeSeries" [highlight]="highlight" (press)="pickCause($event.index)" [tooltip]="tooltip" label="Late deliveries by cause" locale="en-US" />
          } @else {
            <div fsEmpty><div fsEmptyTitle>Nothing was late</div></div>
          }
        }
      </demo-chart-card>
      <demo-chart-card name="by-hour" heading="When late" note="Share of late deliveries, by promised hour" [loading]="loading()">
        @if (!loading()) {
          <fs-plot [dataset]="stats().byHour" [series]="hourSeries" [x]="hourX" [y]="hourY" [highlight]="highlight" (press)="pickHour($event.index)" [tooltip]="tooltip" label="Share of late deliveries by weekday and hour" locale="en-US" />
        }
      </demo-chart-card>
    </div>
    <div class="screen-fill analysis-under">
      <div class="analysis-table">
        <div fsStack direction="row" [gap]="3" align="center" wrap>
          <div class="work-search"><fs-search-input [aria]="{ 'aria-label': 'Search deliveries' }" placeholder="Search deliveries" [(value)]="search" /></div>
          <span id="analysis-rows">{{ rows() }} deliveries</span>
        </div>
        @if (rows()) {
          <fs-grid [source]="store" [columns]="columns" [query]="query()" [rowHeight]="30" zone="UTC" locale="en-US" label="Deliveries" />
        } @else {
          <div fsEmpty><div fsEmptyTitle>No delivery matches</div><button fsButton (press)="clear()">Clear the filters</button></div>
        }
      </div>
      @if (rows()) {
        <div class="analysis-table">
          <h2 fsHeading [size]="4">Average minutes late</h2>
          <fs-grid [source]="store" [columns]="columns" [query]="query()" [pivot]="pivot" [pivotEngine]="pivotEngine" [rowHeight]="30" [messages]="pivotText" zone="UTC" locale="en-US" label="Average minutes late by carrier and depot" />
        </div>
      }
    </div>
  `,
})
export class Analysis {
  readonly store = store;
  readonly columns = COLUMNS;
  readonly pivot = PIVOT;
  readonly pivotEngine = gridPivot;
  readonly pivotText = PIVOT_TEXT;
  readonly periods = PERIODS;
  readonly depots = DEPOT_ITEMS;
  readonly carriers = CARRIER_ITEMS;
  readonly daySeries = BY_DAY;
  readonly causeSeries = BY_CAUSE;
  readonly hourSeries = BY_HOUR;
  readonly dayX = DAY_X;
  readonly countY = COUNT_Y;
  readonly hourX = HOUR_X;
  readonly hourY = HOUR_Y;
  readonly highlight = HIGHLIGHT;
  readonly tooltip = TOOLTIP;
  readonly pickText = pickText;

  readonly loading = signal(true);
  readonly weeks = signal<readonly string[]>(['4']);
  readonly depot = signal<string | null>(null);
  readonly carrier = signal<string | null>(null);
  readonly search = signal('');
  readonly pick = signal<Pick | null>(null);
  private readonly version = signal(store.version);

  private readonly days = computed(() => lastDays(Number(this.weeks()[0])));
  private readonly inView = computed(() => viewOf(this.days(), this.depot(), this.carrier()));
  readonly query = computed(() => queryOf(this.inView(), this.pick(), this.search()));
  readonly stats = computed(() => (this.version(), { ...summary(this.inView(), this.days()), canUndo: store.canUndo, canRedo: store.canRedo }));
  readonly rows = computed(() => (this.version(), all().filter(this.query().filter).length));

  constructor() {
    const destroyed = inject(DestroyRef);
    destroyed.onDestroy(store.subscribe(() => this.version.set(store.version)));
    // Stands in for a request, to show the page while it waits.
    const wait = setTimeout(() => this.loading.set(false), 600);
    destroyed.onDestroy(() => clearTimeout(wait));
  }

  pickDay(index: number): void {
    this.toggle({ by: 'day', day: this.days()[index]! });
  }

  pickCause(index: number): void {
    this.toggle({ by: 'cause', cause: this.stats().byCause[index]!.cause });
  }

  pickHour(index: number): void {
    this.toggle(pickHour(index));
  }

  /** The same press again takes it back. */
  private toggle(next: Pick): void {
    this.pick.update((old) => (old && pickText(old) === pickText(next) ? null : next));
  }

  clear(): void {
    this.pick.set(null);
    this.search.set('');
    this.depot.set(null);
    this.carrier.set(null);
  }
}
