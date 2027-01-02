import { mountChevron, type FieldSize, type NumberInputMessages, type NumberInputProps } from '@flowact/ui';
import { inputAttrs, keepTyped, mountMinus, mountNumber, mountPlus, NUMBER_BUTTON, NUMBER_INPUT_CSS, NUMBER_INPUT_MESSAGES, numberFormat } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { pageLocale } from '@ui-sdk/core';
import { parseNumber } from '@ui-sdk/core/number';
import { NumberInput as LibNumber, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from '@ui-sdk/vue/number-input';
import { defineComponent, h, type PropType } from 'vue';
import { flag, formProps, given, useMounted } from './given.ts';
import { ref, useStyle } from './item-icon.ts';

const CSS = [NUMBER_INPUT_CSS];
const number = { type: Number as PropType<number | null>, default: undefined };

/** The class goes to the box, every other native attribute to the text input. */
export const NumberInput = /* @__PURE__ */ defineComponent({
  name: 'FsNumberInput',
  inheritAttrs: false,
  props: {
    modelValue: number,
    defaultValue: number,
    min: Number,
    max: Number,
    step: Number,
    largeStep: Number,
    format: Object as PropType<Intl.NumberFormatOptions>,
    locale: String,
    prefix: String,
    suffix: String,
    stepper: { type: String as PropType<NonNullable<NumberInputProps['stepper']>>, default: 'stacked' },
    wheel: Boolean,
    size: String as PropType<FieldSize>,
    ...formProps,
    required: flag,
    invalid: Boolean,
    messages: Object as PropType<Partial<NumberInputMessages>>,
  },
  emits: { 'update:modelValue': (_value: number | null) => true, changeEnd: (_value: number | null) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('numberInput', asked);
    useStyle(CSS);
    useMounted((el) => mountNumber(el, () => props as NumberInputProps, parseNumber, pageLocale));
    return () => {
      const { modelValue, defaultValue, min, max, step, largeStep, locale, prefix, suffix, stepper, wheel, size, name, form, required, disabled, readOnly, invalid, messages } = props;
      const { class: extra, ...rest } = attrs;
      const sides = stepper === 'sides';
      const words = { ...NUMBER_INPUT_MESSAGES, ...messages };
      const less = () => h(NumberInputDecrement as never, { ...NUMBER_BUTTON, class: 'fs-btn', 'aria-label': words.decrease }, () => h('span', { class: 'fs-select-chev', ref: ref(sides ? mountMinus : mountChevron) }));
      const more = () => h(NumberInputIncrement as never, { ...NUMBER_BUTTON, class: 'fs-btn', 'aria-label': words.increase }, () => h('span', { class: ['fs-select-chev', sides ? '' : 'fs-number-up'], ref: ref(sides ? mountPlus : mountChevron) }));
      return h(
        LibNumber as never,
        {
          ...given({ modelValue, defaultValue, min, max, step, largeStep, format: numberFormat(props as NumberInputProps), locale, wheel, name, form, required, disabled, readOnly }),
          'data-stepper': stepper,
          class: ['fs-number', extra],
          onValueChange: (value: number | null, change: Parameters<typeof keepTyped>[2]) => keepTyped(props as NumberInputProps, value, change, parseNumber, pageLocale) || emit('update:modelValue', value),
          onValueCommit: (value: number | null) => emit('changeEnd', value),
        },
        () =>
          h(NumberInputGroup as never, { ...inputAttrs({ size }), class: 'fs-field fs-input-group' }, () => [
            sides ? less() : null,
            prefix ? h('span', { class: 'fs-input-addon' }, prefix) : null,
            h(NumberInputControl as never, { ...rest, ...inputAttrs({ invalid }), class: 'fs-input' }),
            suffix ? h('span', { class: 'fs-input-addon' }, suffix) : null,
            sides ? more() : null,
            stepper === 'stacked' ? h('span', { class: 'fs-number-steps' }, [more(), less()]) : null,
          ]),
      );
    };
  },
});
