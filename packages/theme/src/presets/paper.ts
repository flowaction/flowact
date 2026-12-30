import { definePreset } from '../preset.ts';

/** 8. Documents and reports: warm paper, ink accent, outlines, serif headings. */
export const paper = definePreset({ name: 'paper', ui: 'clean', gray: 'warm', accent: '#22304f', style: 'outline', radius: '4', font: 'serif-heading', defaultMode: 'light' });
