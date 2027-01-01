import type { AlertDialogMessages, CloseMessages, FocusTarget, OpenChangeDetails, OverlaySize, SheetSide } from '@flowact/ui';
import { ALERT_DIALOG_MESSAGES, closeAttrs, DIALOG_CLASS as CLASS, mountClose, mountDialog, openDetails, windowAttrs } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { AlertDialog as AlertRoot, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '@ui-sdk/vue/alert-dialog';
import { createDialogController, Dialog as DialogRoot, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/vue/dialog';
import { defineComponent, h, type PropType } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { Button } from './button.ts';

/** A Boolean prop nobody gave stays undefined, which is not the same as false. */
export const maybe = { type: Boolean, default: undefined };
export const openProps = { open: maybe, defaultOpen: maybe };
export const focusProps = { initialFocus: [String, Object, Function] as PropType<FocusTarget>, finalFocus: [String, Object, Function] as PropType<FocusTarget> };
/** The slot hands over what the app's own button needs: `<template #trigger="props"><Button v-bind="props">`. */
export type TriggerSlot = Record<string, unknown>;
export type OverlaySlots = MaybeSlots<{ trigger: TriggerSlot; default: { close: () => void }; footer: { close: () => void } }>;

type Draw = (props: Record<string, unknown>) => unknown;
/** The part of the library on the element the app's `trigger` slot draws. */
export const drawTrigger = (part: unknown, slot: unknown, props: object = {}) =>
  slot ? h(part as never, props, { render: ({ props: given }: { props: Record<string, unknown> }) => (slot as Draw)(given) }) : null;
export const asRef = (mount: (el: Element | null) => void) => (el: unknown) => mount(el as Element | null);

const dialogProps = {
  ...openProps,
  ...focusProps,
  title: { type: String, required: true as const },
  hideTitle: Boolean,
  description: String,
  size: String as PropType<OverlaySize>,
  closeButton: maybe,
  closeOnOutsidePress: maybe,
  modal: maybe,
  messages: Object as PropType<Partial<CloseMessages>>,
};

const drawWindow = (
  props: { [name in keyof typeof dialogProps]?: unknown } & { side?: SheetSide | undefined },
  attrs: object,
  slots: Readonly<Record<string, ((scope: never) => unknown) | undefined>>,
  controller: { close: () => unknown },
  change: (open: boolean, details: OpenChangeDetails) => void,
) => {
  const scope = { close: () => void controller.close() } as never;
  return h(DialogRoot as never, { open: props.open, defaultOpen: props.defaultOpen, modal: props.modal, closeOnOutsidePress: props.closeOnOutsidePress, controller, onOpenChange: (open: boolean, details: { reason: string }) => change(open, openDetails(details)) }, () => [
    drawTrigger(DialogTrigger, slots['trigger']),
    h(
      DialogContent as never,
      { ...attrs, ...windowAttrs({ size: props.size as OverlaySize | undefined, side: props.side }), initialFocus: props.initialFocus, finalFocus: props.finalFocus, class: [props.side ? CLASS.sheet : CLASS.dialog, (attrs as { class?: unknown }).class] },
      () => [
        h('div', { class: CLASS.head }, [
          h(DialogTitle as never, { class: [CLASS.title, props.hideTitle && CLASS.hidden] }, () => props.title),
          props.description === undefined ? null : h(DialogDescription as never, { class: CLASS.description }, () => props.description),
        ]),
        h('div', { class: CLASS.body, ref: asRef(mountDialog) }, slots['default']?.(scope) as never),
        h('div', { class: CLASS.foot }, slots['footer']?.(scope) as never),
        // Last, so focus on opening goes to the content first.
        props.closeButton === false
          ? null
          : h(DialogClose as never, { ...closeAttrs(props.messages as Partial<CloseMessages> | undefined), class: CLASS.close, type: 'button' }, () => h('span', { class: 'fs-icon-slot', ref: asRef(mountClose) })),
      ],
    ),
  ]);
};

/** A window over the page. The `trigger` slot opens it without any state in the app. */
export const Dialog = /* @__PURE__ */ defineComponent({
  name: 'FsDialog',
  inheritAttrs: false,
  props: dialogProps,
  emits: { 'update:open': (_open: boolean, _details: OpenChangeDetails) => true },
  slots: Object as OverlaySlots,
  setup(asked, { slots, emit, attrs }) {
    const props = useInLanguage('close', asked);
    const controller = createDialogController();
    return () => drawWindow(props, attrs, slots, controller, (open, details) => emit('update:open', open, details));
  },
});

/** A window held against one side of the screen. */
export const Sheet = /* @__PURE__ */ defineComponent({
  name: 'FsSheet',
  inheritAttrs: false,
  props: { ...dialogProps, side: { type: String as PropType<SheetSide>, default: 'end' } },
  emits: { 'update:open': (_open: boolean, _details: OpenChangeDetails) => true },
  slots: Object as OverlaySlots,
  setup(asked, { slots, emit, attrs }) {
    const props = useInLanguage('close', asked);
    const controller = createDialogController();
    return () => drawWindow(props, attrs, slots, controller, (open, details) => emit('update:open', open, details));
  },
});

/** A question that has to be answered. A press outside does not close it, and Escape is the same as cancel. */
export const AlertDialog = /* @__PURE__ */ defineComponent({
  name: 'FsAlertDialog',
  inheritAttrs: false,
  props: {
    ...openProps,
    ...focusProps,
    title: { type: String, required: true },
    description: { type: String, required: true },
    size: String as PropType<'sm' | 'md'>,
    tone: String as PropType<'danger'>,
    // `@confirm`, as a prop: an event throws away the promise a handler returns.
    onConfirm: Function as PropType<() => unknown>,
    messages: Object as PropType<Partial<AlertDialogMessages>>,
  },
  emits: { 'update:open': (_open: boolean, _details: OpenChangeDetails) => true },
  slots: Object as MaybeSlots<{ trigger: TriggerSlot; default: object; media: object }>,
  setup(asked, { slots, emit, attrs }) {
    const props = useInLanguage('alertDialog', asked);
    return () => {
      const words = { ...ALERT_DIALOG_MESSAGES, ...props.messages };
      return h(AlertRoot as never, { open: props.open, defaultOpen: props.defaultOpen, onOpenChange: (open: boolean, details: { reason: string }) => emit('update:open', open, openDetails(details)) }, () => [
        drawTrigger(AlertDialogTrigger, slots.trigger),
        h(
          AlertDialogContent as never,
          { ...attrs, ...windowAttrs({ size: props.size, tone: props.tone }), initialFocus: props.initialFocus, finalFocus: props.finalFocus, class: [CLASS.dialog, attrs['class']] },
          () => [
            h('div', { class: CLASS.head }, [
              h('div', { class: CLASS.media }, slots.media?.({})),
              h(AlertDialogTitle as never, { class: CLASS.title }, () => props.title),
              h(AlertDialogDescription as never, { class: CLASS.description }, () => props.description),
            ]),
            h('div', { class: CLASS.body, ref: asRef(mountDialog) }, slots.default?.({})),
            h('div', { class: CLASS.foot }, [
              h(AlertDialogClose as never, null, { render: ({ props: given }: { props: object }) => h(Button, given, () => words.cancel) }),
              h(AlertDialogClose as never, { action: () => props.onConfirm?.() }, {
                render: ({ props: given, state }: { props: object; state: { pending: boolean } }) => h(Button, { ...given, variant: 'primary', ...(props.tone && { tone: props.tone }), loading: state.pending }, () => words.confirm),
              }),
            ]),
          ],
        ),
      ]);
    };
  },
});
