import type { DateTimeMessages, DateValue, MonthMessages, PickerPreset, TimeMessages } from '@flowact/ui';
import { mountDateTimePicker, mountMonthPicker, mountTimePicker } from '@flowact/ui/internal';
import { defineComponent, type PropType } from 'vue';
import { dateSetup } from './date-picker.ts';

const text = { type: String as PropType<string | null>, default: undefined };
const shared = {
  /** Null for none. Left out, the component keeps it. */
  modelValue: text,
  defaultValue: text,
  min: String,
  max: String,
  size: String as PropType<'sm' | 'md' | 'lg'>,
  clearable: { type: Boolean, default: true },
  disabled: Boolean,
  readOnly: Boolean,
  required: Boolean,
  name: String,
  locale: String,
};
const timed = {
  ...shared,
  step: Number,
  seconds: Boolean,
  hourCycle: Number as PropType<12 | 24>,
  picker: { type: [String, Boolean] as PropType<'list' | 'clock' | false>, default: 'list' as const },
  presets: Array as PropType<readonly PickerPreset<string | null>[]>,
};
const emits = { 'update:modelValue': (_value: string | null) => true };
const said = (emit: (event: 'update:modelValue', value: string | null) => void) => (value: DateValue) => emit('update:modelValue', value as string | null);

/** A time of day, typed or picked. Values are `HH:mm`. */
export const TimePicker = /* @__PURE__ */ defineComponent({
  name: 'FsTimePicker',
  inheritAttrs: false,
  props: { ...timed, isTimeDisabled: Function as PropType<(time: string) => boolean>, messages: Object as PropType<Partial<TimeMessages>> },
  emits,
  setup: (props, { attrs, emit }) => dateSetup(mountTimePicker, 'fs-date-picker', 'timePicker', props, attrs, said(emit)),
});

/** A date and a time of day in one control. Values are `YYYY-MM-DDTHH:mm`, the wall clock without a time zone. */
export const DateTimePicker = /* @__PURE__ */ defineComponent({
  name: 'FsDateTimePicker',
  inheritAttrs: false,
  props: {
    ...timed,
    isDateDisabled: Function as PropType<(date: string) => boolean>,
    isTimeDisabled: Function as PropType<(time: string, date: string) => boolean>,
    weekStart: Number,
    weekNumbers: Boolean,
    messages: Object as PropType<Partial<DateTimeMessages>>,
  },
  emits,
  setup: (props, { attrs, emit }) => dateSetup(mountDateTimePicker, 'fs-date-picker', 'dateTimePicker', props, attrs, said(emit)),
});

/** A month of a year. Values are `YYYY-MM`. */
export const MonthPicker = /* @__PURE__ */ defineComponent({
  name: 'FsMonthPicker',
  inheritAttrs: false,
  props: { ...shared, unit: String as PropType<'month' | 'quarter'>, isMonthDisabled: Function as PropType<(month: string) => boolean>, placeholder: String, messages: Object as PropType<Partial<MonthMessages>> },
  emits,
  setup: (props, { attrs, emit }) => dateSetup(mountMonthPicker, 'fs-month-picker', () => (props.unit === 'quarter' ? 'quarterPicker' : 'monthPicker'), props, attrs, said(emit)),
});
