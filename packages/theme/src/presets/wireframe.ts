import { definePreset } from '../preset.ts';
import { ITEMS } from '../values/items.ts';

const LIGHT_GRAYS = ['#3a3a3a', '#6e6e6e', '#525252', '#8a8a8a', '#2a2a2a', '#616161', '#474747', '#7a7a7a', '#333333', '#5a5a5a'];
const DARK_GRAYS = ['#d6d6d6', '#a8a8a8', '#c2c2c2', '#9a9a9a', '#e6e6e6', '#b4b4b4', '#cbcbcb', '#a0a0a0', '#dedede', '#bababa'];

/** Every color token that is not already a gray, set to a gray, so the preset has no hue at all. */
function grays(shades: readonly string[], strong: string): Record<string, string> {
  const t: Record<string, string> = {
    '--fs-danger': shades[0]!, '--fs-warning': shades[1]!, '--fs-success': shades[2]!, '--fs-info': shades[3]!,
    '--fs-time-critical': strong, '--fs-time-critical-fill': strong, '--fs-time-today': strong, '--fs-time-overallocated': shades[0]!,
    '--fs-time-marker': shades[3]!, '--fs-time-actual': shades[2]!, '--fs-time-status': shades[3]!,
  };
  shades.forEach((c, i) => (t[`--fs-chart-${i + 1}`] = c));
  Object.keys(ITEMS).forEach((name, i) => (t[`--fs-item-${name}`] = shades[i % shades.length]!));
  return t;
}

/** 29. Screen design drafts: grays only, outlines, patterns instead of status color. */
export const wireframe = definePreset({
  name: 'wireframe', ui: 'crisp', gray: 'neutral', accent: '#5c5c5c', style: 'outline', radius: '4', font: 'system',
  chart: { sequential: 'accent-ramp', diverging: 'accent-gray' },
  display: { a11y: { underline: false, patterns: true, spacing: false, buttonFill: false } },
  modes: { light: grays(LIGHT_GRAYS, '#1f1f1f'), dark: grays(DARK_GRAYS, '#f0f0f0') },
});
