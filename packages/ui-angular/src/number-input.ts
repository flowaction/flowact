import { useLocale, useMessages } from '@flowact/angular/in-language';
import { mountChevron, type Attrs, type FieldSize, type NumberInputMessages, type NumberInputProps } from '@flowact/ui';
import { adoptWith, inputAttrs, keepTyped, mountMinus, mountNumber, mountPlus, NUMBER_BUTTON, NUMBER_INPUT_CSS, NUMBER_INPUT_MESSAGES, numberFormat } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { pageLocale } from '@ui-sdk/core';
import { parseNumber } from '@ui-sdk/core/number';
import { NumberInput as UiNumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from '@ui-sdk/angular/number-input';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, maybeNumber, mounted } from './form-control.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

@Component({
  selector: 'fs-number-input',
  imports: [UiNumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement, FsAttrs, FsMount, NgTemplateOutlet],
  template: `<div
    uiNumberInput
    class="fs-number"
    [attr.data-stepper]="stepper()"
    [value]="now()"
    [defaultValue]="defaultValue()"
    (beforeValueChange)="keep($event)"
    (valueChange)="report(value, valueChange, $event)"
    (valueCommit)="changeEnd.emit($event.value)"
    [min]="min()"
    [max]="max()"
    [step]="step()"
    [largeStep]="largeStep()"
    [format]="shown()"
    [locale]="region()"
    [wheel]="wheel()"
    [name]="name()"
    [form]="form()"
    [required]="required()"
    [disabled]="disabled()"
    [readOnly]="readOnly()"
  >
    <ng-template #less><button type="button" uiNumberInputDecrement class="fs-btn" [fsAttrs]="button" [attr.aria-label]="words().decrease"><span class="fs-select-chev" [fsMount]="stepper() === 'sides' ? minus : chevron"></span></button></ng-template>
    <ng-template #more><button type="button" uiNumberInputIncrement class="fs-btn" [fsAttrs]="button" [attr.aria-label]="words().increase"><span class="fs-select-chev" [class.fs-number-up]="stepper() !== 'sides'" [fsMount]="stepper() === 'sides' ? plus : chevron"></span></button></ng-template>
    <div uiNumberInputGroup class="fs-field fs-input-group" [fsAttrs]="look()">
      @if (stepper() === 'sides') {<ng-container [ngTemplateOutlet]="less" />}
      @if (prefix()) {<span class="fs-input-addon">{{ prefix() }}</span>}
      <input uiNumberInputControl class="fs-input" [fsAttrs]="attrs()" />
      @if (suffix()) {<span class="fs-input-addon">{{ suffix() }}</span>}
      @if (stepper() === 'sides') {<ng-container [ngTemplateOutlet]="more" />}
      @if (stepper() === 'stacked') {<span class="fs-number-steps"><ng-container [ngTemplateOutlet]="more" /><ng-container [ngTemplateOutlet]="less" /></span>}
    </div>
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class NumberInput extends FormControlInputs {
  /** Null while it is empty. */
  readonly value = input<number | null>();
  readonly defaultValue = input<number | null>();
  /** The number while it is typed or stepped. */
  readonly valueChange = output<number | null>();
  /** The number once the typing, the press or the key ends. */
  readonly changeEnd = output<number | null>();
  readonly min = input(undefined, { transform: maybeNumber });
  readonly max = input(undefined, { transform: maybeNumber });
  readonly step = input(undefined, { transform: maybeNumber });
  readonly largeStep = input(undefined, { transform: maybeNumber });
  readonly format = input<Intl.NumberFormatOptions>();
  readonly locale = input<string>();
  protected readonly region = useLocale(() => this.locale());
  readonly prefix = input<string>();
  readonly suffix = input<string>();
  readonly stepper = input<NonNullable<NumberInputProps['stepper']>>('stacked');
  readonly wheel = input(false, { transform: booleanAttribute });
  readonly size = input<FieldSize>();
  readonly placeholder = input<string>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<NumberInputMessages>>();
  protected readonly told = useMessages('numberInput', () => this.messages());
  protected readonly now = this.filled(this.value, () => null);
  protected readonly words = computed<NumberInputMessages>(() => ({ ...NUMBER_INPUT_MESSAGES, ...this.told() }));
  protected readonly look = computed(() => inputAttrs({ size: this.size() }));
  protected readonly attrs = computed<Attrs>(() => ({ placeholder: this.placeholder(), ...inputAttrs({ invalid: this.wrong() }), ...this.aria() }));
  private readonly own = computed(() => given({ step: this.step(), min: this.min(), max: this.max(), format: this.format(), locale: this.region() }) as NumberInputProps);
  protected readonly shown = computed(() => numberFormat(this.own()));
  protected readonly button = NUMBER_BUTTON;
  protected readonly chevron = mountChevron;
  protected readonly minus = mountMinus;
  protected readonly plus = mountPlus;

  constructor() {
    super();
    mounted((el) => (adoptWith(NUMBER_INPUT_CSS)(el), mountNumber(el, this.own, parseNumber, pageLocale)));
  }

  protected keep(change: Parameters<typeof keepTyped>[2] & { readonly value: number | null }): void {
    keepTyped(this.own(), change.value, change, parseNumber, pageLocale);
  }
}
