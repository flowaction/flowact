/**
 * Vue wrapper over the framework-free graph view. The scoped slot `node` ({ record, index }) renders each drawn node
 * as a Teleport child of this component; a node leaving the drawn area removes its Teleport. A change of `selection`,
 * `collapsed`, `filter` or `view` goes through the view's setter; a change of any other prop recreates the view. `selectionChange`,
 * `collapsedChange`, `viewChange` and `open` are emitted; the view instance is exposed as `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange } from '@flowact/dom';
import { createGraph, type CollapsedRows, type Graph as GraphEngine, type GraphOptions, type GraphView } from '@flowact/graph';
import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { useInLanguage } from './language.ts';
import { GRAPH, defined, keep, keysOf, same } from './options.ts';
import { createTeleports, type AnyRecord } from './teleports.ts';

type Options = GraphOptions<AnyRecord>;

const CREATE = keysOf(GRAPH, 'recreate');
const OPTIONS = keysOf(GRAPH, 'recreate', 'setter');

export const Graph = /* @__PURE__ */ defineComponent({
  name: 'FsGraph',
  props: {
    store: { type: Object as PropType<Store<AnyRecord>>, required: true },
    fields: { type: Object as PropType<Options['fields']>, required: true },
    nodeSize: { type: Object as PropType<Options['nodeSize']> },
    maxNodeSize: { type: Object as PropType<Options['maxNodeSize']> },
    label: { type: String },
    fit: { type: Boolean },
    readOnly: { type: [Boolean, Function] as PropType<Options['readOnly']> },
    locale: { type: String },
    messages: { type: Object as PropType<Options['messages']> },
    icons: { type: Object as PropType<Options['icons']> },
    kinds: { type: Array as PropType<Options['kinds']> },
    marks: { type: Object as PropType<Options['marks']> },
    edgeEditor: { type: Function as PropType<Options['edgeEditor']> },
    nodeEditor: { type: Function as PropType<Options['nodeEditor']> },
    palette: { type: Array as PropType<Options['palette']> },
    nodeText: { type: Function as PropType<Options['nodeText']> },
    undrawn: { type: Function as PropType<Options['undrawn']> },
    container: { type: Function as PropType<Options['container']> },
    layout: { type: Function as PropType<Options['layout']> },
    edgeLabel: { type: Function as PropType<Options['edgeLabel']> },
    minimap: { type: Function as PropType<Options['minimap']> },
    resizeHandles: { type: Function as PropType<Options['resizeHandles']> },
    ports: { type: Object as PropType<Options['ports']> },
    minNodeSize: { type: Object as PropType<Options['minNodeSize']> },
    canResize: { type: Function as PropType<Options['canResize']> },
    history: { type: Function as PropType<Options['history']> },
    removal: { type: Function as PropType<Options['removal']> },
    canRemove: { type: Function as PropType<Options['canRemove']> },
    clipboard: { type: Function as PropType<Options['clipboard']> },
    reconnect: { type: Function as PropType<Options['reconnect']> },
    snap: { type: Function as PropType<Options['snap']> },
    nodeToolbar: { type: Function as PropType<Options['nodeToolbar']> },
    insert: { type: Function as PropType<Options['insert']> },
    animation: { type: Function as PropType<Options['animation']> },
    canConnect: { type: Function as PropType<Options['canConnect']> },
    /** Controlled selection. See `GraphOptions.selection`. */
    selection: { type: Array as PropType<readonly Id[]> },
    collapsed: { type: Object as PropType<CollapsedRows> },
    boxSelection: { type: Boolean },
    filter: { type: Function as PropType<Options['filter']> },
    view: { type: Object as PropType<GraphView> },
  },
  emits: {
    selectionChange: (_: SelectionChange) => true,
    collapsedChange: (_: CollapsedRows) => true,
    viewChange: (_: GraphView) => true,
    open: (_: OpenInfo<AnyRecord>) => true,
    menu: (_: MenuInfo<AnyRecord>) => true,
  },
  setup(asked, { emit, slots }) {
    const props = useInLanguage('graph', asked);
    const instance = getCurrentInstance()!;
    const host = ref<HTMLElement | null>(null);
    const engine = shallowRef<GraphEngine<AnyRecord> | null>(null);
    const nodes = createTeleports();
    /** A node was written since the last `flush`, which renders them all. */
    let waits = false;

    const create = (): void => {
      engine.value = createGraph(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        onSelectionChange: (c) => emit('selectionChange', c),
        onCollapsedChange: (c) => emit('collapsedChange', c),
        onViewChange: (v) => emit('viewChange', v),
        onOpen: (o) => emit('open', o),
        ...(instance.vnode.props?.['onMenu'] && { onMenu: (m) => emit('menu', m) }),
        node: (el) => ({
          update(record, index) {
            waits = true;
            nodes.set(el, () => slots.node?.({ record, index }));
          },
          flush() {
            if (waits) instance.update();
            waits = false;
          },
          destroy: () => nodes.delete(el),
        }),
      });
    };
    const destroy = (): void => {
      engine.value?.destroy();
      engine.value = null;
      nodes.clear();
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
    watch(() => props.selection, (s) => s && engine.value?.setSelection(s));
    watch(() => props.collapsed, (c) => c && engine.value?.setCollapsed(c));
    watch(() => props.filter, (f) => engine.value?.setFilter(f));
    // By content: a view written inline is a new object on every render.
    watch(() => props.view, (v, was) => v && !same(v, was) && engine.value?.setView(v));
    return { engine, host, nodes };
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host', style: 'height:100%' }, this.nodes.nodes());
  },
});
