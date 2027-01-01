'use client';

import type { IndicatorProps } from '@flowact/ui';
import { INDICATOR_STYLE, indicatorView } from '@flowact/ui/internal';
import type { ComponentPropsWithRef } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'span'>, keyof IndicatorProps> & { [data: `data-${string}`]: unknown };

/** The children are what the mark sits on. */
export const Indicator = /* @__PURE__ */ takesRef(function Indicator({ label, count, max, showZero, tone, size, position, shape, visible, className, ref, children, ...rest }: IndicatorProps & Native) {
  const view = indicatorView({ ...(count !== undefined && { count }), ...(max !== undefined && { max }), showZero: showZero === true, ...(tone && { tone }), ...(size && { size }), ...(position && { position }), ...(shape && { shape }), visible: visible !== false });
  return (
    <span {...rest} className={className ? `fs-indicator ${className}` : 'fs-indicator'} ref={useAdopt(INDICATOR_STYLE, ref as never)}>
      {children}
      {view.shown && (
        <>
          <span className="fs-indicator-mark" {...view.attrs} aria-hidden="true">
            {view.text || undefined}
          </span>
          <span className="fs-sr">{label}</span>
        </>
      )}
    </span>
  );
});
