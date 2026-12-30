/** Time value editor, Vue: the time value editor pages' values (time-editor-setup.ts) bound to the Vue editors with `v-model`. Save writes the bound values. */
import { DurationEditor, RecurrenceEditor, TimeEditor, TimeRangeEditor } from '@flowact/vue';
import { createApp, h, ref, shallowRef } from 'vue';
import { changed, DURATION_KEYS, mountPage, options, RANGE_KEYS, retune, TIME_KEYS, values, type TimeEditorDemo, type Values } from './time-editor-setup.ts';

const bound = ref<Values>(values());
const tuned = shallowRef(options);
const field = (label: string, editor: ReturnType<typeof h>) => h('p', [h('span', label), ' ', editor]);

performance.mark('fs:render-start');
const app = createApp({
  setup: () => () => {
    const v = bound.value;
    const o = tuned.value;
    return [
      ...TIME_KEYS.map((k) =>
        field(o.times[k].label, h(TimeEditor, { ...o.times[k], modelValue: v.times[k], 'onUpdate:modelValue': (x: Values['times'][typeof k]) => (changed(), (v.times[k] = x)) })),
      ),
      ...RANGE_KEYS.map((k) =>
        field(o.ranges[k].label, h(TimeRangeEditor, { ...o.ranges[k], modelValue: v.ranges[k], 'onUpdate:modelValue': (x: Values['ranges'][typeof k]) => (changed(), (v.ranges[k] = x)) })),
      ),
      ...DURATION_KEYS.map((k) =>
        field(o.durations[k].label, h(DurationEditor, { ...o.durations[k], modelValue: v.durations[k], 'onUpdate:modelValue': (x: number | null) => (changed(), (v.durations[k] = x)) })),
      ),
      h(RecurrenceEditor, { ...o.repeat, modelValue: v.repeat, 'onUpdate:modelValue': (x: Values['repeat']) => (changed(), (bound.value = { ...v, repeat: x })) }),
    ];
  },
});
app.mount('#root');
mountPage(() => bound.value);
performance.mark('fs:first-render');

const demo: TimeEditorDemo = { set: (next) => void (bound.value = next), retune: (change) => void (tuned.value = retune(change)), unmount: () => app.unmount() };
Object.assign(window, { demo });
