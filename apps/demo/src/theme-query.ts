/**
 * Applies a theme from the page query to the whole page: `?theme=<preset name>` with optional `ui` (interface style),
 * `mode`, `contrast`, `vision`, `density`, `size` (display `scale`), `textSize`, `motion`, `output` (theme axis
 * names), and `a11y`, a comma list of the accessibility toggles to turn on (`underline,patterns,spacing,buttonFill`),
 * each with a leading `-` to turn it off instead, which `patterns` needs because it is on by default.
 * `ui` replaces the preset's interface style; given without `theme`, it applies the `default` preset with that style.
 * The keys avoid `preset` and `scale`, which demo pages already read for their own options. Without `theme` or `ui` it
 * does nothing, so pages keep their unthemed look. The imports are static so the preset is on the root before the
 * page's own module script runs: with a dynamic import a page drew once at density 1 and again when the theme arrived. An unknown preset or value is reported in the console and ignored. `queried` is what was applied.
 */
import { applyPreset, definePreset, type Display, type Preset, type UiName } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';

/** The preset and display settings `query` names; undefined without `theme` or `ui`. Throws on an unknown name. */
export function themeOf(query: URLSearchParams): { preset: Preset; display: Partial<Display> } | undefined {
  const ui = query.get('ui');
  const name = query.get('theme') ?? (ui ? 'default' : null);
  if (!name) return undefined;
  const display: Record<string, unknown> = {};
  for (const key of ['mode', 'contrast', 'vision', 'density', 'motion', 'output']) {
    const value = query.get(key);
    if (value) display[key] = value;
  }
  const size = query.get('size');
  if (size) display.scale = Number(size);
  const textSize = query.get('textSize');
  if (textSize) display.textSize = Number(textSize);
  const a11y = query.get('a11y');
  if (a11y) display.a11y = Object.fromEntries(a11y.split(',').map((k) => (k.startsWith('-') ? [k.slice(1), false] : [k, true])));
  const found = PRESETS.find((p) => p.name === name);
  if (!found) throw new RangeError(`unknown preset ${name}`);
  return { preset: ui ? definePreset({ extends: found, name: found.name, ui: ui as UiName }) : found, display };
}

function fromQuery(): ReturnType<typeof themeOf> {
  try {
    const theme = themeOf(new URLSearchParams(location.search));
    if (theme) applyPreset(document.documentElement, theme.preset, theme.display);
    return theme;
  } catch (error) {
    console.warn(`theme query: ${(error as Error).message}`);
    return undefined;
  }
}

export const queried = fromQuery();
