import type { FieldSize, TagsInputMessages } from '@flowact/ui';
import { inputAttrs, mountTagsInput, TAGS_INPUT_CLASS, type TagsHandle, type TagsInputState } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Input as LibInput } from '@ui-sdk/vue/input';
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, onUpdated, type PropType } from 'vue';
import { flag, formProps, given } from './given.ts';
import { elementOf } from './input.ts';

const tags = { type: Array as PropType<readonly string[]>, default: undefined };

/** The class goes to the box, every other native attribute to the text input. */
export const TagsInput = /* @__PURE__ */ defineComponent({
  name: 'FsTagsInput',
  inheritAttrs: false,
  props: {
    modelValue: tags,
    defaultValue: tags,
    separators: Array as PropType<readonly string[]>,
    max: Number,
    duplicates: Boolean,
    validate: Function as PropType<(tag: string) => boolean | string>,
    addOnBlur: { type: Boolean, default: true },
    clearable: Boolean,
    placeholder: String,
    size: String as PropType<FieldSize>,
    ...formProps,
    required: flag,
    invalid: Boolean,
    messages: Object as PropType<Partial<TagsInputMessages>>,
  },
  emits: { 'update:modelValue': (_value: string[]) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('tagsInput', asked);
    const el = elementOf();
    let handle: TagsHandle | undefined;
    const state = (): TagsInputState => {
      const { modelValue: value, ...own } = props;
      return {
        ...given({ ...own, value }),
        onChange: (next) => {
          emit('update:modelValue', next);
          // Also when the app keeps the old tags, so the field goes back to them.
          void nextTick(() => handle?.update(state()));
        },
      };
    };
    onMounted(() => (handle = mountTagsInput(el(), state())));
    onUpdated(() => handle?.update(state()));
    onBeforeUnmount(() => {
      handle?.destroy();
      handle = undefined;
    });
    return () => {
      // Read here, so a change of any prop is an update.
      for (const name in props) void props[name as keyof typeof props];
      const { class: extra, ...rest } = attrs;
      return h('div', { ...inputAttrs({ size: props.size }), class: [TAGS_INPUT_CLASS, extra] }, h(LibInput as never, { autocomplete: 'off', ...rest, ...inputAttrs({ invalid: props.invalid }), ...given({ disabled: props.disabled, readOnly: props.readOnly }), placeholder: props.placeholder, 'data-draft': '', class: 'fs-input' }));
    };
  },
});
