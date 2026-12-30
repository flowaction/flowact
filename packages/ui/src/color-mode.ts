// ColorModeSwitch: the three modes of @flowact/theme as one control. The theme draws and follows the system; the app
// keeps the choice.
import { applyDisplay, applyPreset } from '@flowact/theme';
import { defaultPreset } from '@flowact/theme/presets/default';
import type { ToggleItem, ToggleSize } from './toggle.ts';

export type ColorMode = 'system' | 'light' | 'dark';

export interface ColorModeMessages extends Record<ColorMode, string> {
  /** Names the control. */
  label: string;
}
export const COLOR_MODE_MESSAGES: ColorModeMessages = { label: 'Color mode', system: 'System', light: 'Light', dark: 'Dark' };

export interface ColorModeSwitchProps {
  /** The mode the app stored. It is put on the page as soon as the switch is mounted. Without one the page stays as it is until a press. */
  value?: ColorMode;
  defaultValue?: ColorMode;
  /** Where the app stores the choice. */
  onChange?: (mode: ColorMode) => void;
  /** All three unless said, in this order. */
  modes?: readonly ColorMode[];
  /** False shows the words beside the icons. */
  iconOnly?: boolean;
  size?: ToggleSize;
  disabled?: boolean;
  /** The part of the page that changes. The whole page unless said. Its preset, if it has one, is applied before this. */
  target?: HTMLElement;
  messages?: Partial<ColorModeMessages>;
}
export const COLOR_MODE_PROPS = ['value', 'defaultValue', 'onChange', 'modes', 'iconOnly', 'size', 'disabled', 'target', 'messages'] as const;

// Source: https://github.com/lucide-icons/lucide (monitor, sun, moon; ISC)
// Limit: not in the theme's icon sets, so a preset cannot swap them. Add the three there to let it.
const ICONS: Record<ColorMode, string> = {
  system: 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 21h8M12 17v4',
  light: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
  dark: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
};

/** What a ToggleGroup draws the switch with. */
export function colorModeItems(props: { modes?: readonly ColorMode[] | undefined; messages?: Partial<ColorModeMessages> | undefined }): readonly ToggleItem[] {
  return (props.modes ?? (['system', 'light', 'dark'] as const)).map((mode) => ({ value: mode, label: props.messages?.[mode] ?? COLOR_MODE_MESSAGES[mode], icon: ICONS[mode] }));
}

/** Puts `mode` on `target`, over its preset or, without one, over the default one, whose light mode is what the kit draws with anyway. */
export function applyColorMode(mode: ColorMode, target: HTMLElement = document.documentElement): void {
  try {
    applyDisplay(target, { mode });
  } catch (error) {
    // What the theme throws for a root without a preset.
    if (!(error instanceof RangeError)) throw error;
    applyPreset(target, defaultPreset, { mode });
  }
}
