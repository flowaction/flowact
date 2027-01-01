import type { MessageScrollerMessages } from '@flowact/ui';
import { CHAT_CLASS, MESSAGE_SCROLLER_MESSAGES, mountMessageScroller, type Mounted } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { announce } from '@ui-sdk/core';
import { createScrollAreaController, ScrollArea, ScrollAreaScrollToEnd, ScrollAreaViewport } from '@ui-sdk/vue/scroll-area';
import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, type PropType } from 'vue';
import { elementOf } from './input.ts';

/** Fills its parent, so give that one a height. */
export const MessageScroller = /* @__PURE__ */ defineComponent({
  name: 'FsMessageScroller',
  props: { follow: { type: Boolean, default: true }, messages: Object as PropType<Partial<MessageScrollerMessages>> },
  emits: { reachStart: () => true },
  setup(asked, { slots, emit }) {
    const props = useInLanguage('messageScroller', asked);
    const controller = createScrollAreaController();
    const el = elementOf();
    let mounted: Mounted | undefined;
    onMounted(() => (mounted = mountMessageScroller(el(), controller, announce, () => ({ follow: props.follow, ...(props.messages && { messages: props.messages }), onReachStart: () => emit('reachStart') }))));
    onUpdated(() => mounted?.update());
    onBeforeUnmount(() => mounted?.stop());
    return () =>
      h(ScrollArea as never, { class: CHAT_CLASS.root, stickToEnd: props.follow, controller }, () => [
        h(ScrollAreaViewport as never, { class: CHAT_CLASS.view, role: 'region', 'aria-label': props.messages?.label ?? MESSAGE_SCROLLER_MESSAGES.label }, () => h('div', { class: CHAT_CLASS.rows, role: 'log', 'aria-live': 'off' }, slots['default']?.())),
        h(ScrollAreaScrollToEnd as never, { class: CHAT_CLASS.end, 'data-variant': 'outline', 'data-size': 'sm' }),
      ]);
  },
});
