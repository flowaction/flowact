import { definePreset } from '../preset.ts';

/** 9. Dark rooms and OLED: cool gray, cyan, black by default. */
export const midnight = definePreset({ name: 'midnight', ui: 'clean', gray: 'cool', accent: 'cyan', style: 'standard', font: 'neutral-sans', defaultMode: 'black' });
