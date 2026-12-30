import { filled } from '../icons/filled.ts';
import { definePreset } from '../preset.ts';
import { PASTEL } from '../values/editors.ts';

type Flavor = (typeof PASTEL)[keyof typeof PASTEL];
const tokens = (f: Flavor): Record<string, string> => ({
  '--fs-bg': f.base, '--fs-surface-1': f.mantle, '--fs-surface-2': f.surface0, '--fs-surface-3': f.surface1, '--fs-fg': f.text,
  '--fs-surface-fg': f.text, '--fs-muted': f.surface0, '--fs-muted-fg': f.subtext0, '--fs-border': f.surface0,
  '--fs-border-strong': f.overlay0, '--fs-input': f.base, '--fs-primary': f.mauve, '--fs-accent': f.mauve, '--fs-ring': f.mauve,
  '--fs-danger': f.red, '--fs-warning': f.peach, '--fs-success': f.green, '--fs-info': f.sapphire, '--fs-time-nonworking': f.mantle,
});

/** 17. Soft contrast editor palette, values from the pastel block of `values/editors.ts`: one light and three darks (dim, dark, black). */
export const pastel = definePreset({
  name: 'pastel', ui: 'soft', gray: 'plum', accent: '#8839ef', style: 'soft', font: 'neutral-sans',
  chart: { categorical: 'candy' },
  modes: { light: tokens(PASTEL.light), dim: tokens(PASTEL.dim), dark: tokens(PASTEL.dark), black: tokens(PASTEL.black) },
  icons: filled,
});
