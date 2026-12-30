import { lineBold } from '../icons/line-bold.ts';
import { definePreset } from '../preset.ts';

/** 21. Developer tools: black, green, square, monospace. */
export const terminal = definePreset({ name: 'terminal', ui: 'crisp', gray: 'neutral', accent: 'green', style: 'sharp', radius: '0', font: 'mono', defaultMode: 'black', icons: lineBold });
