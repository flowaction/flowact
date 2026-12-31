import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Heading,
  RadioGroup,
  Stack,
  Text,
} from '@flowact/ui-angular';

const LINES = [
  { id: 'name', label: 'Name', a: 'Clara Mendes', b: 'C. Mendes' },
  { id: 'mail', label: 'Email', a: 'clara@example.com', b: 'c.mendes@example.com' },
  { id: 'phone', label: 'Phone', a: 'None', b: '555 0142' },
  { id: 'city', label: 'City', a: 'Lisbon', b: 'Lisbon' },
];
const FIRST: Readonly<Record<string, string>> = { name: 'a', mail: 'a', phone: 'b' };

/** Two records that may be one person: choose which value stays in each line, then join them. */
@Component({
  selector: 'app-duplicate-merge',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Heading,
    RadioGroup,
    Stack,
    Text,
  ],
  template: `
    @if (done()) {
      <div fsAlert tone="success" style="max-inline-size: 560px; margin-inline: auto">
        <div fsAlertTitle>One record is left</div>
        <div fsAlertDescription>
          <div fsStack [gap]="2">
            <span>{{ text() }}. It has the 7 orders of both.</span>
            <div fsStack direction="row">
              <button fsButton size="sm" (press)="done.set(false)">Undo</button>
            </div>
          </div>
        </div>
      </div>
    } @else {
      <div fsStack [gap]="4" style="max-inline-size: 560px; margin-inline: auto">
        <div fsStack direction="row" [gap]="2" align="center" justify="between" wrap>
          <h3 fsHeading [size]="3">Is this one person?</h3>
          <span fsBadge tone="warning">2 of 4 are the same or close</span>
        </div>
        @for (row of LINES; track row.id) {
          @if (row.a === row.b) {
            <div fsStack [gap]="1">
              <p fsText weight="medium">{{ row.label }}</p>
              <p fsText tone="muted">{{ row.a }}, the same in both</p>
            </div>
          } @else {
            <fs-radio-group
              [label]="row.label"
              orientation="horizontal"
              [items]="[
                { value: 'a', label: row.a },
                { value: 'b', label: row.b },
              ]"
              [value]="keep()[row.id]!"
              (valueChange)="onChange(row.id, $event)"
            />
          }
        }
        <div fsStack direction="row" [gap]="2" justify="end">
          <button fsButton variant="ghost" (press)="keep.set(FIRST)">Reset</button>
          <button fsButton variant="primary" (press)="done.set(true)">Join them</button>
        </div>
      </div>
    }
  `,
})
export class DuplicateMerge {
  protected readonly LINES = LINES;
  protected readonly FIRST = FIRST;
  protected readonly keep = signal(FIRST);
  protected readonly done = signal(false);
  protected readonly kept = computed(() =>
    LINES.map((one) => ({
      ...one,
      value: one[(this.keep()[one.id] ?? 'a') as 'a' | 'b'],
    }))
  );
  protected readonly text = computed(() =>
    this.kept()
      .map(({ value }) => value)
      .join(', ')
  );
  protected readonly onChange = (id: string, next: string) => {
    this.keep.set({ ...this.keep(), [id]: next });
  };
}
