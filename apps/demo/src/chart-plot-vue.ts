/**
 * Plot, Vue: the plot pages' options through the Vue wrapper, with each prop that has a setter, and `label`, reactive,
 * and a tooltip slot whose component injects a value provided above the plot.
 */
import type { Plot as PlotEngine, PlotOptions, TooltipContext } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import { createApp, defineComponent, h, inject, onMounted, onUnmounted, provide, ref, shallowReactive } from 'vue';
import { brushes, highlights, next, options, overlays, plotEvents, tipLog, tooltipItems, twin, zooms, type PlotDemo, type Week } from './chart-plot-setup.ts';

const props = shallowReactive<{ -readonly [K in keyof PlotOptions<Week>]: PlotOptions<Week>[K] }>({ ...options });
const plot = ref<InstanceType<typeof Plot> | null>(null);

const Tip = defineComponent({
  props: { label: { type: String, required: true } },
  setup(p) {
    const parent = inject('parent-value', 'missing');
    onMounted(() => void tipLog.mounted++);
    onUnmounted(() => void tipLog.unmounted++);
    return () => h('span', { 'data-parent': parent }, p.label);
  },
});

performance.mark('fs:render-start');
const app = createApp({
  setup() {
    provide('parent-value', 'parent');
    return () => h(Plot, { ...props, ref: plot }, { tooltip: (ctx: TooltipContext) => h(Tip, { label: ctx.label }) });
  },
});
app.mount('#root');
performance.mark('fs:first-render');

const demo: PlotDemo = {
  dataset: () => void (props.dataset = next.dataset),
  series: () => void (props.series = next.series),
  x: () => void (props.x = next.x),
  y: () => void (props.y = next.y),
  rotation: () => void (props.rotation = next.rotation),
  radius: () => void (props.radius = next.radius),
  tooltipItem: () => void (props.tooltipItem = next.tooltipItem),
  cursor: () => void (props.cursor = next.cursor),
  drilled: () => void (props.drilled = next.drilled),
  loading: () => void (props.loading = true),
  hidden: () => void (props.hidden = next.hidden),
  zoomed: () => void (props.zoomed = next.zoomed),
  highlighted: () => void (props.highlighted = next.highlighted),
  references: () => void (props.references = next.references),
  animation: () => void delete props.animation,
  twin: (on) => void Object.assign(props, twin[on ? 'on' : 'off']),
  label: (label) => void (props.label = label),
  unmount: () => app.unmount(),
};
const engine = (): PlotEngine<unknown> | null | undefined => plot.value?.engine;
Object.defineProperty(window, 'plot', { get: engine, configurable: true });
Object.assign(window, { demo, overlays, tooltipItems, tipLog, highlights, zooms, brushes, plotEvents });
