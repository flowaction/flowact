import { definePreset } from '../preset.ts';
import { defaultPreset } from './default.ts';

/** 26. Blue-yellow color vision. */
export const colorSafeTritan = definePreset({ extends: defaultPreset, name: 'color-safe-tritan', chart: { categorical: 'safe' }, display: { vision: 'blue-yellow' } });
