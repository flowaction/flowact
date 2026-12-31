import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
} from '@flowact/ui-angular';
import { euros } from './orders.ts';

const TEAMS = [
  { name: 'North', goal: 42_000, now: 45_300 },
  { name: 'South', goal: 38_000, now: 30_100 },
  { name: 'East', goal: 25_000, now: 24_200 },
  { name: 'West', goal: 18_000, now: 9400 },
];
const MOST = 50_000;
const tone = (share: number) =>
  share >= 1 ? 'success' : share >= 0.75 ? 'warning' : 'danger';

/** What was planned and what came of it, for each team, with a bar that shows the goal. */
@Component({
  selector: 'app-target-table',
  imports: [
    Badge,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
  ],
  template: `
    <div fsStack [gap]="3">
      <fs-switch label="Only those below the goal" [(checked)]="only" />
      <div fsTableScroll label="Goals by team">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Team</th>
              <th fsTableHead align="end">Sales</th>
              <th fsTableHead style="inline-size: 40%; min-inline-size: 180px">
                Against the goal
              </th>
              <th fsTableHead align="end">Goal</th>
              <th fsTableHead align="end">Reached</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of shown(); track row.name) {
              <tr fsTableRow>
                <td fsTableCell>{{ row.name }}</td>
                <td fsTableCell align="end">{{ euros(row.now) }}</td>
                <td fsTableCell>
                  <div
                    role="img"
                    [attr.aria-label]="'' + euros(row.now) + ' of ' + euros(row.goal)"
                    style="position: relative; block-size: 16px; border-radius: 3px; background: var(--fs-item-active-bg)"
                  >
                    <div
                      style="position: absolute; inset-block: 4px; inset-inline-start: 0"
                      [style.inline-size]="'' + (row.now / MOST) * 100 + '%'"
                      [style.background]="
                        'var(--fs-' + (row.now < row.goal ? 'primary' : 'success') + ')'
                      "
                    ></div>
                    <div
                      style="position: absolute; inset-block: 0; border-inline-start: 3px solid var(--fs-fg)"
                      [style.inset-inline-start]="'' + (row.goal / MOST) * 100 + '%'"
                    ></div>
                  </div>
                </td>
                <td fsTableCell align="end">{{ euros(row.goal) }}</td>
                <td fsTableCell align="end">
                  <span fsBadge size="sm" [tone]="tone(row.now / row.goal)">
                    {{ text(row.now, row.goal) }}%
                  </span>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class TargetTable {
  protected readonly euros = euros;
  protected readonly MOST = MOST;
  protected readonly tone = tone;
  protected readonly only = signal(false);
  protected readonly shown = computed(() =>
    TEAMS.filter(({ goal, now }) => !this.only() || now < goal).sort(
      (a, b) => b.now / b.goal - a.now / a.goal
    )
  );
  protected readonly text = (now: number, goal: number) =>
    Math.round((now / goal) * 100);
}
