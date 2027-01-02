/**
 * Vue wrapper over the framework-free scheduler. Changes of `view`, `date`, `selection`, `collapsed`, `calendar` and `filter` go through the
 * scheduler's setters, so its scroll and focus survive them; `title`, `create`, `now`, `blocked`, `readOnly`, `canDrop` and `canLink` are passed once as a stable function that calls the latest prop, so a new inline function is one redraw at most;
 * a change of a prop with neither recreates the scheduler, except `groups.onHiddenChange`, which is called from the latest props. The scoped slot
 * `event` ({ record, occurrence, surface }) renders each event's content as a Teleport child of this component; whether
 * it is set is read when the scheduler is created. A scoped slot `tooltip` draws the description box of the event the
 * pointer rests on or the keyboard focuses the same way. An `editor` component renders into the event editor dialog the same way. `viewChange` and `dateChange` are
 * emitted, with `selectionChange`, `collapsedChange` and `open`; the scheduler instance is exposed as `engine`.
 */
import type { Connection, Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange, TooltipFactory } from '@flowact/dom';
import { createScheduler, type CollapsedRows, type EventContentContext, type EventContentFactory, type EventEditorFactory, type EventFields, type EventWriter, type Scheduler as SchedulerEngine, type SchedulerMessages, type SchedulerOptions, type SchedulerResourceContentFactory, type SchedulerResourceContext, type SchedulerTooltipContext, type SchedulerView, type IconMap, type FirstViewOptions } from '@flowact/scheduler';
import { schedulerFirstView } from '@flowact/first-view';
import { defineComponent, getCurrentInstance, h, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, warn, watch, type Component, type PropType } from 'vue';
import { hostNode } from './first-view.ts';
import { FOCUSABLE } from './grid.ts';
import { useInLanguage } from './language.ts';
import { defined, given, keep, keysOf, live as liveOf, SCHEDULER } from './options.ts';
import { createTeleports, type AnyRecord, type Teleports } from './teleports.ts';

type Options = SchedulerOptions<AnyRecord>;

const CREATE = keysOf(SCHEDULER, 'recreate');
const LIVE = keysOf(SCHEDULER, 'live');
const OPTIONS = keysOf(SCHEDULER, 'recreate', 'setter', 'live');
/** What of `groups` recreates the scheduler: all but `onHiddenChange`. */
const groupParts = (g: Options['groups']): unknown[] => [g?.field, g?.list, g?.hidden, g?.color];

/**
 * The dialog opens before the Teleport renders, so it first focuses its own Cancel button; focus moves
 * into the editor after the next flush.
 */
function vueEditor(teleports: Teleports, editor: () => Component | undefined): EventEditorFactory<AnyRecord> {
  return (el, { record, occurrence }) => {
    let draft: Partial<AnyRecord> = {};
    const onChange = (next: Partial<AnyRecord>): void => void (draft = next);
    teleports.set(el, () => {
      const Editor = editor();
      return Editor ? h(Editor, { record, occurrence, onChange }) : null;
    });
    void nextTick(() => el.querySelector<HTMLElement>(`[autofocus], ${FOCUSABLE}`)?.focus());
    return { read: () => draft, destroy: () => teleports.delete(el) };
  };
}

export const Scheduler = /* @__PURE__ */ defineComponent({
  name: 'FsScheduler',
  props: {
    /** The rows in the first HTML of a server render. See `firstView` in the README. */
    firstView: { type: [Boolean, Object] as PropType<boolean | FirstViewOptions> },
    store: { type: Object as PropType<Store<AnyRecord>>, required: true },
    fields: { type: Object as PropType<EventFields<AnyRecord>>, required: true },
    writer: { type: Object as PropType<EventWriter<AnyRecord>>, required: true },
    title: { type: Function as PropType<Options['title']>, required: true },
    create: { type: Function as PropType<Options['create']> },
    view: { type: String as PropType<SchedulerView> },
    views: { type: Array as PropType<Options['views']> },
    date: { type: Number as unknown as PropType<Options['date']> },
    weekStart: { type: Number },
    hiddenWeekdays: { type: Array as PropType<Options['hiddenWeekdays']> },
    period: { type: Function as PropType<Options['period']> },
    /** The range and the cells of the `resource-period` view. See `SchedulerOptions.resourcePeriod`. */
    resourcePeriod: { type: Object as PropType<Options['resourcePeriod']> },
    /** The days and the columns of the `units-period` view. See `SchedulerOptions.unitsPeriod`. */
    unitsPeriod: { type: Object as PropType<Options['unitsPeriod']> },
    zone: { type: String },
    now: { type: Function as PropType<Options['now']> },
    snapMinutes: { type: Number },
    hourHeight: { type: Number },
    minEventWidth: { type: Number },
    scrollHour: { type: Number },
    hours: { type: Object as PropType<Options['hours']> },
    narrow: { type: Object as PropType<Options['narrow']> },
    calendar: { type: Object as PropType<Options['calendar']> },
    blocked: { type: Function as PropType<Options['blocked']> },
    readOnly: { type: [Boolean, Function] as PropType<Options['readOnly']> },
    canDrop: { type: Function as PropType<Options['canDrop']> },
    canLink: { type: Function as PropType<Options['canLink']> },
    dropIn: { type: Function as PropType<Options['dropIn']> },
    maxLanes: { type: Number },
    maxAllDayLanes: { type: Number },
    agendaDays: { type: Number },
    monthWeeks: { type: Number },
    turnAtEdge: { type: [Boolean, Object] as PropType<Options['turnAtEdge']>, default: undefined },
    gridView: { type: Function as PropType<Options['gridView']> },
    monthList: { type: Function as PropType<Options['monthList']> },
    monthScroll: { type: Function as PropType<Options['monthScroll']> },
    /** Links between events. See `SchedulerOptions.links`. A change recreates the scheduler. */
    links: { type: Function as PropType<Options['links']> },
    locale: { type: String },
    /** Hour cycle of times and `Intl` calendar id of the month, grid and year views and of date text. A change recreates the scheduler. */
    hourCycle: { type: String as PropType<Options['hourCycle']> },
    calendarSystem: { type: String },
    /** Draws the built-in toolbar. Default true, as in the core, so an absent prop is not false. A change recreates the scheduler. */
    toolbar: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    label: { type: String },
    /** Replaces some or all of the scheduler's `DEFAULT_MESSAGES`. A change recreates the scheduler. */
    messages: { type: Object as PropType<Options['messages']> },
    icons: { type: Object as PropType<IconMap> },
    timeEditorMessages: { type: Object as PropType<Options['timeEditorMessages']> },
    /** The default editor's date grid. See `SchedulerOptions.dateGrid`. A change recreates the scheduler. */
    dateGrid: { type: Function as PropType<Options['dateGrid']> },
    /** The date and time inputs as the suite's own sections. See `SchedulerOptions.segmentedInput`. A change recreates the scheduler. */
    segmentedInput: { type: Function as PropType<Options['segmentedInput']> },
    resources: { type: Object as PropType<Options['resources']> },
    /** The folded resource groups. See `SchedulerOptions.collapsed`. */
    collapsed: { type: Object as PropType<CollapsedRows> },
    groups: { type: Object as PropType<Options['groups']> },
    member: { type: Object as PropType<Options['member']> },
    /** Shows only the records it answers true for. See `SchedulerOptions.filter`. */
    filter: { type: Function as PropType<Options['filter']> },
    /** Replaces the default event editor. Gets `record` and `occurrence`, emits `change` with the draft as a patch of the record. Read when the scheduler is created. */
    editor: { type: [Object, Function] as PropType<Component> },
    /** Replaces the default event editor with the core factory, `SchedulerOptions.editor`. Ignored when `editor` is set. Read when the scheduler is created. */
    editorFactory: { type: Function as PropType<Options['editor']> },
    /** Period mode when its provider has `loadPeriod`. See `SchedulerOptions.connection`. */
    connection: { type: Object as PropType<Connection<AnyRecord>> },
    /** Controlled selection. See `SchedulerOptions.selection`. */
    selection: { type: Array as PropType<readonly Id[]> },
  },
  emits: {
    viewChange: (_: SchedulerView) => true,
    dateChange: (_: ReturnType<SchedulerEngine['getDate']>) => true,
    selectionChange: (_: SelectionChange) => true,
    linkSelectionChange: (_: { readonly ids: readonly string[] }) => true,
    collapsedChange: (_: CollapsedRows) => true,
    open: (_: OpenInfo<AnyRecord>) => true,
    menu: (_: MenuInfo<AnyRecord>) => true,
  },
  setup(asked, { emit, slots }) {
    const props = useInLanguage('scheduler', asked);
    const instance = getCurrentInstance()!;
    // A core factory and a functional component without declarations look alike, so this warns and does not reroute.
    if (typeof props.editor === 'function' && !('props' in props.editor) && !('emits' in props.editor)) {
      warn('Scheduler `editor` is a function that declares neither `props` nor `emits`. A core EventEditorFactory goes in `editorFactory`; a functional component editor declares `props`.');
    }
    const host = ref<HTMLElement | null>(null);
    const contents = createTeleports();
    const engine = shallowRef<SchedulerEngine<AnyRecord> | null>(null);
    const eventContent: EventContentFactory<AnyRecord> = (el, ctx) => {
      const show = (c: EventContentContext<AnyRecord>): void => contents.set(el, () => slots.event?.(c));
      show(ctx);
      return { update: show, destroy: () => contents.delete(el) };
    };
    const resourceContent: SchedulerResourceContentFactory<AnyRecord> = (el, ctx) => {
      const show = (c: SchedulerResourceContext<AnyRecord>): void => contents.set(el, () => slots.resource?.(c));
      show(ctx);
      return { update: show, destroy: () => contents.delete(el) };
    };
    const tooltip: TooltipFactory<SchedulerTooltipContext<AnyRecord>> = (box, ctx) => {
      const show = (c: SchedulerTooltipContext<AnyRecord>): void => contents.set(box, () => slots.tooltip?.(c));
      show(ctx);
      return { update: show, destroy: () => contents.delete(box) };
    };

    const create = (): void => {
      const { editor, editorFactory } = props;
      engine.value = createScheduler(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        ...liveOf(() => props, LIVE),
        ...(editor ? { editor: vueEditor(contents, () => props.editor) } : editorFactory && { editor: editorFactory }),
        ...(slots.event && { eventContent }),
        ...(slots.resource && { resourceContent }),
        ...(slots.tooltip && { tooltip }),
        ...(props.groups && { groups: { ...props.groups, onHiddenChange: (hidden: readonly Id[]) => props.groups?.onHiddenChange?.(hidden) } }),
        onViewChange: (v) => emit('viewChange', v),
        onDateChange: (d) => emit('dateChange', d),
        onSelectionChange: (c) => emit('selectionChange', c),
        onLinkSelectionChange: (c) => emit('linkSelectionChange', c),
        onCollapsedChange: (c) => emit('collapsedChange', c),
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
      () => (kept = keep(kept, [...CREATE.flatMap((k) => (k === 'groups' ? groupParts(props.groups) : [props[k]])), ...given(props, LIVE)])),
      () => {
        destroy();
        create();
      },
    );
    // One draw for a change of an option or a new inline function; none for any other render.
    watch(
      () => LIVE.map((k) => props[k]),
      () => engine.value?.update(),
    );
    // A prop that follows the user's navigation through viewChange or dateChange is already shown.
    watch(() => props.view, (v) => v !== undefined && v !== engine.value?.getView() && engine.value?.setView(v));
    watch(() => props.date, (d) => d !== undefined && d !== engine.value?.getDate() && engine.value?.setDate(d));
    // A render that builds the same calendar again passes a new object; the scheduler reads what it holds.
    // The resource calendars come with `resources`, which recreates.
    watch(
      () => [props.calendar, props.resources?.calendars] as const,
      ([calendar, calendars]) => engine.value?.setCalendars({ ...(calendar && { calendar }), ...(calendars && { calendars }) }),
    );
    watch(() => props.selection, (s) => s && engine.value?.setSelection(s));
    watch(() => props.collapsed, (c) => c && engine.value?.setCollapsed(c));
    watch(() => props.filter, (f) => engine.value?.setFilter(f));
    return { filled: props as unknown as Options, engine, host, contents };
  },
  expose: ['engine'],
  render() {
    return hostNode(this.firstView, () => schedulerFirstView(defined(this.filled, OPTIONS), this.firstView), this.contents.nodes());
  },
});
