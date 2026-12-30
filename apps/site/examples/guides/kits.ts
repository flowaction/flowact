import { applyPreset, definePreset, presetCss, readColor, shadcnPreset } from 'flowact/theme';
import { defaultPreset } from 'flowact/theme/presets/default';
// The app's own shadcn stylesheet, as text. Vite and Next both read a file this way.
import globals from './globals.css?raw';

/**
 * Both brightnesses come out of the one file: the `:root` block is the light one and the `.dark` block the dark
 * one, the way the theme is already written. A missing or unreadable variable is a `RangeError` naming it.
 */
export const theirs = shadcnPreset(globals);

/**
 * Write it as a stylesheet beside their own, in that order. Nothing runs at load, and the `dark` class the app
 * already toggles switches our views with the rest of the page. Equal specificity, so the later block wins.
 */
export const css = `
${presetCss(theirs, { mode: 'light' }, ':root')}
${presetCss(theirs, { mode: 'dark' }, '.dark')}
`;

/** Axes a shadcn theme has no word for are still yours to set, and the colors read from it survive. */
export const ours = definePreset({ extends: theirs, name: 'ours', font: 'humanist', ui: 'soft' });

/**
 * Any other kit: name the values you want from its own documented variables, and `readColor` turns the notation
 * they are written in into the hex an override has to be. These are MUI's names, from the table below.
 */
function kitColors(root: Element): Record<string, string> {
  const read = (name: string): string => readColor(getComputedStyle(root).getPropertyValue(name)) ?? '#000000';
  return {
    '--fs-bg': read('--mui-palette-background-default'),
    '--fs-surface-1': read('--mui-palette-background-paper'),
    '--fs-fg': read('--mui-palette-text-primary'),
    '--fs-muted-fg': read('--mui-palette-text-secondary'),
    '--fs-border': read('--mui-palette-divider'),
    '--fs-primary': read('--mui-palette-primary-main'),
    '--fs-danger': read('--mui-palette-error-main'),
  };
}

/**
 * A kit that keeps its brightnesses in JavaScript rather than in two CSS blocks has only one of them on the page
 * at a time, so read what is there and read it again when the kit says it changed. `mode` names the brightness
 * the values came from, which is what tells us how to fill in everything the kit has no name for.
 */
export function followKit(mode: 'light' | 'dark'): () => void {
  const preset = definePreset({ extends: defaultPreset, name: 'kit', modes: { [mode]: kitColors(document.documentElement) } });
  return applyPreset(document.documentElement, preset, { mode });
}
