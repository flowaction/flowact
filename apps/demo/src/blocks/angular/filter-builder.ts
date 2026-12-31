import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Input,
  NumberInput,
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
  ToggleGroup,
} from '@flowact/ui-angular';
import { euros, type Order, ORDERS } from './orders.ts';

type Field = 'customer' | 'state' | 'sum';
interface Rule {
  readonly id: number;
  readonly field: Field;
  readonly is: string;
  readonly value: string;
}
const asItems = (list: readonly string[]) =>
  list.map((value) => ({ value, label: value }));
const FIELDS = [
  { value: 'customer', label: 'Customer' },
  { value: 'state', label: 'State' },
  { value: 'sum', label: 'Sum' },
];
const RULES: Readonly<Record<Field, readonly string[]>> = {
  customer: ['contains', 'starts with'],
  state: ['is', 'is not'],
  sum: ['is over', 'is under'],
};
const EMPTY: Readonly<Record<Field, string>> = {
  customer: '',
  state: 'Open',
  sum: '500',
};
const STATES = asItems(['Open', 'Packed', 'Sent', 'Late']);
const ALL = [
  { value: 'all', label: 'All of these' },
  { value: 'one', label: 'One of these' },
];
const passes = (order: Order, { field, is, value }: Rule) => {
  if (!value) return true;
  if (field === 'sum')
    return is === 'is over' ? order.sum > Number(value) : order.sum < Number(value);
  if (field === 'state') return (order.state === value) === (is === 'is');
  const name = order.customer.toLowerCase(),
    word = value.toLowerCase();
  return is === 'contains' ? name.includes(word) : name.startsWith(word);
};

/** Build a filter line by line: a field, a rule, and a value, where all of them or one of them must be true. */
@Component({
  selector: 'app-filter-builder',
  imports: [
    Button,
    Input,
    NumberInput,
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
    ToggleGroup,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <p fsText>Show orders that match</p>
        <fs-toggle-group
          label="Match"
          [items]="ALL"
          [value]="[join()]"
          (valueChange)="match($event)"
          variant="segmented"
          [emptiable]="false"
          size="sm"
        />
      </div>
      <div fsStack [gap]="2">
        @for (row of rules(); track row.id; let i = $index) {
          <div
            fsStack
            role="group"
            [attr.aria-label]="'Rule ' + (i + 1)"
            direction="row"
            [gap]="2"
            align="center"
            wrap
          >
            <fs-select
              aria-label="Field"
              size="sm"
              [items]="FIELDS"
              [value]="row.field"
              (valueChange)="field(row.id, $event)"
            />
            <fs-select
              aria-label="Rule"
              size="sm"
              [items]="asItems(RULES[row.field])"
              [value]="row.is"
              (valueChange)="$event && change(row.id, { is: $event })"
            />
            @if (row.field === 'state') {
              <fs-select
                aria-label="Value"
                size="sm"
                [items]="STATES"
                [value]="row.value"
                (valueChange)="$event && change(row.id, { value: $event })"
              />
            } @else if (row.field === 'sum') {
              <div style="inline-size: 150px">
                <fs-number-input
                  size="sm"
                  [min]="0"
                  [step]="50"
                  suffix="EUR"
                  [value]="valueValue(row.value)"
                  (valueChange)="value(row.id, $event)"
                  [aria]="{ 'aria-label': 'Value' }"
                />
              </div>
            } @else {
              <input
                fsInput
                aria-label="Value"
                size="sm"
                [value]="row.value"
                (valueChange)="change(row.id, { value: $event })"
                style="inline-size: 150px"
              />
            }
            <button
              fsButton
              size="sm"
              variant="ghost"
              label="Remove rule {{ i + 1 }}"
              (press)="rules.set(rules().filter((one) => one.id !== row.id))"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        }
        <div fsStack direction="row" [gap]="2" align="center">
          <button fsButton size="sm" (press)="addARule()">Add a rule</button>
          <p fsText tone="muted" size="sm" role="status">
            {{ found().length }} of {{ ORDERS.length }} orders
          </p>
        </div>
      </div>
      <div fsTableScroll label="Orders">
        <table fsTable size="sm" style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Order</th>
              <th fsTableHead>Customer</th>
              <th fsTableHead>State</th>
              <th fsTableHead align="end">Sum</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @if (found().length) {
              @for (one of found().slice(0, 5); track one.id) {
                <tr fsTableRow>
                  <td fsTableCell>{{ one.id }}</td>
                  <td fsTableCell>{{ one.customer }}</td>
                  <td fsTableCell>{{ one.state }}</td>
                  <td fsTableCell align="end">{{ euros(one.sum) }}</td>
                </tr>
              }
            } @else {
              <tr fsTableRow>
                <td fsTableCell colspan="4">No order matches these rules.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class FilterBuilder {
  protected readonly ALL = ALL;
  protected readonly FIELDS = FIELDS;
  protected readonly asItems = asItems;
  protected readonly RULES = RULES;
  protected readonly STATES = STATES;
  protected readonly ORDERS = ORDERS;
  protected readonly euros = euros;
  protected readonly rules = signal<readonly Rule[]>([
    { id: 1, field: 'state', is: 'is not', value: 'Sent' },
    { id: 2, field: 'sum', is: 'is over', value: '300' },
  ]);
  protected readonly join = signal('all');
  protected readonly change = (id: number, next: Partial<Rule>) => {
    this.rules.set(
      this.rules().map((one) => (one.id === id ? { ...one, ...next } : one))
    );
  };
  protected readonly found = computed(() =>
    ORDERS.filter(
      (order) =>
        !this.rules().length ||
        (this.join() === 'all'
          ? this.rules().every((rule) => passes(order, rule))
          : this.rules().some((rule) => passes(order, rule)))
    )
  );
  protected readonly match = ([next]: string[]) => {
    if (next) this.join.set(next);
  };
  protected readonly field = (id: number, next: string | null) =>
    next &&
    this.change(id, {
      field: next as Field,
      is: RULES[next as Field][0]!,
      value: EMPTY[next as Field],
    });
  protected readonly valueValue = (value: string) => (value ? Number(value) : null);
  protected readonly value = (id: number, next: number | null) =>
    this.change(id, { value: next === null ? '' : String(next) });
  protected readonly addARule = () => {
    this.rules.set([
      ...this.rules(),
      {
        id: Math.max(0, ...this.rules().map((one) => one.id)) + 1,
        field: 'customer',
        is: 'contains',
        value: '',
      },
    ]);
  };
}
