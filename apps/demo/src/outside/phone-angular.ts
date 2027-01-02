import { Combobox, Field, FieldSet, Input } from '@flowact/ui-angular';
import { type AfterViewInit, Component, computed, ElementRef, inject, input, linkedSignal, type OnDestroy, output } from '@angular/core';
import { countries, type CountryCode, leavePhone, movePhone, type Phone, startPhone, typePhone } from './phone.ts';
import './phone.css';

@Component({
  selector: 'app-phone-number',
  imports: [Combobox, Field, FieldSet, Input],
  template: `
    <fieldset fsFieldSet [legend]="label()" [disabled]="disabled()">
      <div class="phone">
        <fs-field label="Country"><fs-combobox [items]="items()" [value]="phone().country" (valueChange)="move($event)" /></fs-field>
        <fs-field label="Number" [required]="required()"><input fsInput type="tel" autocomplete="tel" dir="ltr" [value]="phone().text" (valueChange)="typed()" (blur)="left()" /></fs-field>
        <input type="hidden" [name]="name()" [value]="phone().value" [disabled]="disabled()" />
      </div>
    </fieldset>`,
})
export class PhoneNumber implements AfterViewInit, OnDestroy {
  readonly label = input.required<string>();
  /** The form sends the E.164 number under it. */
  readonly name = input.required<string>();
  /** The country of a number without `+`. */
  readonly country = input.required<CountryCode>();
  /** An E.164 number. */
  readonly value = input('');
  readonly preferred = input<readonly CountryCode[]>([]);
  readonly required = input(false);
  readonly disabled = input(false);
  readonly change = output<string>();

  protected readonly items = computed(() => countries({ preferred: this.preferred() }));
  protected readonly phone = linkedSignal(() => startPhone(this.value(), this.country()));
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private form: HTMLFormElement | null = null;
  private readonly reset = () => this.phone.set(startPhone(this.value(), this.country()));

  ngAfterViewInit(): void {
    this.form = this.el.closest('form');
    this.form?.addEventListener('reset', this.reset);
  }
  ngOnDestroy(): void {
    this.form?.removeEventListener('reset', this.reset);
  }
  private get input(): HTMLInputElement {
    return this.el.querySelector<HTMLInputElement>('input[type=tel]')!;
  }
  private take(next: Phone): void {
    const changed = next.value !== this.phone().value;
    this.phone.set(next);
    if (changed) this.change.emit(next.value);
  }
  protected move(country: unknown): void {
    this.take(movePhone(this.input, this.phone(), country as string | null));
  }
  protected typed(): void {
    this.take(typePhone(this.input, this.phone()));
  }
  protected left(): void {
    this.take(leavePhone(this.input, this.phone()));
  }
}
