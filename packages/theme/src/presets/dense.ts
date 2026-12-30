import { definePreset } from '../preset.ts';

/** 5. Analysis and large tables: compact rows, tabular digits. */
export const dense = definePreset({ name: 'dense', ui: 'crisp', gray: 'cool', accent: 'indigo', style: 'dense', radius: '2', font: 'system', numeric: 'tabular' });
