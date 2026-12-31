import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertTitle,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Stack,
  Stat,
  StatLabel,
  StatValue,
  Text,
} from '@flowact/ui-angular';
import { euros } from './orders.ts';

const ITEMS = [
  { id: 1, what: 'Clara Mendes, invoice 014', sum: 12_600, day: 'January 21' },
  { id: 2, what: 'Porto Glass', sum: -8200, day: 'January 22' },
  { id: 3, what: 'Wages', sum: -9400, day: 'January 29' },
  { id: 4, what: 'Oscar Lind, invoice 011', sum: 3100, day: 'January 30' },
];
const NOW = 7850;

/** What is in the account, what comes in and goes out, and what is left at the end. */
@Component({
  selector: 'app-balance-card',
  imports: [
    Alert,
    AlertTitle,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Checkbox,
    Stack,
    Stat,
    StatLabel,
    StatValue,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 560px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>The account until February</h3>
        <p fsCardDescription>Take a line out to see what happens without it.</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack direction="row" [gap]="6" wrap>
            <dl fsStat>
              <dt fsStatLabel>Today</dt>
              <dd fsStatValue>{{ euros(NOW) }}</dd>
            </dl>
            <dl fsStat>
              <dt fsStatLabel>On January 31</dt>
              <dd fsStatValue>{{ euros(after(ITEMS.length)) }}</dd>
            </dl>
          </div>
          @for (row of rows(); track row.id) {
            <div fsStack direction="row" [gap]="3" align="center">
              <fs-checkbox
                [checked]="row.on"
                (checkedChange)="count(row.id, $event)"
                [aria]="{ 'aria-label': 'Count ' + row.what }"
              />
              <div fsStack [gap]="0" style="flex: 1; min-inline-size: 0">
                <p fsText>{{ row.what }}</p>
                <p fsText size="sm" tone="muted">{{ row.day }}</p>
              </div>
              <div fsStack [gap]="0" align="end">
                <p fsText weight="medium">
                  {{ row.sum > 0 ? '+' : '' }}{{ euros(row.sum) }}
                </p>
                <p fsText size="sm" [tone]="row.left < 0 ? 'danger' : 'muted'">
                  {{ euros(row.left) }} left
                </p>
              </div>
            </div>
          }
          <div fsAlert [tone]="least() < 0 ? 'danger' : 'success'" live="polite">
            <div fsAlertTitle>
              {{
                least() < 0
                  ? 'At one point ' + euros(-least()) + ' are missing'
                  : 'There is always enough'
              }}
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class BalanceCard {
  protected readonly euros = euros;
  protected readonly NOW = NOW;
  protected readonly ITEMS = ITEMS;
  protected readonly off = signal<readonly number[]>([]);
  protected readonly after = (i: number) =>
    ITEMS.slice(0, i + 1).reduce(
      (all, one) => all + (this.off().includes(one.id) ? 0 : one.sum),
      NOW
    );
  protected readonly rows = computed(() =>
    ITEMS.map((one, i) => ({
      ...one,
      on: !this.off().includes(one.id),
      left: this.after(i),
    }))
  );
  protected readonly least = computed(() =>
    Math.min(...this.rows().map((one) => one.left))
  );
  protected readonly count = (id: number, next: boolean) => {
    this.off.set(next ? this.off().filter((one) => one !== id) : [...this.off(), id]);
  };
}
