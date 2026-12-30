/** The site's own preset, and what a look is. The server reads it too, for the colors of the first paint. */
import { decodePreset, definePreset, encodePreset, type Display, type Preset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';

const base = PRESETS.find((one) => one.name === 'default')!;
/** The site's own look. A preset like any other: navy ink on a steel gray. The yellow around it is the page's. */
export const HOUSE = definePreset({ extends: base, name: 'house', accent: '#1d3557', gray: 'steel', chart: { categorical: 'glacier', sequential: 'blues' } } as Parameters<typeof definePreset>[0]);
export const HOUSE_CODE = encodePreset(HOUSE, base);

export interface Look {
  /** The name of a built-in preset, or a preset code. */
  readonly preset: string;
  readonly display: Partial<Display>;
}
export const FIRST: Look = { preset: HOUSE_CODE, display: { mode: 'light' } };

/** How a preset is first seen: dark when it is made for the dark, light otherwise, whatever the reader's system asks for. */
export const modeOf = (code: string): Display['mode'] => presetOf(code).defaultMode ?? 'light';

export function presetOf(code: string): Preset {
  if (code === HOUSE_CODE || code === 'house') return HOUSE;
  return PRESETS.find((one) => one.name === code) ?? decodePreset(code, PRESETS);
}

export const LOOK_NAMES: readonly { readonly value: string; readonly label: string }[] = [
  { value: HOUSE_CODE, label: 'Planner' }, ...PRESETS.map(({ name }) => ({ value: name, label: (name[0]!.toUpperCase() + name.slice(1)).replace(/-/g, ' ') })),
];
