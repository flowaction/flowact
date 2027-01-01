import { type SetKey } from '@flowact/angular/in-language';
import type { DateTimeMessages, MonthMessages, PickerPreset, TimeMessages } from '@flowact/ui';
import { mountDateTimePicker, mountMonthPicker, mountTimePicker, type DateHandle, type DateState } from '@flowact/ui/internal';
import { booleanAttribute, Component, Directive, input } from '@angular/core';
import { PickerField } from './date-picker.ts';
import { given } from './part.ts';

@Directive()
abstract class Sized<Messages> extends PickerField<string, Messages> {
  readonly size = input<'sm' | 'md' | 'lg'>();
  readonly clearable = input(true, { transform: booleanAttribute });

  protected more(): DateState {
    return { ...given({ size: this.size() }), clearable: this.clearable() };
  }
}

@Directive()
abstract class Timed<Messages> extends Sized<Messages> {
  /** Minutes between the times of the list, and what the arrow keys move the minute by. Any minute can be typed. */
  readonly step = input<number>();
  readonly seconds = input(false, { transform: booleanAttribute });
  readonly hourCycle = input<12 | 24>();
  readonly picker = input<'list' | 'clock' | false>('list');
  readonly presets = input<readonly PickerPreset<string | null>[]>();

  protected override more(): DateState {
    return { ...super.more(), ...(given({ step: this.step(), hourCycle: this.hourCycle(), presets: this.presets() }) as DateState), ...({ seconds: this.seconds(), picker: this.picker() } as DateState) };
  }
}

/** A time of day, typed or picked. Values are `HH:mm`. */
@Component({ selector: 'fs-time-picker', template: '', host: { class: 'fs-date-picker' } })
export class TimePicker extends Timed<TimeMessages> {
  readonly isTimeDisabled = input<(time: string) => boolean>();

  protected set(): SetKey {
    return 'timePicker';
  }

  protected mount(root: HTMLElement, state: DateState): DateHandle {
    return mountTimePicker(root, state);
  }

  protected override more(): DateState {
    return { ...super.more(), ...(given({ isTimeDisabled: this.isTimeDisabled() }) as DateState) };
  }
}

/** A date and a time of day in one control. Values are `YYYY-MM-DDTHH:mm`, the wall clock without a time zone. */
@Component({ selector: 'fs-date-time-picker', template: '', host: { class: 'fs-date-picker' } })
export class DateTimePicker extends Timed<DateTimeMessages> {
  readonly isDateDisabled = input<(date: string) => boolean>();
  readonly isTimeDisabled = input<(time: string, date: string) => boolean>();
  readonly weekStart = input<number>();
  readonly weekNumbers = input(false, { transform: booleanAttribute });

  protected set(): SetKey {
    return 'dateTimePicker';
  }

  protected mount(root: HTMLElement, state: DateState): DateHandle {
    return mountDateTimePicker(root, state);
  }

  protected override more(): DateState {
    return { ...super.more(), ...(given({ isDateDisabled: this.isDateDisabled(), isTimeDisabled: this.isTimeDisabled(), weekStart: this.weekStart() }) as DateState), weekNumbers: this.weekNumbers() };
  }
}

/** A month of a year. Values are `YYYY-MM`. */
@Component({ selector: 'fs-month-picker', template: '', host: { class: 'fs-month-picker' } })
export class MonthPicker extends Sized<MonthMessages> {
  /** With `'quarter'` it picks a quarter and the value is its first month. */
  readonly unit = input<'month' | 'quarter'>();
  readonly isMonthDisabled = input<(month: string) => boolean>();
  readonly placeholder = input<string>();

  protected set(): SetKey {
    return this.unit() === 'quarter' ? 'quarterPicker' : 'monthPicker';
  }

  protected mount(root: HTMLElement, state: DateState): DateHandle {
    return mountMonthPicker(root, state);
  }

  protected override more(): DateState {
    return { ...super.more(), ...(given({ unit: this.unit(), isMonthDisabled: this.isMonthDisabled(), placeholder: this.placeholder() }) as DateState) };
  }
}
