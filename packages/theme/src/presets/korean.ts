import { definePreset } from '../preset.ts';
import { defaultPreset } from './default.ts';

/** 22. Korean screens: the default preset with the Korean font set. */
export const korean = definePreset({ extends: defaultPreset, name: 'korean', font: 'korean' });
