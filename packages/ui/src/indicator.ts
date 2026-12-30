import { VisuallyHiddenPart } from './parts.ts';
import type { Attrs, Tone } from './types.ts';

export interface IndicatorProps {
  /** What the mark means, read out after the content: `3 unread messages`. */
  label: string;
  /** A number or a short word. Left out, the mark is a dot. */
  count?: number | string;
  /** A number above it shows as `99+`. 99 unless said. */
  max?: number;
  /** Shows the mark for a count of 0 as well. */
  showZero?: boolean;
  tone?: Tone;
  size?: 'sm' | 'md';
  placement?: 'top-end' | 'top-start' | 'bottom-end' | 'bottom-start';
  /** `circle` moves the mark onto the edge of a round content, an avatar for instance. */
  shape?: 'square' | 'circle';
  /** False takes the mark and its text away and keeps the content. */
  visible?: boolean;
}

export interface IndicatorView {
  readonly shown: boolean;
  /** Empty for a dot. */
  readonly text: string;
  readonly attrs: Attrs;
}

export function indicatorView(props: Omit<IndicatorProps, 'label'>): IndicatorView {
  const { count, max = 99 } = props;
  const text = count === undefined ? '' : typeof count === 'number' && count > max ? `${max}+` : String(count);
  return {
    shown: props.visible !== false && (String(count) !== '0' || props.showZero === true),
    text,
    attrs: { 'data-tone': props.tone, 'data-size': props.size === 'sm' ? 'sm' : undefined, 'data-placement': props.placement === 'top-end' ? undefined : props.placement, 'data-shape': props.shape === 'circle' ? 'circle' : undefined },
  };
}

const OWN_CSS =
  '.fs-indicator{position:relative;display:inline-flex;flex:none;vertical-align:middle}' +
  '.fs-indicator-mark{--_t:var(--fs-danger);--_on:var(--fs-on-danger);--_in:0%;position:absolute;z-index:1;inset-block-start:var(--_in);inset-inline-end:var(--_in);translate:50% -50%;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:var(--_t);color:var(--_on);box-shadow:0 0 0 2px var(--fs-card-bg,var(--fs-bg));font-size:11px;font-weight:600;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums;pointer-events:none}.fs-indicator-mark:dir(rtl){translate:-50% -50%}' +
  '.fs-indicator-mark[data-size="sm"]{min-width:14px;height:14px;padding:0 3px;font-size:9px}.fs-indicator-mark:empty{min-width:0;width:10px;height:10px;padding:0}.fs-indicator-mark[data-size="sm"]:empty{width:7px;height:7px}.fs-indicator-mark[data-shape="circle"]{--_in:14.6%}' +
  '.fs-indicator-mark[data-placement$="start"]{inset-inline:var(--_in) auto;translate:-50% -50%}.fs-indicator-mark[data-placement$="start"]:dir(rtl){translate:50% -50%}.fs-indicator-mark[data-placement="bottom-end"]{inset-block:auto var(--_in);translate:50% 50%}.fs-indicator-mark[data-placement="bottom-end"]:dir(rtl){translate:-50% 50%}.fs-indicator-mark[data-placement="bottom-start"]{inset-block:auto var(--_in);translate:-50% 50%}.fs-indicator-mark[data-placement="bottom-start"]:dir(rtl){translate:50% 50%}' +
  '.fs-indicator-mark[data-tone="primary"]{--_t:var(--fs-primary);--_on:var(--fs-on-primary)}' +
  // The plain tones are light, so they are darkened under white text, as in a solid badge.
  (['success', 'warning', 'info'] as const).map((t) => `.fs-indicator-mark[data-tone="${t}"]{--_t:color-mix(in oklab,var(--fs-${t}) 60%,#000);--_on:#fff}.fs-indicator-mark[data-tone="${t}"]:empty{--_t:var(--fs-${t})}`).join('') +
  '@media (forced-colors:active){.fs-indicator-mark{forced-color-adjust:none;background:Highlight;color:HighlightText;box-shadow:0 0 0 2px Canvas}}';

export const INDICATOR_STYLE: readonly string[] = [...VisuallyHiddenPart.css, OWN_CSS];
