'use client';

import type { ProgressProps } from '@flowact/ui';
import { PROGRESS_CSS, progressView, splitControl } from '@flowact/ui/internal';
import type { ComponentPropsWithRef } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof ProgressProps | 'children'>;
const CSS = [PROGRESS_CSS];

export const Progress = /* @__PURE__ */ takesRef(function Progress({ label, value, max, tone, size, hideLabel, showValue, formatValue, className, ref, ...native }: ProgressProps & Native) {
  const { bar, text, head } = progressView({ label, value, ...(max !== undefined && { max }), ...(tone && { tone }), ...(size && { size }), ...(hideLabel && { hideLabel }), ...(showValue && { showValue }), ...(formatValue && { formatValue }) });
  const { control, root } = splitControl(native);
  return (
    <div {...root} className={className ? `fs-progress ${className}` : 'fs-progress'} ref={useAdopt(CSS, ref as never)}>
      {head && (
        <div className="fs-progress-head" aria-hidden="true">
          {!hideLabel && <span>{label}</span>}
          {showValue && <span className="fs-progress-value">{text}</span>}
        </div>
      )}
      <progress {...bar} {...control} className="fs-progress-bar" />
    </div>
  );
});
