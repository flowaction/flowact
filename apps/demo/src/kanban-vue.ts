/**
 * Kanban demo, Vue: the board of `kanban-scenario.ts` with Vue card components that inject a value provided above
 * the board, and the default card editor. `?editor=custom` replaces the editor with a Vue one-textarea editor of the
 * title that injects the same value.
 */
import type { Id } from '@flowact/data';
import { Kanban } from '@flowact/vue';
import { createApp, defineComponent, h, inject, nextTick, onMounted, onUnmounted, provide, ref, shallowRef, type PropType } from 'vue';
import type { Kanban as KanbanEngine, KanbanCollapsed, KanbanColumn, KanbanLane, KanbanMessages } from '@flowact/kanban';
import { boardOptions, callbacks, cardFields, customEditor, editorLog, events, log, meta, opens, readOnly, selections, signals, titleFilter, type KanbanDemo, type KanbanTime, type Task, type TaskSort } from './kanban-scenario.ts';
import { menuOption } from './menu-demo.ts';

const Card = defineComponent({
  props: { task: { type: Object as PropType<Task>, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    onMounted(() => void log.created++);
    onUnmounted(() => void log.destroyed++);
    return () => [h('div', { 'data-parent': parent }, props.task.title), h('div', { class: 'meta', dir: 'auto' }, meta(props.task))];
  },
});

const TitleEditor = defineComponent({
  props: { record: { type: Object as PropType<Task>, required: true } },
  emits: { change: (_: Partial<Task>) => true },
  setup(props, { emit }) {
    const parent = inject('parent-value', 'missing');
    const title = ref(props.record.title);
    onUnmounted(() => void editorLog.destroyed++);
    return () =>
      h('textarea', {
        name: 'title',
        'aria-label': 'Title',
        'data-editor': 'vue',
        'data-parent': parent,
        value: title.value,
        onInput: (e: Event) => {
          title.value = (e.target as HTMLTextAreaElement).value;
          emit('change', { title: title.value.trim() });
        },
      });
  },
});

const options = boardOptions();
performance.mark('fs:render-start');
const fields = cardFields(options);
const text = ref<string | null>(null);
const columns = shallowRef<readonly KanbanColumn[]>(options.columns);
const time = shallowRef<KanbanTime>({});
const lanes = shallowRef<readonly KanbanLane[]>(options.lanes ?? []);
const cardHeight = ref(options.cardHeight);
const messages = shallowRef<Partial<KanbanMessages> | undefined>(options.messages);
const sort = shallowRef<TaskSort>(options.sort);
const selection = shallowRef<readonly Id[] | undefined>(signals.selection);
const collapsed = shallowRef<KanbanCollapsed>();
const board = ref<InstanceType<typeof Kanban> | null>(null);

const app = createApp({
  setup() {
    provide('parent-value', 'parent');
    return () =>
      h(
        Kanban,
        {
          ...options,
          ...time.value,
          ...callbacks,
          onSelectionChange: signals.onSelectionChange,
          ...(signals.onOpen && { onOpen: signals.onOpen }),
          ...menuOption,
          ...(selection.value && { selection: selection.value }),
          ...(collapsed.value && { collapsed: collapsed.value }),
          columns: columns.value,
          lanes: lanes.value,
          cardHeight: cardHeight.value,
          ...(messages.value && { messages: messages.value }),
          ...(readOnly ? {} : { fields }),
          ...(customEditor && { editor: TitleEditor }),
          ...(text.value === null ? {} : { filter: titleFilter(text.value) }),
          sort: sort.value,
          ref: board,
        },
        { card: ({ record }: { record: Task }) => h(Card, { task: record }) },
      );
  },
});
app.mount('#app');
// Cards render in the scheduler flush after mount, so the measured span ends after that flush.
void nextTick(() => performance.mark('fs:first-render'));

const demo: KanbanDemo = {
  filter: (t) => void (text.value = t),
  columns: (c) => void (columns.value = c),
  lanes: (l) => void (lanes.value = l),
  cardHeight: (px) => void (cardHeight.value = px),
  messages: (m) => void (messages.value = m),
  sort: (k) => void (sort.value = k ?? undefined),
  selection: (ids) => void (selection.value = ids),
  collapsed: (next) => void (collapsed.value = next),
  time: (t) => void (time.value = { ...time.value, ...t }),
  unmount: () => app.unmount(),
};
// The exposed engine is typed: InstanceType<typeof Kanban> carries it.
const engine = (): KanbanEngine<Task> | null | undefined => board.value?.engine;
Object.defineProperty(window, 'kanban', { get: engine, configurable: true });
Object.assign(window, { store: options.store, log, editorLog, demo, events, selections, opens, columns: options.columns, lanes: options.lanes });
