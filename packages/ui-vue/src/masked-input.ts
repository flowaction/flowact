import { maskText, type FieldSize } from '@flowact/ui';
import { maskAttrs, mountMask } from '@flowact/ui/internal';
import { defineComponent, h, type PropType } from 'vue';
import { flag, given, useMounted } from './given.ts';
import { Input } from './input.ts';

const text = { type: String as PropType<string | undefined>, default: undefined };

/** `v-model` holds the text as it shows. `unmaskText` leaves out what the field wrote. */
export const MaskedInput = /* @__PURE__ */ defineComponent({
  name: 'FsMaskedInput',
  props: { mask: { type: String, required: true }, modelValue: text, defaultValue: text, disabled: flag, readOnly: flag, required: flag, invalid: Boolean, size: String as PropType<FieldSize> },
  emits: { 'update:modelValue': (_value: string) => true },
  setup(props, { emit, attrs }) {
    useMounted((el) => mountMask(el as HTMLInputElement, () => props.mask));
    const shaped = (value: string | undefined) => (value === undefined ? undefined : maskText(value, props.mask));
    return () => {
      const { mask, modelValue, defaultValue, ...rest } = props;
      const { inputMode: inputmode, pattern } = maskAttrs(mask);
      return h(Input as never, { ...given({ inputmode, pattern }), ...attrs, ...given({ ...rest, modelValue: shaped(modelValue), defaultValue: shaped(defaultValue) }), 'onUpdate:modelValue': (value: string) => emit('update:modelValue', value) });
    };
  },
});
