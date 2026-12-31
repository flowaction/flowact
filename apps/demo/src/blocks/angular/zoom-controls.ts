import {
  afterRenderEffect,
  Component,
  computed,
  signal,
  viewChild,
} from '@angular/core';
import { Button, Slider, Stack, Text } from '@flowact/ui-angular';
import { Gantt } from '@flowact/angular';
import type { Minute } from '@flowact/scheduling';
import { at, calendar, columns, fields, makePlan } from './plan.ts';

const LEVELS = [
  { value: 'day', label: 'Days' },
  { value: 'week', label: 'Weeks' },
  { value: 'all', label: 'Everything' },
] as const;
/** How wide a day is on each level. Make the last one fit your plan. */
const ZOOMS = [
  { name: 'day', rows: [{ unit: 'month' }, { unit: 'day' }], pxPerDay: 72 },
  { name: 'week', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 40 },
  { name: 'all', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 21 },
] as const;

/** Closer, further, or everything at once: the controls that stand under a plan. */
@Component({
  selector: 'app-zoom-controls',
  imports: [Button, Gantt, Slider, Stack, Text],
  template: `
    <div fsStack [gap]="3">
      <div style="height: 360px">
        <fs-gantt
          [store]="store"
          [fields]="fields"
          [scheduler]="scheduler"
          [calendar]="calendar"
          [columns]="columns"
          treeColumn="name"
          [gridWidth]="180"
          [zoomLevels]="ZOOMS"
          [zoom]="value()"
          [hideNonWorking]="true"
          zone="UTC"
          locale="en-US"
          label="Greenhouse retrofit"
        />
      </div>
      <div fsStack direction="row" [gap]="3" align="center" justify="end" wrap>
        <p fsText role="status" size="sm" tone="muted" style="margin-inline-end: auto">
          You see {{ label().toLowerCase() }}
        </p>
        <button
          fsButton
          size="sm"
          variant="ghost"
          [disabled]="level() === 2"
          (press)="level.set(2)"
        >
          All of it
        </button>
        <button
          fsButton
          size="sm"
          [disabled]="level() === 2"
          (press)="level.set(level() + 1)"
        >
          Further
        </button>
        <div style="inline-size: 110px">
          <fs-slider
            [min]="0"
            [max]="2"
            [value]="2 - level()"
            [format]="(at) => LEVELS[2 - at]?.label ?? ''"
            (valueChange)="level.set(2 - $event)"
            [aria]="{ 'aria-label': 'How close' }"
          />
        </div>
        <button
          fsButton
          size="sm"
          [disabled]="level() === 0"
          (press)="level.set(level() - 1)"
        >
          Closer
        </button>
      </div>
    </div>
  `,
})
export class ZoomControls {
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly ZOOMS = ZOOMS;
  protected readonly LEVELS = LEVELS;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly level = signal(1);
  protected readonly gantt = viewChild(Gantt);
  protected readonly value = computed(() => LEVELS[this.level()]!.value);
  protected readonly label = computed(() => LEVELS[this.level()]!.label);

  constructor() {
    afterRenderEffect(() => {
      this.level();
      this.gantt()?.engine?.scrollToTime(at(1, 11, 0) as Minute);
    });
  }
}
