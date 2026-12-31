import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Columns,
  NumberInput,
  Stack,
  Text,
  toast,
  ToggleGroup,
} from '@flowact/ui-angular';

const PLANS = [
  { name: 'Small', price: 0, max: 3, has: ['One project', 'Files up to 1 GB'] },
  {
    name: 'Team',
    price: 9,
    max: 50,
    has: ['Every project', 'Files up to 100 GB', 'Load of each person'],
  },
  {
    name: 'Company',
    price: 16,
    max: Infinity,
    has: ['Everything in Team', 'Roles and rights', 'Sign in with your own accounts'],
  },
];
const PAY = [
  { value: 'month', label: 'By month' },
  { value: 'year', label: 'By year' },
];

/** Three plans for a team: by month or by year, for as many people as you are. */
@Component({
  selector: 'app-plan-choice',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Columns,
    NumberInput,
    Stack,
    Text,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="5">
      <div fsStack direction="row" [gap]="3" align="center" wrap>
        <fs-toggle-group
          label="How you pay"
          [items]="PAY"
          [value]="[pay()]"
          (valueChange)="howYouPay($event)"
          variant="segmented"
          [emptiable]="false"
        />
        <div style="inline-size: 150px">
          <fs-number-input
            [min]="1"
            [max]="500"
            suffix="people"
            [value]="people()"
            (valueChange)="people.set($event ?? 1)"
            [aria]="{ 'aria-label': 'People' }"
          />
        </div>
        @if (pay() === 'year') {
          <span fsBadge tone="success">A fifth less by year</span>
        }
      </div>
      <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
        @for (row of PLANS; track row.name) {
          <div
            fsCard
            [style.outline]="row.name === mine() ? '2px solid var(--fs-primary)' : null"
          >
            <div fsCardHeader>
              <h3 fsCardTitle>{{ row.name }}</h3>
              <p fsCardDescription>{{ text(row.max) }}</p>
            </div>
            <div fsCardContent>
              <div fsStack [gap]="4">
                <div fsStack direction="row" [gap]="2" align="baseline">
                  <strong fsText size="lg" weight="bold">€{{ sum(row.price) }}</strong>
                  <p fsText tone="muted" size="sm">a month</p>
                </div>
                <ul style="margin: 0; padding-inline-start: 18px; min-block-size: 78px">
                  @for (one of row.has; track one) {
                    <li>{{ one }}</li>
                  }
                </ul>
                <button
                  fsButton
                  [variant]="row.name === mine() ? 'secondary' : 'primary'"
                  [disabled]="row.name === mine() || people() > row.max"
                  (press)="
                    mine.set(row.name); toast.success('You are on ' + row.name + ' now')
                  "
                >
                  {{
                    row.name === mine()
                      ? 'Your plan'
                      : people() > row.max
                        ? 'Too small for you'
                        : 'Change to ' + row.name
                  }}
                </button>
              </div>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class PlanChoice {
  protected readonly PAY = PAY;
  protected readonly PLANS = PLANS;
  protected readonly toast = toast;
  protected readonly pay = signal('year');
  protected readonly people = signal(8);
  protected readonly mine = signal('Team');
  protected readonly sum = (price: number) =>
    Math.round(price * this.people() * (this.pay() === 'year' ? 0.8 : 1));
  protected readonly howYouPay = ([next]: string[]) => {
    if (next) this.pay.set(next);
  };
  protected readonly text = (max: number) =>
    max === Infinity ? 'As many people as you like' : `Up to ${max} people`;
}
