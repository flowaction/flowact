import type { SliderMark, SliderMessages, SliderProps, SliderValue } from '@flowact/ui';
import { inputAttrs, SLIDER_CSS, sliderEntries, sliderMarks, submitAs, thumbLabel, thumbsOf, thumbText } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Slider as LibSlider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue as LibValue } from '@ui-sdk/vue/slider';
import { defineComponent, h, type PropType } from 'vue';
import { formProps, given, useMounted } from './given.ts';
import { useStyle } from './item-icon.ts';

const CSS = [SLIDER_CSS];
const value = { type: [Number, Array] as PropType<SliderValue>, default: undefined };

/** A number, or a list of them for a range. */
export const Slider = /* @__PURE__ */ defineComponent({
  name: 'FsSlider',
  inheritAttrs: false,
  props: {
    modelValue: value,
    defaultValue: value,
    min: Number,
    max: Number,
    step: Number,
    largeStep: Number,
    minStepsBetween: Number,
    orientation: String as PropType<'horizontal' | 'vertical'>,
    marks: Array as PropType<readonly (number | SliderMark)[]>,
    valueLabel: String as PropType<NonNullable<SliderProps['valueLabel']>>,
    format: [Object, Function] as PropType<NonNullable<SliderProps['format']>>,
    locale: String,
    thumbLabels: Array as PropType<readonly string[]>,
    size: String as PropType<'sm' | 'md'>,
    ...formProps,
    messages: Object as PropType<Partial<SliderMessages>>,
  },
  // Never, so `v-model` takes a ref of a number and a ref of a list alike.
  emits: { 'update:modelValue': (_value: never) => true, changeEnd: (_value: never) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('slider', asked);
    useStyle(CSS);
    useMounted((el) => submitAs(el, sliderEntries));
    return () => {
      const { modelValue, defaultValue, min, max, step, largeStep, minStepsBetween, orientation, marks, valueLabel, format, locale, thumbLabels, size, name, form, disabled, readOnly, messages } = props;
      const thumbs = thumbsOf(modelValue ?? defaultValue);
      // The name of a slider with one thumb is that of its thumb.
      const { 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, class: extra, ...root } = attrs;
      const names = given({ 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy });
      const one = thumbs.length < 2;
      const bubble = valueLabel === 'thumb' || valueLabel === 'always';
      return h(
        LibSlider as never,
        {
          ...root,
          ...(one ? {} : names),
          ...given({ modelValue, defaultValue: defaultValue ?? (modelValue === undefined ? (min ?? 0) : undefined), min, max, step, largeStep, minStepsBetweenThumbs: minStepsBetween, orientation, format, locale, name, form, disabled, readOnly }),
          ...inputAttrs({ size: size === 'sm' ? 'sm' : undefined }),
          'data-value': valueLabel,
          class: ['fs-slider', extra],
          'onUpdate:modelValue': (next: SliderValue) => emit('update:modelValue', next as never),
          onValueCommit: (next: SliderValue) => emit('changeEnd', next as never),
        },
        () => [
          valueLabel === 'text' ? h(LibValue as never, { class: 'fs-slider-value' }) : null,
          h(SliderControl as never, { class: 'fs-slider-control' }, () =>
            h(SliderTrack as never, { class: 'fs-slider-track' }, () => [
              h(SliderIndicator as never, { class: 'fs-slider-fill' }),
              ...sliderMarks(given({ marks, min, max })).map((mark) => h('span', { key: `mark-${mark.key}`, class: 'fs-slider-mark', 'aria-hidden': 'true', style: { '--at': mark.at } }, mark.label === undefined ? [] : [h('span', mark.label)])),
              ...thumbs.map((index) =>
                h(SliderThumb as never, { key: index, index, class: 'fs-slider-thumb', ...(one && names), ...given({ 'aria-label': thumbLabel(given({ thumbLabels, messages }), index, thumbs.length) }) }, () =>
                  bubble ? h(LibValue as never, { class: 'fs-slider-bubble', 'aria-hidden': 'true' }, { default: ({ state }: { state: { text: string } }) => thumbText(state.text, index) } as never) : [],
                ),
              ),
            ]),
          ),
        ],
      );
    };
  },
});
