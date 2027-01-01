/**
 * Scheduler demo, Vue: the scheduler page's scenario through the Vue wrapper, with `view` and `date` as props that follow
 * the user's navigation. `?content=app` renders event content from the `event` slot as components that inject a value
 * provided above, and `?editor=custom` replaces the event editor with a Vue one-textarea editor of the title that injects
 * the same value.
 */
import type { WallTime } from '@flowact/recurrence';
import type { EventContentContext, Scheduler as SchedulerEngine, SchedulerResourceContext, SchedulerTooltipContext, SchedulerView } from '@flowact/scheduler';
import { Scheduler } from '@flowact/vue';
import { createApp, defineComponent, h, inject, nextTick, onMounted, onUnmounted, provide, ref, shallowRef, type PropType } from 'vue';
import { LUNCH } from './scheduler-scenario.ts';
import { APP_VALUE, appContent, contentLog, customEditor, domEditor, editorLog, factoryEditor, inlineHours, inlinePage, inlineViews, lunchAgain, navLog, opens, options, otherOptions, regrouped, resourceText, richHeader, selections, shoutedResources, titleHas, tooltipText, unhidden, store, txLog, type Row, type SchedulerDemo } from './scheduler-setup.ts';

const EventContent = defineComponent({
  props: { record: { type: Object as PropType<Row>, required: true } },
  setup(props) {
    const parent = inject('app-value', 'missing');
    onMounted(() => void contentLog.mounted++);
    onUnmounted(() => void contentLog.unmounted++);
    return () => h('span', { 'data-parent': parent }, options.title(props.record));
  },
});

/** The `?editor=custom` event editor: one textarea of the title that injects the value provided above. */
const TitleEditor = defineComponent({
  props: { record: { type: Object as PropType<Row>, required: true } },
  emits: { change: (_: Partial<Row>) => true },
  setup(props, { emit }) {
    const parent = inject('app-value', 'missing');
    onUnmounted(() => void editorLog.destroyed++);
    return () =>
      h('textarea', {
        name: 'title',
        'aria-label': 'Title',
        'data-editor': 'vue',
        'data-parent': parent,
        value: options.title(props.record),
        onInput: (e: Event) => emit('change', { title: (e.target as HTMLTextAreaElement).value }),
      });
  },
});
// `?tooltip` draws the box through the wrapper's own slot, not the core option, so the Teleport is what runs.
const TooltipText = defineComponent({
  props: { ctx: { type: Object as PropType<SchedulerTooltipContext<Row>>, required: true } },
  setup(props) {
    const parent = inject('app-value', 'missing');
    return () => h('span', { 'data-parent': parent }, tooltipText(props.ctx));
  },
});
/** `?header=1`: a resource, from the `resource` slot. */
const ResourceHeader = defineComponent({
  props: { text: { type: String, required: true } },
  setup(props) {
    const parent = inject('app-value', 'missing');
    return () => h('span', { 'data-parent': parent }, props.text);
  },
});
const { editor: _editor, tooltip: coreTip, filter: _first, ...rest } = options;

performance.mark('fs:render-start');
const view = ref<SchedulerView>(options.view);
const date = shallowRef<WallTime>(options.date);
const resources = shallowRef(options.resources);
const timeEditorMessages = shallowRef(options.timeEditorMessages);
const messages = shallowRef(options.messages);
const groups = shallowRef(options.groups);
const calendar = shallowRef(options.calendar);
const toolbar = shallowRef(options.toolbar);
const selection = shallowRef(options.selection);
const collapsed = shallowRef(options.collapsed);
const filter = shallowRef(options.filter);
const scheduler = ref<InstanceType<typeof Scheduler> | null>(null);
const tick = ref(0);
/** `?inline`: the same views and hours in a new array and a new object on every render, read with `tick` so `bump` passes them. */
const inlineProps = () => (inlinePage ? (void tick.value, { views: inlineViews(), hours: inlineHours() }) : {});

const app = createApp({
  setup() {
    provide('app-value', APP_VALUE);
    return () => [
      h(
        Scheduler,
        {
          ...rest,
          ...(customEditor && (factoryEditor ? { editorFactory: domEditor } : { editor: TitleEditor })),
          view: view.value,
          date: date.value,
          resources: resources.value,
          timeEditorMessages: timeEditorMessages.value,
          ...(messages.value && { messages: messages.value }),
          ...(groups.value && { groups: groups.value }),
          ...(calendar.value && { calendar: calendar.value }),
          ...(selection.value && { selection: selection.value }),
          ...(collapsed.value && { collapsed: collapsed.value }),
          filter: filter.value,
          toolbar: toolbar.value,
          ...inlineProps(),
          ref: scheduler,
          onViewChange: (v: SchedulerView) => {
            options.onViewChange?.(v);
            view.value = v;
          },
          onDateChange: (d: WallTime) => {
            options.onDateChange?.(d);
            date.value = d;
          },
        },
        { ...(appContent && { event: ({ record }: EventContentContext<Row>) => h(EventContent, { record }) }), ...(richHeader && { resource: ({ resource }: SchedulerResourceContext<unknown>) => h(ResourceHeader, { text: resourceText(resource) }) }), ...(coreTip && { tooltip: (ctx: SchedulerTooltipContext<Row>) => h(TooltipText, { ctx }) }) },
      ),
      otherOptions && h(Scheduler, otherOptions),
    ];
  },
});
app.mount('#root');
// Event content renders in the flush after mount, so the measured span ends after that flush.
void nextTick(() => performance.mark('fs:first-render'));

const demo: SchedulerDemo = {
  show(v, d) {
    view.value = v;
    date.value = d;
  },
  calendar: (same) => void (calendar.value = same ? lunchAgain() : LUNCH),
  filter: (text) => void (filter.value = titleHas(text)),
  selection: (ids) => void (selection.value = ids),
  collapsed: (rows) => void (collapsed.value = rows),
  shout: () => void (resources.value = shoutedResources),
  timeEditorMessages: (m) => void (timeEditorMessages.value = m),
  messages: (m) => void (messages.value = m),
  regroup: (unhide) => void (groups.value = unhide ? unhidden : regrouped),
  toolbar: (on) => void (toolbar.value = on),
  bump: () => void (tick.value += 1),
  unmount: () => app.unmount(),
};
// The exposed engine is typed: InstanceType<typeof Scheduler> carries it.
const engine = (): SchedulerEngine | null | undefined => scheduler.value?.engine;
Object.defineProperty(window, 'scheduler', { get: engine, configurable: true });
Object.assign(window, { store, txLog, navLog, contentLog, editorLog, selections, opens, demo });
