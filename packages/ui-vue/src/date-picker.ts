import type { DateMessages, DateValue, PickerPreset } from '@flowact/ui';
import { mountCalendar, mountDatePicker, splitControl, type DateHandle, type DateState } from '@flowact/ui/internal';
import { type SetKey, useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, type PropType } from 'vue';

const shared = {
  /** `YYYY-MM-DD`, or with `range` a `{ start, end }` of them; null for none. Left out, the component keeps it. */
  modelValue: { type: [String, Object] as PropType<DateValue>, default: undefined },
  defaultValue: { type: [String, Object] as PropType<DateValue>, default: undefined },
  range: Boolean,
  /** With `'week'` a pick takes the whole week and the value is its first day. */
  unit: String as PropType<'day' | 'week'>,
  min: String,
  max: String,
  isDateDisabled: Function as PropType<(date: string) => boolean>,
  unbroken: Boolean,
  disabled: Boolean,
  readOnly: Boolean,
  required: Boolean,
  name: String,
  endName: String,
  locale: String,
  weekStart: Number,
  weekNumbers: Boolean,
  months: Number,
  messages: Object as PropType<Partial<DateMessages>>,
};
// Never, so `v-model` takes a ref of a date and a ref of a range alike.
const emits = { 'update:modelValue': (_value: never) => true };

/** `id` and `aria-*` go to the control, the rest to the element around it. */
export function dateSetup(mount: (root: HTMLElement, state: DateState) => DateHandle, cls: string, set: SetKey | (() => SetKey), asked: Readonly<Record<string, unknown>>, attrs: Record<string, unknown>, emit: (value: DateValue) => void) {
  const props = useInLanguage(set, asked);
  const root = ref<HTMLElement>();
  let handle: DateHandle | undefined;
  const state = (): DateState => {
    const { modelValue, ...own } = props;
    return {
      ...Object.fromEntries(Object.entries(own).filter(([, value]) => value !== undefined)),
      value: modelValue as DateValue | undefined,
      aria: splitControl(attrs).control,
      onChange: (value) => {
        emit(value);
        // Also when the app keeps the old value, so the control goes back to it.
        void nextTick(() => handle?.update(state()));
      },
    };
  };
  onMounted(() => (handle = mount(root.value as HTMLElement, state())));
  onUpdated(() => handle?.update(state()));
  onBeforeUnmount(() => {
    handle?.destroy();
    handle = undefined;
  });
  return () => {
    // Read here, so a change of any prop is an update.
    for (const name in props) void props[name];
    const { class: extra, ...rest } = splitControl(attrs).root;
    return h('div', { ...rest, class: [cls, extra], ref: root });
  };
}

/** One date typed or picked, or with `range` a start and an end. */
export const DatePicker = /* @__PURE__ */ defineComponent({
  name: 'FsDatePicker',
  inheritAttrs: false,
  props: { ...shared, size: String as PropType<'sm' | 'md' | 'lg'>, clearable: { type: Boolean, default: true }, presets: Array as PropType<readonly PickerPreset<DateValue>[]> },
  emits,
  setup: (props, { attrs, emit }) => dateSetup(mountDatePicker, 'fs-date-picker', 'datePicker', props, attrs, (value) => emit('update:modelValue', value as never)),
});

/** The same calendar, open on the page. */
export const Calendar = /* @__PURE__ */ defineComponent({
  name: 'FsCalendar',
  inheritAttrs: false,
  props: shared,
  emits,
  setup: (props, { attrs, emit }) => dateSetup(mountCalendar, 'fs-calendar', 'datePicker', props, attrs, (value) => emit('update:modelValue', value as never)),
});
