import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const PROJECTS = [
  {
    name: 'Greenhouse retrofit',
    lead: 'Hana Seo',
    from: 0.3,
    to: 1.9,
    done: 55,
    state: 'On time',
  },
  {
    name: 'Pier 3 repair',
    lead: 'Ola Berg',
    from: 0.8,
    to: 2.4,
    done: 20,
    state: 'At risk',
  },
  {
    name: 'West side doors',
    lead: 'Kenji Arai',
    from: 1.5,
    to: 3.8,
    done: 5,
    state: 'On time',
  },
  {
    name: 'Old mill heating',
    lead: 'Ruth Okafor',
    from: 0,
    to: 3.1,
    done: 30,
    state: 'Late',
  },
  {
    name: 'Harbor lights',
    lead: 'Ines Moreau',
    from: 3.2,
    to: 5.6,
    done: 0,
    state: 'On time',
  },
] as const;
const TONE = { 'On time': 'success', 'At risk': 'warning', Late: 'danger' } as const;
const STATES = ['All', 'On time', 'At risk', 'Late'].map((value) => ({
  value,
  label: value,
}));
const TODAY = 0.6;

/** All projects on one page: how each is doing, on one line of time. */
@Component({
  selector: 'app-portfolio-plan',
  imports: [
    Badge,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText size="sm" tone="muted" role="status">
          {{ shown().length }} of {{ PROJECTS.length }} projects
        </p>
        <fs-toggle-group
          label="State"
          size="sm"
          [items]="STATES"
          [value]="[status()]"
          (valueChange)="state($event)"
          variant="segmented"
          [emptiable]="false"
        />
      </div>
      <div fsTableScroll label="Projects">
        <table fsTable style="min-inline-size: 680px">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead style="inline-size: 170px">Project</th>
              <th fsTableHead>
                <div
                  style="display: grid"
                  [style.grid-template-columns]="'repeat(' + MONTHS.length + ', 1fr)'"
                >
                  @for (month of MONTHS; track month) {
                    <span>{{ month }}</span>
                  }
                </div>
              </th>
              <th fsTableHead style="inline-size: 90px">State</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of shown(); track row.name) {
              <tr fsTableRow>
                <td fsTableCell>
                  <div fsStack [gap]="0">
                    <p fsText weight="medium">{{ row.name }}</p>
                    <p fsText size="sm" tone="muted">{{ row.lead }}</p>
                  </div>
                </td>
                <td fsTableCell>
                  <div style="position: relative; block-size: 22px">
                    <div
                      style="position: absolute; inset-block: -8px; border-inline-start: 1px solid var(--fs-danger)"
                      [style.inset-inline-start]="
                        '' + (TODAY / MONTHS.length) * 100 + '%'
                      "
                    ></div>
                    <div
                      role="img"
                      [attr.aria-label]="'' + row.done + '% done'"
                      style="position: absolute; inset-block: 2px; border-radius: 4px; border: 1px solid var(--fs-primary)"
                      [style.inset-inline-start]="
                        '' + (row.from / MONTHS.length) * 100 + '%'
                      "
                      [style.inline-size]="
                        '' + ((row.to - row.from) / MONTHS.length) * 100 + '%'
                      "
                      [style.background]="
                        'linear-gradient(90deg, color-mix(in oklab, var(--fs-primary) 55%, transparent) ' +
                        row.done +
                        '%, transparent ' +
                        row.done +
                        '%)'
                      "
                    ></div>
                  </div>
                </td>
                <td fsTableCell>
                  <span fsBadge size="sm" [tone]="TONE[row.state]">
                    {{ row.state }}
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
export class PortfolioPlan {
  protected readonly PROJECTS = PROJECTS;
  protected readonly STATES = STATES;
  protected readonly MONTHS = MONTHS;
  protected readonly TODAY = TODAY;
  protected readonly TONE = TONE;
  protected readonly status = signal('All');
  protected readonly shown = computed(() =>
    PROJECTS.filter((one) => this.status() === 'All' || one.state === this.status())
  );
  protected readonly state = ([next]: string[]) => {
    if (next) this.status.set(next);
  };
}
