/**
 * Vue wrapper over the framework-free Timeline view. Changes of `preset`, `date`, `selection` and `calendar` go through the view's setters, so
 * its scroll and focus survive them; `hideNonWorking` goes through the view's `update`, and `title`, `itemColor`, `canDrop`, a `readOnly` or `defaultDuration` given as a function are passed once as a stable function that calls the latest prop;
 * a change of a prop with none of those, a `defaultDuration` number included, recreates the view. A scoped slot `item`
 * renders each item's content and a scoped slot `tooltip` draws the description box of the item the pointer rests on or
 * the keyboard focuses, both as Teleport children of this component. `presetChange`, `dateChange`, `selectionChange` and `open` are emitted; the view instance is exposed as `engine`.
 */
import type { Connection, Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange, TooltipFactory } from '@flowact/dom';
import { timelineViewFirstView } from '@flowact/first-view';
import { createTimelineView, type ItemContentContext, type ItemContentFactory, type TimelinePreset, type TimelineView as TimelineEngine, type TimelineViewOptions, type TimelineViewTooltipContext, type FirstViewOptions } from '@flowact/timeline-view';
import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { hostNode } from './first-view.ts';
import { useInLanguage } from './language.ts';
import { defined, given, keep, keysOf, live as liveOf, picked, TIMELINE_VIEW } from './options.ts';
import { createTeleports, type AnyRecord } from './teleports.ts';

type Options = TimelineViewOptions<AnyRecord, AnyRecord, AnyRecord>;

const CREATE = keysOf(TIMELINE_VIEW, 'recreate');
const LIVE = keysOf(TIMELINE_VIEW, 'live');
const UPDATE = keysOf(TIMELINE_VIEW, 'update');
const OPTIONS = keysOf(TIMELINE_VIEW, 'recreate', 'setter', 'update', 'live');

export const TimelineView = /* @__PURE__ */ defineComponent({
  name: 'FsTimelineView',
  props: {
    /** The rows in the first HTML of a server render. See `firstView` in the README. */
    firstView: { type: [Boolean, Object] as PropType<boolean | FirstViewOptions> },
    store: { type: Object as PropType<Store<AnyRecord>>, required: true },
    fields: { type: Object as PropType<Options['fields']>, required: true },
    title: { type: Function as PropType<Options['title']>, required: true },
    lanes: { type: Object as PropType<Options['lanes']>, required: true },
    periods: { type: Object as PropType<Options['periods']> },
    preset: { type: String as PropType<TimelinePreset> },
    date: { type: Number as unknown as PropType<Options['date']> },
    scaleText: { type: Function as PropType<Options['scaleText']> },
    fiscalYearStart: { type: Number },
    weekStart: { type: Number },
    zone: { type: String },
    now: { type: Function as PropType<Options['now']> },
    calendar: { type: Object as PropType<Options['calendar']> },
    hideNonWorking: { type: Boolean },
    load: { type: Object as PropType<Options['load']> },
    maxStack: { type: Number },
    /** Minutes, or a function of the record. */
    defaultDuration: { type: [Number, Function] as PropType<Options['defaultDuration']> },
    itemColor: { type: Function as PropType<Options['itemColor']> },
    readOnly: { type: [Boolean, Function] as PropType<Options['readOnly']> },
    canDrop: { type: Function as PropType<Options['canDrop']> },
    dropIn: { type: Function as PropType<Options['dropIn']> },
    filter: { type: Function as PropType<Options['filter']> },
    /** Default true, as in the core, so an absent prop is not false. */
    undated: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    /** Period mode when its provider has `loadPeriod`. See `TimelineViewOptions.connection`. */
    connection: { type: Object as PropType<Connection<AnyRecord>> },
    locale: { type: String },
    hourCycle: { type: String as PropType<Options['hourCycle']> },
    /** `Intl` calendar id of the dates and of the month and quarter presets. See `TimelineViewOptions.calendarSystem`. A change recreates the view. */
    calendarSystem: { type: String },
    /** Draws the built-in toolbar. Default true, as in the core, so an absent prop is not false. A change recreates the view. */
    toolbar: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    label: { type: String },
    /** Replaces some or all of the view's `DEFAULT_MESSAGES`. A change recreates the view. */
    messages: { type: Object as PropType<Options['messages']> },
    timeEditorMessages: { type: Object as PropType<Options['timeEditorMessages']> },
    /** The editor's date grid. See `TimelineViewOptions.dateGrid`. A change recreates the view. */
    dateGrid: { type: Function as PropType<Options['dateGrid']> },
    /** The date and time inputs as the suite's own sections. See `TimelineViewOptions.segmentedInput`. A change recreates the view. */
    segmentedInput: { type: Function as PropType<Options['segmentedInput']> },
    icons: { type: Object as PropType<Options['icons']> },
    /** Controlled selection. See `TimelineViewOptions.selection`. */
    selection: { type: Array as PropType<readonly Id[]> },
  },
  emits: {
    presetChange: (_: TimelinePreset) => true,
    dateChange: (_: ReturnType<TimelineEngine['getDate']>) => true,
    selectionChange: (_: SelectionChange) => true,
    open: (_: OpenInfo<AnyRecord>) => true,
    menu: (_: MenuInfo<AnyRecord>) => true,
  },
  setup(asked, { emit, slots }) {
    const props = useInLanguage('timelineView', asked);
    const instance = getCurrentInstance()!;
    const host = ref<HTMLElement | null>(null);
    const contents = createTeleports();
    const engine = shallowRef<TimelineEngine<AnyRecord> | null>(null);
    const itemContent: ItemContentFactory<AnyRecord> = (el, ctx) => {
      const show = (c: ItemContentContext<AnyRecord>): void => contents.set(el, () => slots.item?.(c));
      show(ctx);
      return { update: show, destroy: () => contents.delete(el) };
    };
    const tooltip: TooltipFactory<TimelineViewTooltipContext<AnyRecord>> = (box, ctx) => {
      const show = (c: TimelineViewTooltipContext<AnyRecord>): void => contents.set(box, () => slots.tooltip?.(c));
      show(ctx);
      return { update: show, destroy: () => contents.delete(box) };
    };

    const create = (): void => {
      engine.value = createTimelineView(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        ...liveOf(() => props, LIVE),
        ...(slots.item && { itemContent }),
        ...(slots.tooltip && { tooltip }),
        onPresetChange: (p) => emit('presetChange', p),
        onDateChange: (d) => emit('dateChange', d),
        onSelectionChange: (c) => emit('selectionChange', c),
        onOpen: (o) => emit('open', o),
        ...(instance.vnode.props?.['onMenu'] && { onMenu: (m) => emit('menu', m) }),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
      contents.clear();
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
    // One draw for a change of an option or a new inline function; none for any other render.
    watch(
      () => [...UPDATE.map((k) => props[k]), ...LIVE.map((k) => props[k])],
      () => engine.value?.update(picked(props, UPDATE)),
    );
    // A prop that follows the user's navigation through presetChange or dateChange is already shown.
    watch(() => props.preset, (p) => p !== undefined && p !== engine.value?.getPreset() && engine.value?.setPreset(p));
    watch(() => props.date, (d) => d !== undefined && d !== engine.value?.getDate() && engine.value?.setDate(d));
    // A render that builds the same calendar again passes a new object; the view reads what it holds.
    watch(() => props.calendar, (calendar) => engine.value?.setCalendars({ ...(calendar && { calendar }) }));
    watch(() => props.filter, (filter) => engine.value?.setFilter(filter));
    watch(() => props.selection, (s) => s && engine.value?.setSelection(s));
    return { filled: props as unknown as Options, engine, host, contents };
  },
  expose: ['engine'],
  render() {
    return hostNode(this.firstView, () => timelineViewFirstView(defined(this.filled, OPTIONS), this.firstView), this.contents.nodes());
  },
});
