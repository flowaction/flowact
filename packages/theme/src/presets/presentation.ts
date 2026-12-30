import { definePreset } from '../preset.ts';
import { defaultPreset } from './default.ts';

/** 28. Meeting screens: text at 120% and high contrast, both from the `presentation` output. */
export const presentation = definePreset({ extends: defaultPreset, name: 'presentation', ui: 'tonal', display: { output: 'presentation' } });
