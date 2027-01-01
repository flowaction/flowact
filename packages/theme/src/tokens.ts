import { resolvePreset, type Display, type Preset } from './preset.ts';

/** A token of the Design Tokens format. What `$value` holds depends on `$type`. */
export interface DesignToken { readonly $type: string; readonly $value: unknown }
/** A file in the Design Tokens format: one group, `fs`, with the tokens by their name without `--fs-`. */
export interface DesignTokens { readonly fs: Readonly<Record<string, DesignToken>> }

const ALIAS = /^var\(--fs-([\w-]+)\)$/;
/** The parts of a list, where a comma inside brackets or quotes is none. */
const parts = (text: string): string[] => text.split(/,(?![^(]*\))/).map((one) => one.trim());

function color(value: string): unknown {
  const alias = ALIAS.exec(value);
  if (alias) return `{fs.${alias[1]}}`;
  const text = value === 'transparent' ? '#00000000' : value;
  if (!/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(text)) return undefined;
  const hex = (text.length < 6 ? text.replace(/[\da-f]/gi, '$&$&') : text).toLowerCase();
  const at = (from: number): number => Math.round((parseInt(hex.slice(from, from + 2), 16) / 255) * 1e5) / 1e5;
  return { colorSpace: 'srgb', components: [at(1), at(3), at(5)], ...(hex.length === 9 && { alpha: at(7) }), hex: hex.slice(0, 7) };
}

function dimension(value: string): { value: number; unit: 'px' } | undefined {
  return /^(0|-?[\d.]+px)$/.test(value) ? { value: parseFloat(value), unit: 'px' } : undefined;
}

/** `inset 0 1px 2px 0 #0002, ...` as the shadows of the format, or undefined when it is something else. */
function shadow(value: string): unknown {
  const all = parts(value).map((one) => {
    const inset = one.startsWith('inset ');
    const words = one.replace(/^inset /, '').split(' ');
    const paint = color(words.pop()!);
    const [offsetX, offsetY, blur = dimension('0'), spread = dimension('0')] = words.map(dimension);
    return paint && offsetX && offsetY && blur && spread && { color: paint, offsetX, offsetY, blur, spread, ...(inset && { inset }) };
  });
  return all.every(Boolean) ? (all.length > 1 ? all : all[0]) : undefined;
}

function token(name: string, value: string): DesignToken | undefined {
  const of = ($type: string, $value: unknown): DesignToken | undefined => ($value === undefined ? undefined : { $type, $value });
  if (/^font(-|$)/.test(name)) return of('fontFamily', parts(value).map((one) => one.replace(/"/g, '')));
  if (/^-?[\d.]+$/.test(value)) return of(name.endsWith('-weight') ? 'fontWeight' : 'number', Number(value));
  if (/^[\d.]+ms$/.test(value)) return of('duration', { value: parseFloat(value) / 1000, unit: 's' });
  const curve = /^cubic-bezier\((.+)\)$/.exec(value);
  if (curve) return of('cubicBezier', curve[1]!.split(',').map(Number));
  return of('color', color(value)) ?? of('dimension', dimension(value)) ?? of('shadow', shadow(value));
}

/**
 * The tokens of `preset` under `display` in the Design Tokens format, version 2025.10
 * (https://www.designtokens.org/tr/2025.10/format/), for a design tool: write it with `JSON.stringify` into a file that
 * ends in `.tokens.json`, one for light and one for dark. A token that takes the value of another one is a reference to it.
 * Values the format has no type for are left out: keywords, patterns, percentages, lengths in `em`, and a length for each side.
 */
export function presetTokens(preset: Preset, display: Partial<Display> = {}): DesignTokens {
  const values = resolvePreset(preset, display);
  const fs: Record<string, DesignToken> = {};
  for (const [name, value] of Object.entries(values)) {
    // A reference has the type of what it ends at.
    let end = value;
    for (let to = ALIAS.exec(end); to; to = ALIAS.exec(end)) end = values[`--fs-${to[1]}`] ?? '';
    const made = token(name.slice('--fs-'.length), end);
    if (made) fs[name.slice('--fs-'.length)] = end === value ? made : { $type: made.$type, $value: `{fs.${ALIAS.exec(value)![1]}}` };
  }
  return { fs };
}
