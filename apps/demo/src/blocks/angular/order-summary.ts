import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Field,
  Form,
  Input,
  NumberInput,
  RadioGroup,
  Separator,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const FIRST = [
  { id: 'lamp', name: 'Desk lamp', price: 48, count: 2 },
  { id: 'stool', name: 'Step stool', price: 65, count: 1 },
];
const SHIP = [
  { value: '0', label: 'In five days', description: 'Free' },
  { value: '12', label: 'Tomorrow', description: '12 euros' },
];
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

/** What is in the order, a code that lowers it, and what is left to pay. */
@Component({
  selector: 'app-order-summary',
  imports: [
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Field,
    Form,
    Input,
    NumberInput,
    RadioGroup,
    Separator,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 480px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Your order</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          @if (lines().length) {
            @for (row of lines(); track row.id) {
              <div fsStack [gap]="2">
                <div fsStack direction="row" [gap]="3" justify="between">
                  <p fsText weight="medium">{{ row.name }}</p>
                  <p fsText>{{ money.format(row.price * row.count) }}</p>
                </div>
                <div fsStack direction="row" [gap]="2" align="center" justify="between">
                  <div style="inline-size: 100px">
                    <fs-number-input
                      size="sm"
                      [min]="1"
                      [max]="20"
                      [value]="row.count"
                      (valueChange)="count(row.id, $event)"
                      [aria]="{ 'aria-label': 'How many: ' + row.name }"
                    />
                  </div>
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    [attr.aria-label]="'Take out ' + row.name"
                    (press)="lines.set(lines().filter((one) => one.id !== row.id))"
                  >
                    Take out
                  </button>
                </div>
              </div>
            }
          } @else {
            <div fsStack direction="row" [gap]="3" align="center">
              <p fsText tone="muted" style="flex: 1">The order is empty.</p>
              <button fsButton size="sm" (press)="lines.set(FIRST)">Start again</button>
            </div>
          }
          <div fsSeparator></div>
          <fs-radio-group label="When" [items]="SHIP" [(value)]="ship" />
          <form fsForm [onSubmit]="submit">
            <div fsStack direction="row" [gap]="2" align="end">
              <div style="flex: 1">
                <fs-field label="Code">
                  <input
                    fsInput
                    [value]="code()"
                    (valueChange)="code.set($event); status.set('none')"
                  />
                </fs-field>
              </div>
              <button fsButton type="submit" [disabled]="!code()">Use it</button>
            </div>
            <p
              fsText
              size="sm"
              role="status"
              [tone]="status() === 'bad' ? 'danger' : 'muted'"
            >
              {{
                status() === 'bad'
                  ? 'This code is not known.'
                  : 'Here, SPRING takes 10% off.'
              }}
            </p>
          </form>
          <dl fsDataList size="sm">
            @for (row of rows(); track row[0]) {
              <div fsDataListItem>
                <dt fsDataListLabel>{{ row[0] }}</dt>
                <dd fsDataListValue style="text-align: end">{{ row[1] }}</dd>
              </div>
            }
            <div fsDataListItem>
              <dt fsDataListLabel>To pay</dt>
              <dd fsDataListValue style="text-align: end">
                <strong>{{ text() }}</strong>
              </dd>
            </div>
          </dl>
          <button
            fsButton
            variant="primary"
            [disabled]="!lines().length"
            (press)="toast.success('On to the payment')"
          >
            Go to the payment
          </button>
        </div>
      </div>
    </div>
  `,
})
export class OrderSummary {
  protected readonly money = money;
  protected readonly FIRST = FIRST;
  protected readonly SHIP = SHIP;
  protected readonly toast = toast;
  protected readonly lines = signal(FIRST);
  protected readonly ship = signal('0');
  protected readonly code = signal('');
  protected readonly status = signal<'none' | 'good' | 'bad'>('none');
  protected readonly sum = computed(() =>
    this.lines().reduce((all, one) => all + one.price * one.count, 0)
  );
  protected readonly off = computed(() =>
    this.status() === 'good' ? this.sum() * 0.1 : 0
  );
  protected readonly count = (id: string, next: number | null) => {
    this.lines.set(
      this.lines().map((one) => (one.id === id ? { ...one, count: next ?? 1 } : one))
    );
  };
  protected readonly submit = () => {
    this.status.set(this.code().trim().toUpperCase() === 'SPRING' ? 'good' : 'bad');
  };
  protected readonly rows = computed(() => [
    ['Things', money.format(this.sum())],
    ...(this.off() ? [['Code', `-${money.format(this.off())}`]] : []),
    ['Shipping', Number(this.ship()) ? money.format(Number(this.ship())) : 'Free'],
  ]);
  protected readonly text = computed(() =>
    money.format(
      this.lines().length ? this.sum() - this.off() + Number(this.ship()) : 0
    )
  );
}
