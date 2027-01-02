/**
 * Plot, Angular: the plot pages' options through the Angular wrapper, with each input that has a setter, and `label`, in
 * signals, and an `fsPlotTooltip` template whose component injects a value provided above the plot.
 */
import { Component, InjectionToken, Input, ViewChild, inject, signal, type OnDestroy, type OnInit } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Plot, PlotTooltip } from '@flowact/angular';
import type { Plot as PlotEngine, PlotOptions } from '@flowact/chart';
import { brushes, highlights, next, options, overlays, plotEvents, tipLog, tooltipItems, twin, zooms, type PlotDemo, type Week } from './chart-plot-setup.ts';

performance.mark('fs:render-start');

const PARENT = new InjectionToken<string>('parent-value');

@Component({ selector: 'fs-tip', template: '<span [attr.data-parent]="parent">{{ label }}</span>' })
class Tip implements OnInit, OnDestroy {
  @Input({ required: true }) label!: string;
  readonly parent = inject(PARENT);
  ngOnInit(): void {
    tipLog.mounted++;
  }
  ngOnDestroy(): void {
    tipLog.unmounted++;
  }
}

@Component({
  selector: 'fs-plot-demo',
  imports: [Plot, PlotTooltip, Tip],
  providers: [{ provide: PARENT, useValue: 'parent' }],
  template: `
    <fs-plot [series]="series()" [dataset]="dataset()" [x]="x()" [y]="y()" [rotation]="rotation()" [radius]="radius()" [label]="label()" [loading]="loading()" [hidden]="hidden()" [references]="references()" [animation]="animation()" [highlighted]="highlighted()" [overlay]="o.overlay" [legend]="o.legend" (hiddenChange)="o.onHiddenChange($event)" (legendClick)="o.onLegendClick($event)" (highlightChange)="o.onHighlightChange($event)" [zoom]="o.zoom" [zoomed]="zoomed()" (zoomedChange)="o.onZoomChange($event)" [highlight]="o.highlight" (brush)="o.onBrush($event)" [tooltip]="o.tooltip" [tooltipItem]="tooltipItem()" [cursor]="cursor()" [drill]="o.drill" [drilled]="drilled()" (drilledChange)="o.onDrillChange($event)" (tooltipItemChange)="o.onTooltipItemChange($event)" (press)="o.onPress($event)" (menu)="o.onMenu($event)">
      <ng-template fsPlotTooltip let-tip><fs-tip [label]="tip.label" /></ng-template>
    </fs-plot>
  `,
})
class App {
  readonly o = options;
  readonly series = signal(options.series);
  readonly dataset = signal(options.dataset);
  readonly x = signal<PlotOptions<Week>['x']>(options.x);
  readonly y = signal(options.y);
  readonly rotation = signal<PlotOptions<Week>['rotation']>(undefined);
  readonly radius = signal<PlotOptions<Week>['radius']>(undefined);
  readonly tooltipItem = signal(options.tooltipItem);
  readonly cursor = signal<PlotOptions<Week>['cursor']>(undefined);
  readonly drilled = signal<PlotOptions<Week>['drilled']>(undefined);
  readonly label = signal(options.label);
  readonly loading = signal(false);
  readonly hidden = signal<PlotOptions<Week>['hidden']>(undefined);
  readonly zoomed = signal<PlotOptions<Week>['zoomed']>(undefined);
  readonly highlighted = signal<PlotOptions<Week>['highlighted']>(undefined);
  readonly references = signal<PlotOptions<Week>['references']>(undefined);
  readonly animation = signal<PlotOptions<Week>['animation']>(options.animation);
  @ViewChild(Plot) plot?: Plot<Week>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('root') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const now = (change: () => void): void => {
    change();
    appRef.tick();
  };
  const demo: PlotDemo = {
    dataset: () => now(() => app.dataset.set(next.dataset)),
    series: () => now(() => app.series.set(next.series)),
    x: () => now(() => app.x.set(next.x)),
    y: () => now(() => app.y.set(next.y)),
    rotation: () => now(() => app.rotation.set(next.rotation)),
    radius: () => now(() => app.radius.set(next.radius)),
    tooltipItem: () => now(() => app.tooltipItem.set(next.tooltipItem)),
    cursor: () => now(() => app.cursor.set(next.cursor)),
    drilled: () => now(() => app.drilled.set(next.drilled)),
    loading: () => now(() => app.loading.set(true)),
    hidden: () => now(() => app.hidden.set(next.hidden)),
    zoomed: () => now(() => app.zoomed.set(next.zoomed)),
    highlighted: () => now(() => app.highlighted.set(next.highlighted)),
    references: () => now(() => app.references.set(next.references)),
    animation: () => now(() => app.animation.set(undefined)),
    twin: (on) =>
      now(() => {
        app.y.set(twin[on ? 'on' : 'off'].y);
        app.series.set(twin[on ? 'on' : 'off'].series);
      }),
    label: (label) => now(() => app.label.set(label)),
    unmount: () => appRef.destroy(),
  };
  const engine = (): PlotEngine<Week> | null | undefined => app.plot?.engine;
  Object.defineProperty(window, 'plot', { get: engine, configurable: true });
  Object.assign(window, { demo, overlays, plotEvents, tooltipItems, tipLog, highlights, zooms, brushes });
});
