import { applyPreset, definePreset } from 'flowact/theme';
import { soft } from 'flowact/theme/presets/soft';

/** A preset of your own: one of the thirty as a base, with the axes you care about set. */
export const ours = definePreset({
  extends: soft,
  name: 'ours',
  accent: '#0f766e',
  gray: 'cool',
  radius: '8',
  font: 'humanist',
});

/**
 * Put the tokens on the document once, at start-up. Every view under this element follows. `mode: 'system'` reads
 * the operating system setting and writes the tokens again when it changes.
 */
const stop = applyPreset(document.documentElement, ours, { mode: 'system', density: 'compact' });

/** Removes the tokens again. The views stay up and fall back to their built-in look. */
export function unTheme(): void {
  stop();
}

/** One token, different in one corner of the app. Views read the tokens of the element they are under. */
document.getElementById('report')?.style.setProperty('--fs-accent', '#b45309');
