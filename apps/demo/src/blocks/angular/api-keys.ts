import { Component, signal } from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertTitle,
  Badge,
  Button,
  CopyButton,
  Dialog,
  Field,
  Form,
  Input,
  Select,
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
} from '@flowact/ui-angular';

const RIGHTS = [
  { value: 'Read', label: 'Read' },
  { value: 'Read and write', label: 'Read and write' },
];
const FIRST = [
  { name: 'Nightly export', end: 'k31f', right: 'Read', used: 'Today' },
  { name: 'Shop', end: '9ab2', right: 'Read and write', used: '2 hours ago' },
  { name: 'Old website', end: '77c0', right: 'Read', used: 'In June' },
];

/** Keys for other programs: made with a name, shown once, and taken away with a question first. */
@Component({
  selector: 'app-api-keys',
  imports: [
    Alert,
    AlertDescription,
    AlertDialog,
    AlertTitle,
    Badge,
    Button,
    CopyButton,
    Dialog,
    Field,
    Form,
    Input,
    Select,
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
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText tone="muted">A key acts in your name. Give each program its own.</p>
        <button fsButton variant="primary" [fsTrigger]="dialog">New key</button>
        <fs-dialog #dialog title="New key" size="sm" [(open)]="open">
          @if (open()) {
            <form fsForm [onSubmit]="make">
              <div fsStack [gap]="4">
                <fs-field label="What is it for?" name="name" required>
                  <input fsInput />
                </fs-field>
                <fs-field label="What may it do?" name="right">
                  <fs-select [items]="RIGHTS" defaultValue="Read" />
                </fs-field>
                <button fsButton type="submit" variant="primary">Make the key</button>
              </div>
            </form>
          }
        </fs-dialog>
      </div>
      @if (made()) {
        <div fsAlert tone="success">
          <div fsAlertTitle>Copy it now. You will not see it again.</div>
          <div fsAlertDescription>
            <div fsStack direction="row" [gap]="2" align="center" wrap>
              <code>{{ made()! }}</code>
              <button fsCopyButton [value]="made()!" size="sm"></button>
              <button fsButton size="sm" (press)="made.set(undefined)">
                I have it
              </button>
            </div>
          </div>
        </div>
      }
      <div fsTableScroll label="Keys">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>For</th>
              <th fsTableHead>Ends with</th>
              <th fsTableHead>May</th>
              <th fsTableHead>Last used</th>
              <th fsTableHead align="end">Action</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (key of keys(); track key.end) {
              <tr fsTableRow>
                <td fsTableCell>{{ key.name }}</td>
                <td fsTableCell>
                  <code>{{ key.end }}</code>
                </td>
                <td fsTableCell>{{ key.right }}</td>
                <td fsTableCell>
                  @if (key.used === 'In June') {
                    <span fsBadge size="sm" tone="warning">In June</span>
                  } @else {
                    {{ key.used }}
                  }
                </td>
                <td fsTableCell align="end">
                  <button
                    fsButton
                    size="sm"
                    [attr.aria-label]="'Take away the key of ' + key.name"
                    [fsTrigger]="dialog2"
                  >
                    Take away
                  </button>
                  <fs-alert-dialog
                    #dialog2
                    title="Take away the key of {{ key.name }}?"
                    description="The program stops working at once."
                    tone="danger"
                    [onConfirm]="confirm(key)"
                  />
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class ApiKeys {
  protected readonly RIGHTS = RIGHTS;
  protected readonly keys = signal(FIRST);
  protected readonly open = signal(false);
  protected readonly made = signal<string | undefined>(undefined);
  protected readonly make = ({ name, right }: { name?: unknown; right?: unknown }) => {
    const end = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
    this.keys.set([
      { name: String(name), end, right: String(right), used: 'Never' },
      ...this.keys(),
    ]);
    this.made.set(`example_only_${end}`);
    this.open.set(false);
  };
  protected readonly confirm =
    (key: { name: string; end: string; right: string; used: string }) => () => {
      this.keys.update((all) => all.filter((one) => one !== key));
    };
}
