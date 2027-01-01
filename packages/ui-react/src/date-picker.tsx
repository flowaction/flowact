'use client';

import { type SetKey, useLocale, useMessages } from '@flowact/react/language';
import type { CalendarProps, DatePickerProps } from '@flowact/ui';
import { DATE_PROPS, mountCalendar, mountDatePicker, splitControl, type DateHandle, type DateState } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, type Ref, useCallback, useEffect, useReducer, useRef } from 'react';
import { takesRef } from './compat.ts';

/** `id` and `aria-*` go to the control, the rest to the element around it. */
export type DateNative = Omit<ComponentPropsWithRef<'div'>, (typeof DATE_PROPS)[number] | 'children'> & { [data: `data-${string}`]: unknown };

/** `quarters` is the message set of a picker of quarters, which says some things in other words. */
export const dateField = (mount: (root: HTMLElement, state: DateState) => DateHandle, cls: string, set: SetKey, quarters = set) =>
  takesRef(function DateField({ className, ref, ...asked }: DateState & DateNative) {
    const messages = useMessages((asked.unit as string | undefined) === 'quarter' ? quarters : set, asked.messages as object | undefined);
    const locale = useLocale(asked.locale);
    const props = { ...asked, messages, locale };
    const root = useRef<HTMLDivElement | null>(null);
    const handle = useRef<DateHandle | null>(null);
    const [, redraw] = useReducer((n: number) => n + 1, 0);
    const given = props as Readonly<Record<string, unknown>>;
    const own = Object.fromEntries(DATE_PROPS.flatMap((name) => (given[name] === undefined ? [] : [[name, given[name]]]))) as DateState;
    const { control, root: rest } = splitControl(Object.fromEntries(Object.entries(props).filter(([name]) => !(DATE_PROPS as readonly string[]).includes(name))));
    const latest = useRef<DateState>(own);
    latest.current = {
      ...own,
      aria: control,
      onChange: (value) => {
        own.onChange?.(value);
        // Also when the app keeps the old value, so the control goes back to it.
        redraw();
      },
    };
    useEffect(() => {
      handle.current = mount(root.current as HTMLElement, latest.current);
      return () => handle.current?.destroy();
    }, []);
    useEffect(() => handle.current?.update(latest.current));
    const hold = useCallback(
      (el: HTMLDivElement | null) => {
        root.current = el;
        if (typeof ref === 'function') return ref(el);
        if (ref) (ref as { current: HTMLDivElement | null }).current = el;
        return undefined;
      },
      [ref as Ref<HTMLDivElement>],
    );
    return <div {...rest} className={className ? `${cls} ${className}` : cls} ref={hold} />;
  });

/** One date typed or picked, or with `range` a start and an end. Values are `YYYY-MM-DD`. */
export const DatePicker = dateField(mountDatePicker, 'fs-date-picker', 'datePicker') as (props: DatePickerProps & DateNative) => React.JSX.Element;
/** The same calendar, open on the page. */
export const Calendar = dateField(mountCalendar, 'fs-calendar', 'datePicker') as (props: CalendarProps & DateNative) => React.JSX.Element;
