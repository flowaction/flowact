'use client';

import { useMessages } from '@flowact/react/language';
import type { PaginationProps } from '@flowact/ui';
import { adoptWith, goPage, mountNext, mountPrevious, PAGE_CLASS, pageCountOf, pageLook, PAGINATION_CSS, PAGINATION_MESSAGES, pressPages } from '@flowact/ui/internal';
import { Pagination as Root, PaginationEllipsis, PaginationFirst, PaginationItem, PaginationLast, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/react/pagination';
import type { ComponentPropsWithoutRef, ElementType, MouseEvent } from 'react';
import { createElement } from './compat.ts';

const adopt = adoptWith(PAGINATION_CSS);
type Native = Omit<ComponentPropsWithoutRef<'nav'>, keyof PaginationProps | 'children' | 'onChange'>;

interface Slots {
  /** A router's link, for every page that has an address. */
  linkAs?: ElementType;
}

export function Pagination({ page, defaultPage, onPageChange, total, pageSize, pageCount, siblings, boundaries, showEnds, iconOnly, getHref, onNavigate, linkAs, size, disabled, messages: said, className, ...native }: PaginationProps & Slots & { onPageChange?: (page: number) => void } & Native) {
  const messages = useMessages('pagination', said);
  const texts = { ...PAGINATION_MESSAGES, ...messages };
  const count = pageCountOf({ ...(pageCount !== undefined && { pageCount }), ...(total !== undefined && { total }), ...(pageSize !== undefined && { pageSize }) });
  const step = (icon: boolean) => ({ ...pageLook(size, icon), className: icon ? PAGE_CLASS : `${PAGE_CLASS} fs-page-step` });
  // A step that leads nowhere has no address, and stays an `a`.
  const link = getHref && linkAs ? { render: (props: { href?: string }) => createElement(props.href === undefined ? 'a' : linkAs, props) } : {};
  return (
    <Root
      aria-label={texts.label}
      {...(native as object)}
      className={className ? `fs-pages ${className}` : 'fs-pages'}
      pageCount={count}
      siblings={siblings ?? 1}
      boundaries={boundaries ?? 1}
      disabled={disabled ?? false}
      {...(page !== undefined && { page })}
      {...(defaultPage !== undefined && { defaultPage })}
      {...(getHref && { getHref })}
      onPageChange={(next: number, { event }: { event?: Event | undefined }) => {
        goPage(next, event, onNavigate);
        onPageChange?.(next);
      }}
    >
      {({ page: current }) => (
        <>
          <PaginationList className="fs-pages-list" onClick={(event: MouseEvent) => pressPages(event.nativeEvent, current, onNavigate)}>
            {({ items }) => (
              <>
                {showEnds && (
                  <PaginationItem key="first">
                    <PaginationFirst {...step(true)} {...link} aria-label={texts.first}>
                      <span className="fs-page-end">
                        <span ref={mountPrevious} />
                        <span ref={mountPrevious} />
                      </span>
                    </PaginationFirst>
                  </PaginationItem>
                )}
                <PaginationItem key="previous">
                  <PaginationPrevious {...step(iconOnly === true)} {...link} aria-label={texts.previous}>
                    <span ref={mountPrevious} />
                    {!iconOnly && <span className="fs-page-text">{texts.previousText}</span>}
                  </PaginationPrevious>
                </PaginationItem>
                {items.map((item) => (
                  <PaginationItem key={item}>
                    {typeof item === 'number' ? (
                      <PaginationLink {...pageLook(size, false)} {...link} className={PAGE_CLASS} page={item} aria-label={texts.page(item)}>
                        {item}
                      </PaginationLink>
                    ) : (
                      <PaginationEllipsis className="fs-page-gap">…</PaginationEllipsis>
                    )}
                  </PaginationItem>
                ))}
                <PaginationItem key="next">
                  <PaginationNext {...step(iconOnly === true)} {...link} aria-label={texts.next}>
                    {!iconOnly && <span className="fs-page-text">{texts.nextText}</span>}
                    <span ref={mountNext} />
                  </PaginationNext>
                </PaginationItem>
                {showEnds && (
                  <PaginationItem key="last">
                    <PaginationLast {...step(true)} {...link} aria-label={texts.last}>
                      <span className="fs-page-end">
                        <span ref={mountNext} />
                        <span ref={mountNext} />
                      </span>
                    </PaginationLast>
                  </PaginationItem>
                )}
              </>
            )}
          </PaginationList>
          <span className="fs-pages-status" role="status" ref={adopt}>
            {texts.status(current, count)}
          </span>
        </>
      )}
    </Root>
  );
}
