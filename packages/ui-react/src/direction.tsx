'use client';

import type { Dir, DirectionProps } from '@flowact/ui';
import { adoptWith, DIRECTION_CSS, pageDir, watchPageDir } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, createContext, useContext, useSyncExternalStore } from 'react';

const Context = createContext<Dir | undefined>(undefined);
const server = (): Dir => 'ltr';
const adopt = adoptWith(DIRECTION_CSS);

/** The direction of the nearest `Direction` that names one, else the page's. */
export function useDirection(): Dir {
  const page = useSyncExternalStore(watchPageDir, pageDir, server);
  return useContext(Context) ?? page;
}

/** Sets the writing direction of a part of the page, popups included. */
export function Direction({ dir, className, children, ...rest }: DirectionProps & Omit<ComponentPropsWithRef<'div'>, 'dir' | 'ref'>) {
  const around = useContext(Context);
  return (
    <div {...rest} dir={dir} className={className ? `fs-direction ${className}` : 'fs-direction'} ref={adopt}>
      <Context value={dir ?? around}>{children}</Context>
    </div>
  );
}
