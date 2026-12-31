import { TABS_CSS } from '@flowact/ui-css';
import { BUTTON_CSS } from './button.ts';
import { buttonLook, ButtonGroupPart, IconPart } from './parts.ts';
import type { Attrs } from './types.ts';

export type ToggleVariant = 'ghost' | 'outline';
export type ToggleSize = 'sm' | 'md' | 'lg';

export interface ToggleProps {
  pressed?: boolean;
  defaultPressed?: boolean;
  onChange?: (pressed: boolean) => void;
  variant?: ToggleVariant;
  size?: ToggleSize;
  disabled?: boolean;
  /** The accessible name of a toggle that holds only an icon. It stays the same while pressed. */
  label?: string;
}

/** `Icon` is SVG path data or trusted SVG markup as text, and in each framework package also what it draws with. */
export interface ToggleItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
}

export interface ToggleGroupProps<Icon = string> {
  items: readonly ToggleItem<Icon>[];
  /** The accessible name of the group. */
  label: string;
  /** The pressed values, one at most unless `multiple`. */
  value?: readonly string[];
  defaultValue?: readonly string[];
  onChange?: (value: string[]) => void;
  multiple?: boolean;
  /** False keeps one pressed once any is. */
  emptiable?: boolean;
  orientation?: 'horizontal' | 'vertical';
  /** Steps of 4 px between the toggles. 0 attaches them. */
  spacing?: 0 | 1 | 2 | 3 | 4;
  /** `segmented` draws them as one control. */
  variant?: ToggleVariant | 'segmented';
  size?: ToggleSize;
  disabled?: boolean;
  /** Shows the icons alone, and names each toggle with its label. */
  iconOnly?: boolean;
  /** Whether the arrow keys go from the last toggle to the first. True unless said. */
  loop?: boolean;
}

const OWN_CSS =
  '.fs-toggle[aria-pressed="true"]{--_shadow:inset 0 0 0 1px color-mix(in oklab,var(--fs-selected-fg) 55%,transparent)}.fs-toggle[aria-disabled="true"]{opacity:.5;cursor:not-allowed}.fs-toggle[aria-disabled="true"]::before{display:none}' +
  '.fs-toggles{display:inline-flex;flex-wrap:wrap;max-width:100%}.fs-toggles[data-orientation="vertical"]{flex-direction:column;align-items:stretch}' +
  [1, 2, 3, 4].map((n) => `.fs-toggles[data-spacing="${n}"]{gap:${n * 4}px}`).join('') +
  '.fs-group > .fs-toggle[aria-pressed="true"]{z-index:1}.fs-seg.fs-toggles{--_h:var(--fs-control-md);height:auto}.fs-toolbar .fs-seg.fs-toggles{--_h:var(--fs-control-sm)}.fs-seg.fs-toggles[data-size="sm"]{--_h:var(--fs-control-sm)}.fs-seg.fs-toggles[data-size="lg"]{--_h:var(--fs-control-lg)}.fs-seg.fs-toggles > .fs-seg-item{height:calc(var(--_h) - 2 * var(--fs-seg-pad) - 2px)}.fs-seg[data-orientation="vertical"]{height:auto}.fs-seg[data-orientation="vertical"] > .fs-seg-item{height:calc(var(--fs-control-md) - 2 * var(--fs-seg-pad))}' +
  '.fs-seg-item.fs-toggle[aria-pressed="true"]{font-weight:600}';

/** The attached group shares its rules with `ButtonGroup`. */
export const TOGGLE_STYLE: readonly string[] = [BUTTON_CSS, ...ButtonGroupPart.css, ...IconPart.css, TABS_CSS, OWN_CSS];

export const TOGGLE_CLASS = 'fs-btn fs-toggle';

export const toggleAttrs = (props: Pick<ToggleProps, 'variant' | 'size' | 'label'>): Attrs => ({
  ...buttonLook({ variant: props.variant ?? 'ghost', ...(props.size && { size: props.size }) }),
  ...(props.label !== undefined && { 'aria-label': props.label, 'data-icon': true as const }),
});

type Group = Pick<ToggleGroupProps, 'variant' | 'size' | 'spacing' | 'iconOnly' | 'label'>;

export const toggleGroupClass = (props: Group): string => `fs-toggles${props.variant === 'segmented' ? ' fs-seg' : props.spacing ? '' : ' fs-group'}`;
export const toggleGroupAttrs = (props: Group): Attrs => ({
  'aria-label': props.label,
  'data-size': props.size === 'md' ? undefined : props.size,
  'data-spacing': props.spacing && props.variant !== 'segmented' ? String(props.spacing) : undefined,
});

export const toggleItemClass = (props: Group): string => (props.variant === 'segmented' ? 'fs-seg-item fs-toggle' : TOGGLE_CLASS);
export function toggleItemAttrs(props: Group, item: ToggleItem<unknown>): Attrs {
  const name = props.iconOnly && item.icon !== undefined ? { label: item.label } : {};
  if (props.variant === 'segmented') return { 'aria-label': name.label };
  return toggleAttrs({ variant: props.variant ?? 'outline', ...(props.size && { size: props.size }), ...name });
}
