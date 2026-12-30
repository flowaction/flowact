import { ACCORDION_CSS } from './accordion.ts';
import { SHIMMER_CSS, TRACE_CSS } from './chat.ts';
import { icon } from './icons.ts';
import { VisuallyHiddenPart, SPINNER_CSS } from './parts.ts';
import { adoptWith } from './style.ts';
import type { Loose } from './types.ts';

export type TraceState = 'pending' | 'running' | 'done' | 'error';

/** The words of the mark before a step, which has only a colour and a shape. */
export type TraceMessages = Record<TraceState, string>;
export const TRACE_MESSAGES: TraceMessages = { pending: 'Not started', running: 'Running', done: 'Done', error: 'Failed' };

export interface TraceStepProps {
  /** What the step does, or did. */
  label: string;
  /** Without one the step is a plain line with a dot. */
  state?: TraceState;
  /** After the label: a count, a file. */
  description?: string;
  /** At the end: how long it took, or when. */
  time?: string;
  /** Instead of the mark of its state, except while it runs: SVG path data on a 24 x 24 box, or trusted SVG markup. */
  icon?: string;
  /** Makes the label a link. For a step without detail. */
  href?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Open while the step runs and closed after, until the reader opens or closes it. */
  autoOpen?: boolean;
  messages?: Partial<TraceMessages>;
}

/** `chosen` is what the reader did, if anything. */
export const traceOpen = (props: Loose<TraceStepProps>, chosen: boolean | undefined): boolean => props.open ?? chosen ?? props.defaultOpen ?? (props.autoOpen === true && props.state === 'running');

export const traceWord = (props: Loose<TraceStepProps>): string => (props.state === undefined ? '' : (props.messages?.[props.state] ?? TRACE_MESSAGES[props.state]));
export const traceStepClass = (state: TraceState | undefined): string => (state === undefined ? 'fs-trace-step' : `fs-trace-step is-${state}`);

const adopt = adoptWith(SPINNER_CSS, ACCORDION_CSS, SHIMMER_CSS, TRACE_CSS, ...VisuallyHiddenPart.css);
const marks = new Map<string, (el: Element | null | undefined) => void>();
/** The mark before a step. */
export function mountTraceMark(state: TraceState | undefined, source: string | undefined): (el: Element | null | undefined) => void {
  const key = `${state} ${source}`;
  let mount = marks.get(key);
  if (!mount)
    marks.set(
      key,
      (mount = (el) => {
        if (!el) return;
        adopt(el);
        const sign = el.ownerDocument.createElement('span');
        sign.className = state === 'running' ? 'fs-spinner' : 'fs-trace-dot';
        if (state === 'running') sign.dataset['size'] = 'sm';
        el.replaceChildren(state !== 'running' && source ? icon(el, 'check', { check: source }) : state === 'done' ? icon(el, 'check') : state === 'error' ? icon(el, 'x') : sign);
      }),
    );
  return mount;
}
