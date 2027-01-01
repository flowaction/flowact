/** Graph view demo, Vue: the data of graph-setup.ts with Vue node components that inject a value provided above the view. */
import { Graph } from '@flowact/vue';
import type { Graph as GraphEngine } from '@flowact/graph';
import { createApp, defineComponent, h, inject, nextTick, onMounted, onUnmounted, provide, ref } from 'vue';
import { collapses, log, nodeText, opens, options, pertView, selections, store, views, type GraphDemo, type Node } from './graph-setup.ts';

// The slot computes the text, not this component: the view updates a drawn node when PERT values change with other
// records, and a component given the same record would not render again.
const NodeView = defineComponent({
  props: { text: { type: String, required: true } },
  setup(props) {
    const parent = inject('parent-value', 'missing');
    onMounted(() => void log.created++);
    onUnmounted(() => void log.destroyed++);
    return () => h('div', { 'data-parent': parent }, props.text);
  },
});

performance.mark('fs:render-start');
const props = ref<Partial<typeof options>>({});
const view = ref<InstanceType<typeof Graph> | null>(null);
const app = createApp({
  setup() {
    provide('parent-value', 'parent');
    return () => h(Graph, { ...options, ...props.value, ref: view }, { node: ({ record }: { record: Node }) => h(NodeView, { text: nodeText(record) }) });
  },
});
app.mount('#app');
// Nodes render in the scheduler flush after mount, so the measured span ends after that flush.
void nextTick(() => performance.mark('fs:first-render'));

const change = (p: Partial<typeof options>): void => void (props.value = { ...props.value, ...p });
const demo: GraphDemo = { label: (label) => change({ label }), messages: (messages) => change({ messages }), locale: (locale) => change({ locale }), selection: (selection) => change({ selection }), set: change, unmount: () => app.unmount() };
const engine = (): GraphEngine<Node> | null | undefined => view.value?.engine;
Object.defineProperty(window, 'graph', { get: engine, configurable: true });
Object.assign(window, { store, log, demo, selections, collapses, views, opens, pert: pertView });
