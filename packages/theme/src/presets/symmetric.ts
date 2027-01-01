import { definePreset } from '../preset.ts';
import { SYMMETRIC as s } from '../values/editors.ts';

/** 19. The same accents by day and night, values from the symmetric block of `values/editors.ts`. */
const accents = { '--fs-primary': s.blue, '--fs-accent': s.blue, '--fs-ring': s.blue, '--fs-danger': s.red, '--fs-warning': s.yellow, '--fs-success': s.green, '--fs-info': s.cyan, '--fs-chart-1': s.blue, '--fs-chart-2': s.orange, '--fs-chart-3': s.green, '--fs-chart-4': s.red, '--fs-chart-5': s.violet, '--fs-chart-6': s.cyan, '--fs-chart-7': s.magenta, '--fs-chart-8': s.yellow };
export const symmetric = definePreset({
  name: 'symmetric', ui: 'clean', gray: 'sand', accent: '#268bd2', style: 'standard', font: 'neutral-sans',
  modes: {
    // The red of the dark modes is lighter than the block's, so the border of a wrong field shows on the field.
    light: { '--fs-bg': s.base3, '--fs-surface-1': s.base2, '--fs-surface-2': s.base2, '--fs-fg': s.base02, '--fs-surface-fg': s.base02, '--fs-muted': s.base2, '--fs-muted-fg': s.base01, '--fs-border': s.base2, '--fs-input': s.base3, '--fs-time-nonworking': s.base2, ...accents },
    dark: { '--fs-bg': s.base03, '--fs-surface-1': s.base02, '--fs-surface-2': s.base02, '--fs-fg': s.base1, '--fs-surface-fg': s.base1, '--fs-muted': s.base02, '--fs-muted-fg': s.base0, '--fs-border': s.base02, '--fs-border-strong': s.base01, '--fs-input': s.base03, '--fs-time-nonworking': s.base02, ...accents, '--fs-danger': '#dc322f' },
  },
});
