import type { FloatingPanelMessages, FloatingPlace, OpenChangeDetails } from '@flowact/ui';
import { createFloating } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, type PropType } from 'vue';
import { Dialog, focusProps, maybe, openProps, type OverlaySlots } from './dialog.ts';
import { Held } from './held.ts';

/** A window that leaves the page usable, moved by its head and sized by its corner. */
export const FloatingPanel = defineComponent({
  name: 'FsFloatingPanel',
  inheritAttrs: false,
  props: {
    ...openProps,
    ...focusProps,
    title: { type: String, required: true },
    description: String,
    defaultPlace: Object as PropType<Partial<FloatingPlace>>,
    resizable: maybe,
    minWidth: Number,
    minHeight: Number,
    messages: Object as PropType<Partial<FloatingPanelMessages>>,
  },
  emits: { 'update:open': (_open: boolean, _details: OpenChangeDetails) => true, placeChangeEnd: (_place: FloatingPlace) => true },
  slots: Object as OverlaySlots,
  setup(asked, { slots, emit, attrs }) {
    const props = useInLanguage('floatingPanel', asked);
    const floating = createFloating(() => ({ ...props, onPlaceChangeEnd: (place) => emit('placeChangeEnd', place) }));
    return () => {
      const { open, defaultOpen, initialFocus, finalFocus, title, description, messages } = props;
      return h(
        Dialog,
        { ...attrs, open, defaultOpen, initialFocus, finalFocus, title, description, messages, modal: false, closeOnOutsidePress: false, 'onUpdate:open': (next: boolean, details: OpenChangeDetails) => emit('update:open', next, details) } as never,
        { ...slots, default: (scope: { close: () => void }) => [slots.default?.(scope), h(Held, { class: 'fs-float-tools', mount: floating.mount })] } as never,
      );
    };
  },
});
