import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  toast,
  type ListEntry,
} from '@flowact/ui-angular';

const FILE = [
  { head: 'Client', rows: ['Clara Mendes', 'Tomas Berg', 'Priya Nair'] },
  {
    head: 'E-mail address',
    rows: ['clara@example.com', 'tomas@example.com', 'priya.example.com'],
  },
  { head: 'Since', rows: ['2024-03-01', '2025-11-20', '2026-06-08'] },
  { head: 'Internal no.', rows: ['4410', '4411', '4412'] },
];
const FIELDS = [
  { value: 'name', label: 'Name' },
  { value: 'mail', label: 'Email' },
  { value: 'since', label: 'Customer since' },
];
const NEEDED = ['name', 'mail'];
const SKIP = { value: '', label: 'Leave it out' };
const wrong = (field: string, text: string) => field === 'mail' && !text.includes('@');

/** Match the columns of a file to your fields, and see the first rows as they will arrive. */
@Component({
  selector: 'app-import-mapping',
  imports: [
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsTableScroll label="Columns of customers.csv">
        <table fsTable size="sm" style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>In the file</th>
              <th fsTableHead>For example</th>
              <th fsTableHead>Goes to</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of FILE; track row.head) {
              <tr fsTableRow>
                <td fsTableCell>
                  <strong>{{ row.head }}</strong>
                </td>
                <td fsTableCell>{{ row.rows[0] }}</td>
                <td fsTableCell>
                  <fs-select
                    aria-label="{{ row.head }} goes to"
                    size="sm"
                    [items]="items(row.head)"
                    [value]="to()[row.head] ?? ''"
                    (valueChange)="onChange(row.head, $event)"
                  />
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (missing().length > 0) {
        <div fsAlert tone="warning">
          <div fsAlertTitle>{{ text() }} has no column yet</div>
          <div fsAlertDescription>Choose the column of the file it comes from.</div>
        </div>
      } @else if (bad() > 0) {
        <div fsAlert>
          <div fsAlertTitle>{{ bad() }} row stays behind</div>
          <div fsAlertDescription>An email without an &#64; cannot be read.</div>
        </div>
      }
      @if (used().length > 0) {
        <div fsTableScroll label="How it will arrive">
          <table fsTable size="sm" style="white-space: nowrap">
            <thead fsTableHeader>
              <tr fsTableRow>
                @for (row of used(); track row.head) {
                  <th fsTableHead>{{ shown(row.head) }}</th>
                }
              </tr>
            </thead>
            <tbody fsTableBody>
              @for (_ of FILE[0]!.rows; track $index; let i = $index) {
                <tr fsTableRow>
                  @for (each of used(); track each.head) {
                    <td fsTableCell>
                      {{ each.rows[i] }}&ngsp;
                      @if (wrong(to()[each.head]!, each.rows[i]!)) {
                        <span fsBadge size="sm" tone="danger">No &#64;</span>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      <div fsStack direction="row" justify="end">
        <button
          fsButton
          variant="primary"
          [disabled]="missing().length > 0"
          (press)="
            toast.success('' + (FILE[0]!.rows.length - bad()) + ' customers added')
          "
        >
          Add {{ FILE[0]!.rows.length - bad() }} customers
        </button>
      </div>
    </div>
  `,
})
export class ImportMapping {
  protected readonly FILE = FILE;
  protected readonly wrong = wrong;
  protected readonly toast = toast;
  protected readonly to = signal<Readonly<Record<string, string>>>({
    Client: 'name',
    'E-mail address': '',
    Since: 'since',
  });
  protected readonly missing = computed(() =>
    FIELDS.filter(
      ({ value }) => NEEDED.includes(value) && !Object.values(this.to()).includes(value)
    )
  );
  protected readonly used = computed(() => FILE.filter(({ head }) => this.to()[head]));
  protected readonly bad = computed(
    () =>
      FILE.flatMap(({ head, rows }) =>
        rows.filter((text) => wrong(this.to()[head] ?? '', text))
      ).length
  );
  protected readonly items = (head: string): readonly ListEntry[] => [
    SKIP,
    ...FIELDS.map((one) => ({
      ...one,
      disabled:
        this.to()[head] !== one.value && Object.values(this.to()).includes(one.value),
    })),
  ];
  protected readonly onChange = (head: string, next: string | null) => {
    this.to.set({ ...this.to(), [head]: next ?? '' });
  };
  protected readonly text = computed(() =>
    this.missing()
      .map(({ label }) => label)
      .join(' and ')
  );
  protected readonly shown = (head: string) =>
    FIELDS.find(({ value }) => value === this.to()[head])!.label;
}
