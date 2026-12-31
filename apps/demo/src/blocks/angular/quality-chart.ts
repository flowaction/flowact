import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Slider,
  Stack,
  Text,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line, referenceArea } from '@flowact/chart';

interface Part {
  readonly part: string;
  readonly mm: number;
}
const PARTS: readonly Part[] = [
  8.02, 7.98, 8.05, 8.01, 7.94, 8.03, 8.11, 8.0, 7.97, 8.04, 7.88, 8.02, 8.06, 7.99,
].map((mm, i) => ({ part: String(i + 1), mm }));
const X = [{ field: 'part' as const, label: 'Part' }];
const Y = [
  { min: 7.8, max: 8.2, size: 48, format: (is: unknown) => Number(is).toFixed(2) },
];
const SERIES = [line<Part>({ value: 'mm', label: 'Thickness, mm' })];

/** Measured parts between two limits, and those that are out of them. */
@Component({
  selector: 'app-quality-chart',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Plot,
    Slider,
    Stack,
    Text,
  ],
  template: `
    <div fsCard>
      <div fsCardHeader>
        <h3 fsCardTitle>Thickness of the glass</h3>
        <p fsCardDescription>
          8 mm, and {{ off().toFixed(2) }} mm more or less is good
        </p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <fs-plot
            [dataset]="PARTS"
            label="Thickness of each part"
            [x]="X"
            [y]="Y"
            [series]="SERIES"
            [references]="references()"
            [legend]="false"
          />
          <div fsStack [gap]="1">
            <p fsText size="sm">Allowed difference: {{ off().toFixed(2) }} mm</p>
            <fs-slider
              [min]="0.02"
              [max]="0.15"
              [step]="0.01"
              [(value)]="off"
              [aria]="{ 'aria-label': 'Allowed difference' }"
            />
          </div>
          <div fsAlert [tone]="bad().length ? 'warning' : 'success'" live="polite">
            <div fsAlertTitle>
              {{
                bad().length
                  ? '' + bad().length + ' of ' + PARTS.length + ' are out'
                  : 'Every part is good'
              }}
            </div>
            @if (bad().length > 0) {
              <div fsAlertDescription>{{ text() }}</div>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class QualityChart {
  protected readonly PARTS = PARTS;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly SERIES = SERIES;
  protected readonly off = signal(0.1);
  protected readonly references = computed(() => [
    referenceArea({ y: [8 - this.off(), 8 + this.off()] }),
  ]);
  protected readonly bad = computed(() =>
    PARTS.filter(({ mm }) => Math.abs(mm - 8) > this.off() + 1e-9)
  );
  protected readonly text = computed(() =>
    this.bad()
      .map(({ part, mm }) => `Part ${part}: ${mm.toFixed(2)}`)
      .join(', ')
  );
}
