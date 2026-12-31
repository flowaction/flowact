/**
 * What a theme maker offers and what it makes of the choices: every axis of a preset and of the display, on top of a
 * built-in preset. The editor page of the demo and the maker of the showcase site (apps/showcase) draw it.
 */
import {
  ACCENTS, CATEGORICAL, DIVERGING, FONTS, GRAYS, SEQUENTIAL, STYLES, UI_STYLES, decodePreset, definePreset, encodePreset, type Display, type Preset,
} from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';

export type Choice = { readonly key: string; readonly label: string; readonly values: readonly string[]; readonly group: 'preset' | 'chart' | 'time' | 'display' };
export const CHOICES: readonly Choice[] = [
  { key: 'gray', label: 'Base gray', values: Object.keys(GRAYS), group: 'preset' },
  { key: 'accent', label: 'Accent', values: Object.keys(ACCENTS), group: 'preset' },
  { key: 'style', label: 'Style', values: Object.keys(STYLES), group: 'preset' },
  { key: 'ui', label: 'Interface style', values: UI_STYLES, group: 'preset' },
  { key: 'radius', label: 'Corners', values: ['0', '2', '4', '6', '8', '12', '16', 'full'], group: 'preset' },
  { key: 'font', label: 'Font set', values: Object.keys(FONTS), group: 'preset' },
  { key: 'numeric', label: 'Digits', values: ['tabular', 'proportional'], group: 'preset' },
  { key: 'surface', label: 'Surface', values: ['solid', 'layered', 'translucent'], group: 'preset' },
  { key: 'selection', label: 'Selection', values: ['fill', 'outline', 'bar'], group: 'preset' },
  { key: 'categorical', label: 'Chart colors', values: Object.keys(CATEGORICAL), group: 'chart' },
  { key: 'sequential', label: 'Sequential', values: [...Object.keys(SEQUENTIAL), 'accent-ramp'], group: 'chart' },
  { key: 'diverging', label: 'Diverging', values: [...Object.keys(DIVERGING), 'accent-gray'], group: 'chart' },
  { key: 'nonworking', label: 'Non-working', values: ['shade', 'pattern', 'hide'], group: 'time' },
  { key: 'today', label: 'Today', values: ['line', 'band', 'none'], group: 'time' },
  { key: 'critical', label: 'Critical', values: ['color', 'fade-others', 'outline'], group: 'time' },
  { key: 'baseline', label: 'Baseline', values: ['bar-below', 'ghost', 'hide'], group: 'time' },
  { key: 'slack', label: 'Slack', values: ['dashed', 'none'], group: 'time' },
  { key: 'progress', label: 'Progress', values: ['fill', 'stripe'], group: 'time' },
  { key: 'mode', label: 'Brightness', values: ['light', 'dark', 'dim', 'black', 'system'], group: 'display' },
  { key: 'contrast', label: 'Contrast', values: ['standard', 'high'], group: 'display' },
  { key: 'vision', label: 'Color vision', values: ['default', 'red-green', 'blue-yellow'], group: 'display' },
  { key: 'density', label: 'Density', values: ['compact', 'standard', 'comfortable', 'spacious'], group: 'display' },
  { key: 'scale', label: 'Size', values: ['90', '95', '100', '105', '110'], group: 'display' },
  { key: 'textSize', label: 'Text size', values: ['90', '95', '100', '110', '120'], group: 'display' },
];

/** `base` names a built-in preset. `picked` holds a value for each axis that leaves it, by the key of the axis. `seed` is an accent as a hex color. */
export interface Making {
  readonly base: string;
  readonly picked: Readonly<Record<string, string>>;
  readonly seed?: string | undefined;
}
export interface Made {
  readonly preset: Preset;
  readonly display: Partial<Display>;
  readonly basePreset: Preset;
}

export function make({ base, picked, seed }: Making): Made {
  const basePreset = PRESETS.find((p) => p.name === base) ?? PRESETS[0]!;
  const input: Record<string, unknown> = { extends: basePreset, name: `${basePreset.name}-custom` };
  const chart: Record<string, string> = {};
  const time: Record<string, string> = {};
  const display: Record<string, string | number> = {};
  for (const { key, group } of CHOICES) {
    const value = picked[key];
    if (!value) continue;
    if (group === 'preset') input[key] = value;
    else if (group === 'chart') chart[key] = value;
    else if (group === 'time') time[key] = value;
    else display[key] = key === 'scale' || key === 'textSize' ? Number(value) : value;
  }
  if (seed) input.accent = seed;
  if (Object.keys(chart).length) input.chart = chart;
  if (Object.keys(time).length) input.time = time;
  return { preset: definePreset(input as Parameters<typeof definePreset>[0]), display: display as Partial<Display>, basePreset };
}

/** The short code of the preset. It holds the preset alone: brightness, density and sizes are the reader's own. */
export const codeOf = ({ preset, basePreset }: Made): string => encodePreset(preset, basePreset);

/** The choices behind a preset code. Throws on a code that does not read. */
export function readCode(code: string): Making {
  const preset = decodePreset(code, PRESETS);
  const picked: Record<string, string> = {};
  for (const { key, group, values } of CHOICES) {
    if (group === 'display') continue;
    const holder = group === 'chart' ? preset.chart : group === 'time' ? preset.time : preset;
    const value = (holder as Record<string, unknown> | undefined)?.[key];
    if (typeof value === 'string' && values.includes(value)) picked[key] = value;
  }
  return { base: code.split('.')[1] || PRESETS[0]!.name, picked, seed: preset.accent.startsWith('#') ? preset.accent : undefined };
}

/** What a built-in preset is called in code: `default` is a word of the language, so it is `defaultPreset`. */
export const variableOf = (name: string): string => (name === 'default' ? 'defaultPreset' : name.replace(/-(.)/g, (_, c: string) => c.toUpperCase()));

/** The `definePreset` call that gives the preset: only what differs from the base. */
export function sourceOf({ preset, basePreset }: Made): string {
  const own = Object.entries(preset).filter(([k, v]) => k !== 'modes' && k !== 'display' && JSON.stringify(v) !== JSON.stringify((basePreset as unknown as Record<string, unknown>)[k]));
  return `definePreset({ extends: ${variableOf(basePreset.name)}, ${own.map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ')} })`;
}
