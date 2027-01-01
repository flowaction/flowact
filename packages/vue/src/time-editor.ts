/**
 * Vue wrappers over the framework-free time value editors. Props are the core options, with the value as `modelValue`
 * for `v-model`: an edit emits `update:modelValue` with the entered value once it is complete and differs, and a
 * `modelValue` that differs from the one the editor holds (by `changedValue`) recreates the editor to show it. Passing
 * back what was emitted keeps the editor, its focus, and any partly entered text. A change of any other prop recreates
 * it. The editor instance is exposed as `engine`.
 */
import {
  changedCalendar,
  changedValue,
  createDurationEditor,
  createRangeEditor,
  createRecurrenceEditor,
  createTimeEditor,
  createWorkCalendarEditor,
  type DurationEditorOptions,
  type RecurrenceEditorOptions,
  type RecurrenceValue,
  type TimeEditorMessages,
  type TimeEditorOptions,
  type TimeRange,
  type TimeRangeEditorOptions,
  type WorkCalendarEditorOptions,
  type WorkCalendarMessages,
} from '@flowact/time-editor';
import { defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { useInLanguage } from './language.ts';
import { defined, DURATION_EDITOR, keep, keysOf, RECURRENCE_EDITOR, TIME_EDITOR, TIME_RANGE_EDITOR, WORK_CALENDAR_EDITOR } from './options.ts';

type Value = TimeEditorOptions['value'] | TimeRange | DurationEditorOptions['value'] | RecurrenceValue;
/** The work calendar the calendar editor binds, taken from its options so the wrapper needs no scheduling import. */
type CalendarSpec = WorkCalendarEditorOptions['value'];
interface Engine {
  destroy(): void;
}
/** Whether a `modelValue` is one the editor does not hold, so it must be made again to show it. */
const byValue = (value: Value, was: Value): boolean => changedValue<NonNullable<Value>>(value, was) !== undefined;
const byCalendar = (value: CalendarSpec, was: CalendarSpec): boolean => changedCalendar(value, was) !== undefined;

const label = { type: String, required: true } as const;
const zone = { type: String };
const recordZone = { type: String as PropType<string | undefined> };
const readOnly = { type: Boolean as PropType<boolean | undefined>, default: undefined };
const step = { type: Number as PropType<number | undefined> };
const picker = { type: String as PropType<TimeEditorOptions['picker']> };
const dateGrid = { type: Function as PropType<TimeEditorOptions['dateGrid']> };
const segmentedInput = { type: Function as PropType<TimeEditorOptions['segmentedInput']> };
const decorate = { type: Function as PropType<TimeEditorOptions['decorate']> };
const calendar = { type: Object as PropType<TimeEditorOptions['calendar']> };
const locale = { type: String as PropType<string | undefined> };
const hourCycle = { type: String as PropType<TimeEditorOptions['hourCycle']> };
const calendarSystem = { type: String as PropType<string | undefined> };
const weekStart = { type: Number as PropType<number | undefined> };
const weekNumbering = { type: Object as PropType<TimeEditorOptions['weekNumbering']> };
const messages = { type: Object as PropType<Partial<TimeEditorMessages>> };
const icons = { type: Object as PropType<TimeEditorOptions['icons']> };

/**
 * Mounts the editor `create` makes in `host`, and makes it again when a prop in `keys` changes or `modelValue` differs
 * from the value it holds: the last `modelValue` shown or emitted.
 */
function setupEditor<V extends Value | CalendarSpec, P extends object, K extends keyof P>(
  props: P & { readonly modelValue: V },
  keys: readonly K[],
  emit: (value: V) => void,
  create: (host: HTMLElement, options: { [Q in K]: Exclude<P[Q], undefined> }, value: V, onChange: (value: V) => void) => Engine,
  differs: (value: V, was: V) => boolean,
) {
  const host = ref<HTMLElement | null>(null);
  const engine = shallowRef<Engine | null>(null);
  let held = props.modelValue;
  const make = (): void => {
    engine.value = create(host.value as HTMLElement, defined(props, keys), held, (value) => {
      held = value;
      emit(value);
    });
  };
  const destroy = (): void => {
    engine.value?.destroy();
    engine.value = null;
  };
  const remake = (): void => {
    destroy();
    make();
  };
  onMounted(make);
  onBeforeUnmount(destroy);
  /** The list the editor was made from: a render that built one of these options again with the content it had is no change. */
  let kept: readonly unknown[] = [];
  watch(() => (kept = keep(kept, keys.map((k) => props[k]))), remake);
  watch(
    () => props.modelValue,
    (value) => {
      if (!differs(value, held)) return;
      held = value;
      remake();
    },
  );
  return { host, engine };
}

export const TimeEditor = /* @__PURE__ */ defineComponent({
  name: 'FsTimeEditor',
  props: {
    modelValue: { type: [Object, null] as PropType<TimeEditorOptions['value']>, required: true },
    label,
    dateOnly: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    zone,
    recordZone,
    readOnly,
    step,
    picker,
    dateGrid,
    segmentedInput,
    decorate,
    shortcuts: { type: Array as PropType<TimeEditorOptions['shortcuts']> },
    floating: { type: String as PropType<TimeEditorOptions['floating']> },
    calendar,
    locale,
    hourCycle,
    calendarSystem,
    weekStart,
    weekNumbering,
    messages,
    icons,
  },
  emits: { 'update:modelValue': (_: TimeEditorOptions['value']) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('timeEditor', asked);
    return setupEditor(props, keysOf(TIME_EDITOR, 'recreate'), (v) => emit('update:modelValue', v), (host, options, value, onChange) =>
      createTimeEditor(host, { ...options, value, onChange }), byValue,
    );
  },
  expose: ['engine'],
  render() {
    return h('span', { ref: 'host' });
  },
});

/** The range as one `modelValue`, so it binds with one `v-model`; the core options' `start` and `end`. */
export const TimeRangeEditor = /* @__PURE__ */ defineComponent({
  name: 'FsTimeRangeEditor',
  props: {
    modelValue: { type: Object as PropType<TimeRange>, required: true },
    label,
    dateOnly: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    zone,
    recordZone: { type: [String, Object] as PropType<TimeRangeEditorOptions['recordZone']> },
    readOnly,
    step,
    picker,
    dateGrid,
    segmentedInput,
    decorate,
    months: { type: Number as PropType<number | undefined> },
    shortcuts: { type: Array as PropType<TimeRangeEditorOptions['shortcuts']> },
    floating: { type: [String, Object] as PropType<TimeRangeEditorOptions['floating']> },
    calendar,
    locale,
    hourCycle,
    calendarSystem,
    weekStart,
    weekNumbering,
    messages,
    icons,
  },
  emits: { 'update:modelValue': (_: TimeRange) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('timeEditor', asked);
    return setupEditor(props, keysOf(TIME_RANGE_EDITOR, 'recreate'), (v) => emit('update:modelValue', v), (host, options, value, onChange) =>
      createRangeEditor(host, { ...options, ...value, onChange }), byValue,
    );
  },
  expose: ['engine'],
  render() {
    return h('span', { ref: 'host' });
  },
});

export const DurationEditor = /* @__PURE__ */ defineComponent({
  name: 'FsDurationEditor',
  props: {
    modelValue: { type: [Number, null] as PropType<DurationEditorOptions['value']>, required: true },
    label,
    basis: { type: String as PropType<DurationEditorOptions['basis']>, required: true },
    hoursPerDay: { type: Number },
    daysPerWeek: { type: Number },
    readOnly,
    messages,
  },
  emits: { 'update:modelValue': (_: DurationEditorOptions['value']) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('timeEditor', asked);
    return setupEditor(props, keysOf(DURATION_EDITOR, 'recreate'), (v) => emit('update:modelValue', v), (host, options, value, onChange) =>
      createDurationEditor(host, { ...options, value, onChange }), byValue,
    );
  },
  expose: ['engine'],
  render() {
    return h('span', { ref: 'host' });
  },
});

export const RecurrenceEditor = /* @__PURE__ */ defineComponent({
  name: 'FsRecurrenceEditor',
  props: {
    modelValue: { type: Object as PropType<RecurrenceValue>, required: true },
    label,
    start: { type: Object as PropType<RecurrenceEditorOptions['start']>, required: true },
    zone,
    floating: { type: String as PropType<RecurrenceEditorOptions['floating']> },
    calendar,
    dateGrid,
    segmentedInput,
    locale,
    calendarSystem,
    weekStart,
    readOnly,
    messages,
    icons,
  },
  emits: { 'update:modelValue': (_: RecurrenceValue) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('timeEditor', asked);
    return setupEditor(props, keysOf(RECURRENCE_EDITOR, 'recreate'), (v) => emit('update:modelValue', v), (host, options, value, onChange) =>
      createRecurrenceEditor(host, { ...options, value, onChange }), byValue,
    );
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host' });
  },
});

export const WorkCalendarEditor = /* @__PURE__ */ defineComponent({
  name: 'FsWorkCalendarEditor',
  props: {
    modelValue: { type: Object as PropType<CalendarSpec>, required: true },
    label,
    readOnly,
    locale,
    hourCycle,
    calendarSystem,
    weekStart,
    weekNumbering,
    dateGrid,
    segmentedInput,
    icons,
    messages: { type: Object as PropType<WorkCalendarMessages> },
  },
  emits: { 'update:modelValue': (_: CalendarSpec) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('workCalendar', asked);
    return setupEditor(props, keysOf(WORK_CALENDAR_EDITOR, 'recreate'), (v) => emit('update:modelValue', v), (host, options, value, onChange) =>
      createWorkCalendarEditor(host, { ...options, value, onChange }), byCalendar,
    );
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host' });
  },
});
