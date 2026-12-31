import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Slider,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from '@flowact/ui-angular';

const CHAIN = [
  { name: 'Install the glass', end: 28, owner: 'Kenji Arai' },
  { name: 'Hang the lights', end: 33, owner: 'Ines Moreau' },
  { name: 'Final check', end: 36, owner: 'Hana Seo' },
  { name: 'Hand over', end: 36, owner: 'Hana Seo' },
];
const PROMISED = 38;
const text = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const day = (n: number) => text.format(Date.UTC(2027, 0, n));

/** Before a task moves, see everything that would move with it. */
@Component({
  selector: 'app-what-if',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Button,
    Slider,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    Text,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 640px; margin-inline: auto">
      <div fsStack [gap]="2">
        <p fsText weight="medium">
          What if the glass comes {{ days() }} {{ days() === 1 ? 'day' : 'days' }} late?
        </p>
        <fs-slider
          [min]="0"
          [max]="7"
          [marks]="[0, 7]"
          [(value)]="days"
          [aria]="{ 'aria-label': 'Days late' }"
        />
      </div>
      <table fsTable>
        <thead fsTableHeader>
          <tr fsTableRow>
            <th fsTableHead>Task</th>
            <th fsTableHead align="end">Ends</th>
            <th fsTableHead align="end">Would end</th>
          </tr>
        </thead>
        <tbody fsTableBody>
          @for (row of CHAIN; track row.name) {
            <tr fsTableRow>
              <td fsTableCell>
                <div fsStack [gap]="0">
                  {{ row.name }}
                  <p fsText size="sm" tone="muted">{{ row.owner }}</p>
                </div>
              </td>
              <td fsTableCell align="end">{{ day(row.end + kept()) }}</td>
              <td fsTableCell align="end">
                @if (days()) {
                  <strong>{{ day(row.end + kept() + days()) }}</strong>
                } @else {
                  {{ day(row.end + kept() + days()) }}
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
      <div fsAlert [tone]="late() > 0 ? 'danger' : 'success'" live="polite">
        <div fsAlertTitle>
          {{
            late() > 0
              ? '' +
                late() +
                ' ' +
                (late() === 1 ? 'day' : 'days') +
                ' after the promised day'
              : 'The promised day holds'
          }}
        </div>
        <div fsAlertDescription>Hand over is promised for {{ day(PROMISED) }}.</div>
      </div>
      <div fsStack direction="row" [gap]="2" justify="end">
        <button fsButton [disabled]="!kept()" (press)="kept.set(0)">Undo</button>
        <button
          fsButton
          variant="primary"
          [disabled]="!days()"
          (press)="kept.set(kept() + days()); days.set(0)"
        >
          Move all four
        </button>
      </div>
    </div>
  `,
})
export class WhatIf {
  protected readonly CHAIN = CHAIN;
  protected readonly day = day;
  protected readonly PROMISED = PROMISED;
  protected readonly days = signal(3);
  protected readonly kept = signal(0);
  protected readonly late = computed(
    () => CHAIN.at(-1)!.end + this.kept() + this.days() - PROMISED
  );
}
