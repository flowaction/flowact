import { type SetKey, useLocale, useMessages } from '@flowact/angular/in-language';
import type { Attrs, DateMessages, DateValue, PickerPreset } from '@flowact/ui';
import { mountCalendar, mountDatePicker, type DateHandle, type DateState } from '@flowact/ui/internal';
import { afterNextRender, booleanAttribute, Component, DestroyRef, Directive, effect, ElementRef, inject, input, output, signal, untracked } from '@angular/core';
import { FormValue } from './form-control.ts';
import { given } from './part.ts';

/** What every picker has, and the editor kept in step with its inputs. */
@Directive()
export abstract class PickerField<Value extends DateValue, Messages> extends FormValue {
  /** Null for none. Left out, the component keeps it. */
  readonly value = input<Value | null>();
  readonly defaultValue = input<Value | null>();
  readonly min = input<string>();
  readonly max = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly name = input<string>();
  readonly locale = input<string>();
  readonly messages = input<Partial<Messages>>();
  /** `id` and the ARIA attributes of the control: Angular cannot hand on what is written on the host. */
  readonly aria = input<Attrs>({});
  readonly valueChange = output<Value | null>();
  private readonly now = this.filled(this.value, () => null);

  constructor() {
    super();
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const reported = signal(0);
    const region = useLocale(() => this.locale());
    const told = useMessages(() => this.set(), () => this.messages() as object | undefined);
    let handle: DateHandle | undefined;
    const state = (): DateState => ({
      ...(given({
        value: this.now(),
        defaultValue: this.defaultValue(),
        min: this.min(),
        max: this.max(),
        name: this.name(),
        locale: region(),
        messages: told() as DateState['messages'],
      }) as DateState),
      ...this.more(),
      disabled: this.disabled(),
      readOnly: this.readOnly(),
      required: this.required(),
      aria: this.marked(this.aria()),
      onChange: (value) => {
        this.report(this.value, this.valueChange, value as Value | null);
        // Also when the app keeps the old value, so the control goes back to it.
        reported.update((n) => n + 1);
      },
    });
    afterNextRender(() => (handle = this.mount(element, untracked(state))));
    effect(() => {
      reported();
      const next = state();
      untracked(() => handle?.update(next));
    });
    inject(DestroyRef).onDestroy(() => handle?.destroy());
  }

  /** The set of a language its texts are in. */
  protected abstract set(): SetKey;
  protected abstract mount(root: HTMLElement, state: DateState): DateHandle;
  protected abstract more(): DateState;
}

/** The inputs DatePicker and Calendar share. Values are `YYYY-MM-DD`, or with `range` a `{ start, end }` of them. */
@Directive()
abstract class DateField extends PickerField<NonNullable<DateValue>, DateMessages> {
  readonly range = input(false, { transform: booleanAttribute });
  /** With `'week'` a pick takes the whole week and the value is its first day. */
  readonly unit = input<'day' | 'week'>();
  readonly isDateDisabled = input<(date: string) => boolean>();
  readonly unbroken = input(false, { transform: booleanAttribute });
  readonly endName = input<string>();
  readonly weekStart = input<number>();
  readonly weekNumbers = input(false, { transform: booleanAttribute });
  readonly months = input<number>();

  protected set(): SetKey {
    return 'datePicker';
  }

  protected more(): DateState {
    return { ...given({ unit: this.unit(), isDateDisabled: this.isDateDisabled(), endName: this.endName(), weekStart: this.weekStart(), months: this.months() }), range: this.range(), unbroken: this.unbroken(), weekNumbers: this.weekNumbers() };
  }
}

/** One date typed or picked, or with `range` a start and an end. */
@Component({ selector: 'fs-date-picker', template: '', host: { class: 'fs-date-picker' } })
export class DatePicker extends DateField {
  readonly size = input<'sm' | 'md' | 'lg'>();
  readonly clearable = input(true, { transform: booleanAttribute });
  /** Listed beside the calendar. One that starts or ends on a day that cannot be picked is off. */
  readonly presets = input<readonly PickerPreset<DateValue>[]>();

  protected mount(root: HTMLElement, state: DateState): DateHandle {
    return mountDatePicker(root, state);
  }

  protected override more(): DateState {
    return { ...super.more(), ...given({ size: this.size(), presets: this.presets() }), clearable: this.clearable() };
  }
}

/** The same calendar, open on the page. */
@Component({ selector: 'fs-calendar', template: '', host: { class: 'fs-calendar' } })
export class Calendar extends DateField {
  protected mount(root: HTMLElement, state: DateState): DateHandle {
    return mountCalendar(root, state);
  }
}
