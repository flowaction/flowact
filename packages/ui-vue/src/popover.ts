import type { CloseMessages, OpenChangeDetails, OverlayAlign, OverlayAnchor, OverlaySide, PlacementProps } from '@flowact/ui';
import { closeAttrs, mountClose, mountPopover, openDetails, placement, POPOVER_CLASS as CLASS, tooltipType } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { createPopoverController, Popover as PopoverRoot, PopoverArrow, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@ui-sdk/vue/popover';
import { Tooltip as TooltipRoot, TooltipArrow, TooltipContent, TooltipShortcut, TooltipTrigger } from '@ui-sdk/vue/tooltip';
import { defineComponent, h, type PropType } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { asRef, drawTrigger, focusProps, maybe, openProps, type TriggerSlot } from './dialog.ts';

export const placeProps = { side: String as PropType<OverlaySide>, align: String as PropType<OverlayAlign>, sideOffset: Number };
/** The library's own gap would be read as said, so only what the app gave goes in. */
export const placed = (props: { side?: OverlaySide | undefined; align?: OverlayAlign | undefined; sideOffset?: number | undefined; arrow?: boolean }) => placement(props as PlacementProps & { arrow?: boolean });

/** A small task beside its trigger. Without a `title`, give it an `aria-label`. */
export const Popover = /* @__PURE__ */ defineComponent({
  name: 'FsPopover',
  inheritAttrs: false,
  props: {
    ...openProps,
    ...focusProps,
    ...placeProps,
    title: String,
    description: String,
    arrow: Boolean,
    anchor: [String, Object] as PropType<OverlayAnchor>,
    width: String as PropType<'trigger'>,
    modal: Boolean,
    closeButton: Boolean,
    messages: Object as PropType<Partial<CloseMessages>>,
  },
  emits: { 'update:open': (_open: boolean, _details: OpenChangeDetails) => true },
  slots: Object as MaybeSlots<{ trigger: TriggerSlot; default: { close: () => void } }>,
  setup(asked, { slots, emit, attrs }) {
    const props = useInLanguage('close', asked);
    const controller = createPopoverController();
    const scope = { close: () => void controller.close() };
    return () =>
      h(PopoverRoot as never, { open: props.open, defaultOpen: props.defaultOpen, modal: props.modal, controller, onOpenChange: (open: boolean, details: { reason: string }) => emit('update:open', open, openDetails(details)) }, () => [
        drawTrigger(PopoverTrigger, slots.trigger),
        h(
          PopoverContent as never,
          { ...attrs, ...placed(props), anchor: props.anchor, initialFocus: props.initialFocus, finalFocus: props.finalFocus, 'data-width': props.width, class: [CLASS.popover, attrs['class']] },
          () => [
            props.arrow ? h(PopoverArrow as never, { class: CLASS.arrow }) : null,
            h('div', { class: CLASS.body, ref: asRef(mountPopover) }, [
              props.title === undefined ? null : h(PopoverTitle as never, { class: CLASS.title }, () => props.title),
              props.description === undefined ? null : h(PopoverDescription as never, { class: CLASS.description }, () => props.description),
              slots.default?.(scope),
            ]),
            props.closeButton
              ? h(PopoverClose as never, { ...closeAttrs(props.messages), 'data-size': 'xs', class: CLASS.close, type: 'button' }, () => h('span', { class: 'fs-icon-slot', ref: asRef(mountClose) }))
              : null,
          ],
        ),
      ]);
  },
});

/**
 * A few words about its trigger, on hover and on keyboard focus. Attributes go to the trigger, so a tooltip can stand
 * in the `trigger` slot of another overlay: `<template #trigger="props"><Tooltip v-bind="props" text="Share">`.
 */
export const Tooltip = /* @__PURE__ */ defineComponent({
  name: 'FsTooltip',
  inheritAttrs: false,
  props: {
    ...openProps,
    ...placeProps,
    text: { type: String, required: true },
    purpose: String as PropType<'name' | 'description'>,
    delay: Number,
    closeDelay: Number,
    arrow: Boolean,
    shortcut: String,
  },
  emits: { 'update:open': (_open: boolean) => true },
  slots: Object as MaybeSlots<{ trigger: TriggerSlot }>,
  setup(props, { slots, emit, attrs }) {
    return () =>
      h(
        TooltipRoot as never,
        {
          open: props.open,
          defaultOpen: props.defaultOpen,
          type: tooltipType(props.purpose),
          delay: props.delay,
          closeDelay: props.closeDelay,
          shortcut: props.shortcut,
          'onUpdate:open': (open: boolean) => emit('update:open', open),
        },
        () => [
          drawTrigger(TooltipTrigger, slots.trigger, attrs),
          h(TooltipContent as never, { ...placed(props), class: CLASS.tooltip }, () => [
            props.arrow ? h(TooltipArrow as never, { class: CLASS.arrow }) : null,
            h('span', { ref: asRef(mountPopover) }, props.text),
            props.shortcut === undefined ? null : h(TooltipShortcut as never, { class: CLASS.shortcut }),
          ]),
        ],
      );
  },
});
