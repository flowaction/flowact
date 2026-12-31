import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Column,
  Columns,
  Field,
  Form,
  Input,
  NativeSelect,
  Select,
  Stack,
  toast,
  type FormValues,
} from '@flowact/ui-angular';

const COUNTRIES = [
  { value: 'PT', label: 'Portugal' },
  { value: 'US', label: 'United States' },
  { value: 'JP', label: 'Japan' },
];
const STATES = ['California', 'New York', 'Oregon', 'Texas'].map((value) => ({
  value,
  label: value,
}));
/** What each country calls the code, and how it looks. */
const CODES = {
  PT: { label: 'Postal code', form: /^\d{4}-\d{3}$/, like: '1200-012' },
  US: { label: 'ZIP code', form: /^\d{5}(-\d{4})?$/, like: '94110' },
  JP: { label: 'Postal code', form: /^\d{3}-\d{4}$/, like: '150-0001' },
} as const;

/** An address whose fields follow the country. */
@Component({
  selector: 'app-address-form',
  imports: [Button, Column, Columns, Field, Form, Input, NativeSelect, Select, Stack],
  template: `
    <form
      fsForm
      style="max-inline-size: 520px; margin-inline: auto"
      [onSubmit]="submit"
    >
      <div fsStack [gap]="4">
        <fs-field label="Country">
          <fs-native-select
            [items]="COUNTRIES"
            [value]="country()"
            (valueChange)="change($event)"
            [aria]="{ autoComplete: 'country' }"
          />
        </fs-field>
        <fs-field label="Street and number" name="street" required>
          <input fsInput autocomplete="address-line1" />
        </fs-field>
        <div fsColumns [columns]="{ base: 1, sm: 2 }" [gap]="4">
          <div fsColumn>
            <fs-field
              [label]="label()"
              required
              description="Like {{ like() }}"
              [error]="wrong() ? 'Write it like ' + like() : undefined"
            >
              <input
                fsInput
                autocomplete="postal-code"
                [value]="code()"
                (valueChange)="code.set($event); wrong.set(false)"
              />
            </fs-field>
          </div>
          <div fsColumn>
            <fs-field label="City" name="city" required>
              <input fsInput autocomplete="address-level2" />
            </fs-field>
          </div>
        </div>
        @if (country() === 'US') {
          <fs-field label="State" required>
            <fs-select [items]="STATES" placeholder="Choose one" [(value)]="status" />
          </fs-field>
        }
        <div fsStack direction="row" justify="end">
          <button fsButton type="submit" variant="primary">Save the address</button>
        </div>
      </div>
    </form>
  `,
})
export class AddressForm {
  protected readonly COUNTRIES = COUNTRIES;
  protected readonly STATES = STATES;
  protected readonly country = signal<keyof typeof CODES>('PT');
  protected readonly status = signal<string | null>(null);
  protected readonly code = signal('');
  protected readonly wrong = signal(false);
  protected readonly label = computed(() => CODES[this.country()].label);
  protected readonly form = computed(() => CODES[this.country()].form);
  protected readonly like = computed(() => CODES[this.country()].like);
  protected readonly change = (next: string) => {
    this.country.set(next as keyof typeof CODES);
    this.code.set('');
    this.wrong.set(false);
  };
  protected readonly submit = ({ street, city }: FormValues) => {
    void (this.form().test(this.code())
      ? toast.success(`Saved: ${street}, ${this.code()} ${city}`)
      : this.wrong.set(true));
  };
}
