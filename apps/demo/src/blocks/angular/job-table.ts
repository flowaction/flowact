import { Component, computed, effect, signal } from '@angular/core';
import {
  Badge,
  Button,
  Progress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
} from '@flowact/ui-angular';

interface Job {
  readonly name: string;
  readonly state: 'running' | 'waiting' | 'done' | 'failed' | 'stopped';
  readonly done: number;
  readonly note?: string;
}
const FIRST: readonly Job[] = [
  { name: 'Export of 2026', state: 'running', done: 35 },
  {
    name: 'Import customers',
    state: 'failed',
    done: 62,
    note: 'Line 214 has no email',
  },
  { name: 'Send the invoices', state: 'waiting', done: 0 },
  { name: 'Nightly copy', state: 'done', done: 100 },
];
const LOOK = {
  running: ['Running', 'info'],
  waiting: ['Waiting', 'warning'],
  done: ['Done', 'success'],
  failed: ['Failed', 'danger'],
  stopped: ['Stopped', 'warning'],
} as const;

/** Long work on a server: how far each job is, what went wrong, and a second try. */
@Component({
  selector: 'app-job-table',
  imports: [
    Badge,
    Button,
    Progress,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
  ],
  template: `
    <div fsTableScroll label="Jobs">
      <table fsTable style="white-space: nowrap">
        <thead fsTableHeader>
          <tr fsTableRow>
            <th fsTableHead>Job</th>
            <th fsTableHead>State</th>
            <th fsTableHead>How far</th>
            <th fsTableHead align="end">Action</th>
          </tr>
        </thead>
        <tbody fsTableBody>
          @for (row of jobs(); track row.name) {
            <tr fsTableRow>
              <td fsTableCell>
                <div fsStack [gap]="0">
                  {{ row.name }}
                  @if (row.note) {
                    <p fsText size="sm" tone="muted">{{ row.note }}</p>
                  }
                </div>
              </td>
              <td fsTableCell>
                <span fsBadge size="sm" [tone]="LOOK[row.state][1]">
                  {{ LOOK[row.state][0] }}
                </span>
              </td>
              <td fsTableCell>
                <div style="inline-size: 150px">
                  <fs-progress
                    label="How far {{ row.name }} is"
                    hideLabel
                    size="sm"
                    [value]="row.done"
                    [tone]="
                      row.state === 'failed'
                        ? 'danger'
                        : row.state === 'done'
                          ? 'success'
                          : 'primary'
                    "
                  />
                </div>
              </td>
              <td fsTableCell align="end">
                @if (row.state === 'running' || row.state === 'waiting') {
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    (press)="put(row.name, { state: 'stopped' })"
                    [attr.aria-label]="'Stop ' + row.name"
                  >
                    Stop
                  </button>
                } @else {
                  <button
                    fsButton
                    size="sm"
                    (press)="put(row.name, { state: 'waiting', done: 0 })"
                    [attr.aria-label]="'Run again: ' + row.name"
                  >
                    Run again
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class JobTable {
  protected readonly LOOK = LOOK;
  protected readonly jobs = signal(FIRST);
  protected readonly busy = computed(() =>
    this.jobs().some(({ state }) => state === 'running' || state === 'waiting')
  );
  protected readonly put = (name: string, next: Partial<Job>) => {
    this.jobs.set(
      this.jobs().map((job) =>
        job.name === name
          ? { name: job.name, state: job.state, done: job.done, ...next }
          : job
      )
    );
  };

  constructor() {
    // Stands in for the news from your server: the running job moves on, and the next one starts after it.
    effect((onCleanup) => {
      if (!this.busy()) return;
      const timer = setInterval(() => {
        this.jobs.update((all) => {
          const at = all.findIndex(({ state }) => state === 'running');
          const next = at < 0 ? all.findIndex(({ state }) => state === 'waiting') : at;
          return all.map((job, i) =>
            i !== next
              ? job
              : job.done >= 95
                ? { ...job, state: 'done', done: 100 }
                : { ...job, state: 'running', done: job.done + 5 }
          );
        });
      }, 900);
      onCleanup(() => clearInterval(timer));
    });
  }
}
