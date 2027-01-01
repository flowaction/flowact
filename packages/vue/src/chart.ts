/**
 * Vue wrapper over the framework-free chart. Changes of `data`, `areas`, and `rangeButtons` go through the chart's
 * setters, so a pressed range button survives them; a change of any other prop recreates the chart. `brush` is
 * emitted with each brush selection, `press` with each press on a mark, the latter only with a listener at creation;
 * the chart instance is exposed as `engine`.
 */
import { createChart, type Chart as ChartEngine, type ChartOptions } from '@flowact/chart';
import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { useInLanguage } from './language.ts';
import { CHART, defined, given, keep, keysOf, live as liveOf } from './options.ts';
import type { AnyRecord } from './teleports.ts';

type Options = ChartOptions<AnyRecord>;

const CREATE = keysOf(CHART, 'recreate');
const LIVE = keysOf(CHART, 'live');
const OPTIONS = keysOf(CHART, 'recreate', 'setter');

export const Chart = /* @__PURE__ */ defineComponent({
  name: 'FsChart',
  props: {
    data: { type: Object as PropType<Options['data']>, required: true },
    zone: { type: String },
    locale: { type: String },
    hourCycle: { type: String as PropType<Options['hourCycle']> },
    calendarSystem: { type: String },
    weekStart: { type: Number },
    label: { type: String },
    /** Replaces some or all of the chart's `DEFAULT_MESSAGES`. A change recreates the chart. */
    messages: { type: Object as PropType<Options['messages']> },
    icons: { type: Object as PropType<Options['icons']> },
    now: { type: Function as PropType<Options['now']> },
    /** `false` hides the today line. */
    today: { type: Boolean, default: undefined },
    areas: { type: Array as PropType<Options['areas']> },
    rangeButtons: { type: Array as PropType<Options['rangeButtons']> },
    zoom: { type: Boolean },
    brush: { type: Boolean },
  },
  emits: {
    brush: (_: Parameters<NonNullable<Options['onBrush']>>[0]) => true,
    press: (_: Parameters<NonNullable<Options['onPress']>>[0]) => true,
    menu: (_: Parameters<NonNullable<Options['onMenu']>>[0]) => true,
  },
  setup(asked, { emit }) {
    const props = useInLanguage('chart', asked);
    // Read in setup, where Vue knows the instance; its vnode props hold the parent's listeners at each create.
    const instance = getCurrentInstance();
    const host = ref<HTMLElement | null>(null);
    const engine = shallowRef<ChartEngine<AnyRecord> | null>(null);

    const create = (): void => {
      engine.value = createChart(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        ...liveOf(() => props, LIVE),
        onBrush: (range) => emit('brush', range),
        ...(instance?.vnode.props?.['onPress'] && { onPress: (press: Parameters<NonNullable<Options['onPress']>>[0]) => emit('press', press) }),
        ...(instance?.vnode.props?.['onMenu'] && { onMenu: (menu: Parameters<NonNullable<Options['onMenu']>>[0]) => emit('menu', menu) }),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
    };

    onMounted(create);
    onBeforeUnmount(destroy);
    /** The list the view was made from: a render that built one of these options again with the content it had is no change. */
    let kept: readonly unknown[] = [];
    watch(
      () => (kept = keep(kept, [...CREATE.map((k) => props[k]), ...given(props, LIVE)])),
      () => {
        destroy();
        create();
      },
    );
    watch(() => props.data, (data) => engine.value?.setData(data));
    watch(() => props.areas, (a) => engine.value?.setAreas(a ?? []));
    watch(() => props.rangeButtons, (b) => engine.value?.setRangeButtons(b ?? []));
    return { engine, host };
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host' });
  },
});
