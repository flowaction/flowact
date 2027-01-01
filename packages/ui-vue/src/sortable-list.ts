import type { SortableItem, SortableListMessages } from '@flowact/ui';
import { mountGrip, mountSortable, SORTABLE_LIST_CLASS as CLASS, sortableHandleAttrs, type SortableHandle, type SortableListState } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, onBeforeUnmount, onMounted, type PropType, watch } from 'vue';
import { given } from './given.ts';
import { elementOf } from './input.ts';
import { ref } from './item-icon.ts';
import type { MaybeSlots } from './slots.ts';

/** `v-model:items` holds the rows in their order. The default slot draws a row from `{ item, index }`; without it the label shows. */
export const SortableList = /* @__PURE__ */ defineComponent({
  name: 'FsSortableList',
  props: {
    items: { type: Array as PropType<readonly SortableItem[]>, required: true },
    label: { type: String, required: true },
    disabled: Boolean,
    messages: Object as PropType<Partial<SortableListMessages>>,
  },
  emits: { 'update:items': (_items: any[]) => true },
  slots: Object as MaybeSlots<{ default: { item: any; index: number } }>,
  setup(asked, { slots, emit }) {
    const props = useInLanguage('sortableList', asked);
    const el = elementOf();
    let handle: SortableHandle | undefined;
    const state = (): SortableListState => ({ ...given({ messages: props.messages }), items: props.items, disabled: props.disabled, onChange: (items) => emit('update:items', items) });
    onMounted(() => (handle = mountSortable(el(), state())));
    watch(() => [props.items, props.disabled, props.messages], () => handle?.update(state()), { flush: 'post' });
    onBeforeUnmount(() => {
      handle?.destroy();
      handle = undefined;
    });
    return () =>
      h('div', { class: CLASS.root }, [
        h(
          'ul',
          { class: CLASS.list, role: 'list', 'aria-label': props.label },
          props.items.map((item, index) =>
            h('li', { key: item.value, class: CLASS.row }, [
              h('button', { type: 'button', class: CLASS.handle, ...sortableHandleAttrs(item, props.messages), disabled: props.disabled || item.disabled === true }, h('span', { class: 'fs-icon-slot', ref: ref(mountGrip) })),
              h('div', { class: CLASS.body }, slots.default ? slots.default({ item, index }) : item.label),
            ]),
          ),
        ),
      ]);
  },
});
