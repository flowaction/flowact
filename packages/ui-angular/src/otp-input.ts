import type { FieldSize, OtpInputProps } from '@flowact/ui';
import { adoptWith, inputAttrs, OTP_INPUT_CSS, otpChar, otpGroups, submitFilled } from '@flowact/ui/internal';
import { afterRenderEffect, booleanAttribute, Component, computed, input, output } from '@angular/core';
import { OTPInput, OTPInputGroup, OTPInputSeparator, OTPInputSlot } from '@ui-sdk/angular/otp-input';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, maybeNumber, mounted } from './form-control.ts';
import { host } from './item-icon.ts';
import { given } from './part.ts';

@Component({
  selector: 'fs-otp-input',
  imports: [OTPInput, OTPInputGroup, OTPInputSeparator, OTPInputSlot, FsAttrs],
  template: `<div
    uiOTPInput
    class="fs-otp"
    [fsAttrs]="look()"
    [value]="now()"
    [defaultValue]="defaultValue()"
    (valueChange)="report(value, valueChange, $event)"
    (valueCommit)="complete.emit($event.value)"
    [maxLength]="length_()"
    [pattern]="pattern()"
    [autoComplete]="autoComplete()"
    [name]="name()"
    [form]="form()"
    [required]="required()"
    [disabled]="disabled()"
    [readOnly]="readOnly()"
    [aria-label]="text('aria-label')"
    [aria-labelledby]="text('aria-labelledby')"
    [aria-describedby]="text('aria-describedby')"
    [aria-invalid]="wrong() ? 'true' : text('aria-invalid')"
  >
    @for (group of boxes(); track $index) {
      @if ($index > 0) {<div uiOTPInputSeparator class="fs-otp-sep" aria-hidden="true">{{ separator() }}</div>}
      <div uiOTPInputGroup class="fs-otp-group">
        @for (index of group; track index) {<div uiOTPInputSlot #slot="uiOTPInputSlot" class="fs-field fs-otp-box" [index]="index">{{ char(slot.state().char) }}</div>}
      </div>
    }
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class OtpInput extends FormControlInputs {
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly valueChange = output<string>();
  /** Sent when the last box is filled, and again when a full code changes. */
  readonly complete = output<string>();
  readonly length = input(undefined, { transform: maybeNumber });
  readonly groups = input<readonly number[]>();
  readonly separator = input<string>();
  readonly pattern = input<OtpInputProps['pattern']>();
  readonly masked = input(false, { transform: booleanAttribute });
  readonly placeholder = input<string>();
  readonly size = input<FieldSize>();
  readonly autoComplete = input('one-time-code');
  readonly required = input(false, { transform: booleanAttribute });
  protected readonly now = this.filled(this.value, () => '');
  protected readonly boxes = computed(() => otpGroups(given({ length: this.length(), groups: this.groups() })));
  protected readonly length_ = computed(() => this.boxes().flat().length);
  protected readonly look = computed(() => inputAttrs({ size: this.size() }));

  constructor() {
    super();
    mounted((el) => (adoptWith(OTP_INPUT_CSS)(el), submitFilled(el)));
    const element = host();
    // The library makes the input itself and takes an id only as written on its host.
    afterRenderEffect(() => {
      const id = this.aria()['id'];
      const control = element.querySelector('input');
      if (typeof id === 'string' && control) control.id = id;
    });
  }

  protected text(name: string): string | undefined {
    return this.aria()[name] as string | undefined;
  }

  protected char(char: string | null): string {
    return otpChar(given({ masked: this.masked(), placeholder: this.placeholder() }), char);
  }
}
