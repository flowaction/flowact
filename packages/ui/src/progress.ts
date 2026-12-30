// A progress bar on the native element: the browser gives the role, the range and the state without an end.
import type { Attrs, Tone } from './types.ts';

export interface ProgressProps {
  /** What is progressing. The accessible name, and the text above the bar unless `hideLabel`. */
  label: string;
  /** Null while the end is unknown. */
  value: number | null;
  /** Default: 100. */
  max?: number;
  tone?: Tone;
  size?: 'sm' | 'md';
  hideLabel?: boolean;
  /** Shows the value text beside the label. */
  showValue?: boolean;
  /** The value text on screen and in a screen reader. Default: a percentage, and none while the end is unknown. */
  formatValue?: (value: number | null, max: number) => string;
}

export interface ProgressView {
  /** For the native `progress` element. */
  readonly bar: Attrs;
  readonly text: string;
  /** Whether the line above the bar shows. It repeats what the bar says, so it is hidden from screen readers. */
  readonly head: boolean;
}

export function progressView(props: ProgressProps): ProgressView {
  const max = props.max !== undefined && props.max > 0 ? props.max : 100;
  const value = props.value == null || Number.isNaN(props.value) ? null : Math.min(Math.max(props.value, 0), max);
  const text = props.formatValue ? props.formatValue(value, max) : value === null ? '' : `${Math.round((value / max) * 100)}%`;
  return {
    bar: { max: String(max), value: value === null ? undefined : String(value), 'aria-label': props.label, 'aria-valuetext': text || undefined, 'data-tone': props.tone, 'data-size': props.size === 'sm' ? 'sm' : undefined },
    text,
    head: props.hideLabel !== true || props.showValue === true,
  };
}

export const PROGRESS_CSS: string =
  '.fs-progress{display:grid;gap:6px;min-width:0;width:100%;color:var(--fs-fg);font-size:13px}.fs-progress-head{display:flex;justify-content:space-between;gap:12px;line-height:1.3}.fs-progress-head > :first-child{font-weight:500}.fs-progress-value{margin-inline-start:auto;color:var(--fs-muted-fg);font-variant-numeric:tabular-nums}' +
  '.fs-progress-bar{--_t:var(--fs-primary);appearance:none;display:block;box-sizing:border-box;width:100%;height:8px;border:0;border-radius:99px;background:var(--fs-muted);box-shadow:inset 0 0 0 1px var(--fs-border);overflow:hidden}.fs-progress-bar[data-size="sm"]{height:4px}' +
  '.fs-progress-bar::-webkit-progress-bar{background:none}.fs-progress-bar::-webkit-progress-value{border-radius:99px;background:var(--_t);transition:inline-size 200ms var(--fs-ease)}.fs-progress-bar::-moz-progress-bar{border-radius:99px;background:var(--_t)}' +
  (['success', 'warning', 'danger', 'info'] as const).map((t) => `.fs-progress-bar[data-tone="${t}"]{--_t:var(--fs-${t})}`).join('') +
  // On the element, not on a vendor part: WebKit does not animate those.
  '.fs-progress-bar:indeterminate{background:linear-gradient(var(--_t),var(--_t)) 0 0/40% 100% no-repeat var(--fs-muted);animation:fs-progress 1.4s ease-in-out infinite alternate}.fs-progress-bar:indeterminate::-moz-progress-bar{background:none}@keyframes fs-progress{to{background-position-x:100%}}' +
  '@media (prefers-reduced-motion:reduce){.fs-progress-bar:indeterminate{animation:none;background-size:100% 100%;background-image:repeating-linear-gradient(135deg,var(--_t) 0 6px,transparent 6px 12px)}.fs-progress-bar::-webkit-progress-value{transition:none}}' +
  '@media (forced-colors:active){.fs-progress-bar{forced-color-adjust:none;--_t:Highlight;background-color:Canvas;box-shadow:inset 0 0 0 1px CanvasText}}';
