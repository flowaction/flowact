import { activeIn } from '@flowact/dom/internal';
import type { Attrs } from '@flowact/ui';
import { afterNextRender, booleanAttribute, computed, DestroyRef, Directive, inject, input, type InputSignal, numberAttribute, output, type OutputEmitterRef, type Signal } from '@angular/core';
import { SIGNAL, signalSetFn } from '@angular/core/primitives/signals';
import { host } from './item-icon.ts';

/** An optional number, `min="3"` too. */
export const maybeNumber = (value: unknown): number | undefined => (value === undefined || value === null ? undefined : numberAttribute(value));

/** Runs with the host element once it is rendered, and stops when it goes. In a constructor. */
export function mounted(mount: (el: HTMLElement) => () => void): void {
  const element = host();
  let stop = () => {};
  afterNextRender(() => (stop = mount(element)));
  inject(DestroyRef).onDestroy(() => stop());
}

/** What an empty list holds, one array so a control does not see a new value each time. */
export const NONE: readonly never[] = [];

/**
 * A control that `formControlName`, `[formControl]`, `[(ngModel)]` and `[formField]` can hold. Since Angular 22 they take any
 * component with a `value` or `checked` input and its `Change` output: they set that input, `disabled`, `required`,
 * `invalid` and `touched`, and listen to `touch`. So there is no value accessor here and no import of `@angular/forms`.
 */
@Directive({ host: { '(focusout)': 'left()' } })
export abstract class FormValue {
  /** Marks the control as wrong. A form directive sets it, and then it shows once the control was touched. */
  readonly invalid = input(false, { transform: booleanAttribute });
  /** @internal Only a form directive sets it, so it also tells that one holds the value. */
  readonly touched = input<boolean>();
  /** @internal Focus left the whole control. */
  readonly touch = output<void>();
  protected readonly wrong = computed(() => this.invalid() && this.touched() !== false);
  private readonly element = host();
  private readonly destroyed = inject(DestroyRef);
  private resetting = false;

  constructor() {
    afterNextRender(() => {
      if (this.touched() === undefined) return;
      const page = this.element.getRootNode();
      const listen = () => {
        this.resetting = true;
        // The controls go back in a timer of their own, set during this event.
        setTimeout(() => setTimeout(() => (this.resetting = false)));
      };
      page.addEventListener('reset', listen, true);
      this.destroyed.onDestroy(() => page.removeEventListener('reset', listen, true));
    });
  }

  /** The value to draw. Null and undefined from a form are the empty value; undefined without one leaves the value to the control. */
  protected filled<V>(held: Signal<V>, empty: () => NoInfer<V>): Signal<V> {
    return computed(() => (this.touched() === undefined ? held() : (held() ?? empty())));
  }

  /** Reports what the user did. */
  protected report<V>(held: Signal<unknown>, change: OutputEmitterRef<V>, value: V): void {
    // The form has its own answer to a reset, and has written it already.
    if (this.resetting) return;
    this.hold(held, value);
    change.emit(value);
  }

  /**
   * A form directive does not write back what it was told, so the input takes it here, as a `model()` would.
   *
   * This depends on an Angular internal: `SIGNAL` and `signalSetFn` of `@angular/core/primitives/signals` come with no
   * promise of stability. Run on Angular 22.3.0 only. The public ways do not do it:
   * - `model()` keeps and emits in one step (`set` in its source), so without a form the app could not keep the old value.
   * - A `linkedSignal` over the input misses a form that writes the value the input still has: the input does not
   *   change, so what the user did stays drawn.
   */
  protected hold(held: Signal<unknown>, value: unknown): void {
    if (this.touched() !== undefined) signalSetFn((held as InputSignal<unknown>)[SIGNAL], value);
  }

  /** `aria`, with the mark of a wrong control. */
  protected marked(aria: Attrs): Attrs {
    return this.wrong() ? { ...aria, 'aria-invalid': 'true' } : aria;
  }

  protected left(): void {
    // A popup that closes drops focus before it gives it back, and a window that loses focus keeps it here.
    setTimeout(() => {
      if (!this.destroyed.destroyed && !this.element.contains(activeIn(this.element))) this.touch.emit();
    });
  }
}

/** The inputs of every control that holds a value for a form. */
@Directive()
export abstract class FormControlInputs extends FormValue {
  readonly name = input<string>();
  /** The id of a form elsewhere on the page. */
  readonly form = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  /** `id`, ARIA and other native attributes for the control: Angular cannot hand on what is written on the host. */
  readonly aria = input<Attrs>({});
}
