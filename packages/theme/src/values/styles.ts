/** Shape bundles. Radius and density axes override their parts. */
export type RadiusName = '0' | '2' | '4' | '6' | '8' | '12' | '16' | 'full';
export type DensityName = 'compact' | 'standard' | 'comfortable' | 'spacious';
export type ShadowLevel = 'none' | 'weak' | 'medium' | 'strong';
export type SelectionStyle = 'fill' | 'outline' | 'bar';
export type Surface = 'solid' | 'layered' | 'translucent';

export interface StyleValues {
  readonly radius: RadiusName;
  readonly border: number;
  readonly shadow: ShadowLevel;
  readonly density: DensityName;
  readonly selection: SelectionStyle;
  readonly surface: Surface;
}

export const STYLES = {
  standard: { radius: '6', border: 1, shadow: 'weak', density: 'standard', selection: 'fill', surface: 'solid' },
  sharp: { radius: '0', border: 1, shadow: 'none', density: 'standard', selection: 'bar', surface: 'solid' },
  soft: { radius: '12', border: 0, shadow: 'medium', density: 'comfortable', selection: 'fill', surface: 'layered' },
  flat: { radius: '4', border: 0, shadow: 'none', density: 'standard', selection: 'fill', surface: 'solid' },
  outline: { radius: '6', border: 1.5, shadow: 'none', density: 'standard', selection: 'outline', surface: 'solid' },
  elevated: { radius: '8', border: 0, shadow: 'strong', density: 'comfortable', selection: 'fill', surface: 'layered' },
  dense: { radius: '2', border: 1, shadow: 'none', density: 'compact', selection: 'bar', surface: 'solid' },
  rounded: { radius: '16', border: 1, shadow: 'weak', density: 'spacious', selection: 'fill', surface: 'layered' },
} as const satisfies Record<string, StyleValues>;

export type StyleName = keyof typeof STYLES;

export const DENSITY: Record<DensityName, number> = { compact: 0.8, standard: 1, comfortable: 1.15, spacious: 1.3 };

/** Shadow steps 1-3 per level; dark modes raise the alpha so the shadow still reads. */
export function shadows(level: ShadowLevel, dark: boolean): readonly [string, string, string] {
  const a = (light: number): string => Math.round((dark ? light * 2.2 : light) * 255).toString(16).padStart(2, '0');
  const popup = `0 8px 24px #000000${a(0.18)}`;
  switch (level) {
    case 'none': return ['none', 'none', popup];
    case 'weak': return [`0 1px 2px #000000${a(0.12)}`, `0 2px 6px #000000${a(0.12)}`, popup];
    case 'medium': return [`0 2px 6px #000000${a(0.14)}`, `0 6px 14px #000000${a(0.14)}`, `0 12px 28px #000000${a(0.2)}`];
    case 'strong': return [`0 3px 8px #000000${a(0.18)}`, `0 8px 20px #000000${a(0.2)}`, `0 16px 36px #000000${a(0.26)}`];
  }
}
