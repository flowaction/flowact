/** Gantt demo, Vue: the Gantt page's scenario with Days cells from a scoped slot that inject a value provided above the Gantt. */
import type { Scalar } from '@flowact/data';
import type { Gantt as GanttEngine, GanttTooltipContext } from '@flowact/gantt';
import { Gantt } from '@flowact/vue';
import { createApp, defineComponent, h, inject, nextTick, onMounted, onUnmounted, provide, ref, shallowRef, type PropType } from 'vue';
import type { ScheduleCalendars } from '@flowact/scheduling';
import { barText, columnStates, daysText, inlinePage, inlineZoomLevels, levelButtons, liveColor, liveLock, liveLog, livePage, log, opens, options, previews, scheduler, selections, store, tooltipText, zooms, type GanttDemo, type Row } from './gantt-setup.ts';

const DaysCell = defineComponent({
  props: { value: { type: [String, Number, Boolean, null] as PropType<Scalar>, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    onMounted(() => void log.mounted++);
    onUnmounted(() => void log.unmounted++);
    return () => h('span', { 'data-parent': parent }, daysText(props.value));
  },
});

// `?barContent` and `?tooltip` draw through the wrapper's own slots, not the core options, so the Teleports are what run.
const { barContent: coreBar, tooltip: coreTip, ...rest } = options;
const BarText = defineComponent({
  props: { ctx: { type: Object as PropType<{ record: Row; info: { progress?: number } }>, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    return () => h('span', { 'data-parent': parent }, barText(props.ctx));
  },
});
const TooltipText = defineComponent({
  props: { ctx: { type: Object as PropType<GanttTooltipContext<Row>>, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    return () => h('span', { 'data-parent': parent }, tooltipText(props.ctx));
  },
});

performance.mark('fs:render-start');
const zoom = ref(options.zoom);
const columnState = shallowRef(options.columnState);
const selection = shallowRef(options.selection);
const markers = shallowRef(options.markers);
const statusDate = shallowRef(options.statusDate);
const layers = shallowRef(options.layers);
const alternative = shallowRef(options.alternative ?? null);
const baselines = shallowRef(options.baselines);
const collapsed = shallowRef(options.collapsed);
const cals = shallowRef<ScheduleCalendars>({ calendar: options.calendar, ...(options.calendars && { calendars: options.calendars }) });
const columns = shallowRef(options.columns);
const timeEditorMessages = shallowRef(options.timeEditorMessages);
const messages = shallowRef(options.messages);
// `?live`: `critical` and `hideNonWorking` from state, `barColor` a new inline function on every render.
const critical = ref(Boolean(options.critical));
const hideNonWorking = ref(Boolean(options.hideNonWorking));
const color = ref('teal');
const locked = ref<readonly string[]>([]);
const tick = ref(0);
const gantt = ref<InstanceType<typeof Gantt> | null>(null);
/** Reading `tick` is what makes `bump` render again with a new inline `barColor` and nothing else changed. */
const liveProps = () => (livePage ? (void tick.value, { critical: critical.value, hideNonWorking: hideNonWorking.value, barColor: liveColor(color.value), readOnly: liveLock(locked.value) }) : {});
/** `?inline`: the same levels in a new array on every render, read with `tick` so `bump` passes one. */
const inlineProps = () => (inlinePage ? (void tick.value, { zoomLevels: inlineZoomLevels() }) : {});

const app = createApp({
  setup() {
    provide('parent-value', 'parent');
    return () => h(Gantt, { ...rest, zoom: zoom.value, ...(columnState.value && { columnState: columnState.value }), ...(selection.value && { selection: selection.value }), ...(markers.value && { markers: markers.value }), ...(statusDate.value !== undefined && { statusDate: statusDate.value }), ...(layers.value && { layers: layers.value }), alternative: alternative.value, ...(baselines.value && { baselines: baselines.value }), ...(collapsed.value && { collapsed: collapsed.value }), columns: columns.value, calendar: cals.value.calendar, calendars: cals.value.calendars, ...(timeEditorMessages.value && { timeEditorMessages: timeEditorMessages.value }), ...(messages.value && { messages: messages.value }), ...liveProps(), ...inlineProps(), ref: gantt }, { 'cell-duration': ({ value }: { value: Scalar }) => h(DaysCell, { value }), ...(coreBar && { bar: (ctx: { record: Row; info: { progress?: number } }) => h(BarText, { ctx }) }), ...(coreTip && { tooltip: (ctx: GanttTooltipContext<Row>) => h(TooltipText, { ctx }) }) });
  },
});
app.mount('#root');
// Cells render in the scheduler flush after mount, so the measured span ends after that flush.
void nextTick(() => performance.mark('fs:first-render'));

// The exposed engine is typed: InstanceType<typeof Gantt> carries it.
const engine = (): GanttEngine | null | undefined => gantt.value?.engine;
document.getElementById('zoom-in')!.addEventListener('click', () => engine()?.zoomIn());
document.getElementById('zoom-out')!.addEventListener('click', () => engine()?.zoomOut());

const demo: GanttDemo = {
  zoom: (name) => void (zoom.value = name),
  columnState: (s) => void (columnState.value = s),
  selection: (ids) => void (selection.value = ids),
  markers: (m) => void (markers.value = m),
  statusDate: (at) => void (statusDate.value = at),
  layers: (l) => void (layers.value = l),
  alternative: (a) => void (alternative.value = a),
  baselines: (b) => void (baselines.value = b),
  collapsed: (rows) => void (collapsed.value = rows),
  calendars: (c) => void (cals.value = c),
  columns: (n) => void (columns.value = options.columns.slice(0, n)),
  timeEditorMessages: (m) => void (timeEditorMessages.value = m),
  messages: (m) => void (messages.value = m),
  critical: (on) => void (critical.value = on),
  hideNonWorking: (on) => void (hideNonWorking.value = on),
  barColor: (c) => void (color.value = c),
  readOnly: (ids) => void (locked.value = ids),
  bump: () => void (tick.value += 1),
  unmount: () => app.unmount(),
};
levelButtons(demo.alternative);
Object.defineProperty(window, 'gantt', { get: engine, configurable: true });
Object.assign(window, { store, scheduler, previews, log, liveLog, columnStates, zooms, selections, opens, demo });
