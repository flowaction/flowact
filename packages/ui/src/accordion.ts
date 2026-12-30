export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface AccordionProps {
  /** The open items, one at most unless `multiple`. */
  value?: readonly string[];
  defaultValue?: readonly string[];
  onChange?: (value: string[]) => void;
  multiple?: boolean;
  /** False keeps one item open once any is. */
  collapsible?: boolean;
  disabled?: boolean;
  /** Lines between the items, one box around them, or a card each. */
  variant?: 'line' | 'box' | 'card';
  /** The heading each title is. 3 unless said. */
  headingLevel?: HeadingLevel;
  icon?: 'chevron' | 'plus' | 'none';
  /** After the title unless said. */
  iconPosition?: 'start' | 'end';
  /** Keeps closed panels in the page, so what was typed in them stays. */
  keepMounted?: boolean;
  /** Lets the browser's find in page open a closed panel. */
  hiddenUntilFound?: boolean;
}

export interface AccordionItemProps {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface CollapsibleProps {
  /** The text of the button. */
  label: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  icon?: 'chevron' | 'plus' | 'none';
  iconPosition?: 'start' | 'end';
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
}

/**
 * The behaviour library writes the height it measured to `--accordion-panel-height` and `--collapsible-panel-height`,
 * and marks the first and the last frame with `data-starting-style` and `data-ending-style`. Only these rules read them.
 */
export const ACCORDION_CSS: string =
  '.fs-acc-panel{height:var(--accordion-panel-height,auto);overflow:hidden;transition:height 200ms var(--fs-ease)}.fs-acc-panel.is-single{height:var(--collapsible-panel-height,auto)}.fs-acc-panel:is([data-starting-style],[data-ending-style]){height:0}.fs-acc-panel[hidden]:not([hidden="until-found"]){display:none}' +
  '@media (prefers-reduced-motion:reduce){.fs-acc-panel,.fs-acc-icon{transition:none}}' +
  '.fs-acc,.fs-collapsible{box-sizing:border-box;width:100%;min-width:0;color:var(--fs-fg);font-size:14px;line-height:1.5}.fs-acc-item{--_pad:4px;border-block-end:1px solid var(--fs-border)}.fs-collapsible{--_pad:4px}' +
  '.fs-acc-head{margin:0;font:inherit}.fs-acc-trigger{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;margin:0;padding:12px var(--_pad);border:0;border-radius:var(--fs-radius-control);background:none;color:inherit;font:inherit;font-weight:500;text-align:start;cursor:pointer;outline:none}.fs-collapsible > .fs-acc-trigger{padding-block:8px}' +
  '.fs-acc-trigger:hover > .fs-acc-title{text-decoration:underline;text-underline-offset:3px}.fs-acc-trigger:focus-visible{box-shadow:var(--fs-focus-ring)}.fs-acc-trigger[aria-disabled="true"]{cursor:default}.fs-acc-trigger[aria-disabled="true"] > .fs-acc-title{text-decoration:none}.is-disabled > .fs-acc-trigger,.is-disabled > .fs-acc-head > .fs-acc-trigger{opacity:.5;cursor:not-allowed}' +
  '.fs-acc-title{flex:1;min-width:0}.fs-acc-icon{display:inline-flex;flex:none;color:var(--fs-muted-fg);transition:rotate var(--fs-duration) var(--fs-ease)}.fs-acc-icon.is-start{order:-1}.fs-acc-trigger[aria-expanded="true"] > .fs-acc-icon.is-turn{rotate:180deg}.fs-acc-trigger[aria-expanded="true"] > .is-closed,.fs-acc-trigger[aria-expanded="false"] > .is-open{display:none}' +
  '.fs-acc-body{padding:2px var(--_pad) 14px;color:var(--fs-muted-fg)}' +
  '.fs-acc-box{border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-card-bg);overflow:clip}.fs-acc-box > .fs-acc-item,.fs-acc-card > .fs-acc-item{--_pad:14px}.fs-acc-box > .fs-acc-item:last-child{border-block-end:0}.fs-acc-box .fs-acc-trigger:focus-visible{box-shadow:none;outline:2px solid var(--fs-ring);outline-offset:-2px}' +
  '.fs-acc-card{display:grid;gap:8px}.fs-acc-card > .fs-acc-item{border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-card-bg)}';

export const accordionClass = (variant: AccordionProps['variant']): string => (variant === 'box' || variant === 'card' ? `fs-acc fs-acc-${variant}` : 'fs-acc');

/** The marks a trigger draws: which icon, and its classes. The rules show the right one through `aria-expanded`. */
export function triggerIcons(icon: AccordionProps['icon'], position: AccordionProps['iconPosition']): readonly { readonly name: 'chevron' | 'plus' | 'minus'; readonly class: string }[] {
  const base = position === 'start' ? 'fs-acc-icon is-start' : 'fs-acc-icon';
  if (icon === 'none') return [];
  if (icon === 'plus') return [{ name: 'plus', class: `${base} is-closed` }, { name: 'minus', class: `${base} is-open` }];
  return [{ name: 'chevron', class: `${base} is-turn` }];
}
