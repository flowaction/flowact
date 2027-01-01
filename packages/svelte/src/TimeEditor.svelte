<!--
  Svelte wrapper over the framework-free time value editor. Props are the core options, with `value` bindable
  (`bind:value`): an edit sets it, and calls `onChange`, with the entered value once it is complete and differs, and a
  `value` that differs from the one the editor holds (by `changedValue`) recreates the editor to show it. Setting back
  what the editor gave keeps the editor, its focus, and any partly entered text. A change of any other prop recreates it.
  The range, duration, and recurrence editors share this module's `editorHost`.
-->
<script module lang="ts">
  import { changedCalendar, changedValue, type DurationEditorOptions, type RecurrenceValue, type TimeEditorOptions, type TimeRange, type WorkCalendarEditorOptions } from '@flowact/time-editor';
  import { untrack } from 'svelte';
  import { watch } from './Grid.svelte';
  import { useInLanguage } from './language.ts';
  import { keep } from './options.ts';

  type Value = TimeEditorOptions['value'] | TimeRange | DurationEditorOptions['value'] | RecurrenceValue;
  /** The work calendar the calendar editor binds, taken from its options so the wrapper needs no scheduling import. */
  type CalendarSpec = WorkCalendarEditorOptions['value'];

  /** Whether a `value` prop is one the editor does not hold, so it must be made again to show it. */
  export const byValue = (value: Value, was: Value): boolean => changedValue<NonNullable<Value>>(value, was) !== undefined;
  export const byCalendar = (value: CalendarSpec, was: CalendarSpec): boolean => changedCalendar(value, was) !== undefined;

  /**
   * The attachment that mounts the editor `create` makes, and the editor. It makes the editor again when one of the
   * props `options` gives holds another value (by `same`, so an array or object written inline and built again with
   * the content it had is no change), or `read` gives a value that differs from the value the editor holds: the last
   * one shown or given to `write`. Props that keep their values, as a spread of a replaced object with the same
   * values does, keep the editor.
   */
  export function editorHost<V extends Value | CalendarSpec, E extends { destroy(): void }>(
    read: () => V,
    write: (value: V) => void,
    options: () => readonly unknown[],
    create: (host: HTMLElement, value: V, onChange: (value: V) => void) => E,
    differs: (value: V, was: V) => boolean,
  ): { attach: (host: HTMLElement) => () => void; engine: () => E | null } {
    let held = untrack(read);
    let given = untrack(options);
    let host: HTMLElement | null = null;
    let current: E | null = null;
    const make = (el: HTMLElement): void => {
      current = create(el, held, (value) => {
        held = value;
        write(value);
      });
    };
    watch(
      () => [read(), options()] as const,
      ([value, now]) => {
        const changed = differs(value, held);
        const next = keep(given, now);
        if (!changed && next === given) return;
        if (changed) held = value;
        given = next;
        if (!host) return;
        current?.destroy();
        make(host);
      },
    );
    return {
      engine: () => current,
      attach(el) {
        host = el;
        untrack(() => make(el));
        return () => {
          current?.destroy();
          current = null;
          host = null;
        };
      },
    };
  }
</script>

<script lang="ts">
  import { createTimeEditor, type TimeEditor as TimeEngine } from '@flowact/time-editor';
  import { defined } from './options.ts';
  import { CREATE, type TimeEditorProps } from './time-editor.ts';

  let { value = $bindable(), ...props }: TimeEditorProps = $props();
  const filled = useInLanguage('timeEditor', () => props);
  const editor = editorHost<TimeEditorOptions['value'], TimeEngine>(
    () => value,
    (v) => {
      value = v;
      props.onChange?.(v);
    },
    () => CREATE.time.map((k) => filled[k]),
    (host, v, onChange) => createTimeEditor(host, { ...defined(filled, CREATE.time), value: v, onChange }),
    byValue,
  );

  export function engine(): TimeEngine | null {
    return editor.engine();
  }
</script>

<span {@attach editor.attach}></span>
