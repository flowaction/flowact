/** Icon names a component draws and an icon set fills. Same list as `IconName` in each component. */
export const ICON_NAMES = [
  'chevron-down',
  'chevron-up',
  'chevron-left',
  'chevron-right',
  'more-vertical',
  'more-horizontal',
  'x',
  'plus',
  'minus',
  'check',
  'calendar',
  'clock',
  'search',
  'filter',
  'sort-asc',
  'sort-desc',
  'arrow-up',
  'arrow-down',
  'zoom-in',
  'zoom-out',
  'reset',
  'today',
  'repeat',
  'settings',
  'grip-vertical',
  'trash',
  'pencil',
  'link',
  'alert',
  'info',
  'maximize',
  'download',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/**
 * Icon name to SVG path data, stroked on a 24 x 24 box, or SVG markup of elements and attributes alone (flat shapes,
 * an optional `<svg viewBox>`; no text and no entity, so a page that enforces Trusted Types needs no policy).
 */
export type IconMap = Partial<Record<IconName, string>>;

/** A preset's icon set: its name, the stroke width it is drawn at (`--fs-icon-stroke`), and its icons. */
export interface IconSet {
  readonly name: string;
  readonly stroke?: number;
  readonly icons: IconMap;
}
