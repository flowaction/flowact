import { FIELD_CSS } from '@flowact/ui-css';

export interface SliderMark {
  readonly value: number;
  readonly label?: string;
}
export interface SliderMessages {
  /** The names of the two ends of a range. */
  start: string;
  end: string;
}
export const SLIDER_MESSAGES: SliderMessages = { start: 'Minimum', end: 'Maximum' };

/** One number, or one per thumb: `[20, 80]` is a range. */
export type SliderValue = number | readonly number[];

export interface SliderProps {
  /** A slider always has a value. `min` unless said. */
  value?: SliderValue;
  defaultValue?: SliderValue;
  /** 0 and 100 unless said. */
  min?: number;
  max?: number;
  step?: number;
  /** What Page Up, Page Down and Shift with an arrow move by. Ten steps unless said. */
  largeStep?: number;
  /** How many steps the thumbs of a range stay apart. */
  minStepsBetween?: number;
  orientation?: 'horizontal' | 'vertical';
  marks?: readonly (number | SliderMark)[];
  /** `text` writes the value above the track, `thumb` over the thumb while it is used, `always` over the thumb all the time. */
  valueLabel?: 'none' | 'text' | 'thumb' | 'always';
  /** The value as text, on screen and in a screen reader: `Intl.NumberFormat` options or a function. */
  format?: Intl.NumberFormatOptions | ((value: number) => string);
  locale?: string;
  /** The names of the thumbs. Default: `messages` for a range, the name of the slider for one thumb. */
  thumbLabels?: readonly string[];
  size?: 'sm' | 'md';
  /** A range sends its start and its end, both under this name. */
  name?: string;
  form?: string;
  disabled?: boolean;
  readOnly?: boolean;
  messages?: Partial<SliderMessages>;
}

export interface DrawnMark {
  readonly key: number;
  readonly label: string | undefined;
  readonly at: string;
}
/** The marks that are on the track, with where each one goes. */
export function sliderMarks(props: Pick<SliderProps, 'marks' | 'min' | 'max'>): DrawnMark[] {
  const min = props.min ?? 0;
  const span = (props.max ?? 100) - min;
  return (props.marks ?? []).flatMap((mark) => {
    const { value, label } = typeof mark === 'number' ? { value: mark, label: undefined } : mark;
    const at = ((value - min) / span) * 100;
    return at >= 0 && at <= 100 ? [{ key: value, label, at: `${at}%` }] : [];
  });
}

/** How many thumbs a value has. */
export const thumbsOf = (value: SliderValue | undefined): number[] => (typeof value === 'object' ? value.map((_, i) => i) : [0]);
/** Undefined leaves the thumb to the name of the slider. */
export function thumbLabel(props: Pick<SliderProps, 'thumbLabels' | 'messages'>, index: number, count: number): string | undefined {
  const own = props.thumbLabels?.[index];
  if (own !== undefined || count < 2) return own;
  const words = { ...SLIDER_MESSAGES, ...props.messages };
  return index === 0 ? words.start : index === count - 1 ? words.end : String(index + 1);
}
/** The library joins the texts of a range with this. */
export const thumbText = (text: string, index: number): string => text.split(' – ')[index] ?? text;
/** What a range sends: the library puts both numbers in one text. */
export const sliderEntries = (input: HTMLInputElement): string[] | undefined => (input.type === 'hidden' ? input.value.split('/') : undefined);

const UP = '.fs-slider[data-orientation="vertical"]';
export const SLIDER_CSS =
  FIELD_CSS +
  '.fs-slider{--_thumb:18px;--_track:6px;display:grid;gap:4px;min-width:0;width:100%;color:var(--fs-fg);font-size:var(--fs-control-font-size)}.fs-slider[data-size="sm"]{--_thumb:14px;--_track:4px}' +
  // `data-` attributes of the library: the axis and whether it is off. Nothing in ARIA says either on the root.
  '.fs-slider[data-disabled]{opacity:.5}.fs-slider-value{justify-self:end;color:var(--fs-muted-fg);font-size:13px;line-height:1.3;font-variant-numeric:tabular-nums}' +
  '.fs-slider-control{display:flex;align-items:center;min-height:24px;padding-inline:calc(var(--_thumb) / 2);cursor:pointer}.fs-slider[data-disabled] .fs-slider-control{cursor:not-allowed}.fs-slider:has(.fs-slider-mark > span) > .fs-slider-control{padding-block-end:20px}' +
  '.fs-slider-track{flex:1;height:var(--_track);border-radius:99px;background:var(--fs-muted);box-shadow:inset 0 0 0 1px var(--fs-border-strong)}.fs-slider-fill{border-radius:inherit;background:var(--fs-primary)}' +
  '.fs-slider-thumb{--_ring:0 0 #0000;box-sizing:border-box;width:var(--_thumb);height:var(--_thumb);border:2px solid var(--fs-primary);border-radius:50%;background:var(--fs-bg);box-shadow:var(--_ring),0 1px 2px rgb(0 0 0/.2);cursor:grab;transition:box-shadow var(--fs-duration) var(--fs-ease)}.fs-slider-thumb::before{content:"";position:absolute;inset:-6px;border-radius:50%}.fs-slider-thumb:has(:focus-visible){--_ring:var(--fs-focus-ring)}.fs-slider[data-dragging] .fs-slider-thumb{cursor:grabbing}.fs-slider[data-disabled] .fs-slider-thumb{cursor:not-allowed}' +
  '.fs-slider:has([aria-invalid="true"]) .fs-slider-fill,.fs-slider[aria-invalid="true"] .fs-slider-fill{background:var(--fs-danger)}.fs-slider:has([aria-invalid="true"]) .fs-slider-thumb,.fs-slider[aria-invalid="true"] .fs-slider-thumb{border-color:var(--fs-danger)}' +
  '.fs-slider-mark{position:absolute;inset-inline-start:var(--at);inset-block-start:50%;width:0;height:0}.fs-slider-mark::before{content:"";position:absolute;inset:-4px;border-radius:50%;box-sizing:border-box;border:2px solid var(--fs-bg);background:var(--fs-border-strong)}.fs-slider-mark > span{position:absolute;inset-block-start:12px;inset-inline-start:0;transform:translateX(-50%);color:var(--fs-muted-fg);font-size:12px;line-height:1.3;white-space:nowrap;user-select:none}.fs-slider-mark > span:dir(rtl){transform:translateX(50%)}' +
  '.fs-slider-bubble{position:absolute;inset-block-end:calc(100% + 6px);left:50%;transform:translateX(-50%);padding:4px 6px;border-radius:var(--fs-radius-tooltip);background:var(--fs-fg);color:var(--fs-bg);font-size:12px;font-weight:500;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums;pointer-events:none}' +
  '.fs-slider[data-value="always"]{padding-block-start:20px}.fs-slider[data-value="thumb"] .fs-slider-thumb:not(:hover,:has(:focus-visible),[data-dragging]) > .fs-slider-bubble{opacity:0}' +
  `${UP}{width:max-content;justify-items:center}${UP} > .fs-slider-value{justify-self:center}${UP} > .fs-slider-control{flex-direction:column;box-sizing:border-box;height:var(--fs-slider-height,160px);min-height:0;min-width:24px;padding:calc(var(--_thumb) / 2) 0}` +
  `${UP} .fs-slider-track{width:var(--_track);height:auto}${UP} .fs-slider-mark{inset-block:auto var(--at);inset-inline-start:50%}${UP} .fs-slider-mark > span{inset-block-start:0;inset-inline-start:14px;transform:translateY(-50%)}${UP}:has(.fs-slider-mark > span){padding-inline-end:44px}` +
  `${UP} .fs-slider-bubble{inset-block-end:auto;inset-block-start:50%;left:auto;inset-inline-end:calc(100% + 6px);transform:translateY(-50%)}${UP}[data-value="always"]{padding-block-start:0;padding-inline-start:44px}` +
  '@media (forced-colors:active){.fs-slider-track,.fs-slider-fill,.fs-slider-thumb{forced-color-adjust:none}.fs-slider-track{background:Canvas;box-shadow:inset 0 0 0 1px CanvasText}.fs-slider-fill{background:Highlight}.fs-slider-thumb{border-color:Highlight;background:Canvas}.fs-slider-thumb:has(:focus-visible){outline:2px solid Highlight;outline-offset:2px}}';
