import { applyPreset, definePreset, readColor } from 'flowact/theme';
import { defaultPreset } from 'flowact/theme/presets/default';

/** Our names on the left. On the right, the variables your app or its UI kit already has. */
const NAMES = {
  '--fs-bg': '--app-background',
  '--fs-surface-1': '--app-panel',
  '--fs-fg': '--app-text',
  '--fs-muted-fg': '--app-text-soft',
  '--fs-border': '--app-line',
  '--fs-primary': '--app-brand',
  '--fs-danger': '--app-error',
};

/** Reads the colors that are on the page now. A name your kit does not have keeps our color. */
function colorsOf(root: Element): Record<string, string> {
  const style = getComputedStyle(root);
  return Object.fromEntries(Object.entries(NAMES).flatMap(([ours, theirs]) => {
    const color = readColor(style.getPropertyValue(theirs));
    return color ? [[ours, color]] : [];
  }));
}

/** Call it once at the start, and again each time the app goes from light to dark or back. */
export function wearApp(mode: 'light' | 'dark'): () => void {
  const root = document.documentElement;
  const preset = definePreset({ extends: defaultPreset, name: 'app', modes: { [mode]: colorsOf(root) } });
  return applyPreset(root, preset, { mode });
}
