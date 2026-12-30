import { definePreset } from '../preset.ts';

/** 24. High contrast: outlines and a thick focus ring. */
export const highContrast = definePreset({ name: 'high-contrast', ui: 'clean', gray: 'neutral', accent: 'blue', style: 'outline', font: 'system', display: { contrast: 'high' } });
