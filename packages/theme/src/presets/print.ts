import { definePreset } from '../preset.ts';

/** 27. Print and PDF: outlines, no shadows, patterned non-working time, white paper. */
export const print = definePreset({
  name: 'print', ui: 'crisp', gray: 'neutral', accent: '#1f3a68', style: 'outline', font: 'system', defaultMode: 'light',
  time: { nonworking: 'pattern' }, display: { output: 'print' },
});
