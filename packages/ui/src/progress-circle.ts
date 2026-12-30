import { progressView, type ProgressProps } from './progress.ts';
import type { Attrs } from './types.ts';

export interface ProgressCircleProps extends Omit<ProgressProps, 'size' | 'hideLabel' | 'showValue' | 'label'> {
  /** What is progressing: the accessible name. */
  label: string;
  /** 24, 40, 64 or 96 pixels across, or a number of pixels. */
  size?: 'sm' | 'md' | 'lg' | 'xl' | number;
  /** Width of the ring in pixels. A tenth of the size unless said. */
  thickness?: number;
  /** Shows the value text in the middle. Content of the app's own takes its place. */
  showValue?: boolean;
}

export interface ProgressCircleView {
  readonly root: Attrs;
  readonly svg: Attrs;
  /** Both rings. */
  readonly track: Attrs;
  readonly bar: Attrs;
  readonly text: string;
}

const SIZES = { sm: 24, md: 40, lg: 64, xl: 96 } as const;

export function progressCircleView(props: ProgressCircleProps): ProgressCircleView {
  const { label, value, max, tone, formatValue, size = 'md' } = props;
  const { bar, text } = progressView({ label, value, ...(max !== undefined && { max }), ...(formatValue && { formatValue }) });
  const px = typeof size === 'number' ? size : SIZES[size];
  const width = props.thickness ?? Math.max(3, Math.round(px / 10));
  const now = bar['value'] as string | undefined;
  const share = now === undefined ? 25 : (Number(now) / Number(bar['max'])) * 100;
  const middle = String(px / 2);
  const ring: Attrs = { cx: middle, cy: middle, r: String((px - width) / 2), 'stroke-width': String(width) };
  return {
    root: { role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(bar['max']), 'aria-valuenow': now, 'aria-valuetext': bar['aria-valuetext'], 'data-tone': tone, 'data-size': typeof size === 'number' ? undefined : size },
    svg: { viewBox: `0 0 ${px} ${px}`, width: String(px), height: String(px), 'aria-hidden': 'true' },
    track: ring,
    // An empty round end would still draw a dot.
    bar: { ...ring, pathLength: '100', 'stroke-dasharray': `${share} 100`, 'stroke-linecap': share > 0 ? 'round' : 'butt', transform: `rotate(-90 ${middle} ${middle})` },
    text,
  };
}

export const PROGRESS_CIRCLE_CSS: string =
  '.fs-ring{--_t:var(--fs-primary);position:relative;display:inline-flex;flex:none;color:var(--fs-fg);font-size:10px;font-weight:600;line-height:1.2;font-variant-numeric:tabular-nums;vertical-align:middle}.fs-ring[data-size="lg"]{font-size:14px}.fs-ring[data-size="xl"]{font-size:18px}.fs-ring > svg{display:block;fill:none}' +
  '.fs-ring-track{stroke:var(--fs-border)}.fs-ring-bar{stroke:var(--_t);transition:stroke-dasharray 200ms var(--fs-ease)}.fs-ring-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}' +
  (['success', 'warning', 'danger', 'info'] as const).map((t) => `.fs-ring[data-tone="${t}"]{--_t:var(--fs-${t})}`).join('') +
  '.fs-ring:not([aria-valuenow]) > svg{animation:fs-ring 1s linear infinite}@keyframes fs-ring{to{rotate:360deg}}@keyframes fs-ring-fade{50%{opacity:.35}}' +
  '@media (prefers-reduced-motion:reduce){.fs-ring:not([aria-valuenow]) > svg{animation:fs-ring-fade 2s ease-in-out infinite}.fs-ring-bar{transition:none}}@media (forced-colors:active){.fs-ring-track{stroke:GrayText}.fs-ring-bar{stroke:Highlight}}';
