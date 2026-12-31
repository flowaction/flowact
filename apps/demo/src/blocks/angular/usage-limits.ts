import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Progress,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const USE = [
  { id: 'people', name: 'People', used: 18, of: 20, unit: '', price: 8, step: 5 },
  { id: 'space', name: 'Files', used: 96, of: 100, unit: ' GB', price: 5, step: 50 },
  {
    id: 'calls',
    name: 'Calls from your apps',
    used: 31_200,
    of: 100_000,
    unit: '',
    price: 10,
    step: 50_000,
  },
];
const number = new Intl.NumberFormat('en-US');

/** What of the plan is used up, when it starts over, and what more would cost. */
@Component({
  selector: 'app-usage-limits',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    Progress,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 600px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>Your plan this month</h3>
        <p fsCardDescription>It starts over on February 1.</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="5">
          @for (row of USE; track row.id) {
            @let all = row.of + (more()[row.id] ?? 0) * row.step;
            @let share = row.used / all;
            <div fsStack [gap]="2">
              <div fsStack direction="row" [gap]="2" align="center" wrap>
                <p fsText weight="medium" style="flex: 1">{{ row.name }}</p>
                @if (share >= 0.9) {
                  <span fsBadge size="sm" tone="warning">Almost full</span>
                }
                <p fsText size="sm" tone="muted">
                  {{ number.format(row.used) }} of {{ number.format(all)
                  }}{{ row.unit }}
                </p>
              </div>
              <fs-progress
                label="{{ row.name }}, used"
                hideLabel
                size="sm"
                [value]="row.used"
                [max]="all"
                [tone]="share >= 0.9 ? 'warning' : 'primary'"
              />
              <div fsStack direction="row" [gap]="2" justify="end">
                @if (!!more()[row.id]) {
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    [attr.aria-label]="'Less: ' + row.name"
                    (press)="less(row.id)"
                  >
                    Less
                  </button>
                }
                <button
                  fsButton
                  size="sm"
                  [attr.aria-label]="
                    'Add ' + number.format(row.step) + row.unit + ': ' + row.name
                  "
                  (press)="add(row.id)"
                >
                  Add {{ number.format(row.step) }}{{ row.unit }}
                </button>
              </div>
            </div>
          }
        </div>
      </div>
      <div fsCardFooter style="gap: 8px; justify-content: space-between">
        <p fsText role="status">
          {{ cost() ? '€' + cost() + ' more a month' : 'Nothing to pay on top' }}
        </p>
        <button
          fsButton
          variant="primary"
          [disabled]="!cost()"
          (press)="more.set({}); toast.success('Your plan has grown')"
        >
          Buy it
        </button>
      </div>
    </div>
  `,
})
export class UsageLimits {
  protected readonly USE = USE;
  protected readonly number = number;
  protected readonly toast = toast;
  protected readonly more = signal<Readonly<Record<string, number>>>({});
  protected readonly cost = computed(() =>
    USE.reduce((sum, { id, price }) => sum + (this.more()[id] ?? 0) * price, 0)
  );
  protected readonly less = (id: string) => {
    this.more.set({ ...this.more(), [id]: this.more()[id]! - 1 });
  };
  protected readonly add = (id: string) => {
    this.more.set({ ...this.more(), [id]: (this.more()[id] ?? 0) + 1 });
  };
}
