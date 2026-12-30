// Contrast and color-vision gate for the built-in presets.
// Usage: node packages/theme/tools/check-theme.mjs
// Checks every preset in each brightness, contrast, and vision variant with checkPreset from @flowact/theme, prints
// each failing pair as preset, variant, pair, and ratio or distance, then the number of variants and pairs checked.
// Exit 1 when any variant fails.
import { checkPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';

const MODES = ['light', 'dark', 'dim', 'black'];
const CONTRASTS = ['standard', 'high'];
const VISIONS = ['default', 'red-green', 'blue-yellow'];

/** Every failure line for `presets`; `counts` gets the variants and pairs checked. */
export function checkThemes(presets, counts = { variants: 0, pairs: 0 }) {
  const lines = [];
  for (const preset of presets) {
    for (const mode of MODES) for (const contrast of CONTRASTS) for (const vision of VISIONS) {
      // A vision preset keeps its own variant; the gate checks the user's choices on top of the rest.
      const display = { mode, contrast, ...(preset.display?.vision && preset.display.vision !== 'default' ? {} : { vision }) };
      const result = checkPreset(preset, display);
      counts.variants++;
      counts.pairs += result.checked;
      const variant = `${preset.name} ${mode} ${contrast} ${display.vision ?? preset.display?.vision}`;
      for (const f of result.failures) lines.push(`${variant} ${f.fg}/${f.bg} ${f.ratio} < ${f.min}`);
      for (const v of result.vision) lines.push(`${variant} ${v.a}~${v.b} ${v.deficiency} ${v.distance} < 0.1`);
    }
  }
  return lines;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const counts = { variants: 0, pairs: 0 };
  const lines = checkThemes(PRESETS, counts);
  for (const line of lines) console.log(line);
  console.log(`${PRESETS.length} presets, ${counts.variants} variants, ${counts.pairs} pairs, ${lines.length} failures`);
  process.exit(lines.length ? 1 : 0);
}
