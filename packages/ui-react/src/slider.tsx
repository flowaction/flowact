'use client';

import { useLocale, useMessages } from '@flowact/react/language';
import type { SliderProps, SliderValue } from '@flowact/ui';
import { inputAttrs, SLIDER_CSS, sliderEntries, sliderMarks, submitAs, thumbLabel, thumbsOf, thumbText } from '@flowact/ui/internal';
import { Slider as LibSlider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue as LibValue } from '@ui-sdk/react/slider';
import { type ComponentPropsWithRef, type CSSProperties, useCallback } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { useAdopt } from './part.tsx';

interface Changes<Value> {
  /** The value while a thumb moves. */
  onChange?: (value: Value) => void;
  /** The value once the drag or the key ends. */
  onChangeEnd?: (value: Value) => void;
}
type Shape<Value extends SliderValue> = Omit<SliderProps, 'value' | 'defaultValue'> & { value?: Value; defaultValue?: Value } & Changes<Value extends number ? number : number[]>;
type Native = Omit<ComponentPropsWithRef<'div'>, keyof SliderProps | keyof Changes<number> | 'children'>;
const CSS = [SLIDER_CSS];

function Draw({ value, defaultValue, onChange, onChangeEnd, min, max, step, largeStep, minStepsBetween, orientation, marks, valueLabel, format, locale: region, thumbLabels, size, name, form, disabled, readOnly, messages: said, className, ref, ...rest }: Shape<SliderValue> & Native) {
  const messages = useMessages('slider', said);
  const locale = useLocale(region);
  const adopt = useAdopt(CSS, ref as never, true);
  const hold = useCallback(
    (el: HTMLDivElement | null) => {
      const drop = adopt(el);
      const stop = el ? submitAs(el, sliderEntries) : undefined;
      return () => {
        stop?.();
        if (typeof drop === 'function') drop();
        else adopt(null);
      };
    },
    [adopt],
  );
  const thumbs = thumbsOf(value ?? defaultValue);
  // The name of a slider with one thumb is that of its thumb.
  const { 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, ...root } = rest;
  const names = given({ 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy });
  const one = thumbs.length < 2;
  const bubble = valueLabel === 'thumb' || valueLabel === 'always';
  return (
    <LibSlider
      {...(root as object)}
      {...(one ? {} : names)}
      {...given({ value, defaultValue: defaultValue ?? (value === undefined ? (min ?? 0) : undefined), min, max, step, largeStep, minStepsBetweenThumbs: minStepsBetween, orientation, format, locale, name, form, disabled, readOnly })}
      {...inputAttrs({ size: size === 'sm' ? 'sm' : undefined })}
      data-value={valueLabel}
      onValueChange={(next) => (onChange as ((value: unknown) => void) | undefined)?.(next)}
      onValueCommit={(next) => (onChangeEnd as ((value: unknown) => void) | undefined)?.(next)}
      className={className ? `fs-slider ${className}` : 'fs-slider'}
      ref={hold}
    >
      {valueLabel === 'text' && <LibValue className="fs-slider-value" />}
      <SliderControl className="fs-slider-control">
        <SliderTrack className="fs-slider-track">
          <SliderIndicator className="fs-slider-fill" />
          {sliderMarks(given({ marks, min, max })).map((mark) => (
            <span key={mark.key} className="fs-slider-mark" aria-hidden="true" style={{ '--at': mark.at } as CSSProperties}>
              {mark.label !== undefined && <span>{mark.label}</span>}
            </span>
          ))}
          {thumbs.map((index) => (
            <SliderThumb key={index} index={index} className="fs-slider-thumb" {...(one && names)} {...given({ 'aria-label': thumbLabel(given({ thumbLabels, messages }), index, thumbs.length) })}>
              {bubble && (
                <LibValue className="fs-slider-bubble" aria-hidden="true">
                  {(state) => thumbText(state.text, index)}
                </LibValue>
              )}
            </SliderThumb>
          ))}
        </SliderTrack>
      </SliderControl>
    </LibSlider>
  );
}

/** A number, or a list of them for a range. */
export const Slider = /* @__PURE__ */ takesRef(Draw) as unknown as <Value extends SliderValue = number>(props: Shape<Value> & Native) => React.JSX.Element;
