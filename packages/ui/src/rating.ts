import type { Loose } from './types.ts';

export interface RatingMessages {
  /** The name of each score, and of the whole rating while it is read only. */
  score: (value: number, max: number, readOnly: boolean) => string;
}
export const RATING_MESSAGES: RatingMessages = { score: (value, max, readOnly) => (readOnly ? `${value} out of ${max} stars` : value === 1 ? '1 star' : `${value} stars`) };

export interface RatingProps {
  /** Null while nobody rated. */
  value?: number | null;
  defaultValue?: number | null;
  /** How many stars there are. 5 unless said. */
  max?: number;
  /** 0.5 makes half stars. Any part of one works. */
  step?: number;
  /** Pressing the chosen star again takes the score away. */
  clearable?: boolean;
  size?: 'sm' | 'md' | 'lg';
  name?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  /** Shows any score, 4.2 too, as one picture. */
  readOnly?: boolean;
  messages?: Partial<RatingMessages>;
}

/**
 * How each score is named, and the attributes left for the element. A read-only rating is one picture, and a name of
 * its own would hide the score, so the picture says both.
 */
export function ratingNames<Rest extends object>(props: Pick<Loose<RatingProps>, 'messages' | 'readOnly'>, rest: Rest): { rest: Rest; score: (value: number, max: number) => string } {
  const say = props.messages?.score ?? RATING_MESSAGES.score;
  const { 'aria-label': name, ...others } = rest as Rest & { 'aria-label'?: string };
  if (!props.readOnly || !name) return { rest, score: (value, max) => say(value, max, props.readOnly === true) };
  return { rest: others as unknown as Rest, score: (value, max) => `${name}, ${say(value, max, true)}` };
}

// Source: https://github.com/lucide-icons/lucide (star; ISC)
export const STAR = 'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z';

export const RATING_CSS =
  '.fs-rating{--fs-icon-size:22px;display:inline-flex;max-width:100%;color:var(--fs-rating-color,var(--fs-warning))}.fs-rating[data-size="sm"]{--fs-icon-size:16px}.fs-rating[data-size="lg"]{--fs-icon-size:30px}' +
  '.fs-rating-star{display:inline-grid;place-items:center;box-sizing:border-box;min-width:24px;min-height:24px;padding:2px;border-radius:var(--fs-radius-item)}.fs-rating-star > .fs-icon{grid-area:1/1}.fs-rating .fs-icon{stroke-width:calc(var(--fs-icon-stroke) * var(--fs-icon-size) / 24)}.fs-rating-off{color:var(--fs-border-strong)}' +
  // `--rating-fill` is how much of the star the score covers, from 0 to 1. The library writes it on each star.
  '.fs-rating-on{--_rest:calc((1 - var(--rating-fill,0)) * 100%);clip-path:inset(-2px var(--_rest) -2px -2px)}.fs-rating-star:has([role="radio"]) > .fs-rating-on{pointer-events:none}.fs-rating-on:dir(rtl){clip-path:inset(-2px -2px -2px var(--_rest))}.fs-rating-on,.fs-rating-on .fs-icon{fill:currentColor}.fs-rating-star:not([data-filled],[data-partial]) > .fs-rating-on{visibility:hidden}' +
  '.fs-rating [role="radio"]{cursor:pointer;outline:none;border-radius:inherit}.fs-rating [role="radio"]:focus-visible{box-shadow:var(--fs-focus-ring)}.fs-rating[aria-disabled="true"],.fs-rating:has([role="radio"]:disabled){opacity:.5}.fs-rating [role="radio"]:disabled{cursor:not-allowed}' +
  '.fs-rating[aria-invalid="true"]{border-radius:var(--fs-radius-item);box-shadow:0 0 0 1px var(--fs-danger)}' +
  '@media (forced-colors:active){.fs-rating{color:Highlight}.fs-rating-off{color:CanvasText}.fs-rating [role="radio"]:focus-visible{outline:2px solid Highlight}}';
