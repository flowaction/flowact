'use client';

import type { DateTimePickerProps, MonthPickerProps, TimePickerProps } from '@flowact/ui';
import { mountDateTimePicker, mountMonthPicker, mountTimePicker } from '@flowact/ui/internal';
import { dateField, type DateNative } from './date-picker.tsx';

/** A time of day, typed or picked. Values are `HH:mm`. */
export const TimePicker = dateField(mountTimePicker, 'fs-date-picker', 'timePicker') as (props: TimePickerProps & DateNative) => React.JSX.Element;
/** A date and a time of day in one control. Values are `YYYY-MM-DDTHH:mm`, the wall clock without a time zone. */
export const DateTimePicker = dateField(mountDateTimePicker, 'fs-date-picker', 'dateTimePicker') as (props: DateTimePickerProps & DateNative) => React.JSX.Element;
/** A month of a year. Values are `YYYY-MM`. */
export const MonthPicker = dateField(mountMonthPicker, 'fs-month-picker', 'monthPicker', 'quarterPicker') as (props: MonthPickerProps & DateNative) => React.JSX.Element;
