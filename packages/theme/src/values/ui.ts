// Interface style values. Numbers only, from the sources below (attribution: package README, source notice
// section); no code or class strings were copied.
// Source, clean: shadcn/ui tag shadcn@4.24.1 apps/v4/registry/new-york-v4/ui (MIT). Shadows are our own values.
// Source, tonal: @material/web 2.5.0 tokens/versions/v0_192 (Apache-2.0).
// Source, crisp: @fluentui/tokens 1.0.0-alpha.25 lib/global, lib/utils/shadows.js (MIT).
// Source, soft: @radix-ui/themes 3.3.0 src/styles/tokens, src/components (MIT).
import { mixOklab } from '../color/oklch.ts';

export const UI_STYLES = ['clean', 'tonal', 'crisp', 'soft'] as const;
export type UiName = (typeof UI_STYLES)[number];

/** What the style values depend on: preset radius, brightness, display, and the resolved colors that go into alpha. */
export interface UiContext {
  /** Preset radius in px (`--fs-radius`). */
  readonly r: number;
  readonly dark: boolean;
  readonly high: boolean;
  /** `--fs-density`, display scale included. */
  readonly density: number;
  /** `--fs-motion`. */
  readonly motion: number;
  /** The lighter of `--fs-bg` and `--fs-surface-1`: the raised surface in light and dark. */
  readonly raised: string;
  readonly bg: string;
  readonly fg: string;
  readonly primary: string;
  readonly ring: string;
  readonly danger: string;
}

/** `#rrggbb` with alpha `a` (0..1) as `#rrggbbaa`. */
const alpha = (hex: string, a: number): string => `${hex.slice(0, 7)}${Math.round(Math.min(1, a) * 255).toString(16).padStart(2, '0')}`;

const HEIGHTS = ['control-xs', 'control-sm', 'control-md', 'control-lg', 'tab-h', 'cell-size'];
/** Tokens that join other shadows in one `box-shadow` list: `none` cannot, an empty shadow can. */
const COMPOSABLE = /shadow|ring|elev/;

/**
 * Every interface token of interface style `ui`, names without `--fs-`. Element radii are their base at radius 6
 * times r / 6, capped per style; a pill is 0 when r is 0. Control heights follow density on a 2px grid, the duration
 * follows motion, high contrast thickens focus, strengthens field borders, and raises state layers, and dark modes
 * multiply shadow alpha by 2.2 (the factor of `shadows()`). Colors are `var()` of other tokens or `#rrggbbaa`.
 */
export function uiTokens(ui: UiName, c: UiContext): Record<string, string> {
  const { r, dark, high } = c;
  const f = r / 6;
  const rad = (base: number, max: number): string => `${Math.min(Math.round(base * f), max)}px`;
  const ring = (base: number, max: number, pad: number): string => `${r ? Math.min(Math.round(base * f), max) + pad : 0}px`;
  const pill = r ? '999px' : '0px';
  const k = (x: number): string => alpha('#000000', dark ? x * 2.2 : x);
  const t = STYLE[ui]({ rad, ring, pill, k, c });
  Object.assign(t, {
    'radius-switch': pill,
    'radio-on-fill': ui === 'soft' ? 'var(--fs-primary)' : 'var(--fs-input)',
    'radio-on-dot': ui === 'soft' ? 'var(--fs-on-primary)' : 'var(--fs-primary)',
    'range-end-shadow': ui === 'soft' ? 'var(--fs-primary-shadow)' : 'none',
    'event-pad': ui === 'soft' ? '20px' : '8px',
    'tab-gap': ui === 'crisp' ? '4px' : '2px',
    'selected-bar': '2px',
    'check-invalid-width': '1px',
  });
  for (const name of HEIGHTS) t[name] = `${Math.round((parseFloat(t[name]!) * c.density) / 2) * 2}px`;
  t.duration = `${Math.round(parseFloat(t.duration!) * c.motion)}ms`;
  if (high) {
    t['hover-layer'] = String(Math.max(Number(t['hover-layer']), 0.12));
    t['press-layer'] = String(Math.max(Number(t['press-layer']), 0.18));
    t['field-border'] = 'var(--fs-border-strong)';
    t['field-border-bottom'] = 'var(--fs-border-strong)';
    if (t['field-border-width'] === '0px') t['field-border-width'] = '1px';
    t['focus-ring'] = HIGH_FOCUS[ui];
    if (ui === 'clean') t['field-focus'] = '0 0 0 3px var(--fs-ring)';
  }
  for (const [name, value] of Object.entries(t)) if (value === 'none' && COMPOSABLE.test(name)) t[name] = '0 0 #0000';
  return t;
}

/** Focus at high contrast: 3px of solid ring or fg in every style. */
const HIGH_FOCUS: Record<UiName, string> = {
  clean: '0 0 0 3px var(--fs-ring)',
  tonal: '0 0 0 2px var(--fs-bg), 0 0 0 5px var(--fs-ring)',
  crisp: 'inset 0 0 0 1px var(--fs-bg), 0 0 0 3px var(--fs-fg)',
  soft: '0 0 0 2px var(--fs-bg), 0 0 0 5px var(--fs-ring)',
};

interface Helpers {
  readonly rad: (base: number, max: number) => string;
  readonly ring: (base: number, max: number, pad: number) => string;
  readonly pill: string;
  readonly k: (x: number) => string;
  readonly c: UiContext;
}

const STYLE: Record<UiName, (h: Helpers) => Record<string, string>> = {
  clean: ({ rad, ring, pill, k, c }) => ({
    'control-xs': '24px', 'control-sm': '32px', 'control-md': '36px', 'control-lg': '40px',
    'control-pad-xs': '8px', 'control-pad-sm': '12px', 'control-pad-md': '16px', 'control-pad-lg': '24px',
    'control-gap': '8px', 'control-font-size': '14px', 'control-weight': '500', 'control-tracking': '0em', 'control-border-width': '1px',
    'label-size': '14px', 'label-weight': '500', 'icon-size': '16px', 'icon-stroke': '2',
    'radius-control': rad(8, 12), 'radius-field': rad(8, 12), 'radius-card': rad(12, 18), 'radius-popover': rad(8, 12),
    'radius-item': rad(4, 8), 'radius-check': rad(4, 6), 'radius-badge': pill, 'radius-cell': rad(8, 12), 'radius-tab': rad(6, 10),
    'radius-tab-list': ring(6, 10, 3), 'radius-avatar': pill, 'radius-event': rad(4, 6), 'radius-kbd': rad(4, 6), 'radius-tooltip': rad(6, 8),
    'layer-color': 'currentColor', 'hover-layer': '0.08', 'press-layer': '0.14', 'press-shift': '0px',
    'focus-ring': `0 0 0 3px ${alpha(c.ring, 0.45)}`,
    'primary-shadow': `0 1px 2px ${k(0.08)}`, 'primary-hover-shadow': `0 1px 2px ${k(0.08)}`,
    'secondary-bg': 'var(--fs-muted)', 'secondary-fg': 'var(--fs-fg)', 'secondary-border': 'transparent', 'secondary-shadow': 'none',
    'outline-bg': 'var(--fs-bg)', 'outline-border': 'var(--fs-border-strong)', 'outline-shadow': `0 1px 2px ${k(0.06)}`,
    'selected-bg': 'var(--fs-surface-3)', 'selected-fg': 'var(--fs-fg)',
    'field-bg': 'var(--fs-input)', 'field-border': 'var(--fs-border-strong)', 'field-border-bottom': 'var(--fs-border-strong)',
    'field-border-width': '1px', 'field-shadow': `0 1px 2px ${k(0.05)}`, 'field-pad': '12px',
    'field-focus': `0 0 0 3px ${alpha(c.ring, 0.45)}`, 'field-focus-border': 'var(--fs-ring)', 'field-invalid': 'inset 0 0 0 1px var(--fs-danger)',
    'addon-bg': 'var(--fs-muted)',
    'check-size': '16px', 'check-border-width': '1px', 'check-shadow': `0 1px 2px ${k(0.05)}`,
    'switch-w': '32px', 'switch-h': '18px', 'switch-thumb-off': '14px', 'switch-thumb-on': '14px',
    'switch-off-bg': 'var(--fs-border-strong)', 'switch-off-ring': 'none', 'switch-thumb-off-bg': 'var(--fs-bg)', 'switch-thumb-shadow': `0 1px 2px ${k(0.2)}`,
    'item-active-bg': 'var(--fs-surface-3)', 'item-selected-bar': '0px',
    'tab-list-bg': 'var(--fs-muted)', 'tab-list-pad': '3px', 'tab-list-shadow': 'none', 'tab-h': '30px',
    'tab-active-bg': 'var(--fs-bg)', 'tab-active-fg': 'var(--fs-fg)', 'tab-active-shadow': `0 1px 2px ${k(0.1)}`, 'tab-indicator': 'var(--fs-selected-bar)',
    'seg-bg': 'var(--fs-muted)', 'seg-pad': '3px', 'seg-border': 'transparent', 'seg-divider': '0px',
    'seg-active-bg': 'var(--fs-bg)', 'seg-active-fg': 'var(--fs-fg)', 'seg-active-shadow': `0 1px 2px ${k(0.1)}`, 'seg-check': 'none',
    'card-bg': 'var(--fs-bg)', 'card-border-width': '1px', 'card-pad': '20px',
    'elev-card': `0 1px 2px ${k(0.05)}, 0 1px 3px ${k(0.04)}`,
    'elev-popover': `0 0 0 1px ${k(0.02)}, 0 4px 12px ${k(0.08)}, 0 2px 4px ${k(0.05)}`,
    'elev-dialog': `0 16px 40px ${k(0.14)}, 0 4px 10px ${k(0.06)}`, 'pop-bg': 'var(--fs-bg)', 'pop-border-width': '1px',
    'toolbar-bg': 'var(--fs-bg)', 'toolbar-border-width': '1px', 'toolbar-radius': ring(8, 12, 4), 'toolbar-shadow': `0 1px 2px ${k(0.05)}`, 'toolbar-pad': '4px',
    'kbd-bg': 'var(--fs-muted)', 'kbd-border-width': '1px', 'kbd-shadow': 'none',
    'cell-size': '32px', 'today-bg': 'var(--fs-muted)', 'today-fg': 'var(--fs-fg)', 'today-ring': 'none', 'today-dot': '0',
    'range-bg': 'var(--fs-muted)', 'range-fg': 'var(--fs-fg)',
    'event-mix': '16%', 'event-fg': 'var(--fs-fg)', 'event-bar': '3px', 'event-outline': '0px', 'event-dot': 'none', 'event-shadow': 'none',
    'badge-h': '20px', 'badge-pad': '8px', 'badge-font-size': '12px', 'badge-weight': '500', 'avatar-overlap': '-2px',
    duration: '150ms', ease: 'cubic-bezier(0.33, 0, 0.1, 1)',
  }),
  tonal: ({ rad, pill, k, c }) => ({
    'control-xs': '28px', 'control-sm': '32px', 'control-md': '40px', 'control-lg': '48px',
    'control-pad-xs': '12px', 'control-pad-sm': '16px', 'control-pad-md': '24px', 'control-pad-lg': '32px',
    'control-gap': '8px', 'control-font-size': '14px', 'control-weight': '500', 'control-tracking': '0.01em', 'control-border-width': '1px',
    'label-size': '14px', 'label-weight': '500', 'icon-size': '18px', 'icon-stroke': '2',
    'radius-control': pill, 'radius-field': `${rad(8, 12)} ${rad(8, 12)} 0 0`, 'radius-card': rad(16, 24), 'radius-popover': rad(16, 24),
    'radius-item': pill, 'radius-check': rad(2, 4), 'radius-badge': rad(8, 12), 'radius-cell': pill, 'radius-tab': pill,
    'radius-tab-list': pill, 'radius-avatar': pill, 'radius-event': rad(8, 12), 'radius-kbd': rad(6, 8), 'radius-tooltip': rad(4, 6),
    'layer-color': 'currentColor', 'hover-layer': '0.08', 'press-layer': '0.12', 'press-shift': '0px',
    'focus-ring': '0 0 0 2px var(--fs-bg), 0 0 0 5px var(--fs-ring)',
    'primary-shadow': 'none', 'primary-hover-shadow': `0 1px 2px ${k(0.18)}, 0 1px 3px 1px ${k(0.08)}`,
    'secondary-bg': 'var(--fs-primary-subtle)', 'secondary-fg': 'var(--fs-on-primary-subtle)', 'secondary-border': 'transparent', 'secondary-shadow': 'none',
    'outline-bg': 'transparent', 'outline-border': 'var(--fs-border-strong)', 'outline-shadow': 'none',
    'selected-bg': 'var(--fs-primary-subtle)', 'selected-fg': 'var(--fs-on-primary-subtle)',
    'field-bg': 'var(--fs-muted)', 'field-border': 'transparent', 'field-border-bottom': 'var(--fs-muted-fg)',
    'field-border-width': '0 0 1px', 'field-shadow': 'none', 'field-pad': '16px',
    'field-focus': 'inset 0 -1px 0 var(--fs-primary)', 'field-focus-border': 'var(--fs-primary)', 'field-invalid': 'inset 0 -1px 0 var(--fs-danger)',
    'addon-bg': 'transparent',
    'check-size': '18px', 'check-border-width': '2px', 'check-shadow': 'none',
    'switch-w': '44px', 'switch-h': '28px', 'switch-thumb-off': '14px', 'switch-thumb-on': '20px',
    'switch-off-bg': 'var(--fs-muted)', 'switch-off-ring': 'inset 0 0 0 2px var(--fs-muted-fg)', 'switch-thumb-off-bg': 'var(--fs-muted-fg)', 'switch-thumb-shadow': 'none',
    'item-active-bg': alpha(c.fg, 0.08), 'item-selected-bar': '0px',
    'tab-list-bg': 'var(--fs-muted)', 'tab-list-pad': '4px', 'tab-list-shadow': 'none', 'tab-h': '32px',
    'tab-active-bg': 'var(--fs-primary-subtle)', 'tab-active-fg': 'var(--fs-on-primary-subtle)', 'tab-active-shadow': 'none', 'tab-indicator': 'var(--fs-selected-bar)',
    'seg-bg': 'transparent', 'seg-pad': '0px', 'seg-border': 'var(--fs-border-strong)', 'seg-divider': '1px',
    'seg-active-bg': 'var(--fs-primary-subtle)', 'seg-active-fg': 'var(--fs-on-primary-subtle)', 'seg-active-shadow': 'none', 'seg-check': 'inline-flex',
    'card-bg': 'var(--fs-surface-1)', 'card-border-width': '0px', 'card-pad': '16px',
    'elev-card': 'none', 'elev-popover': `0 4px 12px ${k(0.12)}, 0 1px 3px ${k(0.1)}`,
    'elev-dialog': `0 12px 32px ${k(0.18)}, 0 2px 6px ${k(0.1)}`, 'pop-bg': mixOklab(c.primary, c.bg, 0.05), 'pop-border-width': '0px',
    'toolbar-bg': 'var(--fs-muted)', 'toolbar-border-width': '0px', 'toolbar-radius': pill, 'toolbar-shadow': 'none', 'toolbar-pad': '4px',
    'kbd-bg': 'var(--fs-muted)', 'kbd-border-width': '0px', 'kbd-shadow': 'none',
    'cell-size': '40px', 'today-bg': 'transparent', 'today-fg': 'var(--fs-accent)', 'today-ring': 'inset 0 0 0 1px var(--fs-accent)', 'today-dot': '0',
    'range-bg': 'var(--fs-primary-subtle)', 'range-fg': 'var(--fs-on-primary-subtle)',
    'event-mix': '26%', 'event-fg': 'var(--fs-fg)', 'event-bar': '0px', 'event-outline': '0px', 'event-dot': 'none', 'event-shadow': 'none',
    'badge-h': '24px', 'badge-pad': '10px', 'badge-font-size': '12px', 'badge-weight': '500', 'avatar-overlap': '-2px',
    duration: '200ms', ease: 'cubic-bezier(0.2, 0, 0, 1)',
  }),
  crisp: ({ rad, k }) => ({
    'control-xs': '20px', 'control-sm': '24px', 'control-md': '28px', 'control-lg': '32px',
    'control-pad-xs': '4px', 'control-pad-sm': '8px', 'control-pad-md': '12px', 'control-pad-lg': '16px',
    'control-gap': '4px', 'control-font-size': '13px', 'control-weight': '600', 'control-tracking': '0em', 'control-border-width': '1px',
    'label-size': '13px', 'label-weight': '600', 'icon-size': '16px', 'icon-stroke': '1.5',
    'radius-control': rad(2, 4), 'radius-field': rad(2, 4), 'radius-card': rad(4, 6), 'radius-popover': rad(4, 6),
    'radius-item': rad(2, 4), 'radius-check': rad(2, 3), 'radius-badge': rad(2, 4), 'radius-cell': rad(2, 4), 'radius-tab': '0px',
    'radius-tab-list': '0px', 'radius-avatar': rad(4, 6), 'radius-event': rad(2, 4), 'radius-kbd': rad(2, 4), 'radius-tooltip': rad(2, 4),
    'layer-color': 'var(--fs-fg)', 'hover-layer': '0.06', 'press-layer': '0.12', 'press-shift': '0px',
    'focus-ring': 'inset 0 0 0 1px var(--fs-bg), 0 0 0 2px var(--fs-fg)',
    'primary-shadow': 'none', 'primary-hover-shadow': 'none',
    'secondary-bg': 'var(--fs-surface-1)', 'secondary-fg': 'var(--fs-fg)', 'secondary-border': 'var(--fs-border-strong)', 'secondary-shadow': 'none',
    'outline-bg': 'transparent', 'outline-border': 'var(--fs-border-strong)', 'outline-shadow': 'none',
    'selected-bg': 'var(--fs-primary-subtle)', 'selected-fg': 'var(--fs-fg)',
    'field-bg': 'var(--fs-input)', 'field-border': 'var(--fs-border)', 'field-border-bottom': 'var(--fs-muted-fg)',
    'field-border-width': '1px', 'field-shadow': 'none', 'field-pad': '8px',
    'field-focus': 'inset 0 -2px 0 var(--fs-primary)', 'field-focus-border': 'var(--fs-border)', 'field-invalid': 'inset 0 0 0 1px var(--fs-danger)',
    'addon-bg': 'var(--fs-surface-1)',
    'check-size': '16px', 'check-border-width': '1px', 'check-shadow': 'none',
    'switch-w': '36px', 'switch-h': '20px', 'switch-thumb-off': '12px', 'switch-thumb-on': '12px',
    'switch-off-bg': 'var(--fs-bg)', 'switch-off-ring': 'inset 0 0 0 1px var(--fs-muted-fg)', 'switch-thumb-off-bg': 'var(--fs-muted-fg)', 'switch-thumb-shadow': 'none',
    'item-active-bg': 'var(--fs-surface-2)', 'item-selected-bar': '2px',
    'tab-list-bg': 'transparent', 'tab-list-pad': '0px', 'tab-list-shadow': 'inset 0 -1px 0 var(--fs-border)', 'tab-h': '32px',
    'tab-active-bg': 'transparent', 'tab-active-fg': 'var(--fs-fg)', 'tab-active-shadow': 'none', 'tab-indicator': 'var(--fs-selected-bar)',
    'seg-bg': 'var(--fs-bg)', 'seg-pad': '0px', 'seg-border': 'var(--fs-border-strong)', 'seg-divider': '1px',
    'seg-active-bg': 'var(--fs-primary-subtle)', 'seg-active-fg': 'var(--fs-fg)', 'seg-active-shadow': 'none', 'seg-check': 'none',
    'card-bg': 'var(--fs-bg)', 'card-border-width': '1px', 'card-pad': '12px',
    'elev-card': 'none', 'elev-popover': `0 0 2px ${k(0.12)}, 0 8px 16px ${k(0.14)}`,
    'elev-dialog': `0 0 8px ${k(0.12)}, 0 32px 64px ${k(0.14)}`, 'pop-bg': 'var(--fs-bg)', 'pop-border-width': '1px',
    'toolbar-bg': 'var(--fs-surface-1)', 'toolbar-border-width': '1px', 'toolbar-radius': rad(2, 4), 'toolbar-shadow': 'none', 'toolbar-pad': '2px',
    'kbd-bg': 'var(--fs-bg)', 'kbd-border-width': '1px', 'kbd-shadow': 'none',
    'cell-size': '28px', 'today-bg': 'transparent', 'today-fg': 'var(--fs-accent)', 'today-ring': 'inset 0 -2px 0 var(--fs-primary)', 'today-dot': '0',
    'range-bg': 'var(--fs-primary-subtle)', 'range-fg': 'var(--fs-fg)',
    'event-mix': '12%', 'event-fg': 'var(--fs-fg)', 'event-bar': '3px', 'event-outline': '1px', 'event-dot': 'none', 'event-shadow': 'none',
    'badge-h': '18px', 'badge-pad': '6px', 'badge-font-size': '11px', 'badge-weight': '600', 'avatar-overlap': '2px',
    duration: '100ms', ease: 'cubic-bezier(0.33, 0, 0.67, 1)',
  }),
  soft: ({ rad, ring, pill, k, c }) => {
    const lift = `0 0 0 1px ${k(0.04)}, 0 1px 3px ${k(0.12)}`;
    const card = `0 0 0 1px ${k(0.04)}, 0 1px 2px ${k(0.06)}, 0 4px 12px -2px ${k(0.08)}`;
    return {
      'control-xs': '24px', 'control-sm': '32px', 'control-md': '36px', 'control-lg': '44px',
      'control-pad-xs': '8px', 'control-pad-sm': '12px', 'control-pad-md': '16px', 'control-pad-lg': '20px',
      'control-gap': '8px', 'control-font-size': '14px', 'control-weight': '500', 'control-tracking': '0em', 'control-border-width': '0px',
      'label-size': '14px', 'label-weight': '500', 'icon-size': '16px', 'icon-stroke': '1.75',
      'radius-control': rad(10, 14), 'radius-field': rad(10, 14), 'radius-card': rad(16, 22), 'radius-popover': rad(14, 20),
      'radius-item': rad(8, 10), 'radius-check': rad(5, 7), 'radius-badge': pill, 'radius-cell': rad(10, 14), 'radius-tab': rad(8, 12),
      'radius-tab-list': ring(8, 12, 4), 'radius-avatar': pill, 'radius-event': rad(8, 12), 'radius-kbd': rad(5, 7), 'radius-tooltip': rad(8, 12),
      'layer-color': 'currentColor', 'hover-layer': '0.05', 'press-layer': '0.08', 'press-shift': '1px',
      'focus-ring': '0 0 0 2px var(--fs-bg), 0 0 0 4px var(--fs-ring)',
      'primary-shadow': `inset 0 1px 0 #ffffff2e, 0 1px 2px ${alpha(c.primary, 0.45)}, 0 4px 10px -2px ${alpha(c.primary, 0.4)}`,
      'primary-hover-shadow': `inset 0 1px 0 #ffffff2e, 0 2px 4px ${alpha(c.primary, 0.45)}, 0 8px 16px -4px ${alpha(c.primary, 0.45)}`,
      'secondary-bg': c.raised, 'secondary-fg': 'var(--fs-fg)', 'secondary-border': 'transparent',
      'secondary-shadow': `0 0 0 1px ${k(0.05)}, 0 1px 2px ${k(0.08)}, 0 2px 6px -1px ${k(0.06)}`,
      'outline-bg': 'transparent', 'outline-border': 'transparent', 'outline-shadow': 'inset 0 0 0 1px var(--fs-border-strong)',
      'selected-bg': 'var(--fs-primary-subtle)', 'selected-fg': 'var(--fs-on-primary-subtle)',
      'field-bg': 'var(--fs-muted)', 'field-border': 'transparent', 'field-border-bottom': 'transparent',
      'field-border-width': '0px', 'field-shadow': `inset 0 0 0 1px ${k(0.06)}, inset 0 1px 2px ${k(0.08)}`, 'field-pad': '12px',
      'field-focus': `inset 0 0 0 1px var(--fs-ring), 0 0 0 3px ${alpha(c.ring, 0.3)}`, 'field-focus-border': 'transparent',
      'field-invalid': `inset 0 0 0 1px var(--fs-danger), 0 0 0 3px ${alpha(c.danger, 0.2)}`,
      'addon-bg': 'transparent',
      'check-size': '18px', 'check-border-width': '0px', 'check-shadow': `inset 0 0 0 1px ${k(0.16)}, inset 0 1px 2px ${k(0.1)}`,
      'switch-w': '40px', 'switch-h': '24px', 'switch-thumb-off': '20px', 'switch-thumb-on': '20px',
      'switch-off-bg': 'var(--fs-surface-3)', 'switch-off-ring': `inset 0 1px 2px ${k(0.12)}`, 'switch-thumb-off-bg': c.raised,
      'switch-thumb-shadow': `0 0 0 1px ${k(0.04)}, 0 1px 3px ${k(0.2)}`,
      'item-active-bg': 'var(--fs-muted)', 'item-selected-bar': '0px',
      'tab-list-bg': 'var(--fs-muted)', 'tab-list-pad': '4px', 'tab-list-shadow': `inset 0 1px 2px ${k(0.08)}`, 'tab-h': '28px',
      'tab-active-bg': c.raised, 'tab-active-fg': 'var(--fs-fg)', 'tab-active-shadow': lift, 'tab-indicator': 'var(--fs-selected-bar)',
      'seg-bg': 'var(--fs-muted)', 'seg-pad': '4px', 'seg-border': 'transparent', 'seg-divider': '0px',
      'seg-active-bg': c.raised, 'seg-active-fg': 'var(--fs-fg)', 'seg-active-shadow': lift, 'seg-check': 'none',
      'card-bg': c.raised, 'card-border-width': '0px', 'card-pad': '20px',
      'elev-card': card,
      'elev-popover': `0 0 0 1px ${k(0.05)}, 0 4px 8px -2px ${k(0.08)}, 0 12px 28px -6px ${k(0.16)}`,
      'elev-dialog': `0 0 0 1px ${k(0.05)}, 0 8px 16px -4px ${k(0.1)}, 0 24px 56px -12px ${k(0.24)}`, 'pop-bg': c.raised, 'pop-border-width': '0px',
      'toolbar-bg': c.raised, 'toolbar-border-width': '0px', 'toolbar-radius': ring(10, 14, 6), 'toolbar-shadow': card, 'toolbar-pad': '6px',
      'kbd-bg': c.raised, 'kbd-border-width': '0px', 'kbd-shadow': `0 0 0 1px ${k(0.1)}, 0 1px 0 ${k(0.14)}`,
      'cell-size': '36px', 'today-bg': 'transparent', 'today-fg': 'var(--fs-accent)', 'today-ring': 'none', 'today-dot': '1',
      'range-bg': 'var(--fs-primary-subtle)', 'range-fg': 'var(--fs-on-primary-subtle)',
      'event-mix': '0%', 'event-fg': 'var(--fs-fg)', 'event-bar': '0px', 'event-outline': '0px', 'event-dot': 'inline-block',
      'event-shadow': `0 0 0 1px ${k(0.05)}, 0 1px 3px ${k(0.1)}`,
      'badge-h': '22px', 'badge-pad': '8px', 'badge-font-size': '12px', 'badge-weight': '500', 'avatar-overlap': '-2px',
      duration: '200ms', ease: 'cubic-bezier(0.33, 0, 0.1, 1)',
    };
  },
};
