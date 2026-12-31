import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  Stack,
  Text,
} from '@flowact/ui-angular';

const TASKS = [
  { id: 1, name: 'Install the glass', was: [0, 6], is: [0, 6], why: '' },
  {
    id: 2,
    name: 'Connect the heating',
    was: [0, 4],
    is: [2, 6],
    why: 'Ruth is away on Monday',
  },
  {
    id: 3,
    name: 'Hang the lights',
    was: [6, 9],
    is: [4, 7],
    why: 'Can start in the west bay',
  },
  { id: 4, name: 'Final check', was: [9, 12], is: [7, 10], why: 'Follows the lights' },
] as const;
const DAYS = 12;

/** The assistant proposes a change to a plan. Before and after stand on one line of time. */
@Component({
  selector: 'app-plan-proposal',
  imports: [
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    Checkbox,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 680px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>Two days earlier, with the same people</h3>
        <p fsCardDescription>Take what you like. Nothing has moved yet.</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          @for (row of TASKS; track row.id) {
            @let moves = row.was[0] !== row.is[0];
            @let on = taken().includes(row.id);
            <div fsStack [gap]="1">
              <div fsStack direction="row" [gap]="2" align="center" justify="between">
                @if (moves) {
                  <fs-checkbox
                    [label]="row.name"
                    [disabled]="said()"
                    [checked]="on"
                    (checkedChange)="onChange(row.id, $event)"
                  />
                } @else {
                  <p fsText>{{ row.name }}</p>
                }
                <p fsText size="sm" tone="muted">{{ row.why || 'Stays' }}</p>
              </div>
              <div
                role="img"
                [attr.aria-label]="
                  on && moves
                    ? 'Day ' + (row.was[0] + 1) + ' becomes day ' + (row.is[0] + 1)
                    : 'Starts on day ' + (row.was[0] + 1)
                "
                style="position: relative; block-size: 18px; background: var(--fs-item-active-bg); border-radius: 3px"
              >
                @if (on && moves) {
                  <div
                    style="border-radius: 3px; inset-block: 2px; border: 1px dashed var(--fs-muted-fg); box-sizing: border-box"
                    [style.position]="positionOf"
                    [style.inset-inline-start]="'' + (row.was[0] / DAYS) * 100 + '%'"
                    [style.inline-size]="
                      '' + ((row.was[1] - row.was[0]) / DAYS) * 100 + '%'
                    "
                  ></div>
                }
                <div
                  style="border-radius: 3px; inset-block: 5px; background: var(--fs-primary)"
                  [style.position]="positionOf"
                  [style.inset-inline-start]="
                    '' + ((on ? row.is : row.was)[0] / DAYS) * 100 + '%'
                  "
                  [style.inline-size]="
                    '' +
                    (((on ? row.is : row.was)[1] - (on ? row.is : row.was)[0]) / DAYS) *
                      100 +
                    '%'
                  "
                ></div>
              </div>
            </div>
          }
        </div>
      </div>
      <div fsCardFooter style="gap: 8px; flex-wrap: wrap; align-items: center">
        <p fsText role="status" style="margin-inline-end: auto">
          {{ said() ? 'Moved. ' : ''
          }}{{
            end() < DAYS
              ? 'Done ' +
                (DAYS - end()) +
                ' ' +
                (DAYS - end() === 1 ? 'day' : 'days') +
                ' earlier'
              : 'Done on the same day'
          }}
        </p>
        @if (said()) {
          <button fsButton (press)="said.set(false)">Undo</button>
        } @else {
          <button
            fsButton
            variant="primary"
            [disabled]="!taken().length"
            (press)="said.set(true)"
          >
            Move {{ taken().length }} {{ taken().length === 1 ? 'task' : 'tasks' }}
          </button>
        }
      </div>
    </div>
  `,
})
export class PlanProposal {
  protected readonly TASKS = TASKS;
  protected readonly DAYS = DAYS;
  protected readonly taken = signal<readonly number[]>([2, 3, 4]);
  protected readonly said = signal(false);
  protected readonly end = computed(() =>
    Math.max(
      ...TASKS.map((one) => (this.taken().includes(one.id) ? one.is : one.was)[1])
    )
  );
  protected readonly onChange = (id: 3 | 2 | 1 | 4, next: boolean) => {
    this.taken.set(
      next ? [...this.taken(), id] : this.taken().filter((one) => one !== id)
    );
  };
  protected readonly positionOf = 'absolute' as const;
}
