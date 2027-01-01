'use client';

import { useMessages } from '@flowact/react/language';
import { mountChevron, type ColorPickerProps } from '@flowact/ui';
import { COLOR_PICKER_CSS, COLOR_PICKER_MESSAGES, colorFormat, INNER_BUTTON, inputAttrs, mountClear, mountColor, mountPipette, NO_COLOR, swatchList, type ColorHandle } from '@flowact/ui/internal';
import { ColorPicker as LibPicker, ColorPickerArea, ColorPickerAreaThumb, ColorPickerEyeDropper, ColorPickerInput, ColorPickerSlider, ColorPickerSliderThumb, ColorPickerSwatch, ColorPickerSwatches, ColorPickerSwatchItem } from '@ui-sdk/react/color-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover';
import { type ComponentPropsWithRef, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { useAdopt } from './part.tsx';

interface Changes {
  /** The color while it is dragged or typed. Null once it was taken away. */
  onChange?: (value: string | null) => void;
  /** The color once the drag, the key or the press ends. */
  onChangeEnd?: (value: string | null) => void;
}
type Native = Omit<ComponentPropsWithRef<'div'>, keyof ColorPickerProps | keyof Changes | 'children'>;
const CSS = [COLOR_PICKER_CSS];

export const ColorPicker = /* @__PURE__ */ takesRef(function ColorPicker({ value, defaultValue = null, onChange, onChangeEnd, format, alpha, swatches, inline, clearable, eyeDropper = true, placeholder, size, name, form, required, disabled, readOnly, invalid, messages: said, className, ref, ...rest }: ColorPickerProps & Changes & Native) {
  const messages = useMessages('colorPicker', said);
  const [kept, keep] = useState<string | null>(defaultValue);
  const current = value === undefined ? kept : value;
  const words = { ...COLOR_PICKER_MESSAGES, ...messages };
  const put = (next: string | null) => {
    keep(next);
    onChange?.(next);
  };
  const root = useRef<HTMLSpanElement>(null);
  const handle = useRef<ColorHandle>(undefined);
  const latest = useRef({ value: current, required: required === true, disabled: disabled === true, form, reset: () => {} });
  latest.current = { value: current, required: required === true, disabled: disabled === true, form, reset: () => put(defaultValue) };
  useEffect(() => {
    handle.current = mountColor(root.current?.parentElement as HTMLElement, () => latest.current, () => latest.current.reset());
    return () => handle.current?.stop();
  }, []);
  useEffect(() => handle.current?.update());

  const parts = (
    <>
      <ColorPickerArea className="fs-color-area">
        <ColorPickerAreaThumb className="fs-color-thumb" aria-label={words.area} />
      </ColorPickerArea>
      {(alpha ? (['hue', 'alpha'] as const) : (['hue'] as const)).map((channel) => (
        <ColorPickerSlider key={channel} channel={channel} className="fs-color-track">
          <ColorPickerSliderThumb className="fs-color-thumb" aria-label={words[channel]} />
        </ColorPickerSlider>
      ))}
      <div className="fs-color-row">
        <ColorPickerInput className="fs-field fs-input" data-size="sm" aria-label={words.text} />
        {eyeDropper && (
          <ColorPickerEyeDropper className="fs-btn" data-variant="outline" data-size="sm" data-icon="" aria-label={words.eyeDropper}>
            <span className="fs-select-chev" ref={mountPipette} />
          </ColorPickerEyeDropper>
        )}
      </div>
      {swatches && swatches.length > 0 && (
        <ColorPickerSwatches className="fs-color-swatches" aria-label={words.swatches}>
          {swatchList(swatches).map((one) => (
            <ColorPickerSwatchItem key={one.value} value={one.value} aria-label={one.label} className="fs-color-swatch" />
          ))}
        </ColorPickerSwatches>
      )}
    </>
  );
  const none = current === null ? ' is-none' : '';
  return (
    <LibPicker
      {...(rest as object)}
      {...given({ name, form, disabled, readOnly, required })}
      value={current ?? NO_COLOR}
      space="hsv"
      format={colorFormat(format)}
      onValueChange={(next, { reason }) => reason !== 'reset' && put(next)}
      onValueCommit={(next) => onChangeEnd?.(next)}
      className={className ? `fs-color ${className}` : 'fs-color'}
      ref={useAdopt(CSS, ref as never, true)}
    >
      {(state) => (
        <>
          <span hidden ref={root} />
          {inline ? (
            <div className={`fs-color-panel${none}`}>{parts}</div>
          ) : (
            <Popover>
              <div className="fs-field fs-color-field" {...inputAttrs({ size, invalid })}>
                <PopoverTrigger className="fs-color-open" disabled={state.disabled} aria-label={`${words.color}: ${current ?? placeholder ?? words.placeholder}`}>
                  <ColorPickerSwatch className={`fs-color-chip${none}`} aria-hidden="true" />
                  <span className={current === null ? 'fs-color-none' : undefined}>{current ?? placeholder ?? words.placeholder}</span>
                </PopoverTrigger>
                {clearable && current !== null && !state.disabled && !state.readOnly && (
                  <button type="button" {...(INNER_BUTTON as object)} className="fs-btn" aria-label={words.clear} onClick={() => (put(null), onChangeEnd?.(null))}>
                    <span className="fs-select-chev" ref={mountClear} />
                  </button>
                )}
                <span className="fs-select-chev" ref={mountChevron} />
              </div>
              <PopoverContent className={`fs-pop fs-color-panel${none}`} align="start" sideOffset={6} aria-label={words.color}>
                {parts}
              </PopoverContent>
            </Popover>
          )}
        </>
      )}
    </LibPicker>
  );
});
