'use client';

import type { Attrs, ProgressCircleProps } from '@flowact/ui';
import { PROGRESS_CIRCLE_CSS, progressCircleView } from '@flowact/ui/internal';
import type { ComponentPropsWithRef } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof ProgressCircleProps> & { [data: `data-${string}`]: unknown };
const CSS = [PROGRESS_CIRCLE_CSS];

const ring = (attrs: Attrs) => {
  const { 'stroke-width': strokeWidth, 'stroke-dasharray': strokeDasharray, 'stroke-linecap': strokeLinecap, ...rest } = attrs;
  return { ...rest, strokeWidth, strokeDasharray, strokeLinecap } as object;
};

/** Children stand in the middle instead of the value text. */
export const ProgressCircle = /* @__PURE__ */ takesRef(function ProgressCircle({ label, value, max, tone, size, thickness, showValue, formatValue, className, ref, children, ...rest }: ProgressCircleProps & Native) {
  const view = progressCircleView({ label, value, ...(max !== undefined && { max }), ...(tone && { tone }), ...(size !== undefined && { size }), ...(thickness !== undefined && { thickness }), ...(formatValue && { formatValue }) });
  const middle = children ?? (showValue ? view.text : null);
  return (
    <div {...rest} {...(view.root as object)} className={className ? `fs-ring ${className}` : 'fs-ring'} ref={useAdopt(CSS, ref as never)}>
      <svg {...(view.svg as object)}>
        <circle className="fs-ring-track" {...ring(view.track)} />
        <circle className="fs-ring-bar" {...ring(view.bar)} />
      </svg>
      {middle !== null && <span className="fs-ring-in">{middle}</span>}
    </div>
  );
});
