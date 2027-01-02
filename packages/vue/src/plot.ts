/**
 * Vue wrapper over the framework-free plot. The props with a setter that one tick changes go to the plot's `update`
 * together, so axes and the series on them change as one; `overlay` calls the latest prop on each draw; `hidden-change`
 * and `legend-click` are emitted, the latter only with a listener at creation, since it makes the legend items buttons;
 * `press` is emitted with each press on a mark, also only with a listener at creation;
 * the plot's `onHighlightChange` emits `highlightChange`, and its `onZoomChange`, `onBrush` and
 * `onDrillChange` emit `zoomChange`, `brush` and `drillChange`; a change of any other prop recreates the plot. The scoped slot `tooltip` (`TooltipContext`) renders the
 * tooltip's content as a Teleport child of this component, and `tooltipItemChange` is emitted with each item the user
 * shows. Series come from the kind factories of `@flowact/chart`. The plot instance is exposed as `engine`.
 */
import { createPlot, type Plot as PlotEngine, type PlotItem, type PlotLegend, type PlotLegendClick, type PlotOptions, type TooltipContext } from '@flowact/chart';
import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { useInLanguage } from './language.ts';
import { PLOT, defined, keep, keysOf, picked } from './options.ts';
import { createTeleports, type AnyRecord } from './teleports.ts';

type Options = PlotOptions<AnyRecord>;

const CREATE = keysOf(PLOT, 'recreate');
const OPTIONS = keysOf(PLOT, 'recreate', 'setter');
const SET = keysOf(PLOT, 'setter');

export const Plot = /* @__PURE__ */ defineComponent({
  name: 'FsPlot',
  props: {
    series: { type: Array as PropType<Options['series']>, required: true },
    dataset: { type: Array as PropType<Options['dataset']> },
    x: { type: Array as PropType<Options['x']> },
    y: { type: Array as PropType<Options['y']> },
    rotation: { type: Array as PropType<Options['rotation']> },
    radius: { type: Array as PropType<Options['radius']> },
    label: { type: String },
    locale: { type: String },
    /** Replaces some or all of `DEFAULT_PLOT_MESSAGES`. A change recreates the plot. */
    messages: { type: Object as PropType<Options['messages']> },
    /** Texts of the series kinds and the toolbar, under the `messages` each of them has itself. A change recreates the plot. */
    partMessages: { type: Object as PropType<Options['partMessages']> },
    icons: { type: Object as PropType<Options['icons']> },
    loading: { type: Boolean },
    /** Left out, the plot's default (shown); Vue would read a missing Boolean prop as false. */
    legend: { type: [Boolean, Object] as PropType<boolean | PlotLegend>, default: undefined },
    hidden: { type: Array as PropType<Options['hidden']> },
    overlay: { type: Function as PropType<Options['overlay']> },
    /** `referenceLine`, `referenceArea`, `referencePoint` values. A change recreates the plot. */
    references: { type: Array as PropType<Options['references']> },
    /** `plotToolbar(...)`. A change recreates the plot. */
    toolbar: { type: Object as PropType<Options['toolbar']> },
    /** `plotCanvas()`: draws the series on one canvas past its limits. A change recreates the plot. */
    renderer: { type: Object as PropType<Options['renderer']> },
    /** `plotZoom()`: runs the axes' `zoom` and `brush`. A change recreates the plot. */
    zoom: { type: Object as PropType<Options['zoom']> },
    zoomed: { type: Array as PropType<Options['zoomed']> },
    /** `plotHighlight(options)`: lights a highlighted point and fades the rest. A change recreates the plot. */
    highlight: { type: Object as PropType<Options['highlight']> },
    highlighted: { type: Object as PropType<PlotItem | null> },
    /** `plotAnimation()`: animates the first draw and each change. A change goes to the plot's update. */
    animation: { type: Object as PropType<Options['animation']> },
    /** `plotTooltip()`. A change recreates the plot. */
    tooltip: { type: Object as PropType<Options['tooltip']> },
    /** The item whose tooltip shows; null shows none. */
    tooltipItem: { type: Object as PropType<Options['tooltipItem']> },
    /** `plotCursor()`: the same one in several plots shows where the reader is in all of them. */
    cursor: { type: Object as PropType<Options['cursor']> },
    /** `plotDrill(options)`: a press on a mark opens the level under it. A change recreates the plot. */
    drill: { type: Object as PropType<Options['drill']> },
    /** The path to the level shown. */
    drilled: { type: Array as PropType<Options['drilled']> },
  },
  emits: {
    'hidden-change': (_: readonly (string | PlotItem)[]) => true,
    'legend-click': (_: PlotLegendClick) => true,
    zoomChange: (_: Parameters<NonNullable<Options['onZoomChange']>>[0]) => true,
    brush: (_: Parameters<NonNullable<Options['onBrush']>>[0]) => true,
    highlightChange: (_: PlotItem | null) => true,
    tooltipItemChange: (_: PlotItem | null) => true,
    drillChange: (_: Parameters<NonNullable<Options['onDrillChange']>>[0]) => true,
    press: (_: Parameters<NonNullable<Options['onPress']>>[0]) => true,
    menu: (_: Parameters<NonNullable<Options['onMenu']>>[0]) => true,
  },
  setup(asked, { emit, slots }) {
    const props = useInLanguage('plot', asked);
    // Read in setup, where Vue knows the instance; its vnode props hold the parent's listeners at each create.
    const instance = getCurrentInstance();
    const host = ref<HTMLElement | null>(null);
    const engine = shallowRef<PlotEngine<AnyRecord> | null>(null);
    const tips = createTeleports();

    const create = (): void => {
      const el = (host.value as HTMLElement).ownerDocument.createElement('div');
      engine.value = createPlot(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        overlay: (layout) => props.overlay?.(layout) ?? [],
        onHiddenChange: (hidden) => emit('hidden-change', hidden),
        ...(instance?.vnode.props?.['onLegendClick'] && { onLegendClick: (item: PlotLegendClick) => emit('legend-click', item) }),
        onZoomChange: (zoom) => emit('zoomChange', zoom),
        onBrush: (range) => emit('brush', range),
        onHighlightChange: (item) => emit('highlightChange', item),
        onTooltipItemChange: (item) => emit('tooltipItemChange', item),
        onDrillChange: (path) => emit('drillChange', path),
        ...(instance?.vnode.props?.['onPress'] && { onPress: (press: Parameters<NonNullable<Options['onPress']>>[0]) => emit('press', press) }),
        ...(instance?.vnode.props?.['onMenu'] && { onMenu: (menu: Parameters<NonNullable<Options['onMenu']>>[0]) => emit('menu', menu) }),
        ...(slots.tooltip && {
          tooltipContent: (ctx: TooltipContext) => {
            tips.set(el, () => slots.tooltip?.(ctx));
            return el;
          },
        }),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
      tips.clear();
    };

    onMounted(create);
    onBeforeUnmount(destroy);
    /** The list the view was made from: a render that built one of these options again with the content it had is no change. */
    let kept: readonly unknown[] = [];
    watch(
      () => (kept = keep(kept, CREATE.map((k) => props[k]))),
      () => {
        destroy();
        create();
      },
    );
    watch(
      () => SET.map((k) => props[k]),
      (now, before) => engine.value?.update(picked(props, SET.filter((_, i) => now[i] !== before[i]))),
    );
    return { engine, host, tips };
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host' }, this.tips.nodes());
  },
});
