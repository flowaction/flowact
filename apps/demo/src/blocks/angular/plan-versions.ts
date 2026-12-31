import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Dialog,
  Field,
  Form,
  Input,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  Trigger,
  type FormValues,
} from '@flowact/ui-angular';
import { euros } from './orders.ts';

const FIRST = [
  {
    id: 1,
    name: 'As agreed',
    when: 'January 4',
    end: 'February 5',
    cost: 31_200,
    tasks: 9,
  },
  {
    id: 2,
    name: 'With a crane',
    when: 'January 12',
    end: 'February 1',
    cost: 33_100,
    tasks: 10,
  },
  {
    id: 3,
    name: 'Without Saturdays',
    when: 'January 15',
    end: 'February 12',
    cost: 29_800,
    tasks: 9,
  },
];

/** Kept versions of a plan: what each one ends on and costs, and which one counts. */
@Component({
  selector: 'app-plan-versions',
  imports: [
    Badge,
    Button,
    Dialog,
    Field,
    Form,
    Input,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText role="status">{{ now().name }} counts. It ends on {{ now().end }}.</p>
        <button fsButton [fsTrigger]="dialog">Keep this version</button>
        <fs-dialog #dialog title="Keep the plan as it is" size="sm" [(open)]="naming">
          @if (naming()) {
            <form fsForm [onSubmit]="submit">
              <div fsStack [gap]="4">
                <fs-field label="Name" name="name" required><input fsInput /></fs-field>
                <button fsButton type="submit" variant="primary">Keep it</button>
              </div>
            </form>
          }
        </fs-dialog>
      </div>
      <div fsTableScroll label="Versions of the plan">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Version</th>
              <th fsTableHead>Kept</th>
              <th fsTableHead>Ends</th>
              <th fsTableHead align="end">Tasks</th>
              <th fsTableHead align="end">Costs</th>
              <th fsTableHead align="end">Action</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of plans(); track row.id) {
              <tr fsTableRow>
                <td fsTableCell>{{ row.name }}</td>
                <td fsTableCell>{{ row.when }}</td>
                <td fsTableCell>{{ row.end }}</td>
                <td fsTableCell align="end">{{ row.tasks }}</td>
                <td fsTableCell align="end">
                  {{ euros(row.cost) }}
                  @if (row.id !== counts() && row.cost !== now().cost) {
                    <span fsText size="sm" tone="muted">
                      ({{ row.cost > now().cost ? '+' : '-' }}{{ text(row.cost) }})
                    </span>
                  }
                </td>
                <td fsTableCell align="end">
                  @if (row.id === counts()) {
                    <span fsBadge tone="success">Counts</span>
                  } @else {
                    <button
                      fsButton
                      size="sm"
                      [attr.aria-label]="'Use this one: ' + row.name"
                      (press)="counts.set(row.id)"
                    >
                      Use this one
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class PlanVersions {
  protected readonly euros = euros;
  protected readonly plans = signal(FIRST);
  protected readonly counts = signal(1);
  protected readonly naming = signal(false);
  protected readonly now = computed(() =>
    this.plans().find(({ id }) => id === this.counts())!
  );
  protected readonly submit = ({ name }: FormValues) => {
    this.plans.set([
      ...this.plans(),
      { ...this.now(), id: this.plans().length + 1, name: String(name), when: 'Today' },
    ]);
    this.naming.set(false);
  };
  protected readonly text = (cost: number) => euros(Math.abs(cost - this.now().cost));
}
