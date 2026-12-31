import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Stack,
  Text,
} from '@flowact/ui-angular';

const DAY = 86_400_000;
const LAST = Date.UTC(2027, 0, 19);
const text = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
const SERVICES: readonly {
  name: string;
  bad: Readonly<Record<number, readonly [number, string]>>;
}[] = [
  { name: 'Website', bad: { 41: [12, 'Pages were slow'] } },
  {
    name: 'Sign in',
    bad: { 18: [95, 'Nobody could sign in'], 41: [20, 'Some codes came late'] },
  },
  { name: 'Files', bad: { 59: [35, 'Uploads stop now and then'] } },
];
const DAYS = Array.from({ length: 60 }, (_, i) => i);
const when = (i: number) => text.format(LAST - (59 - i) * DAY);

/** Is it up? Each service with its last sixty days, and what happened on a bad one. */
@Component({
  selector: 'app-status-monitor',
  imports: [Badge, Card, CardContent, CardHeader, CardTitle, Stack, Text],
  template: `
    <div fsCard style="max-inline-size: 720px; margin-inline: auto">
      <div fsCardHeader>
        <div fsStack direction="row" [gap]="2" align="center" justify="between" wrap>
          <h3 fsCardTitle>Services</h3>
          <span fsBadge [tone]="now.length ? 'warning' : 'success'">{{ text }}</span>
        </div>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="5">
          @for (row of rows(); track row.name) {
            <div fsStack [gap]="2">
              <div fsStack direction="row" justify="between" [gap]="2">
                <p fsText weight="medium">{{ row.name }}</p>
                <p fsText size="sm" tone="muted">
                  {{ (100 - (row.lost / (60 * 1440)) * 100).toFixed(2) }}% of 60 days
                </p>
              </div>
              <div
                role="group"
                [attr.aria-label]="'' + row.name + ', by day'"
                style="display: flex; gap: 2px; block-size: 30px"
              >
                @for (i of DAYS; track i) {
                  @if (row.bad[i]) {
                    <button
                      type="button"
                      [attr.aria-pressed]="row.shown === i"
                      [attr.aria-label]="
                        '' + when(i) + ', ' + row.bad[i][0] + ' minutes of trouble'
                      "
                      (click)="
                        open.set(
                          row.shown === i ? undefined : { name: row.name, day: i }
                        )
                      "
                      style="flex: 2 1 0; min-inline-size: 0; padding: 0; border: 0; border-radius: 2px; cursor: pointer"
                      [style.background]="
                        row.bad[i][0] > 60 ? 'var(--fs-danger)' : 'var(--fs-warning)'
                      "
                    ></button>
                  } @else {
                    <span
                      aria-hidden="true"
                      style="flex: 1 1 0; min-inline-size: 0; border-radius: 2px; background: var(--fs-success); opacity: 0.65"
                    ></span>
                  }
                }
              </div>
              <p fsText size="sm" tone="muted" role="status">
                {{ shown(row.note!, row.shown, row.bad) }}
              </p>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class StatusMonitor {
  protected readonly DAYS = DAYS;
  protected readonly when = when;
  protected readonly open = signal<{ name: string; day: number } | undefined>(
    undefined
  );
  protected readonly now = SERVICES.filter(({ bad }) => bad[59]);
  protected readonly rows = computed(() =>
    SERVICES.map(({ name, bad }) => {
      const lost = Object.values(bad).reduce((sum, [minutes]) => sum + minutes, 0);
      const shown = this.open()?.name === name ? this.open()!.day : undefined;
      return {
        name,
        bad,
        lost,
        shown,
        note: shown === undefined ? undefined : bad[shown],
      };
    })
  );
  protected readonly text = this.now.length
    ? `${this.now.map(({ name }) => name).join(', ')} has trouble`
    : 'All of them work';
  protected readonly shown = (
    note: readonly [number, string],
    shown: number | undefined,
    bad: Readonly<Record<number, readonly [number, string]>>
  ) =>
    note
      ? `${when(shown!)}: ${note[1]}, for ${note[0]} minutes.`
      : `${Object.keys(bad).length === 1 ? 'One day' : `${Object.keys(bad).length} days`} with trouble. Press it to read more.`;
}
