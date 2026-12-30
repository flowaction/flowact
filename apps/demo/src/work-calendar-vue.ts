/** Work calendar editor, Vue: the work calendar editor pages' value (work-calendar-setup.ts) bound to the Vue editor with `v-model`. Save writes the bound value. */
import type { CalendarSpec } from '@flowact/scheduling';
import { WorkCalendarEditor } from '@flowact/vue';
import { createApp, h, shallowRef } from 'vue';
import { changed, mountPage, options, retune, value, type WorkCalendarDemo } from './work-calendar-setup.ts';

const bound = shallowRef<CalendarSpec>(value());
const tuned = shallowRef(options);

performance.mark('fs:render-start');
const app = createApp({
  setup: () => () =>
    h(WorkCalendarEditor, { ...tuned.value, modelValue: bound.value, 'onUpdate:modelValue': (x: CalendarSpec) => (changed(), (bound.value = x)) }),
});
app.mount('#root');
mountPage(() => bound.value);
performance.mark('fs:first-render');

const demo: WorkCalendarDemo = { set: (next) => void (bound.value = next), retune: (change) => void (tuned.value = retune(change)), unmount: () => app.unmount() };
Object.assign(window, { demo });
