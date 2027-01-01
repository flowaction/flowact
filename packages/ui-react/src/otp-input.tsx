'use client';

import type { OtpInputProps } from '@flowact/ui';
import { inputAttrs, OTP_INPUT_CSS, otpChar, otpGroups, submitFilled } from '@flowact/ui/internal';
import { OTPInput, OTPInputGroup, OTPInputSeparator, OTPInputSlot } from '@ui-sdk/react/otp-input';
import { type ComponentPropsWithRef, Fragment, useCallback } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { useAdopt } from './part.tsx';

interface Changes {
  onChange?: (value: string) => void;
  /** Runs when the last box is filled, and again when a full code changes. */
  onComplete?: (value: string) => void;
}
type Native = Omit<ComponentPropsWithRef<'div'>, keyof OtpInputProps | keyof Changes | 'children'>;
const CSS = [OTP_INPUT_CSS];

/** `id` and `aria-*` go to the input over the boxes, the rest to the element around them. */
export const OtpInput = /* @__PURE__ */ takesRef(function OtpInput({ value, defaultValue, onChange, onComplete, length, groups, separator, pattern, masked, placeholder, size, autoComplete, name, form, required, disabled, readOnly, invalid, className, ref, ...rest }: OtpInputProps & Changes & Native) {
  const adopt = useAdopt(CSS, ref as never, true);
  const hold = useCallback(
    (el: HTMLDivElement | null) => {
      const drop = adopt(el);
      const stop = el ? submitFilled(el) : undefined;
      return () => {
        stop?.();
        if (typeof drop === 'function') drop();
        else adopt(null);
      };
    },
    [adopt],
  );
  const boxes = otpGroups(given({ length, groups }));
  const look = given({ masked, placeholder });
  return (
    <OTPInput
      {...(rest as object)}
      {...inputAttrs({ size, invalid })}
      {...given({ value, defaultValue, pattern, autoComplete, name, form, required, disabled, readOnly })}
      maxLength={boxes.flat().length}
      onValueChange={(next) => onChange?.(next)}
      onValueCommit={(next) => onComplete?.(next)}
      className={className ? `fs-otp ${className}` : 'fs-otp'}
      ref={hold}
    >
      {boxes.map((group, at) => (
        <Fragment key={group[0]}>
          {at > 0 && (
            <OTPInputSeparator className="fs-otp-sep" aria-hidden="true">
              {separator}
            </OTPInputSeparator>
          )}
          <OTPInputGroup className="fs-otp-group">
            {group.map((index) => (
              <OTPInputSlot key={index} index={index} className="fs-field fs-otp-box">
                {(state) => otpChar(look, state.char)}
              </OTPInputSlot>
            ))}
          </OTPInputGroup>
        </Fragment>
      ))}
    </OTPInput>
  );
});
