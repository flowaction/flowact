import { definePreset, type Preset, type TimeStyle } from './preset.ts';

const HEAD = 'fs2';
/** `fs1` codes, written before the `ui` axis, have one field less and decode with `ui` unset. */
const OLD_HEAD = 'fs1';
const FIELDS = ['gray', 'accent', 'style', 'radius', 'font', 'numeric', 'surface', 'selection', 'defaultMode'] as const;
const CHART = ['categorical', 'sequential', 'diverging'] as const;
const TIME = ['nonworking', 'today', 'critical', 'baseline', 'slack', 'progress'] as const satisfies readonly (keyof TimeStyle)[];

/**
 * One line holding a preset's axes: `fs2`, the base preset name, then the axis values with `ui` last,
 * joined by `.`. An unset axis is empty. A hex accent drops its `#`. Hand-set `modes` values are not carried; the base name brings
 * them back when `decodePreset` gets the base.
 */
export function encodePreset(preset: Preset, base?: Preset): string {
  const value = (v: string | undefined): string => (v ?? '').replace(/^#/, '');
  return [
    HEAD,
    base?.name ?? '',
    ...FIELDS.map((f) => value(preset[f])),
    ...CHART.map((f) => value(preset.chart?.[f])),
    ...TIME.map((f) => value(preset.time?.[f])),
    value(preset.ui),
  ].join('.');
}

/** Reads `encodePreset` output back. `presets` resolves the base name. Throws `RangeError` on a malformed code. */
export function decodePreset(code: string, presets: readonly Preset[] = []): Preset {
  const parts = code.trim().split('.');
  const count = 2 + FIELDS.length + CHART.length + TIME.length;
  if (!((parts[0] === HEAD && parts.length === count + 1) || (parts[0] === OLD_HEAD && parts.length === count))) {
    throw new RangeError(`not a preset code: ${code}`);
  }
  const baseName = parts[1]!;
  const base = baseName ? presets.find((p) => p.name === baseName) : undefined;
  if (baseName && !base) throw new RangeError(`unknown base preset: ${baseName}`);
  const input: Record<string, unknown> = { name: base ? `${base.name}-custom` : 'custom' };
  FIELDS.forEach((f, i) => {
    const v = parts[2 + i]!;
    if (v) input[f] = f === 'accent' && /^[0-9a-f]{6}$/i.test(v) ? `#${v}` : v;
  });
  const chart: Record<string, string> = {};
  CHART.forEach((f, i) => { const v = parts[2 + FIELDS.length + i]; if (v) chart[f] = v; });
  const time: Record<string, string> = {};
  TIME.forEach((f, i) => { const v = parts[2 + FIELDS.length + CHART.length + i]; if (v) time[f] = v; });
  if (parts[count]) input.ui = parts[count];
  if (Object.keys(chart).length) input.chart = chart;
  if (Object.keys(time).length) input.time = time;
  return definePreset({ ...(base ? { extends: base } : {}), ...input } as Parameters<typeof definePreset>[0]);
}
