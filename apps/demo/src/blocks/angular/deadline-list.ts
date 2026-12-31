import { Component, computed, signal } from '@angular/core';
import { Badge, Button, Stack, Text } from '@flowact/ui-angular';

const TASKS = [
  { id: 'glass', name: 'Install the glass', done: 28, due: 30 },
  { id: 'heating', name: 'Connect the heating', done: 26, due: 26 },
  { id: 'lights', name: 'Hang the lights', done: 33, due: 31 },
  { id: 'check', name: 'Final check', done: 36, due: 41 },
];
const FROM = 18,
  TO = 44;
const text = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const day = (n: number) => text.format(Date.UTC(2027, 0, n));
const left = (n: number) => `${((n - FROM) / (TO - FROM)) * 100}%`;

/** Promised days against the day each task is really done, with what is left between. */
@Component({
  selector: 'app-deadline-list',
  imports: [Badge, Button, Stack, Text],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 720px; margin-inline: auto">
      <p fsText role="status" weight="medium">
        {{
          late()
            ? '' + late() + ' of ' + tasks().length + ' end after the promised day'
            : 'All end in time'
        }}
      </p>
      @for (row of tasks(); track row.id) {
        @let room = row.due - row.done;
        <div fsStack [gap]="2">
          <div fsStack direction="row" [gap]="2" align="center" wrap>
            <p fsText weight="medium" style="flex: 1 1 140px">{{ row.name }}</p>
            <span
              fsBadge
              size="sm"
              [tone]="room < 0 ? 'danger' : room < 2 ? 'warning' : 'success'"
            >
              {{
                room < 0
                  ? '' + -room + ' days late'
                  : room
                    ? '' + room + ' days left'
                    : 'No day left'
              }}
            </span>
            <button
              fsButton
              size="sm"
              [attr.aria-label]="'Promise a day later: ' + row.name"
              (press)="aDayLater(row.id, row.due)"
            >
              A day later
            </button>
          </div>
          <div
            role="img"
            [attr.aria-label]="
              'Done ' + day(row.done) + ', promised for ' + day(row.due)
            "
            style="position: relative; block-size: 14px; border-radius: 4px; background: var(--fs-item-active-bg)"
          >
            <div
              style="position: absolute; inset-block: 3px; inset-inline-start: 0; border-radius: 4px"
              [style.inline-size]="left(row.done)"
              [style.background]="room < 0 ? 'var(--fs-danger)' : 'var(--fs-primary)'"
            ></div>
            <div
              style="position: absolute; inset-block: -3px; border-inline-start: 3px solid var(--fs-fg)"
              [style.inset-inline-start]="left(row.due)"
            ></div>
          </div>
          <p fsText size="sm" tone="muted">
            Done {{ day(row.done) }}, promised for {{ day(row.due) }}
          </p>
        </div>
      }
    </div>
  `,
})
export class DeadlineList {
  protected readonly left = left;
  protected readonly day = day;
  protected readonly tasks = signal(TASKS);
  protected readonly late = computed(
    () => this.tasks().filter(({ done, due }) => done > due).length
  );
  protected readonly aDayLater = (id: string, due: number) => {
    this.tasks.set(
      this.tasks().map((one) => (one.id === id ? { ...one, due: due + 1 } : one))
    );
  };
}
