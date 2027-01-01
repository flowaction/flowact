import { CLASS, type ButtonSize, type ButtonVariant, type CopyButtonMessages, type CopyState } from '@flowact/ui';
import { COPY_BUTTON_STYLE, copyView, createCopier, mountCopy } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { announce } from '@ui-sdk/core';
import { defineComponent, h, onBeforeUnmount, type PropType, shallowRef } from 'vue';
import { ref, useStyle } from './item-icon.ts';

/** `copy` says whether the browser let it. */
export const CopyButton = /* @__PURE__ */ defineComponent({
  name: 'FsCopyButton',
  props: {
    value: { type: [String, Function] as PropType<string | (() => string)>, required: true },
    variant: String as PropType<ButtonVariant>,
    size: String as PropType<ButtonSize>,
    disabled: Boolean,
    showLabel: Boolean,
    messages: Object as PropType<Partial<CopyButtonMessages>>,
  },
  emits: { copy: (_done: boolean) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('copyButton', asked);
    const state = shallowRef<CopyState>('idle');
    const copier = createCopier(
      () => props,
      (next) => (state.value = next),
      announce,
      (done) => emit('copy', done),
    );
    useStyle(COPY_BUTTON_STYLE);
    onBeforeUnmount(copier.stop);
    return () => {
      const { attrs, mark, text } = copyView(props, state.value);
      return h('button', { class: CLASS.button, ...attrs, onClick: (event: Event) => void copier.press(event.currentTarget as HTMLElement) }, [h('span', { class: mark, ref: ref(mountCopy) }), text]);
    };
  },
});
