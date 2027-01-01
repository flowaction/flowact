'use client';

import { useMessages } from '@flowact/react/language';
import type { ColorMode, ColorModeSwitchProps } from '@flowact/ui';
import { applyColorMode, COLOR_MODE_MESSAGES, colorModeItems, type COLOR_MODE_PROPS } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, useEffect, useState } from 'react';
import { takesRef } from './compat.ts';
import { ToggleGroup } from './toggle.tsx';

/** System, light or dark for the whole page. The app stores what `onChange` says and hands it back as `value`. */
export const ColorModeSwitch = /* @__PURE__ */ takesRef(function ColorModeSwitch({ value, defaultValue, onChange, modes, iconOnly, messages: said, target, size, ...rest }: ColorModeSwitchProps & Omit<ComponentPropsWithRef<'div'>, (typeof COLOR_MODE_PROPS)[number] | 'children'>) {
  const messages = useMessages('colorMode', said);
  const [own, setOwn] = useState(defaultValue);
  const mode = value ?? own;
  useEffect(() => {
    if (mode !== undefined) applyColorMode(mode, target);
  }, [mode, target]);
  return (
    <ToggleGroup
      {...rest}
      {...(size && { size })}
      items={colorModeItems({ modes, messages })}
      label={messages?.label ?? COLOR_MODE_MESSAGES.label}
      variant="segmented"
      iconOnly={iconOnly !== false}
      emptiable={false}
      value={[mode ?? 'system']}
      onChange={([next]) => {
        setOwn(next as ColorMode);
        onChange?.(next as ColorMode);
      }}
    />
  );
});
