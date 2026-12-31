import { Component, computed, signal } from '@angular/core';
import {
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Field,
  NativeSelect,
  NumberInput,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-angular';

/** Euros for one of each. Put the rates of your own source here. */
const RATES = { EUR: 1, USD: 0.92, GBP: 1.17, JPY: 0.0061 } as const;
type Code = keyof typeof RATES;
const CODES = Object.keys(RATES).map((value) => ({ value, label: value }));
const show = (sum: number, currency: string) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(sum);

/** A sum with its currency, and what it is in yours, at the rate of a day. */
@Component({
  selector: 'app-money-input',
  imports: [
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Field,
    NativeSelect,
    NumberInput,
    Stack,
    Switch,
    Text,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 420px; margin-inline: auto">
      <div fsStack direction="row" [gap]="2" align="end">
        <div style="flex: 1">
          <fs-field label="Sum on the bill">
            <fs-number-input
              [min]="0"
              [step]="code() === 'JPY' ? 100 : 10"
              [(value)]="sum"
            />
          </fs-field>
        </div>
        <div style="inline-size: 96px">
          <fs-field label="Currency">
            <fs-native-select
              [items]="CODES"
              [value]="code()"
              (valueChange)="onChange($event)"
            />
          </fs-field>
        </div>
      </div>
      <fs-switch
        label="The bank takes 1.5% for the change"
        [disabled]="code() === 'EUR'"
        [(checked)]="fee"
      />
      <dl fsDataList divided>
        <div fsDataListItem>
          <dt fsDataListLabel>On the bill</dt>
          <dd fsDataListValue>{{ show(sum() ?? 0, code()) }}</dd>
        </div>
        @if (code() !== 'EUR') {
          <div fsDataListItem>
            <dt fsDataListLabel>One {{ code() }}</dt>
            <dd fsDataListValue>{{ RATES[code()] }} euros, January 18</dd>
          </div>
        }
        @if (cost() > 0) {
          <div fsDataListItem>
            <dt fsDataListLabel>The bank</dt>
            <dd fsDataListValue>{{ show(cost(), 'EUR') }}</dd>
          </div>
        }
      </dl>
      <p fsText role="status" weight="bold" size="lg">
        You pay {{ show(euros() + cost(), 'EUR') }}
      </p>
    </div>
  `,
})
export class MoneyInput {
  protected readonly CODES = CODES;
  protected readonly show = show;
  protected readonly RATES = RATES;
  protected readonly sum = signal<number | null>(1850);
  protected readonly code = signal<Code>('USD');
  protected readonly fee = signal(true);
  protected readonly euros = computed(() => (this.sum() ?? 0) * RATES[this.code()]);
  protected readonly cost = computed(() =>
    this.fee() && this.code() !== 'EUR' ? this.euros() * 0.015 : 0
  );
  protected readonly onChange = (next: string) => {
    this.code.set(next as Code);
  };
}
