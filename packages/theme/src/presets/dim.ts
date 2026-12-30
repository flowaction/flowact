import { definePreset } from '../preset.ts';

/** 10. Dark with less glare: the `dim` brightness by default. */
export const dim = definePreset({ name: 'dim', ui: 'clean', gray: 'neutral', accent: 'blue', style: 'standard', font: 'neutral-sans', defaultMode: 'dim' });
