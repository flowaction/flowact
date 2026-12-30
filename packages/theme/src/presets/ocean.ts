import { definePreset } from '../preset.ts';

/** 13. Cool brand: cool gray, teal. */
export const ocean = definePreset({ name: 'ocean', ui: 'clean', gray: 'cool', accent: 'teal', style: 'standard', font: 'neutral-sans', chart: { sequential: 'blues', diverging: 'brown-teal' } });
