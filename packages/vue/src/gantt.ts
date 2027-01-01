/**
 * Vue wrapper over the framework-free Gantt. Changes of `zoom`, `columnState`, `selection`, `markers`, `layers`, `alternative`,
 * `baselines`, `calendar` and `calendars` go through the Gantt's setters, so its scroll, collapse state, and focus survive them; `critical`, `slack`, `constraints`, `conflictChoices`,
 * `hideNonWorking`, `readOnly`, `today` and `project` go through its `update`, and `barColor` and `create` are passed
 * once as a stable function that calls the latest prop, so a new inline function is one redraw at most; a change of a
 * prop with none of those, `columns` included, recreates the Gantt. A scoped slot `cell-<column id>` renders that column's cells, a
 * scoped slot `bar` draws every bar's content, and a scoped slot `tooltip` draws the description box of the bar the
 * pointer rests on or the keyboard focuses, as Teleport children of this component. `columnStateChange`, `zoomChange`, `selectionChange`, `linkSelectionChange`, `loadSelectionChange`, `collapsedChange`, `open` and `menu` are emitted; the Gantt instance is exposed
 * as `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange, TooltipFactory } from '@flowact/dom';
import { ganttFirstView } from '@flowact/first-view';
import { createGantt, type BarContentContext, type BarContentFactory, type CollapsedRows, type Gantt as GanttEngine, type GanttFields, type GanttMessages, type GanttOptions, type GanttPreviewer, type GanttTooltipContext, type FirstViewOptions, type LoadSelection } from '@flowact/gantt';
import type { ColumnDef, ColumnState } from '@flowact/grid';
import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { hostNode } from './first-view.ts';
import { slotColumns } from './grid.ts';
import { useInLanguage } from './language.ts';
import { defined, GANTT, given, keep, keysOf, live as liveOf, picked } from './options.ts';
import { createTeleports, type AnyRecord } from './teleports.ts';

type Options = GanttOptions<AnyRecord>;

const CREATE = keysOf(GANTT, 'recreate');
const LIVE = keysOf(GANTT, 'live');
const UPDATE = keysOf(GANTT, 'update');
const OPTIONS = keysOf(GANTT, 'recreate', 'setter', 'update', 'live');

export const Gantt = /* @__PURE__ */ defineComponent({
  name: 'FsGantt',
  props: {
    /** The rows in the first HTML of a server render. See `firstView` in the README. */
    firstView: { type: [Boolean, Object] as PropType<boolean | FirstViewOptions> },
    store: { type: Object as PropType<Store<AnyRecord>>, required: true },
    fields: { type: Object as PropType<GanttFields<AnyRecord>>, required: true },
    calendar: { type: Object as PropType<Options['calendar']>, required: true },
    calendars: { type: Object as PropType<Options['calendars']> },
    columns: { type: Array as PropType<readonly ColumnDef<AnyRecord>[]>, required: true },
    treeColumn: { type: String },
    headerFilters: { type: Boolean },
    columnState: { type: Object as PropType<ColumnState> },
    /** `gridCalculated()`, made once. See `GanttOptions.calculatedColumns`. A change recreates the Gantt. */
    calculatedColumns: { type: Function as PropType<Options['calculatedColumns']> },
    /** `gridBands()`. See `GanttOptions.bands`. A change recreates the Gantt. */
    bands: { type: Object as PropType<Options['bands']> },
    /** Controlled selection. See `GanttOptions.selection`. */
    selection: { type: Array as PropType<readonly Id[]> },
    collapsed: { type: Object as PropType<CollapsedRows> },
    label: { type: String },
    rowHeight: { type: Number },
    zoom: { type: String },
    zoomLevels: { type: Array as PropType<Options['zoomLevels']> },
    scaleText: { type: Function as PropType<Options['scaleText']> },
    fiscalYearStart: { type: Number },
    weekStart: { type: Number },
    /** The task grid's date grid. See `GanttOptions.dateGrid`. A change recreates the Gantt. */
    dateGrid: { type: Function as PropType<Options['dateGrid']> },
    /** The date and time inputs as the suite's own sections. See `GanttOptions.segmentedInput`. A change recreates the Gantt. */
    segmentedInput: { type: Function as PropType<Options['segmentedInput']> },
    hideNonWorking: { type: Boolean },
    progressLine: { type: Boolean },
    statusDates: { type: Object as PropType<Options['statusDates']> },
    rowShading: { type: Boolean },
    stickyParents: { type: Boolean },
    linkSelection: { type: Boolean },
    loadSelection: { type: Boolean },
    timeRange: { type: Object as PropType<Options['timeRange']> },
    decimalDuration: { type: String as PropType<Options['decimalDuration']> },
    workDay: { type: Object as PropType<Options['workDay']> },
    gridWidth: { type: Number },
    critical: { type: [Boolean, Object, String] as PropType<Options['critical']> },
    slack: { type: Boolean },
    constraints: { type: Boolean },
    unloaded: { type: Function as PropType<Options['unloaded']> },
    conflictChoices: { type: Boolean },
    project: { type: Object as PropType<Options['project']> },
    now: { type: Function as PropType<Options['now']> },
    /** `false` hides the today line. */
    today: { type: Boolean, default: undefined },
    /** Where the work was last reported, drawn as a line with the work each bar has done. */
    statusDate: { type: Number as unknown as PropType<Options['statusDate']> },
    markers: { type: Array as PropType<Options['markers']> },
    layers: { type: Array as PropType<Options['layers']> },
    alternative: { type: Map as PropType<Options['alternative']> },
    baselines: { type: Array as PropType<Options['baselines']> },
    zone: { type: String },
    /** The scale and date cells' locale. See `GanttOptions.locale`. A change recreates the Gantt. */
    locale: { type: String },
    hourCycle: { type: String as PropType<Options['hourCycle']> },
    calendarSystem: { type: String },
    messages: { type: Object as PropType<Partial<GanttMessages>> },
    icons: { type: Object as PropType<Options['icons']> },
    gridMessages: { type: Object as PropType<Options['gridMessages']> },
    timeEditorMessages: { type: Object as PropType<Options['timeEditorMessages']> },
    readOnly: { type: [Boolean, Function] as PropType<Options['readOnly']> },
    canDrop: { type: Function as PropType<Options['canDrop']> },
    dropIn: { type: Function as PropType<Options['dropIn']> },
    scheduler: { type: Object as PropType<GanttPreviewer<AnyRecord>> },
    summaryDates: { type: String as PropType<Options['summaryDates']> },
    groupBy: { type: Array as PropType<Options['groupBy']> },
    resources: { type: Object as PropType<Options['resources']> },
    inheritCalendar: { type: Boolean },
    defaultDuration: { type: Number },
    create: { type: Function as PropType<Options['create']> },
    /** Fills the task detail dialog: `taskEditor`, or a factory of the app. See `GanttOptions.editor`. Read when the Gantt is created. */
    editor: { type: Function as PropType<Options['editor']> },
    /** Buttons to the bars out of view: `ganttBarJumps`. See `GanttOptions.barJumps`. A change recreates the Gantt. */
    barJumps: { type: Function as PropType<Options['barJumps']> },
    /** Keeps the content of a long bar in view. See `GanttOptions.stickyContent`. A change recreates the Gantt. */
    stickyContent: { type: Boolean },
    /** The whole plan small over the chart: `ganttOverview()`, made once. See `GanttOptions.overview`. A change recreates the Gantt. */
    overview: { type: Function as PropType<Options['overview']> },
    /** Rows of totals under the chart: `ganttTotals([...])`, made once. See `GanttOptions.totals`. A change recreates the Gantt. */
    totals: { type: Object as PropType<Options['totals']> },
    /** Copy, cut and paste of whole tasks: `taskClipboard`. See `GanttOptions.clipboard`. */
    clipboard: { type: Function as PropType<Options['clipboard']> },
    createCopy: { type: Function as PropType<Options['createCopy']> },
    /** Branch loading when its provider has `loadRows`. See `GanttOptions.connection`. */
    connection: { type: Object as PropType<Options['connection']> },
    barColor: { type: Function as PropType<Options['barColor']> },
  },
  emits: {
    columnStateChange: (_: ColumnState) => true,
    zoomChange: (_: string) => true,
    selectionChange: (_: SelectionChange) => true,
    collapsedChange: (_: CollapsedRows) => true,
    linkSelectionChange: (_: SelectionChange) => true,
    loadSelectionChange: (_: LoadSelection | null) => true,
    open: (_: OpenInfo<AnyRecord>) => true,
    menu: (_: MenuInfo<AnyRecord>) => true,
  },
  setup(asked, { emit, slots }) {
    const props = useInLanguage('gantt', asked);
    const instance = getCurrentInstance()!;
    const host = ref<HTMLElement | null>(null);
    const cells = createTeleports();
    const engine = shallowRef<GanttEngine<AnyRecord> | null>(null);
    const barContent: BarContentFactory<AnyRecord> = (el, ctx) => {
      const show = (c: BarContentContext<AnyRecord>): void => cells.set(el, () => slots.bar?.(c));
      show(ctx);
      return { update: show, destroy: () => cells.delete(el) };
    };
    const tooltip: TooltipFactory<GanttTooltipContext<AnyRecord>> = (box, ctx) => {
      const show = (c: GanttTooltipContext<AnyRecord>): void => cells.set(box, () => slots.tooltip?.(c));
      show(ctx);
      return { update: show, destroy: () => cells.delete(box) };
    };

    const create = (): void => {
      engine.value = createGantt(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        ...liveOf(() => props, LIVE),
        ...(slots.bar && { barContent }),
        ...(slots.tooltip && { tooltip }),
        ...(props.editor && { editor: props.editor }),
        columns: slotColumns(props.columns, slots, cells),
        onColumnStateChange: (s) => emit('columnStateChange', s),
        onZoomChange: (z) => emit('zoomChange', z),
        onSelectionChange: (c) => emit('selectionChange', c),
        onCollapsedChange: (c) => emit('collapsedChange', c),
        onLinkSelectionChange: (c) => emit('linkSelectionChange', c),
        onLoadSelectionChange: (c) => emit('loadSelectionChange', c),
        onOpen: (o) => emit('open', o),
        ...(instance.vnode.props?.['onMenu'] && { onMenu: (m) => emit('menu', m) }),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
      cells.clear();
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
      // Only the changed keys: `unloaded` handed over at all, the same function too, counts the schedule again.
      (now, before) => engine.value?.update(picked(props, UPDATE.filter((_, i) => now[i] !== before[i]))),
    );
    watch(() => props.zoom, (z) => z !== undefined && engine.value?.setZoom(z));
    watch(() => props.columnState, (s) => s && engine.value?.setColumnState(s));
    watch(() => props.selection, (s) => s && engine.value?.setSelection(s));
    watch(() => props.collapsed, (c) => c && engine.value?.setCollapsed(c));
    watch(() => props.markers, (m) => engine.value?.setMarkers(m ?? []));
    watch(() => props.statusDate, (at) => engine.value?.setStatusDate(at ?? null));
    watch(() => props.layers, (l) => engine.value?.setLayers(l ?? []));
    watch(() => props.alternative, (a) => engine.value?.setAlternative(a ?? null));
    watch(() => props.baselines, (b) => engine.value?.setBaselines(b));
    // By value in the Gantt, so a new WorkCalendar on every render redraws nothing.
    watch(
      () => [props.calendar, props.calendars],
      () => engine.value?.setCalendars({ calendar: props.calendar, ...(props.calendars && { calendars: props.calendars }) }),
    );
    return { filled: props as unknown as Options, engine, host, cells };
  },
  expose: ['engine'],
  render() {
    return hostNode(this.firstView, () => ganttFirstView({ ...defined(this.filled, OPTIONS), columns: this.columns }, this.firstView), this.cells.nodes());
  },
});
