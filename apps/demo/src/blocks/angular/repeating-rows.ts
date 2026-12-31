import { Component, computed, signal, type ElementRef, viewChild } from '@angular/core';
import {
  Button,
  DropdownMenu,
  Input,
  NumberInput,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Trigger,
  VisuallyHidden,
} from '@flowact/ui-angular';
import { euros } from './orders.ts';

interface Line {
  readonly id: number;
  readonly name: string;
  readonly count: number;
  readonly price: number;
}
const DOES = [
  { value: 'copy', label: 'Copy the line' },
  { value: 'remove', label: 'Remove the line', tone: 'danger' as const },
];

/** As many lines as the offer needs: add, copy, or remove one, and the sum follows. */
@Component({
  selector: 'app-repeating-rows',
  imports: [
    Button,
    DropdownMenu,
    Input,
    NumberInput,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Trigger,
    VisuallyHidden,
  ],
  template: `
    <div fsStack [gap]="3">
      <div #table>
        <div fsTableScroll label="Lines of the offer">
          <table fsTable size="sm" style="white-space: nowrap">
            <thead fsTableHeader>
              <tr fsTableRow>
                <th fsTableHead>What</th>
                <th fsTableHead>Count</th>
                <th fsTableHead>Price</th>
                <th fsTableHead align="end">Sum</th>
                <th fsTableHead><span fsVisuallyHidden>Actions</span></th>
              </tr>
            </thead>
            <tbody fsTableBody>
              @for (line of lines(); track line.id; let i = $index) {
                <tr fsTableRow>
                  <td fsTableCell style="min-inline-size: 170px; inline-size: 50%">
                    <input
                      fsInput
                      [attr.aria-label]="'Line ' + (i + 1) + ', what'"
                      size="sm"
                      [value]="line.name"
                      (valueChange)="change(line.id, { name: $event })"
                    />
                  </td>
                  <td fsTableCell>
                    <div style="inline-size: 90px">
                      <fs-number-input
                        size="sm"
                        [min]="1"
                        [value]="line.count"
                        (valueChange)="change(line.id, { count: $event ?? 1 })"
                        [aria]="{ 'aria-label': 'Line ' + (i + 1) + ', count' }"
                      />
                    </div>
                  </td>
                  <td fsTableCell>
                    <div style="inline-size: 110px">
                      <fs-number-input
                        size="sm"
                        [min]="0"
                        [step]="10"
                        [value]="line.price"
                        (valueChange)="change(line.id, { price: $event ?? 0 })"
                        [aria]="{ 'aria-label': 'Line ' + (i + 1) + ', price' }"
                      />
                    </div>
                  </td>
                  <td fsTableCell align="end">{{ euros(line.count * line.price) }}</td>
                  <td fsTableCell align="end">
                    <button
                      fsButton
                      size="sm"
                      variant="ghost"
                      [attr.aria-label]="'More for line ' + (i + 1)"
                      [fsTrigger]="menu"
                    >
                      More
                    </button>
                    <fs-dropdown-menu
                      #menu
                      align="end"
                      [items]="DOES"
                      (select)="act($event.value, line)"
                    />
                  </td>
                </tr>
              }
            </tbody>
            <tfoot fsTableFooter>
              <tr fsTableRow>
                <td fsTableCell colspan="3">Sum</td>
                <td fsTableCell align="end">
                  {{
                    euros(lines().reduce((sum, one) => sum + one.count * one.price, 0))
                  }}
                </td>
                <td fsTableCell></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      <div fsStack direction="row">
        <button fsButton (press)="add()">Add a line</button>
      </div>
    </div>
  `,
})
export class RepeatingRows {
  protected readonly euros = euros;
  protected readonly DOES = DOES;
  protected readonly lines = signal<readonly Line[]>([
    { id: 1, name: 'Glass, 120 x 80', count: 24, price: 310 },
    { id: 2, name: 'Setting it in', count: 6, price: 420 },
  ]);
  private readonly table = viewChild<ElementRef<HTMLDivElement>>('table');
  protected readonly next = computed(
    () => Math.max(0, ...this.lines().map(({ id }) => id)) + 1
  );
  protected readonly change = (id: number, to: Partial<Line>) => {
    this.lines.set(
      this.lines().map((one) => (one.id === id ? { ...one, ...to } : one))
    );
  };
  protected readonly add = () => {
    this.lines.set([
      ...this.lines(),
      { id: this.next(), name: '', count: 1, price: 0 },
    ]);
    // The new line is where the person goes on writing.
    requestAnimationFrame(() =>
      this.table()
        ?.nativeElement?.querySelector<HTMLInputElement>('tbody tr:last-child input')
        ?.focus()
    );
  };
  protected readonly act = (what: string, line: Line) => {
    this.lines.set(
      what === 'copy'
        ? this.lines().flatMap((one) =>
            one === line ? [one, { ...one, id: this.next() }] : [one]
          )
        : this.lines().filter((one) => one !== line)
    );
  };
}
