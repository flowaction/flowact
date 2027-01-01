'use client';

import { mountSvg } from '@flowact/ui/internal';
import type { ReactNode } from 'react';

/** The icon of a data item: SVG path data or trusted markup as text, or an element such as an icon component. */
export function ItemIcon({ icon }: { icon: ReactNode }) {
  if (icon === undefined || icon === null || icon === false) return null;
  return typeof icon === 'string' ? <span className="fs-icon fs-icon-slot" aria-hidden="true" ref={mountSvg(icon)} /> : <span className="fs-icon fs-icon-slot" aria-hidden="true">{icon}</span>;
}
