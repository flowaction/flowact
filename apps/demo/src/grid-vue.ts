/**
 * Grid demo, Vue: the grid page's scenario with Region cells from a scoped slot and a Vue editor on
 * Name, both injecting a value provided above the grid.
 */
import { createStore, type Scalar } from '@flowact/data';
import type { ColumnDef, ColumnState, Grid as GridEngine, GridMessages, GridOptions, GridSelection } from '@flowact/grid';
import { Grid } from '@flowact/vue';
import { computed, createApp, defineComponent, h, inject, nextTick, onMounted, onUnmounted, provide, ref, shallowRef, type PropType } from 'vue';
import { searchBox } from './grid-search-box.ts';
import { bandLevels, columns, componentLog as log, gridEvents, highRowClass, logEvent, logMenu, logOpen, makeItems, nameQuery, ownsNewline, requireName, searchOf, withBands, type Item, type WrapperGridDemo } from './grid-scenario.ts';
import { customMessages, GRID } from './messages.ts';

const RegionCell = defineComponent({
  props: { value: { type: [String, Number, Boolean, null] as PropType<Scalar>, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    onMounted(() => void log.mounted++);
    onUnmounted(() => void log.unmounted++);
    return () => h('span', { 'data-parent': parent }, String(props.value));
  },
});

/** A multiline editor: Shift+Enter is a newline, Enter commits. */
const NameEditor = defineComponent({
  props: { value: { type: [String, Number, Boolean, null] as PropType<Scalar>, required: true } },
  emits: { change: (_: Scalar) => true },
  setup(props, { emit }) {
    const parent = inject('parent-value', 'missing');
    const draft = ref(props.value === null ? '' : String(props.value));
    onMounted(() => void log.editors++);
    onUnmounted(() => void log.editors--);
    return () =>
      h('textarea', {
        rows: 1,
        'data-editor': 'vue',
        'data-parent': parent,
        value: draft.value,
        onInput: (e: Event) => {
          draft.value = (e.target as HTMLTextAreaElement).value;
          emit('change', draft.value);
        },
        onFocus: (e: FocusEvent) => (e.target as HTMLTextAreaElement).setSelectionRange(draft.value.length, draft.value.length),
      });
  },
});

const wrapperColumns: readonly ColumnDef<Item>[] = withBands(columns, bandLevels(new URLSearchParams(location.search))).map((c) => (c.id === 'name' ? { ...c, editor: 'name', validate: requireName } : c));
const editors = { name: { component: NameEditor, ownsKey: ownsNewline } };

performance.mark('fs:render-start');
const params = new URLSearchParams(location.search);
const store = createStore<Item>({ getId: (r) => r.id, records: makeItems(Number(params.get('rows') ?? 10_000)) });
const selectAll = params.get('select') === 'all';
const count = ref(wrapperColumns.length);
const text = ref<string | null>(null);
const state = shallowRef<ColumnState | undefined>();
const selection = shallowRef<GridSelection | undefined>();
const messages = shallowRef<Partial<GridMessages> | undefined>(customMessages ? GRID : undefined);
const cols = computed(() => wrapperColumns.slice(0, count.value));
const query = computed(() => nameQuery(text.value));
const found = ref<string | null>(null);
const search = computed(() => searchOf(found.value));
const rowClass = shallowRef<GridOptions<Item>['rowClass']>();
const rowHeights = shallowRef<GridOptions<Item>['rowHeights']>();
const grid = ref<InstanceType<typeof Grid> | null>(null);

const app = createApp({
  setup() {
    provide('parent-value', 'parent');
    return () =>
      h(
        Grid,
        {
          ref: grid,
          source: store,
          columns: cols.value,
          query: query.value,
          label: 'Items',
          treeColumn: 'name',
          headerFilters: true,
          editors,
          ...(messages.value && { messages: messages.value }),
          ...(rowClass.value && { rowClass: rowClass.value }),
          ...(rowHeights.value && { rowHeights: rowHeights.value }),
          ...(search.value && { search: search.value }),
          ...(state.value && { columnState: state.value }),
          ...(selection.value && { selection: selection.value }),
          rowSelection: selectAll,
          ...(selectAll && { checkboxSelection: true, cellSelection: true }),
          onFocusChange: logEvent('focus'),
          onColumnStateChange: logEvent('columnState'),
          onSelectionChange: logEvent('selection'),
          onOpen: logOpen,
          onMenu: logMenu,
          onPaste: logEvent('paste'),
          onRowsChange: logEvent('rows'),
          onQueryChange: logEvent('query'),
        },
        { 'cell-region': ({ value }: { value: Scalar }) => h(RegionCell, { value }) },
      );
  },
});
app.mount('#root');
// Cells render in the scheduler flush after mount, so the measured span ends after that flush.
void nextTick(() => performance.mark('fs:first-render'));

const demo: WrapperGridDemo = {
  columns: (n) => void (count.value = n),
  rowClass: () => void (rowClass.value = highRowClass),
  rowHeights: (h) => void (rowHeights.value = h),
  filter: (t) => void (text.value = t),
  search: (t) => void (found.value = t),
  columnState: (s) => void (state.value = s),
  selection: (s) => void (selection.value = s),
  messages: (m) => void (messages.value = m),
  unmount: () => app.unmount(),
};
// The exposed engine is typed: InstanceType<typeof Grid> carries it.
const engine = (): GridEngine<Item> | null | undefined => grid.value?.engine;
Object.defineProperty(window, 'grid', { get: engine, configurable: true });
Object.assign(window, { store, log, demo, gridEvents });
searchBox(demo.search, engine);
