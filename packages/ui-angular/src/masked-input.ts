import { maskText } from '@flowact/ui';
import { maskAttrs, mountMask } from '@flowact/ui/internal';
import { type AfterViewChecked, Directive, input } from '@angular/core';
import { mounted } from './form-control.ts';
import { host } from './item-icon.ts';

/** Beside `fsInput`: `<input fsInput fsMaskedInput="000-0000" />`. The value is the text as it shows, and `unmaskText` leaves out what the field wrote. */
@Directive({ selector: 'input[fsMaskedInput]', host: { '[attr.inputmode]': 'attrs().inputMode', '[attr.pattern]': 'attrs().pattern' } })
export class MaskedInput implements AfterViewChecked {
  /** `0` takes a digit, `a` a letter and `*` either. Any other character is written by the field, and so is one after a backslash. */
  readonly mask = input.required<string>({ alias: 'fsMaskedInput' });
  private readonly element = host() as HTMLInputElement;

  constructor() {
    mounted((el) => mountMask(el as HTMLInputElement, () => this.mask()));
  }

  /** A form writes the value itself, in whatever shape it holds it. */
  ngAfterViewChecked(): void {
    const { element } = this;
    const shown = maskText(element.value, this.mask());
    if (element.value !== shown && !element.matches(':focus')) element.value = shown;
  }

  protected attrs(): ReturnType<typeof maskAttrs> {
    return maskAttrs(this.mask());
  }
}
