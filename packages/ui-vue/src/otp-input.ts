import type { FieldSize, OtpInputProps } from '@flowact/ui';
import { inputAttrs, OTP_INPUT_CSS, otpChar, otpGroups, submitFilled } from '@flowact/ui/internal';
import { OTPInput, OTPInputGroup, OTPInputSeparator, OTPInputSlot } from '@ui-sdk/vue/otp-input';
import { defineComponent, h, type PropType } from 'vue';
import { flag, formProps, given, useMounted } from './given.ts';
import { useStyle } from './item-icon.ts';

const CSS = [OTP_INPUT_CSS];

/** `id` and `aria-*` go to the input over the boxes, the rest to the element around them. */
export const OtpInput = /* @__PURE__ */ defineComponent({
  name: 'FsOtpInput',
  inheritAttrs: false,
  props: {
    modelValue: String,
    defaultValue: String,
    length: Number,
    groups: Array as PropType<readonly number[]>,
    separator: String,
    pattern: [String, RegExp] as PropType<NonNullable<OtpInputProps['pattern']>>,
    masked: Boolean,
    placeholder: String,
    size: String as PropType<FieldSize>,
    autoComplete: String,
    ...formProps,
    required: flag,
    invalid: Boolean,
  },
  /** `complete` is sent when the last box is filled, and again when a full code changes. */
  emits: { 'update:modelValue': (_value: string) => true, complete: (_value: string) => true },
  setup(props, { attrs, emit }) {
    useStyle(CSS);
    useMounted(submitFilled);
    return () => {
      const { modelValue, defaultValue, length, groups, separator, pattern, masked, placeholder, size, autoComplete, name, form, required, disabled, readOnly, invalid } = props;
      const { class: extra, ...rest } = attrs;
      const boxes = otpGroups(given({ length, groups }));
      const look = given({ masked, placeholder });
      return h(
        OTPInput as never,
        {
          ...rest,
          ...inputAttrs({ size, invalid }),
          ...given({ modelValue, defaultValue, pattern, autoComplete, name, form, required, disabled, readOnly }),
          maxLength: boxes.flat().length,
          class: ['fs-otp', extra],
          'onUpdate:modelValue': (value: string) => emit('update:modelValue', value),
          onValueCommit: (value: string) => emit('complete', value),
        },
        () =>
          boxes.flatMap((group, at) => [
            at > 0 ? h(OTPInputSeparator as never, { key: `line-${at}`, class: 'fs-otp-sep', 'aria-hidden': 'true' }, () => separator ?? []) : null,
            h(OTPInputGroup as never, { key: at, class: 'fs-otp-group' }, () =>
              group.map((index) => h(OTPInputSlot as never, { key: index, index, class: 'fs-field fs-otp-box' }, { default: ({ state }: { state: { char: string | null } }) => otpChar(look, state.char) } as never)),
            ),
          ]),
      );
    };
  },
});
