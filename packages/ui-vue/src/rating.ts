import type { RatingMessages } from '@flowact/ui';
import { inputAttrs, RATING_CSS, ratingNames, STAR } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Rating as LibRating, RatingItem } from '@ui-sdk/vue/rating';
import { defineComponent, h, type PropType } from 'vue';
import { flag, formProps, given } from './given.ts';
import { itemIcon, useStyle, type IconSource } from './item-icon.ts';

const CSS = [RATING_CSS];
const score = { type: Number as PropType<number | null>, default: undefined };

export const Rating = /* @__PURE__ */ defineComponent({
  name: 'FsRating',
  inheritAttrs: false,
  props: {
    modelValue: score,
    defaultValue: score,
    /** SVG path data, trusted markup, or an icon component, instead of the star. */
    icon: { type: [String, Object, Function] as PropType<IconSource>, default: STAR },
    max: Number,
    step: Number,
    clearable: Boolean,
    size: String as PropType<'sm' | 'md' | 'lg'>,
    ...formProps,
    required: flag,
    messages: Object as PropType<Partial<RatingMessages>>,
  },
  emits: { 'update:modelValue': (_value: number | null) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('rating', asked);
    useStyle(CSS);
    return () => {
      const { modelValue, defaultValue, icon, max, step, clearable, size, name, form, required, disabled, readOnly, messages } = props;
      const { class: extra, ...rest } = attrs;
      const names = ratingNames({ messages, readOnly }, rest);
      return h(
        LibRating as never,
        {
          ...names.rest,
          ...inputAttrs({ size }),
          ...given({ modelValue, defaultValue, max, step, name, form, required, disabled, readOnly, deselectable: clearable }),
          getValueLabel: names.score,
          class: ['fs-rating', extra],
          'onUpdate:modelValue': (value: number | null) => emit('update:modelValue', value),
        },
        () => h(RatingItem as never, { class: 'fs-rating-star' }, () => [h('span', { class: 'fs-icon fs-rating-off' }, itemIcon(icon) ?? []), h('span', { class: 'fs-icon fs-rating-on' }, itemIcon(icon) ?? [])]),
      );
    };
  },
});
