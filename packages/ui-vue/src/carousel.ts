import type { CarouselMessages, CarouselProps, Gap } from '@flowact/ui';
import { ARROW_CLASS, ARROW_LOOK, CAROUSEL_MESSAGES, CAROUSEL_STYLE, carouselAttrs, carouselClass, carouselRow, mountNext, mountPause, mountPlay, mountPrevious } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Carousel as Root, CarouselContent, CarouselIndicator, CarouselIndicatorGroup, CarouselItem, CarouselNext, CarouselPlayToggle, CarouselPrevious, CarouselViewport } from '@ui-sdk/vue/carousel';
import { defineComponent, h, type PropType } from 'vue';
import { ref, useStyle } from './item-icon.ts';

const icon = (mount: (el: Element | null) => void) => h('span', { ref: ref(mount) });

/** The default slot draws one slide from its `item` and `index`. */
export const Carousel = /* @__PURE__ */ defineComponent({
  name: 'FsCarousel',
  props: {
    // `any`: a runtime component cannot carry the type of its items to the slot.
    items: { type: Array as PropType<readonly any[]>, required: true },
    label: { type: String, required: true },
    itemLabel: Function as PropType<(item: any, index: number) => string>,
    /** With `v-model:page`. Left out, the component keeps the page, from `defaultPage`. */
    page: { type: Number, default: undefined },
    defaultPage: Number,
    perView: [Number, Object] as PropType<NonNullable<CarouselProps['perView']>>,
    step: { type: [Number, String] as PropType<number | 'auto'>, default: 1 },
    align: { type: String as PropType<'start' | 'center' | 'end'>, default: 'start' },
    gap: Number as PropType<Gap>,
    orientation: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
    loop: Boolean,
    autoplay: Boolean,
    interval: { type: Number, default: 5000 },
    arrows: String as PropType<'inside' | 'outside' | 'none'>,
    dots: { type: Boolean, default: true },
    drag: { type: Boolean, default: true },
    messages: Object as PropType<Partial<CarouselMessages>>,
  },
  emits: { 'update:page': (_page: number) => true },
  setup(asked, { slots, emit }) {
    const props = useInLanguage('carousel', asked);
    useStyle(CAROUSEL_STYLE);
    return () => {
      const texts = { ...CAROUSEL_MESSAGES, ...props.messages };
      const arrow = props.arrows !== 'none';
      return h(
        Root as never,
        {
          ...carouselAttrs({ ...(props.arrows && { arrows: props.arrows }) }),
          'aria-label': props.label,
          'aria-roledescription': texts.carousel,
          class: carouselClass(props.orientation),
          orientation: props.orientation,
          align: props.align,
          slidesPerPage: props.step,
          loop: props.loop,
          drag: props.drag,
          defaultPlaying: props.autoplay,
          interval: props.interval,
          ...(props.page !== undefined && { page: props.page }),
          ...(props.defaultPage !== undefined && { defaultPage: props.defaultPage }),
          'onUpdate:page': (page: number) => emit('update:page', page),
        },
        () => [
          h('div', { class: 'fs-carousel-stage' }, [
            props.autoplay
              ? h(CarouselPlayToggle as never, { class: 'fs-btn fs-carousel-play', ...ARROW_LOOK }, {
                  default: ({ state: { playing } }: { state: { playing: boolean } }) => [h('span', { key: String(playing), class: 'fs-icon', ref: ref(playing ? mountPause : mountPlay) }), h('span', { class: 'fs-sr' }, playing ? texts.pause : texts.play)],
                } as never)
              : null,
            arrow ? h(CarouselPrevious as never, { class: ARROW_CLASS, ...ARROW_LOOK, 'aria-label': texts.previous }, () => icon(mountPrevious)) : null,
            h(CarouselViewport as never, { class: 'fs-carousel-view' }, () =>
              h(CarouselContent as never, { class: 'fs-carousel-row', ...carouselRow({ ...(props.perView !== undefined && { perView: props.perView }), ...(props.gap !== undefined && { gap: props.gap }) }) }, () =>
                props.items.map((item, index) => h(CarouselItem as never, { key: index, class: 'fs-carousel-slide', 'aria-roledescription': texts.slide, 'aria-label': props.itemLabel?.(item, index) ?? texts.position(index + 1, props.items.length) }, () => slots['default']?.({ item, index }))),
              ),
            ),
            arrow ? h(CarouselNext as never, { class: `${ARROW_CLASS} is-next`, ...ARROW_LOOK, 'aria-label': texts.next }, () => icon(mountNext)) : null,
          ]),
          props.dots
            ? h(CarouselIndicatorGroup as never, { class: 'fs-carousel-dots', 'aria-label': texts.pages }, {
                default: ({ state: { pageCount } }: { state: { pageCount: number | null } }) => Array.from({ length: pageCount ?? 0 }, (_, index) => h(CarouselIndicator as never, { key: index, page: index + 1, class: 'fs-carousel-dot', 'aria-label': texts.page(index + 1) })),
              } as never)
            : null,
        ],
      );
    };
  },
});
