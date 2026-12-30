import { definePreset } from '../preset.ts';

/**
 * 30. One brand color: every scale, token, and the accent ramp come from the seed. Replace the seed with
 * `definePreset({ extends: brandSeed, name: 'mine', accent: '#0f766e' })`.
 */
export const brandSeed = definePreset({ name: 'brand-seed', ui: 'clean', gray: 'neutral', accent: '#7c3aed', style: 'standard', font: 'neutral-sans', chart: { sequential: 'accent-ramp', diverging: 'accent-gray' } });
