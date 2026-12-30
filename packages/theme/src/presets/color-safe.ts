import { definePreset } from '../preset.ts';
import { defaultPreset } from './default.ts';

/** 25. Red-green color vision: moved status colors, the `safe` chart palette, status patterns. */
export const colorSafe = definePreset({ extends: defaultPreset, name: 'color-safe', chart: { categorical: 'safe' }, display: { vision: 'red-green' } });
