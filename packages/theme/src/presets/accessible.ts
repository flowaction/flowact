import { definePreset } from '../preset.ts';
import { defaultPreset } from './default.ts';

/** 23. Low vision and dyslexia: legible font, larger text, underlined links, status patterns, high contrast. */
export const accessible = definePreset({
  extends: defaultPreset, name: 'accessible', font: 'legible',
  display: { textSize: 110, contrast: 'high', a11y: { underline: true, patterns: true, spacing: true, buttonFill: true } },
});
