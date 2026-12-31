import { Component, signal } from '@angular/core';
import {
  Heading,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
} from '@flowact/ui-angular';

const WHAT = [
  ['given', 'A task is given to me'],
  ['late', 'A task of mine is late'],
  ['comment', 'Someone answers me'],
  ['report', 'The report of the week'],
] as const;
const WHERE = ['Email', 'App'] as const;
const OFTEN = [
  { value: 'now', label: 'At once' },
  { value: 'hour', label: 'Every hour' },
  { value: 'day', label: 'Once a day' },
];

/** What you hear about, and where. A switch takes effect at once, and all of a kind can be silenced. */
@Component({
  selector: 'app-notification-settings',
  imports: [
    Heading,
    Select,
    Stack,
    Switch,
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
    <div fsStack [gap]="5" style="max-inline-size: 640px; margin-inline: auto">
      <div fsStack direction="row" justify="between" align="center" [gap]="3" wrap>
        <div fsStack [gap]="1">
          <h3 fsHeading [size]="3">Notifications</h3>
          <p fsText tone="muted" size="sm">
            {{
              quiet()
                ? 'You hear nothing until you turn this off.'
                : 'Changes are saved as you make them.'
            }}
          </p>
        </div>
        <fs-switch label="Quiet" [(checked)]="quiet" />
      </div>
      <div fsTableScroll label="Notifications">
        <table fsTable>
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>What</th>
              @for (where of WHERE; track where) {
                <th fsTableHead>{{ where }}</th>
              }
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of WHAT; track row[0]) {
              <tr fsTableRow>
                <td fsTableCell>{{ row[1] }}</td>
                @for (where of WHERE; track where) {
                  <td fsTableCell>
                    <fs-switch
                      [disabled]="quiet()"
                      [checked]="!quiet() && on().includes('' + row[0] + ' ' + where)"
                      (checkedChange)="flip('' + row[0] + ' ' + where)"
                      [aria]="{ 'aria-label': '' + row[1] + ', ' + where }"
                    />
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div fsStack direction="row" justify="between" align="center" [gap]="3" wrap>
        <p fsText>Send emails</p>
        <fs-select
          aria-label="Send emails"
          [items]="OFTEN"
          defaultValue="hour"
          [disabled]="quiet()"
        />
      </div>
    </div>
  `,
})
export class NotificationSettings {
  protected readonly WHERE = WHERE;
  protected readonly WHAT = WHAT;
  protected readonly OFTEN = OFTEN;
  protected readonly on = signal<readonly string[]>([
    'given Email',
    'given App',
    'late Email',
    'late App',
    'comment App',
    'report Email',
  ]);
  protected readonly quiet = signal(false);
  protected readonly flip = (key: string) => {
    this.on.set(
      this.on().includes(key)
        ? this.on().filter((one) => one !== key)
        : [...this.on(), key]
    );
    toast('Saved', { id: 'news' });
  };
}
