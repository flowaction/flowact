import type { FieldSize, SearchMessages } from '@flowact/ui';
import { mountSearch, SEARCH_MESSAGES, searcher } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, onBeforeUnmount, type PropType } from 'vue';
import { Input, InputClear, InputGroup } from './input.ts';
import { maybe, ref } from './item-icon.ts';
import { InputGroupAddon, Spinner } from './parts.ts';

const text = { type: String, default: undefined };

/** A box to search with. Attributes go to the input, `class` to the box around it. */
export const SearchInput = /* @__PURE__ */ defineComponent({
  name: 'FsSearchInput',
  inheritAttrs: false,
  props: {
    modelValue: text,
    defaultValue: text,
    size: String as PropType<FieldSize>,
    disabled: maybe,
    readOnly: maybe,
    required: maybe,
    invalid: Boolean,
    delay: Number,
    loading: Boolean,
    clearable: { type: Boolean, default: true },
    messages: Object as PropType<Partial<SearchMessages>>,
  },
  /** `search`: Enter, or the text emptied. With `delay` also once typing pauses. */
  emits: { 'update:modelValue': (_value: string) => true, search: (_value: string) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('search', asked);
    const search = searcher(() => ({ delay: props.delay, clearable: props.clearable, onSearch: (value) => emit('search', value) }));
    onBeforeUnmount(search.stop);
    return () => {
      const { class: extra, ...rest } = attrs;
      const { modelValue, defaultValue, size, disabled, readOnly, required, invalid, loading, clearable, messages } = props;
      return h(InputGroup, { class: extra, ...(size && { size }) }, () => [
        h(InputGroupAddon, null, () => (loading ? h(Spinner, { size: 'sm', label: messages?.loading ?? SEARCH_MESSAGES.loading }) : h('span', { class: 'fs-icon fs-icon-slot', ref: ref(mountSearch) }))),
        h(Input as never, {
          title: messages?.search ?? SEARCH_MESSAGES.search,
          ...rest,
          type: 'search',
          ...Object.fromEntries(Object.entries({ modelValue, defaultValue, disabled, readOnly, required, invalid }).filter(([, value]) => value !== undefined)),
          'onUpdate:modelValue': (next: string) => {
            emit('update:modelValue', next);
            search.changed(next);
          },
          onKeydown: [rest['onKeydown'], search.key].filter(Boolean).flat(),
        }),
        clearable ? h(InputClear, { messages: { clear: messages?.clear ?? SEARCH_MESSAGES.clear } }) : null,
      ]);
    };
  },
});
