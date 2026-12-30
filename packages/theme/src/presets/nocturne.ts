import { definePreset } from '../preset.ts';
import { NOCTURNE as d } from '../values/editors.ts';

/** 18. Saturated dark, values from the nocturne block of `values/editors.ts`. Light mode is generated from the same purple. */
export const nocturne = definePreset({
  name: 'nocturne', ui: 'clean', gray: 'plum', accent: '#bd93f9', style: 'standard', font: 'neutral-sans', defaultMode: 'dark',
  chart: { categorical: 'vivid' },
  modes: {
    dark: { '--fs-bg': d.background, '--fs-surface-1': '#21222c', '--fs-surface-2': d.currentLine, '--fs-surface-3': '#4d5066', '--fs-fg': d.foreground, '--fs-surface-fg': d.foreground, '--fs-muted': d.currentLine, '--fs-muted-fg': d.comment, '--fs-border': d.currentLine, '--fs-border-strong': d.comment, '--fs-input': d.background, '--fs-primary': d.purple, '--fs-accent': d.pink, '--fs-ring': d.pink, '--fs-danger': d.red, '--fs-warning': d.orange, '--fs-success': d.green, '--fs-info': d.cyan, '--fs-chart-1': d.purple, '--fs-chart-2': d.orange, '--fs-chart-3': d.green, '--fs-chart-4': d.red, '--fs-chart-5': d.pink, '--fs-chart-6': d.cyan, '--fs-chart-7': d.yellow, '--fs-chart-8': d.comment },
  },
});
