import { definePreset } from '../preset.ts';

/** 1. First-install default: neutral gray, blue, standard style. */
export const defaultPreset = definePreset({ name: 'default', ui: 'clean', gray: 'neutral', accent: 'blue', style: 'standard', radius: '6', font: 'neutral-sans' });
