import { mountPopover, POPOVER_CLASS as CLASS } from '@flowact/ui/internal';
import { HoverCard as HoverCardRoot, HoverCardArrow, HoverCardContent, HoverCardTrigger } from '@ui-sdk/vue/hover-card';
import { defineComponent, h } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { asRef, drawTrigger, openProps, type TriggerSlot } from './dialog.ts';
import { placed, placeProps } from './popover.ts';

/** A preview of what a link points to. The `trigger` slot draws that link. */
export const HoverCard = /* @__PURE__ */ defineComponent({
  name: 'FsHoverCard',
  inheritAttrs: false,
  props: { ...openProps, ...placeProps, delay: Number, closeDelay: Number, arrow: Boolean, disabled: Boolean },
  emits: { 'update:open': (_open: boolean) => true },
  slots: Object as MaybeSlots<{ trigger: TriggerSlot; default: object }>,
  setup: (props, { slots, emit, attrs }) => () =>
    h(
      HoverCardRoot as never,
      { open: props.open, defaultOpen: props.defaultOpen, delay: props.delay, closeDelay: props.closeDelay, disabled: props.disabled, 'onUpdate:open': (open: boolean) => emit('update:open', open) },
      () => [
        drawTrigger(HoverCardTrigger, slots.trigger),
        h(HoverCardContent as never, { ...attrs, ...placed(props), class: [CLASS.popover, attrs['class']] }, () => [
          props.arrow ? h(HoverCardArrow as never, { class: CLASS.arrow }) : null,
          h('div', { class: CLASS.body, ref: asRef(mountPopover) }, slots.default?.({})),
        ]),
      ],
    ),
});
