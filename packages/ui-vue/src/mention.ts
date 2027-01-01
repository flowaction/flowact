import type { Item, MentionMessages } from '@flowact/ui';
import { MENTION_CLASS, mountMention, type MentionHandle, type MentionState } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, onBeforeUnmount, onMounted, type PropType, watch } from 'vue';
import { flag, given } from './given.ts';
import { elementOf, Textarea } from './input.ts';

const text = { type: String as PropType<string | undefined>, default: undefined };

/** The class goes to the box, every other native attribute to the textarea. */
export const Mention = /* @__PURE__ */ defineComponent({
  name: 'FsMention',
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<readonly Item[]>, required: true },
    trigger: String,
    loading: Boolean,
    messages: Object as PropType<Partial<MentionMessages>>,
    /** Runs with what is typed after the trigger. With it the list shows `items` as they are: the app searches. */
    onSearch: Function as PropType<(query: string) => void>,
    modelValue: text,
    defaultValue: text,
    disabled: flag,
    readOnly: flag,
    required: flag,
    invalid: Boolean,
    autoResize: Boolean,
    minRows: Number,
    maxRows: Number,
    resize: String as PropType<'none' | 'vertical'>,
  },
  emits: { 'update:modelValue': (_value: string) => true, mention: (_item: Item) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('mention', asked);
    const el = elementOf();
    let handle: MentionHandle | undefined;
    const state = (): MentionState => {
      const { items, trigger, loading, messages, onSearch } = props;
      return { ...given({ trigger, loading, messages, onSearch }), items, onMention: (item) => emit('mention', item) };
    };
    onMounted(() => (handle = mountMention(el(), state())));
    watch(() => [props.items, props.trigger, props.loading, props.messages, props.onSearch], () => handle?.update(state()), { flush: 'post' });
    onBeforeUnmount(() => {
      handle?.destroy();
      handle = undefined;
    });
    return () => {
      const { items: _items, trigger: _trigger, loading: _loading, messages: _messages, onSearch: _search, ...own } = props;
      const { class: extra, ...rest } = attrs;
      return h('div', { class: [MENTION_CLASS, extra] }, h(Textarea as never, { ...rest, ...given(own), 'onUpdate:modelValue': (value: string) => emit('update:modelValue', value) }));
    };
  },
});
