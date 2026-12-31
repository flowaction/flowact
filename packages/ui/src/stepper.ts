// Stepper: the texts and the look. Which step can be reached, the keys and the focus belong to the behaviour library.
import { BUTTON_CSS } from './button.ts';
import { IconPart, VisuallyHiddenPart, SPINNER_CSS } from './parts.ts';
import { mountIcon } from './style.ts';
import type { Attrs } from './types.ts';

/** `Icon` is SVG path data or trusted SVG markup as text, and in each framework package also what it draws with. */
export interface StepItem<Icon = string> {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  /** Instead of the number. */
  readonly icon?: Icon;
  /** Done although it comes after the current step, so people may go past it. Steps before the current one are done without it. */
  readonly completed?: boolean;
  /** Something in the step is wrong. */
  readonly invalid?: boolean;
  readonly optional?: boolean;
  readonly loading?: boolean;
  readonly disabled?: boolean;
}

/** Every word a stepper puts on screen or into the accessibility tree by itself. */
export interface StepperMessages {
  completed: string;
  invalid: string;
  optional: string;
  loading: string;
  previous: string;
  next: string;
}

export const STEPPER_MESSAGES: StepperMessages = { completed: 'Completed', invalid: 'Error', optional: 'Optional', loading: 'Loading', previous: 'Back', next: 'Next' };

export interface StepperProps<Icon = string> {
  items: readonly StepItem<Icon>[];
  /** The accessible name. */
  label: string;
  /** The current step. */
  value?: string | null;
  /** The first step, unless said. */
  defaultValue?: string;
  /** An app that keeps the old value keeps the step, to check its fields first for instance. */
  onChange?: (value: string) => void;
  orientation?: 'horizontal' | 'vertical';
  /** False lets people take the steps in any order. */
  linear?: boolean;
  /** False draws the steps without buttons, for one that only shows how far it is. */
  clickable?: boolean;
  /** Whether the arrow keys go from the last step to the first. True unless said. */
  loop?: boolean;
  size?: 'sm' | 'md' | 'lg';
  /** `bottom` puts the text under the mark, in a horizontal stepper. */
  labelPlacement?: 'end' | 'bottom';
  /** Adds a Back and a Next button under the content. */
  controls?: boolean;
  /** Keeps the content of the other steps in the page, so what was typed in it stays. */
  keepMounted?: boolean;
  messages?: Partial<StepperMessages>;
}

/** The mark of a mistake, so the colour does not speak alone. */
export const mountAlert: (el: Element | null | undefined) => void = mountIcon('alert');

export const stepperClass = (props: Pick<StepperProps, 'orientation' | 'labelPlacement'>): string => (props.orientation === 'vertical' ? 'fs-stepper is-vertical' : props.labelPlacement === 'bottom' ? 'fs-stepper is-below' : 'fs-stepper');
export const stepperAttrs = (props: Pick<StepperProps, 'label' | 'size'>): Attrs => ({ 'aria-label': props.label, 'data-size': props.size === 'md' ? undefined : props.size });
export const stepClass = (item: StepItem<unknown>): string => `fs-step${item.invalid ? ' is-invalid' : ''}${item.invalid || item.loading ? ' is-marked' : ''}`;

/** Said before the label of a step that is pressed by its number, so its name holds what it shows. */
export const stepNumber = (item: StepItem<unknown>, index: number, clickable: boolean | undefined): string | undefined =>
  clickable === false || item.invalid || item.loading || item.icon !== undefined ? undefined : `${index + 1} `;

/** The line under a label, and what only a screen reader hears before it. */
export function stepNote(item: StepItem<unknown>, messages: Partial<StepperMessages> | undefined): { text: string | undefined; spoken: string | undefined } {
  const texts = { ...STEPPER_MESSAGES, ...messages };
  return {
    text: [item.description, item.optional && texts.optional].filter(Boolean).join(' · ') || undefined,
    spoken: item.invalid ? texts.invalid : item.loading ? texts.loading : undefined,
  };
}

const OWN_CSS =
  '.fs-stepper{--_m:28px;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--fs-fg);font-size:14px;line-height:1.35}.fs-stepper[data-size="sm"]{--_m:22px;font-size:13px}.fs-stepper[data-size="lg"]{--_m:36px;font-size:16px}' +
  '.fs-steps{display:flex;gap:8px;min-width:0;margin:0;padding:4px;list-style:none;overflow-x:auto;scrollbar-width:thin}.fs-step{position:relative;flex:1 0 auto;display:flex;align-items:center;gap:8px}.fs-step:last-child{flex-grow:0}' +
  '.fs-step-main{position:relative;display:inline-flex;align-items:center;gap:8px;border-radius:var(--fs-radius-control)}.fs-step-text{display:grid;min-width:0}.fs-step-title{color:var(--fs-muted-fg);font-weight:500}.fs-step-note{color:var(--fs-muted-fg);font-size:12px}' +
  '.fs-step-press{flex:none;display:inline-flex;margin:0;padding:0;border:0;border-radius:50%;background:none;color:inherit;font:inherit;outline:none}button.fs-step-press{cursor:pointer}button.fs-step-press::after{content:"";position:absolute;inset:-4px;border-radius:inherit}button.fs-step-press[aria-disabled="true"]{cursor:not-allowed}.fs-step-press:focus-visible{box-shadow:var(--fs-focus-ring)}button.fs-step-press:not([aria-disabled="true"]):hover > .fs-step-mark{border-color:var(--fs-primary)}' +
  '.fs-step-mark{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:var(--_m);height:var(--_m);border:2px solid var(--fs-border-strong);border-radius:50%;background:var(--fs-bg);color:var(--fs-muted-fg);font-size:.86em;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}.fs-step-mark > span{display:inline-flex}' +
  '.fs-step-line{flex:1;min-width:24px;height:2px;border-radius:1px;background:var(--fs-border)}.fs-step .fs-step-done{display:none}' +
  // The library says that a step is done only through `data-complete`.
  '.fs-step[data-complete] .fs-step-done{display:inline-flex}.fs-step[data-complete]:not(.is-marked) .fs-step-number{display:none}.fs-step[data-complete] > .fs-step-line{background:var(--fs-primary)}.fs-step[data-complete] .fs-step-mark{border-color:var(--fs-primary);background:var(--fs-primary);color:var(--fs-on-primary)}.fs-step[data-complete] .fs-step-title{color:var(--fs-fg)}' +
  '.fs-step:has([aria-current="step"]) .fs-step-title{color:var(--fs-fg);font-weight:600}.fs-step:has([aria-current="step"]) .fs-step-mark{border-color:var(--fs-primary);background:var(--fs-bg);color:var(--fs-accent)}' +
  '.fs-step.is-invalid .fs-step-mark{border-color:var(--fs-danger);background:var(--fs-danger-subtle);color:var(--fs-on-danger-subtle)}.fs-step.is-invalid .fs-step-title{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}' +
  '.fs-step-panel{min-width:0;outline:none}.fs-step-panel[hidden]{display:none}.fs-step-foot{display:flex;flex-wrap:wrap;gap:8px}.fs-step-foot > .fs-btn[aria-disabled="true"]{opacity:.5;cursor:not-allowed}' +
  '.fs-stepper.is-vertical{grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto 1fr;column-gap:24px}.fs-stepper.is-vertical > .fs-steps{grid-area:1/1/3/2;flex-direction:column;gap:4px;overflow:visible}.fs-stepper.is-vertical > :is(.fs-step-panel,.fs-step-foot){grid-column:2}.is-vertical > .fs-steps > .fs-step{flex:none;flex-direction:column;align-items:flex-start;gap:4px}.is-vertical > .fs-steps > .fs-step > .fs-step-line{flex:none;width:2px;min-width:0;height:20px;margin-inline-start:calc(var(--_m) / 2 - 1px)}' +
  '.is-below > .fs-steps{gap:0}.is-below > .fs-steps > .fs-step{flex:1 0 96px;justify-content:center;align-items:flex-start}.is-below > .fs-steps > .fs-step > .fs-step-main{flex-direction:column;text-align:center;justify-items:center}.is-below > .fs-steps > .fs-step > .fs-step-line{position:absolute;inset-block-start:calc(var(--_m) / 2 - 1px);inset-inline-start:calc(50% + var(--_m) / 2 + 6px);width:calc(100% - var(--_m) - 12px);min-width:0}' +
  '@media (forced-colors:active){.fs-step-line,.fs-step[data-complete] .fs-step-mark{forced-color-adjust:none;background:CanvasText;color:Canvas}.fs-step:has([aria-current="step"]) .fs-step-mark{outline:2px solid Highlight;outline-offset:2px}}';

export const STEPPER_STYLE: readonly string[] = [BUTTON_CSS, SPINNER_CSS, ...IconPart.css, ...VisuallyHiddenPart.css, OWN_CSS];
