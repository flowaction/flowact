import { definePreset } from '../preset.ts';
import { RETRO as g } from '../values/editors.ts';

const darkBase = (bg: string): Record<string, string> => ({
  '--fs-bg': bg, '--fs-surface-1': g.dark1, '--fs-surface-2': g.dark1, '--fs-surface-3': g.dark2, '--fs-fg': g.light1, '--fs-surface-fg': g.light1,
  '--fs-muted': g.dark1, '--fs-muted-fg': g.light4, '--fs-border': g.dark2, '--fs-border-strong': g.dark4, '--fs-input': bg,
  '--fs-primary': g.brightOrange, '--fs-accent': g.brightYellow, '--fs-ring': g.brightYellow, '--fs-danger': g.brightRed,
  '--fs-warning': g.brightYellow, '--fs-success': g.brightGreen, '--fs-info': g.brightBlue, '--fs-time-nonworking': g.dark1,
  '--fs-chart-1': g.brightBlue, '--fs-chart-2': g.brightOrange, '--fs-chart-3': g.brightGreen, '--fs-chart-4': g.brightRed,
  '--fs-chart-5': g.brightPurple, '--fs-chart-6': g.brightAqua, '--fs-chart-7': g.brightYellow, '--fs-chart-8': g.gray,
});

/** 20. Warm dark, values from the retro block of `values/editors.ts`, in three contrasts: dim = soft, dark = medium, black = hard. */
export const retro = definePreset({
  name: 'retro', ui: 'crisp', gray: 'olive', accent: '#d65d0e', style: 'sharp', radius: '2', font: 'mono', defaultMode: 'dark',
  modes: {
    light: { '--fs-bg': g.light0, '--fs-surface-1': g.light1, '--fs-surface-2': g.light1, '--fs-surface-3': g.light2, '--fs-fg': g.dark1, '--fs-surface-fg': g.dark1, '--fs-muted': g.light1, '--fs-muted-fg': g.dark4, '--fs-border': g.light2, '--fs-border-strong': g.light4, '--fs-input': g.light0, '--fs-primary': g.fadedOrange, '--fs-accent': g.fadedBlue, '--fs-ring': g.fadedBlue, '--fs-danger': g.fadedRed, '--fs-warning': g.fadedYellow, '--fs-success': g.fadedGreen, '--fs-info': g.fadedBlue, '--fs-time-nonworking': g.light1 },
    dim: darkBase(g.dark0Soft),
    dark: darkBase(g.dark0),
    black: darkBase(g.dark0Hard),
  },
});
