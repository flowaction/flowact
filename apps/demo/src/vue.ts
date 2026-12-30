import { VirtualList } from '@flowact/vue';
import { createApp, defineComponent, h, inject, nextTick, onMounted, onUnmounted, provide, ref, resolveComponent, resolveDirective, withDirectives } from 'vue';
import { ROW_HEIGHT, begin, done, item, log, rows, start } from './scenario.ts';

// Rows read a value the app provides and one a component above the list provides, and use a global
// component and directive, so the test can see that rows live in the caller's component tree.
const Row = defineComponent({
  props: { text: { type: String, required: true }, index: { type: Number, required: true } },
  setup(props) {
    const fromApp = inject('app-value', 'missing');
    const fromParent = inject('parent-value', 'missing');
    onMounted(() => void log.mounted++);
    onUnmounted(() => void log.unmounted++);
    return () =>
      withDirectives(h('span', { 'data-index': props.index, 'data-app': fromApp, 'data-parent': fromParent }, [props.text, h(resolveComponent('RowMark'))]), [
        [resolveDirective('mark')],
      ]);
  },
});

const count = ref(rows);
const renderRow = (text: unknown, index: number) => h(Row, { text: text as string, index });
begin();
const app = createApp({
  setup() {
    provide('parent-value', 'parent');
    return () => h(VirtualList, { count: count.value, rowHeight: ROW_HEIGHT, item, renderRow });
  },
});
app.provide('app-value', 'app');
app.component('RowMark', { render: () => h('b', { class: 'mark' }) });
app.directive('mark', { mounted: (el: HTMLElement) => void (el.dataset.directive = 'yes') });
app.mount('#root');
// Rows render in the scheduler flush after mount, so the measured span ends after that flush.
void nextTick(done);
start({ setCount: (n) => void (count.value = n), unmount: () => app.unmount() });
