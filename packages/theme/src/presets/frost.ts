import { definePreset } from '../preset.ts';
import { FROST as n } from '../values/editors.ts';

/** 16. Cool editor palette, values from the frost block of `values/editors.ts`. */
export const frost = definePreset({
  name: 'frost', ui: 'clean', gray: 'cool', accent: '#5e81ac', style: 'standard', font: 'neutral-sans', defaultMode: 'dark',
  chart: { categorical: 'glacier' },
  modes: {
    // The red of the dark modes is lighter than the block's, so the border of a wrong field shows on the field.
    light: { '--fs-bg': n.n6, '--fs-surface-1': n.n5, '--fs-surface-2': n.n5, '--fs-surface-3': n.n4, '--fs-fg': n.n0, '--fs-surface-fg': n.n0, '--fs-muted': n.n5, '--fs-muted-fg': n.n3, '--fs-border': n.n4, '--fs-primary': n.n10, '--fs-accent': n.n10, '--fs-danger': n.n11, '--fs-warning': n.n12, '--fs-success': n.n14, '--fs-info': n.n9 },
    dark: { '--fs-bg': n.n0, '--fs-surface-1': n.n1, '--fs-surface-2': n.n2, '--fs-surface-3': n.n3, '--fs-fg': n.n6, '--fs-surface-fg': n.n6, '--fs-muted': n.n1, '--fs-muted-fg': n.n4, '--fs-border': n.n2, '--fs-border-strong': n.n3, '--fs-input': n.n1, '--fs-primary': n.n8, '--fs-accent': n.n8, '--fs-ring': n.n9, '--fs-danger': '#d07780', '--fs-warning': n.n13, '--fs-success': n.n14, '--fs-info': n.n9, '--fs-time-nonworking': n.n1 },
  },
});
