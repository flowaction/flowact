import type { VirtualController, VirtualScrollerProps } from '@flowact/ui';
import { firstRows, mountVirtual, rowAttrs, rowKey, VIRTUAL_CLASS, virtualAttrs, type VirtualHandle } from '@flowact/ui/internal';
import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, type PropType, ref, shallowRef } from 'vue';
import type { MaybeSlots } from './slots.ts';

/** Thousands of rows of any height, with only those in view in the page. The default slot draws one row from `{ item, index }`. */
export const VirtualScroller = /* @__PURE__ */ defineComponent({
  name: 'FsVirtualScroller',
  props: {
    items: { type: Array as PropType<readonly unknown[]>, required: true },
    label: { type: String, required: true },
    itemKey: Function as PropType<(item: never, index: number) => string | number>,
    estimate: [Number, Function] as PropType<number | ((item: never, index: number) => number)>,
    gap: Number,
    overscan: Number,
    height: Number,
    initialIndex: Number,
    controller: Object as PropType<VirtualController>,
  },
  emits: { endReached: () => true, rangeChange: (_range: { start: number; end: number }) => true },
  slots: Object as MaybeSlots<{ default: { item: any; index: number } }>,
  setup(props, { slots, emit }) {
    const root = ref<HTMLElement>();
    const rows = shallowRef(firstRows(props.items.length));
    let handle: VirtualHandle<unknown> | undefined;
    const state = () =>
      ({
        ...Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)),
        onEndReached: () => emit('endReached'),
        onRangeChange: (range) => emit('rangeChange', range),
      }) as VirtualScrollerProps<unknown>;
    onMounted(() => (handle = mountVirtual(root.value as HTMLElement, state(), (next) => (rows.value = next))));
    onUpdated(() => handle?.update(state()));
    onBeforeUnmount(() => {
      handle?.destroy();
      handle = undefined;
    });
    return () => {
      // Read here, so a change of any prop is an update.
      for (const name in props) void props[name as keyof typeof props];
      const { items } = props;
      const key = props as unknown as Pick<VirtualScrollerProps<unknown>, 'items' | 'itemKey'>;
      return h('div', { class: VIRTUAL_CLASS.root, ...virtualAttrs(props.label), ref: root }, [
        h(
          'div',
          { class: VIRTUAL_CLASS.canvas, role: 'presentation' },
          rows.value.filter((index) => index < items.length).map((index) => h('div', { key: rowKey(key, index), class: VIRTUAL_CLASS.row, ...rowAttrs(index, items.length) }, slots.default?.({ item: items[index], index }))),
        ),
      ]);
    };
  },
});
