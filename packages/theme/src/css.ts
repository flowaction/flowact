import { resolvePreset, type Display, type Preset } from './preset.ts';

const block = (selector: string, tokens: Readonly<Record<string, string>>, scheme: string): string =>
  `${selector}{color-scheme:${scheme};${Object.entries(tokens).map(([k, v]) => `${k}:${v}`).join(';')}}`;

/**
 * The tokens of `preset` under `display` as CSS text for a build-time file. The mode defaults as in `resolvePreset`. With
 * `mode: 'system'` light values come first and dark values follow inside `prefers-color-scheme: dark`.
 */
export function presetCss(preset: Preset, display: Partial<Display> = {}, selector = ':root'): string {
  const mode = display.mode ?? preset.display?.mode ?? preset.defaultMode ?? 'light';
  if (mode !== 'system') return block(selector, resolvePreset(preset, { ...display, mode }), mode === 'light' ? 'light' : 'dark');
  const light = block(selector, resolvePreset(preset, { ...display, mode: 'light' }), 'light');
  const dark = block(selector, resolvePreset(preset, { ...display, mode: 'dark' }), 'dark');
  return `${light}\n@media (prefers-color-scheme: dark){${dark}}`;
}
