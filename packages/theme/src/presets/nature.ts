import { definePreset } from '../preset.ts';

/** 11. Calm natural colors: sage gray, green. */
export const nature = definePreset({ name: 'nature', ui: 'soft', gray: 'sage', accent: 'green', style: 'soft', font: 'humanist', chart: { categorical: 'muted', sequential: 'greens' } });
