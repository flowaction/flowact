import { definePreset } from '../preset.ts';

/** 12. Warm brand: warm gray, orange. */
export const sunset = definePreset({ name: 'sunset', ui: 'tonal', gray: 'warm', accent: 'orange', style: 'standard', font: 'neutral-sans', chart: { sequential: 'magma' } });
