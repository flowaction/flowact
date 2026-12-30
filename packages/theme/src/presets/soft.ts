import { filled } from '../icons/filled.ts';
import { definePreset } from '../preset.ts';

/** 4. Soft SaaS: warm gray, violet, round corners, layered surfaces. */
export const soft = definePreset({ name: 'soft', ui: 'soft', gray: 'warm', accent: 'violet', style: 'soft', radius: '12', font: 'neutral-sans', icons: filled });
