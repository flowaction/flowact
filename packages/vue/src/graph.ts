/**
 * Vue wrapper over the framework-free graph view. The scoped slot `node` ({ record, index }) renders each drawn node
 * as a Teleport child of this component; a node leaving the drawn area removes its Teleport. A change of `selection`
 * goes through the view's setter; a change of any other prop recreates the view. `selectionChange` and `open` are
 * emitted; the view instance is exposed as `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange } from '@flowact/dom';
import { createGraph, type Graph as GraphEngine, type GraphOptions } from '@flowact/graph';
import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { GRAPH, defined, keep, keysOf } from './options.ts';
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
    /** Controlled selection. See `GraphOptions.selection`. */
    selection: { type: Array as PropType<readonly Id[]> },
  },
  emits: {
    selectionChange: (_: SelectionChange) => true,
    open: (_: OpenInfo<AnyRecord>) => true,
    menu: (_: MenuInfo<AnyRecord>) => true,
  },
  setup(props, { emit, slots }) {
    const instance = getCurrentInstance()!;
    const host = ref<HTMLElement | null>(null);
    const engine = shallowRef<GraphEngine<AnyRecord> | null>(null);
    const nodes = createTeleports();

    const create = (): void => {
      engine.value = createGraph(host.value as HTMLElement, {
        ...defined(props, OPTIONS),
        onSelectionChange: (c) => emit('selectionChange', c),
        onOpen: (o) => emit('open', o),
        ...(instance.vnode.props?.['onMenu'] && { onMenu: (m) => emit('menu', m) }),
        node: (el) => ({
          update: (record, index) => nodes.set(el, () => slots.node?.({ record, index })),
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
    return { engine, host, nodes };
  },
  expose: ['engine'],
  render() {
    return h('div', { ref: 'host', style: 'height:100%' }, this.nodes.nodes());
  },
});
