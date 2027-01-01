/**
 * Vue wrapper over the framework-free virtual list. Rows render from this component's own render
 * function through a Teleport into each row element (see `teleports.ts`).
 */
import { createVirtualList, type VirtualList as Engine } from '@flowact/dom';
import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType, type VNodeChild } from 'vue';
import { createTeleports } from './teleports.ts';

export const VirtualList = /* @__PURE__ */ defineComponent({
  name: 'VirtualList',
  props: {
    count: { type: Number, required: true },
    rowHeight: { type: Number, required: true },
    item: { type: Function as PropType<(index: number) => unknown>, required: true },
    renderRow: { type: Function as PropType<(item: unknown, index: number) => VNodeChild>, required: true },
  },
  setup(props) {
    const host = ref<HTMLElement | null>(null);
    const rows = createTeleports();
    let engine: Engine | null = null;

    onMounted(() => {
      engine = createVirtualList(host.value as HTMLElement, {
        count: props.count,
        rowHeight: props.rowHeight,
        item: (i) => props.item(i),
        row: (el) => ({
          update: (item, index) => rows.set(el, () => props.renderRow(item, index)),
          destroy: () => rows.delete(el),
        }),
      });
    });
    watch(() => props.count, (n) => engine?.setCount(n));
    watch(() => [props.item, props.renderRow], () => engine?.refresh());
    onBeforeUnmount(() => {
      engine?.destroy();
      engine = null;
    });
    return () => h('div', { ref: host, style: 'height:100%' }, rows.nodes());
  },
});
