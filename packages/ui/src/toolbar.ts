import { TABS_CSS } from '@flowact/ui-css';
import { BUTTON_CSS } from './button.ts';
import { INPUT_CSS } from './input.ts';
import { buttonLook } from './parts.ts';
import type { Attrs, ButtonProps } from './types.ts';

/** Controls that share one tab stop. The arrow keys go from one to the next. */
export interface ToolbarProps {
  /** The accessible name. */
  label: string;
  orientation?: 'horizontal' | 'vertical';
  /** Whether the arrow keys go from the last control to the first. True unless said. */
  loop?: boolean;
  disabled?: boolean;
  /** `box` draws a surface, as the views of this product do. `plain` draws nothing around the controls. */
  variant?: 'box' | 'plain';
}

/** A button of the toolbar. Turned off, it still takes focus, so a tooltip can say why. */
export interface ToolbarButtonProps extends Omit<ButtonProps, 'type'> {
  /** The accessible name of a button that is only an icon. */
  label?: string;
}

export interface ToolbarGroupProps {
  label?: string;
  disabled?: boolean;
}

export const TOOLBAR_CLASS = { root: 'fs-toolbar fs-tools', group: 'fs-tools-group', separator: 'fs-tools-sep', input: 'fs-field fs-input fs-tools-input', link: 'fs-btn' } as const;

export const TOOLBAR_STYLE: readonly string[] = [
  TABS_CSS,
  BUTTON_CSS,
  INPUT_CSS,
  '.fs-tools{box-sizing:border-box;flex-wrap:wrap;min-width:0}.fs-tools[data-variant="plain"]{width:auto;padding:0;border:0;background:none;box-shadow:none}.fs-tools[aria-orientation="vertical"]{flex-direction:column;align-items:stretch;width:max-content}' +
    '.fs-tools-group{display:flex;align-items:center;gap:inherit}.fs-tools[aria-orientation="vertical"] > .fs-tools-group{flex-direction:column;align-items:stretch}' +
    '.fs-tools-sep{flex:none;align-self:center;width:1px;height:16px;margin:0 4px;background:var(--fs-border)}.fs-tools-sep[aria-orientation="horizontal"]{width:auto;height:1px;align-self:stretch;margin:4px 0}' +
    '.fs-tools-input{width:160px;height:var(--fs-control-sm)}.fs-tools > .fs-btn:is([aria-expanded="true"]){--_bg:var(--fs-item-active-bg)}@media (forced-colors:active){.fs-tools-sep{background:CanvasText}}',
];

export const toolbarAttrs = (props: Pick<ToolbarProps, 'label' | 'variant'>): Attrs => ({ 'aria-label': props.label, 'data-variant': props.variant });
/** The quiet look every control of a toolbar has unless the app says otherwise. */
export const toolLook = <P extends Pick<ButtonProps, 'variant' | 'size'>>(props: P): P & Required<Pick<ButtonProps, 'variant' | 'size'>> => ({ ...props, variant: props.variant ?? 'ghost', size: props.size ?? 'sm' });
export const toolLinkAttrs = (props: Pick<ButtonProps, 'variant' | 'size'>): Attrs => buttonLook(toolLook(props));
