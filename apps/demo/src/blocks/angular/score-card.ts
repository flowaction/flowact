import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Column,
  Columns,
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Progress,
  Rating,
  Stack,
  Text,
} from '@flowact/ui-angular';

const SAID = [
  { who: 'Clara Mendes', stars: 5, text: 'Warm in winter for the first time.' },
  { who: 'Tomas Berg', stars: 4, text: 'Good work, two days later than planned.' },
  { who: 'Priya Nair', stars: 5, text: 'They cleaned up every evening.' },
  { who: 'Oscar Lind', stars: 2, text: 'I had to call three times.' },
];
const COUNTS = [
  { stars: 5, count: 62 },
  { stars: 4, count: 24 },
  { stars: 3, count: 7 },
  { stars: 2, count: 5 },
  { stars: 1, count: 2 },
];
const ALL = COUNTS.reduce((sum, one) => sum + one.count, 0);
const MIDDLE = COUNTS.reduce((sum, one) => sum + one.stars * one.count, 0) / ALL;

/** What people think: the middle, how the stars are spread, and what they wrote. */
@Component({
  selector: 'app-score-card',
  imports: [
    Button,
    Column,
    Columns,
    Item,
    ItemContent,
    ItemDescription,
    ItemTitle,
    Progress,
    Rating,
    Stack,
    Text,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 2 }" [gap]="5">
      <div fsColumn>
        <div fsStack [gap]="3">
          <div fsStack direction="row" [gap]="3" align="center">
            <strong fsText size="lg" weight="bold">{{ MIDDLE.toFixed(1) }}</strong>
            <div fsStack [gap]="0">
              <fs-rating
                [value]="middleOfAllValue"
                [step]="0.5"
                readOnly
                size="sm"
                [aria]="{ 'aria-label': 'Middle of all' }"
              />
              <p fsText size="sm" tone="muted">{{ ALL }} answers</p>
            </div>
          </div>
          @for (row of COUNTS; track row.stars) {
            <button
              fsButton
              [variant]="only() === row.stars ? 'secondary' : 'ghost'"
              [attr.aria-pressed]="only() === row.stars"
              (press)="only.set(only() === row.stars ? undefined : row.stars)"
              style="display: grid; grid-template-columns: 60px 1fr 30px; gap: 10px; align-items: center"
            >
              <span>{{ row.stars }} {{ row.stars === 1 ? 'star' : 'stars' }}</span>
              <span aria-hidden="true">
                <fs-progress
                  label="{{ row.stars }} stars"
                  hideLabel
                  size="sm"
                  [value]="row.count"
                  [max]="ALL"
                />
              </span>
              <span>{{ row.count }}</span>
            </button>
          }
        </div>
      </div>
      <div fsColumn>
        <div fsStack [gap]="3">
          @if (shown().length) {
            @for (row of shown(); track row.who) {
              <div fsItem variant="outline">
                <div fsItemContent>
                  <div fsItemTitle>{{ row.who }}</div>
                  <fs-rating
                    [value]="row.stars"
                    readOnly
                    size="sm"
                    [aria]="{ 'aria-label': 'Stars of ' + row.who }"
                  />
                  <p fsItemDescription>{{ row.text }}</p>
                </div>
              </div>
            }
          } @else {
            <p fsText tone="muted">Nobody wrote a word with {{ only() }} stars.</p>
          }
        </div>
      </div>
    </div>
  `,
})
export class ScoreCard {
  protected readonly MIDDLE = MIDDLE;
  protected readonly ALL = ALL;
  protected readonly COUNTS = COUNTS;
  protected readonly only = signal<number | undefined>(undefined);
  protected readonly shown = computed(() =>
    SAID.filter(({ stars }) => !this.only() || stars === this.only()!)
  );
  protected readonly middleOfAllValue = Math.round(MIDDLE * 2) / 2;
}
