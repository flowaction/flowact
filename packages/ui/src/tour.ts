// Tour: a Popover that goes from one part of the screen to the next, with the rest of the page dimmed around it.
import { activeIn } from '@flowact/dom/internal';
import { STORE_CSS } from './submit.ts';
import { adoptWith } from './style.ts';
import { watchSize } from './size.ts';
import type { FocusTarget, OpenChangeDetails, OpenProps } from './types.ts';
import type { OverlayAlign, OverlayAnchor, OverlaySide } from './popover.ts';

export interface TourStep {
  /** What the step is about: a selector, an element, or a function that finds one. A selector does not reach into a shadow root. Without it, or when nothing is found, the step stands in the middle of the screen. */
  readonly target?: FocusTarget;
  readonly title: string;
  readonly description?: string;
  readonly side?: OverlaySide;
  readonly align?: OverlayAlign;
}
export interface TourMessages {
  previous: string;
  next: string;
  /** The button of the last step. */
  done: string;
  /** The name of the button that leaves the tour. */
  close: string;
  progress: (step: number, count: number) => string;
}
export const TOUR_MESSAGES: TourMessages = { previous: 'Back', next: 'Next', done: 'Done', close: 'Close', progress: (step, count) => `${step} of ${count}` };

export interface TourProps extends OpenProps {
  steps: readonly TourStep[];
  /** The step on screen, from 0, when the app holds it. */
  step?: number;
  defaultStep?: number;
  onStepChange?: (step: number) => void;
  /** Runs when the last step is done, before it closes. Leaving early only closes it. */
  onFinish?: () => void;
  messages?: Partial<TourMessages>;
}

export const TOUR_CLASS = { root: 'fs-tour', foot: 'fs-tour-foot', progress: 'fs-tour-progress' } as const;
const HOLE = 'calc(var(--_x) - 4px) calc(var(--_y) - 4px),calc(var(--_x) - 4px) calc(var(--_y) + var(--_h) + 4px),calc(var(--_x) + var(--_w) + 4px) calc(var(--_y) + var(--_h) + 4px),calc(var(--_x) + var(--_w) + 4px) calc(var(--_y) - 4px),calc(var(--_x) - 4px) calc(var(--_y) - 4px)';
const CSS =
  STORE_CSS +
  '.fs-popover.fs-tour{width:min(340px,calc(100vw - 16px))}.fs-tour-foot{display:flex;align-items:center;gap:8px}.fs-tour-progress{margin-inline-end:auto;color:var(--fs-muted-fg);font-size:12px;font-variant-numeric:tabular-nums}' +
  // The hole is cut out of the backdrop, so nothing stands between the page and the popover.
  `.fs-tour[data-lit]::backdrop{background:rgb(0 0 0/.4);clip-path:polygon(evenodd,0 0,0 100%,100% 100%,100% 0,0 0,${HOLE});transition:clip-path var(--fs-duration) var(--fs-ease)}` +
  '@media (prefers-reduced-motion:reduce){.fs-tour[data-lit]::backdrop{transition:none}}';
const adopt = adoptWith(CSS);

/** The element of a step, looked for when the step shows. */
export function tourTarget(step: TourStep | undefined): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined;
  const { target } = step ?? {};
  const found = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : typeof target === 'function' ? target() : target;
  return found?.isConnected && found.checkVisibility() ? found : undefined;
}

/** The middle of the screen, as something to stand beside. */
const middle: OverlayAnchor = { getBoundingClientRect: () => new DOMRect(innerWidth / 2, innerHeight / 2.5, 0, 0) };

/** What a step stands beside, found again each time it is asked where that is. One for each step, so the same step is the same anchor. */
const anchors = new WeakMap<TourStep, OverlayAnchor>();
const anchorOf = (step: TourStep): OverlayAnchor => {
  const known = anchors.get(step) ?? { getBoundingClientRect: () => (tourTarget(step) ?? (middle as HTMLElement)).getBoundingClientRect() };
  anchors.set(step, known);
  return known;
};
/** A press beside the popover does not end a tour. */
export const tourStays = (open: boolean, details: OpenChangeDetails): boolean => !open && (details.reason === 'outside' || details.reason === 'focus');

/** What a step draws. */
export function tourView(steps: readonly TourStep[], index: number, messages: Partial<TourMessages> | undefined) {
  const words = { ...TOUR_MESSAGES, ...messages };
  const now = Math.max(0, Math.min(index, steps.length - 1));
  const step = steps[now];
  return {
    at: now,
    step,
    words,
    first: now === 0,
    last: now >= steps.length - 1,
    progress: words.progress(now + 1, steps.length),
    anchor: step && anchorOf(step),
  };
}

/** Lights the target of the step the popover is at. `el` is an empty element in its foot, which reads out each next step: focus stays on the button, so nothing else says it. */
export function mountTour(el: HTMLElement): { update(step: TourStep | undefined): void; stop(): void } {
  adopt(el);
  el.className = 'fs-unseen';
  el.setAttribute('role', 'status');
  const root = el.closest<HTMLElement>(`.${TOUR_CLASS.root}`)!;
  const view = el.ownerDocument.defaultView as Window;
  let target: HTMLElement | undefined;
  let shown: TourStep | undefined;
  let unwatch = () => {};
  let frame = 0;
  const draw = () => {
    frame = 0;
    const box = target?.getBoundingClientRect() ?? new DOMRect(-9, -9, 0, 0);
    for (const [name, value] of [['x', box.x], ['y', box.y], ['w', box.width], ['h', box.height]] as const) root.style.setProperty(`--_${name}`, `${value}px`);
    root.dataset['lit'] = '';
  };
  const later = () => void (frame ||= view.requestAnimationFrame(draw));
  view.addEventListener('scroll', later, { capture: true, passive: true });
  view.addEventListener('resize', later);
  return {
    update(step) {
      if (step === shown || (step?.target === shown?.target && step?.title === shown?.title && step?.description === shown?.description)) return;
      const active = activeIn(el);
      // The Back button of the first step is gone, and focus with it.
      if (shown && (active === root || !root.contains(active))) el.parentElement?.querySelector<HTMLElement>('button:last-of-type')?.focus();
      if (shown) el.textContent = [step?.title, step?.description].filter(Boolean).join('. ');
      shown = step;
      target = tourTarget(step);
      unwatch();
      unwatch = target ? watchSize(target, later) : () => {};
      const box = target?.getBoundingClientRect();
      if (box && (box.top < 0 || box.left < 0 || box.bottom > view.innerHeight || box.right > view.innerWidth)) target?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      draw();
    },
    stop() {
      unwatch();
      view.cancelAnimationFrame(frame);
      view.removeEventListener('scroll', later, true);
      view.removeEventListener('resize', later);
    },
  };
}
