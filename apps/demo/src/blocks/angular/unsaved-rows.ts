import { Component, computed, signal } from '@angular/core';
import {
  Button,
  NumberInput,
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
import { euros, ORDERS } from './orders.ts';

const FIRST: Readonly<Record<string, number>> = Object.fromEntries(
  ORDERS.slice(0, 5).map(({ id, sum }) => [id, sum])
);

/** Rows that were changed and not saved: which, what was there before, and a bar to end it. */
@Component({
  selector: 'app-unsaved-rows',
  imports: [
    Button,
    NumberInput,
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
    <div fsStack [gap]="3" style="max-inline-size: 720px; margin-inline: auto">
      <div fsTableScroll label="Orders">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Order</th>
              <th fsTableHead>Customer</th>
              <th fsTableHead>Sum in euros</th>
              <th fsTableHead>Before</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of ORDERS.slice(0, 5); track row.id) {
              @let on = changed().includes(row.id);
              <tr fsTableRow [attr.data-selected]="on || undefined">
                <td fsTableCell>{{ row.id }}</td>
                <td fsTableCell>{{ row.customer }}</td>
                <td fsTableCell>
                  <div style="inline-size: 110px">
                    <fs-number-input
                      size="sm"
                      [min]="0"
                      [value]="sums()[row.id]!"
                      (valueChange)="sumOf(row.id, $event)"
                      [aria]="{ 'aria-label': 'Sum of ' + row.id }"
                    />
                  </div>
                </td>
                <td fsTableCell>
                  @if (on) {
                    <div fsStack direction="row" [gap]="2" align="center">
                      <s fsText tone="muted">{{ euros(saved()[row.id]!) }}</s>
                      <button
                        fsButton
                        size="sm"
                        variant="ghost"
                        [attr.aria-label]="'Undo ' + row.id"
                        (press)="undo(row.id)"
                      >
                        Undo
                      </button>
                    </div>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div
        fsStack
        direction="row"
        [gap]="2"
        align="center"
        wrap
        role="region"
        aria-label="Changes"
        style="padding: 10px; border-radius: 8px; background: var(--fs-item-active-bg)"
      >
        <p fsText role="status" style="margin-inline-end: auto">
          {{
            changed().length
              ? '' +
                changed().length +
                ' ' +
                (changed().length === 1 ? 'row' : 'rows') +
                ' not saved'
              : 'All saved'
          }}
        </p>
        <button
          fsButton
          size="sm"
          variant="ghost"
          [disabled]="!changed().length"
          (press)="sums.set(saved())"
        >
          Undo all
        </button>
        <button
          fsButton
          size="sm"
          variant="primary"
          [disabled]="!changed().length"
          (press)="saved.set(sums())"
        >
          Save
        </button>
      </div>
    </div>
  `,
})
export class UnsavedRows {
  protected readonly ORDERS = ORDERS;
  protected readonly euros = euros;
  protected readonly saved = signal(FIRST);
  protected readonly sums = signal(FIRST);
  protected readonly changed = computed(() =>
    Object.keys(this.saved()).filter((id) => this.sums()[id] !== this.saved()[id])
  );
  protected readonly sumOf = (id: string, next: number | null) => {
    this.sums.set({ ...this.sums(), [id]: next ?? 0 });
  };
  protected readonly undo = (id: string) => {
    this.sums.set({ ...this.sums(), [id]: this.saved()[id]! });
  };
}
