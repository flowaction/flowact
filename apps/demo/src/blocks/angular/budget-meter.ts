import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Progress,
  Stack,
  Stat,
  StatDescription,
  StatLabel,
  StatValue,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';
import { euros } from './orders.ts';

const PARTS = [
  { name: 'Glass', plan: 12_600, spent: 12_600, promised: 0 },
  { name: 'Work', plan: 9400, spent: 4200, promised: 3100 },
  { name: 'Heating', plan: 7400, spent: 5100, promised: 3000 },
  { name: 'Lights', plan: 2600, spent: 0, promised: 1900 },
];
const COUNTS = [
  { value: 'spent', label: 'Spent' },
  { value: 'both', label: 'With promised' },
];

/** What is spent, what is promised, and what is left of a budget, for each part of it. */
@Component({
  selector: 'app-budget-meter',
  imports: [
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Progress,
    Stack,
    Stat,
    StatDescription,
    StatLabel,
    StatValue,
    Text,
    ToggleGroup,
  ],
  template: `
    <div fsCard style="max-inline-size: 560px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Budget</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="5">
          <div fsStack direction="row" [gap]="3" align="start" justify="between" wrap>
            <dl fsStat size="lg">
              <dt fsStatLabel>Left</dt>
              <dd fsStatValue>{{ euros(plan - all()) }}</dd>
              <dd fsStatDescription>of {{ euros(plan) }}</dd>
            </dl>
            <fs-toggle-group
              label="Count"
              size="sm"
              [items]="COUNTS"
              [value]="[count()]"
              (valueChange)="onChange($event)"
              variant="segmented"
              [emptiable]="false"
            />
          </div>
          @for (part of PARTS; track part.name) {
            @let over = used(part) - part.plan;
            <div fsStack [gap]="2">
              <div fsStack direction="row" [gap]="2" align="center">
                <p fsText weight="medium" style="flex: 1">{{ part.name }}</p>
                @if (over > 0) {
                  <span fsBadge size="sm" tone="danger">{{ euros(over) }} over</span>
                }
                <p fsText size="sm" tone="muted">
                  {{ euros(used(part)) }} of {{ euros(part.plan) }}
                </p>
              </div>
              <fs-progress
                label="{{ part.name }}, used"
                hideLabel
                size="sm"
                [tone]="
                  over > 0
                    ? 'danger'
                    : used(part) > part.plan * 0.9
                      ? 'warning'
                      : 'primary'
                "
                [value]="value(part)"
                [max]="part.plan"
              />
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class BudgetMeter {
  protected readonly euros = euros;
  protected readonly COUNTS = COUNTS;
  protected readonly PARTS = PARTS;
  protected readonly count = signal('both');
  protected readonly used = ({
    spent,
    promised,
  }: {
    spent: number;
    promised: number;
  }) => spent + (this.count() === 'both' ? promised : 0);
  protected readonly plan = PARTS.reduce((sum, one) => sum + one.plan, 0);
  protected readonly all = computed(() =>
    PARTS.reduce((sum, one) => sum + this.used(one), 0)
  );
  protected readonly onChange = ([next]: string[]) => {
    if (next) this.count.set(next);
  };
  protected readonly value = (part: {
    name: string;
    plan: number;
    spent: number;
    promised: number;
  }) => Math.min(this.used(part), part.plan);
}
