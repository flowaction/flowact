import { lineBold } from '../icons/line-bold.ts';
import { definePreset } from '../preset.ts';

/** 6. Tablets and field use: spacious rows, large corners. */
export const touch = definePreset({ name: 'touch', ui: 'tonal', gray: 'neutral', accent: 'sky', style: 'rounded', radius: '16', font: 'neutral-sans', icons: lineBold });
