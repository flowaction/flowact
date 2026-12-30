import { definePreset } from '../preset.ts';

/** 3. One ink color, least decoration. */
export const minimal = definePreset({ name: 'minimal', ui: 'clean', gray: 'neutral', accent: '#2b2b2b', style: 'flat', radius: '4', font: 'neutral-sans' });
