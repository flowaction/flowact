import type { ScrollAreaProps } from '@flowact/ui';
import { mountScrollArea, scrollAxes, scrollViewAttrs } from '@flowact/ui/internal';
import { ScrollArea as ScrollRoot, ScrollAreaContent, ScrollAreaCorner, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from '@ui-sdk/vue/scroll-area';
import { defineComponent, h, type PropType } from 'vue';
import { asRef } from './dialog.ts';

/** A box that scrolls, with scrollbars of the theme. Give it a height, or a `max-height`. */
export const ScrollArea = /* @__PURE__ */ defineComponent({
  name: 'FsScrollArea',
  props: {
    axis: String as PropType<NonNullable<ScrollAreaProps['axis']>>,
    scrollbars: String as PropType<NonNullable<ScrollAreaProps['scrollbars']>>,
    hideDelay: Number,
    stickToEnd: Boolean,
    fade: Boolean,
    label: String,
  },
  /** `currentTarget` is the element that scrolls. */
  emits: { scroll: (_event: Event) => true },
  setup: (props, { slots, emit }) => () => {
    const bars = scrollAxes(props as ScrollAreaProps);
    return h(
      ScrollRoot as never,
      { type: props.scrollbars === 'native' ? undefined : props.scrollbars, scrollHideDelay: props.hideDelay, stickToEnd: props.stickToEnd, 'data-fade': props.fade ? '' : undefined, class: 'fs-scroll' },
      () => [
        h(ScrollAreaViewport as never, { class: 'fs-scroll-view', ...scrollViewAttrs(props), onScroll: (event: Event) => emit('scroll', event) }, () => h(ScrollAreaContent as never, null, () => h('div', { ref: asRef(mountScrollArea) }, slots['default']?.()))),
        ...bars.map((one) => h(ScrollAreaScrollbar as never, { key: one, orientation: one, class: 'fs-scroll-bar' }, () => h(ScrollAreaThumb as never, { class: 'fs-scroll-thumb' }))),
        bars.length > 1 ? h(ScrollAreaCorner as never) : null,
      ],
    );
  },
});
