import type { SkipLinkMessages } from '@flowact/ui';
import { mountSkipLink, skip, SKIP_LINK_CLASS, SKIP_LINK_MESSAGES, skipLinkAttrs } from '@flowact/ui/internal';
import { useMessages } from '@flowact/vue/language';
import { defineComponent, h, type PropType } from 'vue';
import { ref } from './item-icon.ts';

const adopt = ref(mountSkipLink);

/** The first thing in the page: seen once it has focus, it takes the keyboard to `target`. */
export const SkipLink = /* @__PURE__ */ defineComponent({
  name: 'FsSkipLink',
  props: { target: { type: String, required: true }, messages: Object as PropType<Partial<SkipLinkMessages>> },
  setup: (props, { slots }) => () =>
    h('a', { class: SKIP_LINK_CLASS, ...skipLinkAttrs(props.target), ref: adopt, onClick: (event: Event) => skip(event, props.target) }, slots['default']?.() ?? useMessages('skipLink', props.messages)?.skip ?? SKIP_LINK_MESSAGES.skip),
});
