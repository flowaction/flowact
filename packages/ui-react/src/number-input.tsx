'use client';

import { useLocale, useMessages } from '@flowact/react/language';
import { mountChevron, type NumberInputProps } from '@flowact/ui';
import { inputAttrs, keepTyped, mountMinus, mountNumber, mountPlus, NUMBER_BUTTON, NUMBER_INPUT_CSS, NUMBER_INPUT_MESSAGES, numberFormat } from '@flowact/ui/internal';
import { pageLocale } from '@ui-sdk/core';
import { parseNumber } from '@ui-sdk/core/number';
import { NumberInput as LibNumber, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from '@ui-sdk/react/number-input';
import { type ComponentPropsWithRef, useEffect, useRef } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { useAdopt } from './part.tsx';

interface Changes {
  /** The number while it is typed or stepped. */
  onChange?: (value: number | null) => void;
  /** The number once the typing, the press or the key ends. */
  onChangeEnd?: (value: number | null) => void;
}
type Native = Omit<ComponentPropsWithRef<'input'>, keyof NumberInputProps | keyof Changes | 'type'>;
const CSS = [NUMBER_INPUT_CSS];

/** `className` goes to the box, every other native attribute to the text input. */
export const NumberInput = /* @__PURE__ */ takesRef(function NumberInput({ value, defaultValue, onChange, onChangeEnd, min, max, step, largeStep, format, locale: region, prefix, suffix, stepper = 'stacked', wheel, size, name, form, required, disabled, readOnly, invalid, messages: said, className, ref, ...rest }: NumberInputProps & Changes & Native) {
  const messages = useMessages('numberInput', said);
  const locale = useLocale(region);
  const root = useRef<HTMLDivElement>(null);
  const sides = stepper === 'sides';
  const words = { ...NUMBER_INPUT_MESSAGES, ...messages };
  const less = (
    <NumberInputDecrement {...NUMBER_BUTTON} className="fs-btn" aria-label={words.decrease}>
      <span className="fs-select-chev" ref={sides ? mountMinus : mountChevron} />
    </NumberInputDecrement>
  );
  const more = (
    <NumberInputIncrement {...NUMBER_BUTTON} className="fs-btn" aria-label={words.increase}>
      <span className={sides ? 'fs-select-chev' : 'fs-select-chev fs-number-up'} ref={sides ? mountPlus : mountChevron} />
    </NumberInputIncrement>
  );
  const own = given({ step, min, max, format, locale }) as NumberInputProps;
  const now = useRef(own);
  useEffect(() => void (now.current = own));
  useEffect(() => mountNumber(root.current as HTMLElement, () => now.current, parseNumber, pageLocale), []);
  return (
    <LibNumber {...given({ value, defaultValue, min, max, step, largeStep, format: numberFormat(own), locale, wheel, name, form, required, disabled, readOnly })} onValueChange={(next, change) => void (keepTyped(own, next, change, parseNumber, pageLocale) || onChange?.(next))} onValueCommit={(next) => onChangeEnd?.(next)} data-stepper={stepper} className={className ? `fs-number ${className}` : 'fs-number'} ref={root}>
      <NumberInputGroup {...inputAttrs({ size })} className="fs-field fs-input-group">
        {sides && less}
        {prefix && <span className="fs-input-addon">{prefix}</span>}
        <NumberInputControl {...(rest as object)} {...inputAttrs({ invalid })} className="fs-input" ref={useAdopt(CSS, ref as never) as never} />
        {suffix && <span className="fs-input-addon">{suffix}</span>}
        {sides && more}
        {stepper === 'stacked' && (
          <span className="fs-number-steps">
            {more}
            {less}
          </span>
        )}
      </NumberInputGroup>
    </LibNumber>
  );
});
