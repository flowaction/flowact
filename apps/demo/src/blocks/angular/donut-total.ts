import { Component, computed, signal } from '@angular/core';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Column,
  Columns,
  Stack,
  Text,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { pie, plotTooltip } from '@flowact/chart';

const PARTS = ['Install', 'Repair', 'Travel', 'Meetings', 'Office'].map((kind, i) => ({
  kind,
  hours: [148, 86, 41, 32, 23][i]!,
  color: `var(--fs-chart-${i + 1})`,
}));
type Part = (typeof PARTS)[number];
const tooltip = plotTooltip();
const series = [
  pie<Part>({
    category: 'kind',
    value: 'hours',
    innerRadius: '68%',
    padAngle: 2,
    cornerRadius: 3,
    label: 'Hours',
  }),
];

/** Parts of a whole: a ring, its total in the middle, and a list that takes parts out of the count. */
@Component({
  selector: 'app-donut-total',
  imports: [
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Checkbox,
    Column,
    Columns,
    Plot,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 640px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Where the hours go</h3></div>
      <div fsCardContent>
        <div
          fsColumns
          [columns]="{ base: 1, sm: 2 }"
          [gap]="5"
          style="align-items: center"
        >
          <div fsColumn style="position: relative; --fs-chart-height: 220px">
            <fs-plot
              [dataset]="shown()"
              label="Hours by kind of work"
              [series]="series"
              [legend]="false"
              [tooltip]="tooltip"
            />
            <div
              fsStack
              align="center"
              justify="center"
              [gap]="0"
              style="position: absolute; inset: 0; pointer-events: none"
            >
              <strong fsText size="lg" weight="bold">{{ total() }}</strong>
              <p fsText size="sm" tone="muted">hours</p>
            </div>
          </div>
          <div fsColumn>
            <div fsStack [gap]="3">
              @for (row of PARTS; track row.kind) {
                <div fsStack direction="row" [gap]="2" align="center">
                  <span
                    aria-hidden="true"
                    style="inline-size: 10px; block-size: 10px; border-radius: 3px"
                    [style.background]="row.color"
                  ></span>
                  <div style="flex: 1">
                    <fs-checkbox
                      [label]="row.kind"
                      [checked]="!off().includes(row.kind)"
                      [disabled]="
                        off().length === PARTS.length - 1 && !off().includes(row.kind)
                      "
                      (checkedChange)="onChange(row.kind, $event)"
                    />
                  </div>
                  <p fsText>{{ row.hours }}</p>
                  <p
                    fsText
                    tone="muted"
                    size="sm"
                    style="inline-size: 40px; text-align: end"
                  >
                    {{ text(row.kind, row.hours) }}
                  </p>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class DonutTotal {
  protected readonly series = series;
  protected readonly tooltip = tooltip;
  protected readonly PARTS = PARTS;
  protected readonly off = signal<readonly string[]>([]);
  protected readonly shown = computed(() =>
    PARTS.map((one) => (this.off().includes(one.kind) ? { ...one, hours: 0 } : one))
  );
  protected readonly total = computed(() =>
    this.shown().reduce((sum, one) => sum + one.hours, 0)
  );
  protected readonly onChange = (kind: string, on: boolean) => {
    this.off.set(on ? this.off().filter((one) => one !== kind) : [...this.off(), kind]);
  };
  protected readonly text = (kind: string, hours: number) =>
    this.off().includes(kind) ? '' : `${Math.round((hours / this.total()) * 100)}%`;
}
