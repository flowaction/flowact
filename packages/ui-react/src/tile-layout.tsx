'use client';

import { useMessages } from '@flowact/react/language';
import type { TileItem, TileLayoutProps, TilePlace } from '@flowact/ui';
import { mountGrip, mountMore, mountTiles, TILE_LAYOUT_CLASS as CLASS, TILE_LAYOUT_MESSAGES, tileHandleAttrs, tileListStyle, tileMenu, tilesOf, tileStyle, type TileLayoutHandle } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, type CSSProperties, type ReactNode, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { IconButton } from './button.tsx';
import { DropdownMenu } from './menu.tsx';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof TileLayoutProps | 'children' | 'ref'>;

/** `children` draws the content of a card from its item. */
export function TileLayout<T extends TileItem>({ items, label, layout: given, defaultLayout, onLayoutChange, columns, rowHeight, readOnly, messages: said, children, className, ...rest }: TileLayoutProps<T> & { children: (item: T) => ReactNode } & Native) {
  const messages = useMessages('tileLayout', said);
  const root = useRef<HTMLDivElement>(null);
  const handle = useRef<TileLayoutHandle>(undefined);
  const [own, setOwn] = useState(defaultLayout);
  // Also when the app keeps the old layout, so the cards go back to it.
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const { layout, cards } = useMemo(() => tilesOf(items, given ?? own, columns), [items, given, own, columns]);
  const onChange = (next: TilePlace[]) => {
    setOwn(next);
    redraw();
    onLayoutChange?.(next);
  };
  const state = { items, layout, columns, readOnly, messages, onChange };
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    handle.current = mountTiles(root.current as HTMLElement, latest.current);
    return () => handle.current?.destroy();
  }, []);
  useEffect(() => handle.current?.update(latest.current));
  return (
    <div {...rest} className={className ? `${CLASS.root} ${className}` : CLASS.root} ref={root}>
      <ul className={CLASS.list} role="list" aria-label={label} style={tileListStyle(columns, rowHeight) as CSSProperties}>
        {cards.map(({ item, place }) => {
          const loose = !readOnly && !item.fixed;
          return (
            <li key={item.id} className={CLASS.tile} data-tile={item.id} style={tileStyle(place) as CSSProperties}>
              <div className={CLASS.head}>
                {loose && (
                  <button type="button" className={CLASS.handle} {...tileHandleAttrs(item, messages)}>
                    <span className="fs-icon-slot" ref={mountGrip} />
                  </button>
                )}
                <div className={CLASS.title}>{item.label}</div>
                {loose && (
                  <DropdownMenu
                    align="end"
                    items={tileMenu(messages, (step) => handle.current?.step(item.id, step))}
                    trigger={
                      <IconButton variant="ghost" size="sm" className={CLASS.menu} label={(messages?.arrange ?? TILE_LAYOUT_MESSAGES.arrange)(item.label)}>
                        <span className="fs-icon fs-icon-slot" ref={mountMore} />
                      </IconButton>
                    }
                  />
                )}
              </div>
              <div className={CLASS.body}>{children(item)}</div>
              {loose && <span className={CLASS.corner} aria-hidden="true" />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
