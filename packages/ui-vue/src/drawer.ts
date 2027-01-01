import type { DrawerMessages, DrawerSnapPoint, OpenChangeDetails, OverlaySize, SheetSide } from '@flowact/ui';
import { closeAttrs, DIALOG_CLASS as WINDOW, DRAWER_CLASS as CLASS, DRAWER_MESSAGES, drawerAttrs, handleMoves, mountClose, mountDrawer, openDetails } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { createDrawerController, Drawer as DrawerRoot, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerHandle, DrawerTitle, DrawerTrigger } from '@ui-sdk/vue/drawer';
import { defineComponent, h, type PropType } from 'vue';
import { asRef, drawTrigger, focusProps, maybe, openProps, type OverlaySlots } from './dialog.ts';

const point = [Number, String] as PropType<DrawerSnapPoint>;

/** A Sheet that is dragged: shut, or from one size to the next. */
export const Drawer = /* @__PURE__ */ defineComponent({
  name: 'FsDrawer',
  inheritAttrs: false,
  props: {
    ...openProps,
    ...focusProps,
    title: { type: String, required: true },
    hideTitle: Boolean,
    description: String,
    side: { type: String as PropType<SheetSide>, default: 'bottom' },
    size: String as PropType<OverlaySize>,
    snapPoints: Array as PropType<readonly DrawerSnapPoint[]>,
    snapPoint: point,
    defaultSnapPoint: point,
    modalAbove: point,
    handle: { type: Boolean, default: true },
    closeButton: Boolean,
    closeOnOutsidePress: maybe,
    dismissible: maybe,
    modal: maybe,
    messages: Object as PropType<Partial<DrawerMessages>>,
  },
  emits: { 'update:open': (_open: boolean, _details: OpenChangeDetails) => true, 'update:snapPoint': (_snapPoint: DrawerSnapPoint) => true, dismissAttempt: () => true },
  slots: Object as OverlaySlots,
  setup(asked, { slots, emit, attrs }) {
    const props = useInLanguage('drawer', asked);
    const controller = createDrawerController();
    const scope = { close: () => void controller.close() };
    return () =>
      h(
        DrawerRoot as never,
        {
          open: props.open,
          defaultOpen: props.defaultOpen,
          side: props.side,
          snapPoints: props.snapPoints && [...props.snapPoints],
          snapPoint: props.snapPoint,
          defaultSnapPoint: props.defaultSnapPoint,
          modalAbove: props.modalAbove,
          modal: props.modal,
          closeOnOutsidePress: props.closeOnOutsidePress,
          dismissible: props.dismissible,
          controller,
          onOpenChange: (open: boolean, details: { reason: string }) => emit('update:open', open, openDetails(details)),
          'onUpdate:snapPoint': (next: DrawerSnapPoint) => emit('update:snapPoint', next),
          onDismissAttempt: () => emit('dismissAttempt'),
        },
        () => [
          drawTrigger(DrawerTrigger, slots.trigger),
          h(DrawerBackdrop as never, { class: CLASS.backdrop }),
          h(
            DrawerContent as never,
            { ...attrs, ...drawerAttrs(props), initialFocus: props.initialFocus, finalFocus: props.finalFocus, class: [CLASS.drawer, attrs['class']] },
            () => [
              !props.handle
                ? null
                : handleMoves(props.snapPoints)
                  ? h(DrawerHandle as never, { class: CLASS.handle, 'aria-label': props.messages?.resize ?? DRAWER_MESSAGES.resize })
                  : h('div', { class: CLASS.handle, 'aria-hidden': 'true' }),
              h('div', { class: WINDOW.head }, [
                h(DrawerTitle as never, { class: [WINDOW.title, props.hideTitle && WINDOW.hidden] }, () => props.title),
                props.description === undefined ? null : h(DrawerDescription as never, { class: WINDOW.description }, () => props.description),
              ]),
              h('div', { class: WINDOW.body, ref: asRef(mountDrawer) }, slots.default?.(scope)),
              h('div', { class: WINDOW.foot }, slots.footer?.(scope)),
              props.closeButton ? h(DrawerClose as never, { ...closeAttrs(props.messages), class: WINDOW.close, type: 'button' }, () => h('span', { class: 'fs-icon-slot', ref: asRef(mountClose) })) : null,
            ],
          ),
        ],
      );
  },
});
