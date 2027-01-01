'use client';

import { useMessages } from '@flowact/react/language';
import type { TableOfContentsProps } from '@flowact/ui';
import { CONTENTS_CLASS as CLASS, CONTENTS_LABEL, CONTENTS_START, contentsAttrs, mountContents, pressContents } from '@flowact/ui/internal';
import { type ComponentPropsWithoutRef, useEffect, useRef, useState } from 'react';

type Native = Omit<ComponentPropsWithoutRef<'nav'>, keyof TableOfContentsProps | 'children'> & { [data: `data-${string}`]: unknown };

/** Links to the headings of a long page, with the one the reader is at marked. */
export function TableOfContents({ target, headings, items, offset, label, onNavigate, className, ...rest }: TableOfContentsProps & Native) {
  const words = useMessages('labels', undefined);
  const nav = useRef<HTMLElement>(null);
  const handle = useRef<ReturnType<typeof mountContents>>(undefined);
  const latest = useRef({ target, headings, items, offset });
  latest.current = { target, headings, items, offset };
  const [state, setState] = useState(CONTENTS_START);
  useEffect(() => {
    handle.current = mountContents(nav.current as HTMLElement, () => latest.current, setState);
    return () => handle.current?.stop();
  }, []);
  useEffect(() => handle.current?.update(), [target, headings, items, offset]);
  const rows = items ?? state.items;
  return (
    <nav {...rest} aria-label={label ?? words?.contents ?? CONTENTS_LABEL} hidden={!rows.length} className={className ? `${CLASS.root} ${className}` : CLASS.root} ref={nav}>
      <ul className={CLASS.list}>
        {rows.map((item) => (
          <li key={item.id}>
            <a {...contentsAttrs(item, state.current)} className={CLASS.link} onClick={(event) => pressContents(item.id, event.nativeEvent, onNavigate, (id) => handle.current?.press(id))}>
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
