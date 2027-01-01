'use client';

import { useMessages } from '@flowact/react/language';
import { mountChevron, type TraceStepProps } from '@flowact/ui';
import { mountTraceMark, traceOpen, traceStepClass, traceWord, safeHref } from '@flowact/ui/internal';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { type ComponentPropsWithRef, type ReactNode, useState } from 'react';
import { takesRef } from './compat.ts';

type Native = Omit<ComponentPropsWithRef<'li'>, keyof TraceStepProps> & { [data: `data-${string}`]: unknown };

/** A step of a Trace. Children are its detail, a Trace of its own for instance, and make it open and close. */
export const TraceStep = /* @__PURE__ */ takesRef(function TraceStep({ label, state, description, time, icon, href, open, defaultOpen, onOpenChange, autoOpen, messages: said, className, children, ...rest }: TraceStepProps & { children?: ReactNode } & Native) {
  const messages = useMessages('trace', said);
  const [chosen, choose] = useState<boolean>();
  const cls = traceStepClass(state);
  const word = traceWord({ state, messages });
  const text = `fs-trace-label${state === 'running' ? ' fs-shimmer' : ''}`;
  const detail = children !== undefined && children !== null && children !== false;
  const row = (
    <>
      <span className={`fs-trace-mark is-${state}`} ref={mountTraceMark(state, icon)} />
      {href !== undefined && !detail ? (
        <a className={text} href={safeHref(href)}>
          {label}
        </a>
      ) : (
        <span className={text}>{label}</span>
      )}
      {word && <span className="fs-sr">, {word}</span>}
      {description && <span className="fs-trace-desc">{description}</span>}
      {time && <span className="fs-trace-time">{time}</span>}
    </>
  );
  return (
    <li {...rest} className={className ? `${cls} ${className}` : cls}>
      {detail ? (
        <Collapsible
          open={traceOpen({ open, defaultOpen, autoOpen, state }, chosen)}
          onOpenChange={(next) => {
            choose(next);
            onOpenChange?.(next);
          }}
        >
          <CollapsibleTrigger className="fs-trace-row">
            {row}
            <span className="fs-acc-icon" ref={mountChevron} />
          </CollapsibleTrigger>
          <CollapsiblePanel className="fs-acc-panel is-single">
            <div className="fs-trace-detail">{children}</div>
          </CollapsiblePanel>
        </Collapsible>
      ) : (
        <div className="fs-trace-row">{row}</div>
      )}
    </li>
  );
});
