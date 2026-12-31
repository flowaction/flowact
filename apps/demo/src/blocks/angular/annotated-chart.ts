import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Field,
  Form,
  Input,
  NativeSelect,
  Stack,
  Tag,
  type FormValues,
} from '@flowact/ui-angular';
import { Plot } from '@flowact/angular';
import { line, plotTooltip, referenceLine } from '@flowact/chart';

interface Day {
  readonly day: string;
  readonly people: number;
}
const DAYS: readonly Day[] = [
  310, 324, 318, 340, 335, 520, 610, 480, 402, 390, 260, 255, 388, 396,
].map((people, i) => ({ day: `Jan ${i + 5}`, people }));
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, max: 800, size: 44 }];
const SERIES = [
  line<Day>({ value: 'people', label: 'Visitors', marks: false, area: true }),
];
/** Notes of days close together stand at different heights. */
const PLACES = ['start', 'end', 'middle'] as const;
const tooltip = plotTooltip({ trigger: 'axis' });

/** A line with the days that explain it. Add a note of your own. */
@Component({
  selector: 'app-annotated-chart',
  imports: [Button, Field, Form, Input, NativeSelect, Plot, Stack, Tag],
  template: `
    <div fsStack [gap]="4">
      <fs-plot
        [dataset]="DAYS"
        label="Visitors by day"
        [x]="X"
        [y]="Y"
        [series]="SERIES"
        [references]="references()"
        [legend]="false"
        [tooltip]="tooltip"
      />
      <div fsStack direction="row" [gap]="2" wrap>
        @for (one of notes(); track one.day) {
          <fs-tag
            label="{{ one.day }}: {{ one.text }}"
            removable
            (remove)="notes.set(notes().filter((each) => each !== one))"
          />
        }
      </div>
      <form fsForm [onSubmit]="submit">
        <div fsStack direction="row" [gap]="2" align="end" wrap>
          <div style="inline-size: 120px">
            <fs-field label="Day">
              <fs-native-select [items]="items" [(value)]="day" />
            </fs-field>
          </div>
          <div style="flex: 1 1 160px">
            <fs-field label="What happened" name="text" required>
              <input fsInput maxlength="24" />
            </fs-field>
          </div>
          <button fsButton type="submit">Add the note</button>
        </div>
      </form>
    </div>
  `,
})
export class AnnotatedChart {
  protected readonly DAYS = DAYS;
  protected readonly X = X;
  protected readonly Y = Y;
  protected readonly SERIES = SERIES;
  protected readonly tooltip = tooltip;
  protected readonly notes = signal([
    { day: 'Jan 10', text: 'In the news' },
    { day: 'Jan 15', text: 'Server down' },
  ]);
  protected readonly day = signal('Jan 17');
  protected readonly references = computed(() =>
    this.notes().map((one, i) =>
      referenceLine({
        x: one.day,
        label: one.text,
        labelAt: PLACES[i % 3]!,
        dash: [4, 3],
      })
    )
  );
  protected readonly items = DAYS.map((one) => ({ value: one.day, label: one.day }));
  protected readonly submit = ({ text }: FormValues) => {
    this.notes.set([
      ...this.notes().filter((one) => one.day !== this.day()),
      { day: this.day(), text: String(text) },
    ]);
  };
}
