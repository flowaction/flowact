/** Timeline view demo, Vue: the vanilla page's tasks and options through the Vue wrapper, with `preset`, `date`, and `calendar` as props. */
import type { ItemContentContext, TimelineView as TimelineEngine, TimelineViewTooltipContext } from '@flowact/timeline-view';
import { TimelineView } from '@flowact/vue';
import { computed, createApp, defineComponent, h, inject, provide, ref, shallowRef, type PropType } from 'vue';
import type { Task } from './timeline-view-scenario.ts';
import { ALL_DAY, allDayAgain, changes, freshLength, itemText, opens, options, periods, persons, selections, server, store, titleHas, tooltipText, type TimelineViewDemo } from './timeline-view-setup.ts';

// `?itemContent` and `?tooltip` draw through the wrapper's own slots, not the core options, so the Teleports are what run.
const { itemContent: coreItem, tooltip: coreTip, ...rest } = options;
const ItemText = defineComponent({
  props: { ctx: { type: Object as PropType<ItemContentContext<Task>>, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    return () => h('span', { 'data-parent': parent }, itemText(props.ctx));
  },
});
const TooltipText = defineComponent({
  props: { ctx: { type: Object as PropType<TimelineViewTooltipContext<Task>>, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    return () => h('span', { 'data-parent': parent }, tooltipText(props.ctx));
  },
});

const preset = ref(options.preset);
const date = ref(options.date);
const calendar = shallowRef(options.calendar);
const label = ref<string | undefined>(undefined);
const toolbar = shallowRef(options.toolbar);
const filter = shallowRef(options.filter);
const selection = shallowRef(options.selection);
const tick = ref(0);
const length = computed(() => freshLength(tick.value));
const timeline = ref<InstanceType<typeof TimelineView> | null>(null);

performance.mark('fs:render-start');
const app = createApp({
  setup() {
    provide('parent-value', 'parent');
    return () =>
      h(
        TimelineView,
        {
          ...rest,
          preset: preset.value,
          date: date.value,
          calendar: calendar.value,
          ...(label.value !== undefined && { label: label.value }),
          toolbar: toolbar.value,
          filter: filter.value,
          ...(selection.value && { selection: selection.value }),
          ...(length.value && { defaultDuration: length.value }),
          onPresetChange: (p: NonNullable<typeof options.preset>) => {
            options.onPresetChange?.(p);
            preset.value = p;
          },
          onDateChange: (d: ReturnType<TimelineEngine['getDate']>) => {
            options.onDateChange?.(d);
            date.value = d;
          },
          ref: timeline,
        },
        { ...(coreItem && { item: (ctx: ItemContentContext<Task>) => h(ItemText, { ctx }) }), ...(coreTip && { tooltip: (ctx: TimelineViewTooltipContext<Task>) => h(TooltipText, { ctx }) }) },
      );
  },
});
app.mount('#root');
performance.mark('fs:first-render');

const demo: TimelineViewDemo = {
  show(p, d) {
    preset.value = p;
    date.value = d;
  },
  allDay: (same) => void (calendar.value = same ? allDayAgain() : ALL_DAY),
  filter: (text) => void (filter.value = titleHas(text)),
  selection: (ids) => void (selection.value = ids),
  label: () => void (label.value = 'Renamed'),
  toolbar: (on) => void (toolbar.value = on),
  bump: () => void (tick.value += 1),
  unmount: () => app.unmount(),
};
const engine = (): TimelineEngine | null | undefined => timeline.value?.engine;
Object.defineProperty(window, 'timeline', { get: engine, configurable: true });
Object.assign(window, { store, persons, periods, changes, selections, opens, server, demo });
