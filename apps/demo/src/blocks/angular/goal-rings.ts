import { Component, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  ProgressCircle,
  Stack,
  Text,
} from '@flowact/ui-angular';

const GOALS = [
  { name: 'New customers', now: 34, goal: 40 },
  { name: 'Visits', now: 118, goal: 110 },
  { name: 'Offers sent', now: 21, goal: 50 },
];

/** Goals of a month as rings, and what is still missing. */
@Component({
  selector: 'app-goal-rings',
  imports: [Button, Card, CardContent, Column, Columns, ProgressCircle, Stack, Text],
  template: `
    <div fsColumns [columns]="{ base: 1, sm: 3 }" [gap]="3">
      @for (row of goals(); track row.name) {
        @let share = shareOf(row.now, row.goal);
        <div fsColumn>
          <div fsCard>
            <div fsCardContent>
              <div fsStack [gap]="3" align="center">
                <p fsText weight="medium">{{ row.name }}</p>
                <fs-progress-circle
                  [label]="row.name"
                  size="lg"
                  [value]="value(row.now, row.goal)"
                  [max]="row.goal"
                  showValue
                  [formatValue]="() => '' + share + '%'"
                  [tone]="share >= 100 ? 'success' : share < 50 ? 'danger' : 'primary'"
                />
                <p fsText size="sm" tone="muted">
                  {{
                    row.now >= row.goal
                      ? '' + row.now + ' of ' + row.goal + ', done'
                      : '' + (row.goal - row.now) + ' to go'
                  }}
                </p>
                <div fsStack direction="row" [gap]="2">
                  <button
                    fsButton
                    size="sm"
                    [attr.aria-label]="'Lower the goal of ' + row.name"
                    [disabled]="row.goal <= 10"
                    (press)="lower(row.name, row.goal)"
                  >
                    Lower
                  </button>
                  <button
                    fsButton
                    size="sm"
                    [attr.aria-label]="'Raise the goal of ' + row.name"
                    (press)="raise(row.name, row.goal)"
                  >
                    Raise
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class GoalRings {
  protected readonly goals = signal(GOALS);
  protected readonly shareOf = (now: number, goal: number) =>
    Math.round((now / goal) * 100);
  protected readonly value = (now: number, goal: number) => Math.min(now, goal);
  protected readonly lower = (name: string, goal: number) => {
    this.goals.set(
      this.goals().map((one) => (one.name === name ? { ...one, goal: goal - 10 } : one))
    );
  };
  protected readonly raise = (name: string, goal: number) => {
    this.goals.set(
      this.goals().map((one) => (one.name === name ? { ...one, goal: goal + 10 } : one))
    );
  };
}
