import { FIELD_CSS, SURFACE_CSS } from '@flowact/ui-css';
import { mountSvg } from './glyph.ts';
import { INPUT_CSS, type FieldSize } from './input.ts';
import { createStore, fillStore, onReset, STORE_CSS, submitAs } from './submit.ts';

export type ColorPickerFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';
export interface ColorSwatch {
  readonly value: string;
  /** The accessible name. The value unless said. */
  readonly label?: string;
}

export interface ColorPickerMessages {
  /** Names a picker nothing else names, and its button. */
  color: string;
  /** Stands in the button while there is no color. */
  placeholder: string;
  area: string;
  hue: string;
  alpha: string;
  text: string;
  swatches: string;
  eyeDropper: string;
  clear: string;
}
export const COLOR_PICKER_MESSAGES: ColorPickerMessages = {
  color: 'Color',
  placeholder: 'Choose a color',
  area: 'Saturation and brightness',
  hue: 'Hue',
  alpha: 'Opacity',
  text: 'Color value',
  swatches: 'Swatches',
  eyeDropper: 'Pick a color from the screen',
  clear: 'Clear',
};

export interface ColorPickerProps {
  /** Any CSS color. Null for none. */
  value?: string | null;
  defaultValue?: string | null;
  /** How the color is written. `hex` unless said. */
  format?: ColorPickerFormat;
  /** Adds the opacity. */
  alpha?: boolean;
  swatches?: readonly (string | ColorSwatch)[];
  /** Stands open on the page instead of behind a button. */
  inline?: boolean;
  /** A button that takes the color away. */
  clearable?: boolean;
  /** Picks from the screen, in browsers that can. True unless said. */
  eyeDropper?: boolean;
  placeholder?: string;
  size?: FieldSize;
  name?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** Outside a Field, marks the control as wrong. */
  invalid?: boolean;
  messages?: Partial<ColorPickerMessages>;
}

/** What the picker stands on while there is none. It is never sent. Picking this very color would change nothing, so it is one no swatch has. */
export const NO_COLOR = '#fe0000';
/** The space the library writes each format from. */
export const colorFormat = (format: ColorPickerFormat | undefined): 'hex' | 'srgb' | 'hsl' | 'oklch' => (format === 'rgb' ? 'srgb' : (format ?? 'hex'));
export const swatchList = (swatches: ColorPickerProps['swatches']): { value: string; label: string }[] =>
  (swatches ?? []).map((one) => (typeof one === 'string' ? { value: one, label: one } : { value: one.value, label: one.label ?? one.value }));

// Source: https://github.com/lucide-icons/lucide (pipette; ISC)
export const mountPipette = mountSvg('m2 22 1-1h3l9-9M3 21v-3l9-9M15 6l3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3z');

export interface ColorHandle {
  update(): void;
  stop(): void;
}
/** Lets a picker be empty: the library always has a color, so what the browser checks and sends is decided here. */
export function mountColor(root: HTMLElement, read: () => { value: string | null; required: boolean; disabled: boolean; form: string | undefined }, reset: () => void): ColorHandle {
  const store = createStore(root, false, () => root.querySelector<HTMLElement>('button:not(:disabled),[tabindex="0"]')?.focus());
  let last: string | null | undefined;
  const update = () => {
    const { value, required, disabled, form } = read();
    if (value !== last) fillStore(store, value === null ? [] : [value]);
    last = value;
    // `required` may also come from a Field, which puts it on by itself.
    if (required) store.required = true;
    else if (store.dataset['own']) store.required = false;
    if (required) store.dataset['own'] = 'true';
    else delete store.dataset['own'];
    // A Field or a fieldset may turn it off too, and only the library's mark says so.
    const off = disabled || root.hasAttribute('data-disabled');
    store.disabled = off;
    if (off) root.setAttribute('aria-disabled', 'true');
    else root.removeAttribute('aria-disabled');
    if (form === undefined) store.removeAttribute('form');
    else store.setAttribute('form', form);
  };
  update();
  const watch = new MutationObserver(update);
  watch.observe(root, { attributes: true, attributeFilter: ['data-disabled'] });
  const off = [submitAs(root, (input) => (input.type === 'hidden' && read().value === null ? [] : undefined)), onReset(root, () => store.form, reset)];
  return {
    update,
    stop() {
      watch.disconnect();
      for (const one of off) one();
      store.remove();
    },
  };
}

const CHECKS = 'repeating-conic-gradient(var(--fs-border-strong) 0 25%,var(--fs-bg) 0 50%) 0 0/8px 8px';
/** A color over squares, so one that lets light through shows it. */
const PAINT = `background:linear-gradient(var(--color-picker-color),var(--color-picker-color)),${CHECKS}`;
export const COLOR_PICKER_CSS =
  FIELD_CSS +
  SURFACE_CSS +
  INPUT_CSS +
  STORE_CSS +
  '.fs-color{position:relative;display:block;min-width:0;width:100%}.fs-color-field{padding-inline-end:4px}.fs-color-open{flex:1;display:flex;align-items:center;gap:8px;min-width:0;height:100%;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:start;outline:none;cursor:pointer}.fs-color-open:disabled{cursor:not-allowed}.fs-field:has(> .fs-color-open:disabled){opacity:.5}' +
  '.fs-color-open > span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fs-color-none{color:var(--fs-muted-fg)}' +
  `.fs-color-chip{flex:none;box-sizing:border-box;width:20px;height:20px;border-radius:var(--fs-radius-item);box-shadow:inset 0 0 0 1px var(--fs-border-strong);${PAINT}}.fs-color-chip.is-none{background:linear-gradient(135deg,transparent calc(50% - 1px),var(--fs-danger) 0 calc(50% + 1px),transparent 0)}` +
  '.fs-color-panel{box-sizing:border-box;display:grid;align-content:start;gap:12px;width:240px;max-width:100%}.fs-pop.fs-color-panel{padding:12px}' +
  '.fs-color-panel.is-none .fs-input:not(:focus){color:transparent}' +
  // The library writes the backgrounds of the area and the tracks to these variables.
  '.fs-color-area{height:140px;border-radius:var(--fs-radius-field);background:var(--color-area-background);cursor:crosshair}' +
  `.fs-color-track{height:12px;margin-inline:7px;border-radius:99px;cursor:pointer}.fs-color-track::before{content:"";position:absolute;inset:0 -7px;border-radius:99px;background:var(--color-slider-spectrum,var(--color-slider-background)),${CHECKS}}.fs-color-track::after{content:"";position:absolute;inset:-6px -7px}` +
  '.fs-color-thumb{z-index:1;box-sizing:border-box;width:16px;height:16px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px rgb(0 0 0/.45),inset 0 0 0 1px rgb(0 0 0/.2);outline:none;cursor:grab}.fs-color-area > .fs-color-thumb{translate:-50% 50%;background:var(--color-picker-color)}.fs-color-track > .fs-color-thumb{top:50%;translate:-50% -50%}.fs-color-track > .fs-color-thumb:dir(rtl){translate:50% -50%}.fs-color-thumb:focus-visible{outline:2px solid var(--fs-fg);outline-offset:2px}' +
  '.fs-color-row{display:flex;gap:8px}.fs-color-row > .fs-input{flex:1;font-variant-numeric:tabular-nums}.fs-color-row > .fs-btn[data-unsupported]{display:none}' +
  `.fs-color-swatches{display:flex;flex-wrap:wrap;gap:6px}.fs-color-swatch{box-sizing:border-box;width:24px;height:24px;margin:0;padding:0;border:0;border-radius:var(--fs-radius-item);box-shadow:inset 0 0 0 1px var(--fs-border-strong);${PAINT};outline:none;cursor:pointer}.fs-color-swatch[aria-selected="true"]{box-shadow:0 0 0 2px var(--fs-bg),0 0 0 4px var(--fs-primary)}.fs-color-swatch:focus-visible{box-shadow:var(--fs-focus-ring)}.fs-color-swatch[aria-disabled="true"]{cursor:not-allowed}` +
  '.fs-color[data-disabled] > .fs-color-panel{opacity:.5}@media (forced-colors:active){.fs-color-chip,.fs-color-swatch,.fs-color-area,.fs-color-track,.fs-color-thumb{forced-color-adjust:none}.fs-color-swatch:is(:focus-visible,[aria-selected="true"]){outline:2px solid Highlight;outline-offset:2px}}';
