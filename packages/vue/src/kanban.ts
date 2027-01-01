/**
 * Vue wrapper over the framework-free Kanban board. The scoped slot `card` ({ record, index }) renders
 * each card as a Teleport child of this component; an `editor` component renders into the board's editor
 * dialog the same way. Changes of `columns`, `lanes`, `filter`, `sort`, and `cardHeight` go through the
 * board's setters, so the board, its scroll, selection, and focus survive them; `overdue` goes through the board's `update` and `now` is passed once as a stable function that calls the latest prop;
 * a change of a prop with neither recreates the board. Board events are emitted; the board instance is exposed as `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo } from '@flowact/dom';
import { createKanban, type CardEditorFactory, type CardField, type KanbanCollapsed, type KanbanColumn, type Kanban as KanbanEngine, type KanbanEvents, type KanbanOptions, type KanbanLane, type IconMap, type KanbanFirstView } from '@flowact/kanban';
import { kanbanFirstView } from '@flowact/first-view';
import { defineComponent, getCurrentInstance, h, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component, type PropType } from 'vue';
import { hostNode } from './first-view.ts';
import { FOCUSABLE } from './grid.ts';
import { useInLanguage } from './language.ts';
import { defined, given, KANBAN, keep, keysOf, live as liveOf, picked } from './options.ts';
import { createTeleports, type AnyRecord, type Teleports } from './teleports.ts';

/**
 * The dialog opens before the Teleport renders, so it first focuses its own Cancel button; focus moves
 * into the editor after the next flush.
 */
function vueEditor(teleports: Teleports, editor: () => Component | undefined): CardEditorFactory<AnyRecord> {
  return (el, { record, fields }) => {
    let draft: Partial<AnyRecord> = {};
    const onChange = (next: Partial<AnyRecord>): void => void (draft = next);
    teleports.set(el, () => {
      const Editor = editor();
      return Editor ? h(Editor, { record, fields, onChange }) : null;
    });
    void nextTick(() => el.querySelector<HTMLElement>(`[autofocus], ${FOCUSABLE}`)?.focus());
    return { read: () => draft, destroy: () => teleports.delete(el) };
  };
}

const CREATE = keysOf(KANBAN, 'recreate');
const LIVE = keysOf(KANBAN, 'live');
const UPDATE = keysOf(KANBAN, 'update');
const OPTIONS = keysOf(KANBAN, 'recreate', 'setter', 'update', 'live');

export const Kanban = /* @__PURE__ */ defineComponent({
  name: 'FsKanban',
  props: {
    /** The cards in the first HTML of a server render. See `firstView` in the README. */
    firstView: { type: Object as PropType<KanbanFirstView<AnyRecord>> },
    store: { type: Object as PropType<Store<AnyRecord>>, required: true },
    column: { type: [String, Object] as PropType<KanbanOptions<AnyRecord>['column']>, required: true },
    columns: { type: Array as PropType<readonly KanbanColumn[]>, required: true },
    lane: { type: [String, Object] as PropType<KanbanOptions<AnyRecord>['lane']> },
    lanes: { type: Array as PropType<readonly KanbanLane[]> },
    rank: { type: [String, Object] as PropType<KanbanOptions<AnyRecord>['rank']>, required: true },
    filter: { type: Function as PropType<(record: AnyRecord) => boolean> },
    /** Orders each cell by these keys, then rank. See `KanbanOptions.sort`. A change goes through `setSort`. */
    sort: { type: Array as PropType<KanbanOptions<AnyRecord>['sort']> },
    /** px, or `'auto'` for cards as tall as their content. See `KanbanOptions.cardHeight`. A change goes through `setCardHeight`. */
    cardHeight: { type: [Number, String] as PropType<KanbanOptions<AnyRecord>['cardHeight']>, required: true },
    laneHeight: { type: Number },
    columnWidth: { type: Number },
    label: { type: String },
    /** Replaces some or all of the board's `DEFAULT_MESSAGES`. A change recreates the board. */
    messages: { type: Object as PropType<KanbanOptions<AnyRecord>['messages']> },
    icons: { type: Object as PropType<IconMap> },
    fields: { type: Array as PropType<readonly CardField<AnyRecord>[]> },
    /** The zone the default editor's time fields show and write in. See `KanbanOptions.zone`. A change recreates the board. */
    zone: { type: String },
    calendar: { type: Object as PropType<KanbanOptions<AnyRecord>['calendar']> },
    timeEditorMessages: { type: Object as PropType<KanbanOptions<AnyRecord>['timeEditorMessages']> },
    /** The default editor's date grid and its first weekday. See `KanbanOptions.dateGrid`. A change recreates the board. */
    dateGrid: { type: Function as PropType<KanbanOptions<AnyRecord>['dateGrid']> },
    /** The date and time inputs as the suite's own sections. See `KanbanOptions.segmentedInput`. A change recreates the board. */
    segmentedInput: { type: Function as PropType<KanbanOptions<AnyRecord>['segmentedInput']> },
    weekStart: { type: Number },
    /** A time each card shows at its foot. See `KanbanOptions.cardDate`. A change recreates the board. */
    cardDate: { type: Object as PropType<KanbanOptions<AnyRecord>['cardDate']> },
    /** The end of the `cardDate` range, the overdue mark and its clock. See `KanbanOptions.cardEnd`. A change recreates the board. */
    cardEnd: { type: Object as PropType<KanbanOptions<AnyRecord>['cardEnd']> },
    overdue: { type: [Boolean, Function] as PropType<KanbanOptions<AnyRecord>['overdue']> },
    readOnly: { type: [Boolean, Function] as PropType<KanbanOptions<AnyRecord>['readOnly']> },
    canDrop: { type: Function as PropType<KanbanOptions<AnyRecord>['canDrop']> },
    /** Moving and renaming columns by hand. See `KanbanOptions.columnEdit`. A change recreates the board. */
    columnEdit: { type: Function as PropType<KanbanOptions<AnyRecord>['columnEdit']> },
    canChangeColumn: { type: Function as PropType<KanbanOptions<AnyRecord>['canChangeColumn']> },
    now: { type: Function as PropType<KanbanOptions<AnyRecord>['now']> },
    /** Locale, hour cycle and `Intl` calendar id of the `cardDate` text. A change recreates the board. */
    locale: { type: String },
    hourCycle: { type: String as PropType<KanbanOptions<AnyRecord>['hourCycle']> },
    calendarSystem: { type: String },
    /** Field holding a card's relations to other cards. See `KanbanOptions.relations`. A change recreates the board. */
    relations: { type: [String, Object] as PropType<KanbanOptions<AnyRecord>['relations']> },
    /** Replaces the default card editor. Gets `record` and `fields`, emits `change` with the draft as a patch of the record. Whether it is set is read when the board is created. */
    editor: { type: [Object, Function] as PropType<Component> },
    /** The picked cards. Given, the board is controlled. See `KanbanOptions.selection`. A change goes through `setSelection`. */
    selection: { type: Array as PropType<readonly Id[]> },
    /** The collapsed columns and lanes. See `KanbanOptions.collapsed`. A change goes through `setCollapsed`. */
    collapsed: { type: Object as PropType<KanbanCollapsed> },
  },
  emits: {
    selectionChange: (_: KanbanEvents['selectionChange']) => true,
    focusChange: (_: KanbanEvents['focusChange']) => true,
    dragStart: (_: KanbanEvents['dragStart']) => true,
    dragCancel: (_: KanbanEvents['dragCancel']) => true,
    move: (_: KanbanEvents['move']) => true,
    moveRefused: (_: KanbanEvents['moveRefused']) => true,
    collapsedChange: (_: KanbanEvents['collapsedChange']) => true,
    columnChange: (_: KanbanEvents['columnChange']) => true,
    open: (_: OpenInfo<AnyRecord>) => true,
    menu: (_: MenuInfo<AnyRecord>) => true,
  },
  setup(asked, { emit, slots }) {
    const props = useInLanguage('kanban', asked);
    const host = ref<HTMLElement | null>(null);
    const cards = createTeleports();
    const engine = shallowRef<KanbanEngine<AnyRecord> | null>(null);
    const instance = getCurrentInstance()!;

    const create = (): void => {
      engine.value = createKanban(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        ...liveOf(() => props, LIVE),
        ...(props.editor && { editor: vueEditor(cards, () => props.editor) }),
        onSelectionChange: (e) => emit('selectionChange', e),
        onFocusChange: (e) => emit('focusChange', e),
        onDragStart: (e) => emit('dragStart', e),
        onDragCancel: (e) => emit('dragCancel', e),
        onMove: (e) => emit('move', e),
        onMoveRefused: (e) => emit('moveRefused', e),
        onCollapsedChange: (e) => emit('collapsedChange', e),
        onColumnChange: (e) => emit('columnChange', e),
        onOpen: (o) => emit('open', o),
        ...(instance.vnode.props?.['onMenu'] && { onMenu: (m) => emit('menu', m) }),
        card: (el) => ({
          update: (record, index) => cards.set(el, () => slots.card?.({ record, index })),
          flush: () => instance.update(),
          destroy: () => cards.delete(el),
        }),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
      cards.clear();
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
    watch(() => props.columns, (c) => engine.value?.setColumns(c));
    watch(() => props.lanes, (l) => engine.value?.setLanes(l ?? []));
    watch(() => props.filter, (f) => engine.value?.setFilter(f));
    watch(() => props.sort, (k) => engine.value?.setSort(k ?? null));
    watch(() => props.cardHeight, (height) => engine.value?.setCardHeight(height));
    watch(() => props.selection, (s) => s && engine.value?.setSelection(s));
    watch(() => props.collapsed, (c) => c && engine.value?.setCollapsed(c));
    return { filled: props as unknown as KanbanOptions<AnyRecord>, engine, host, cards };
  },
  expose: ['engine'],
  render() {
    return hostNode(this.firstView, () => kanbanFirstView(defined(this.filled, OPTIONS), this.firstView!), this.cards.nodes());
  },
});
