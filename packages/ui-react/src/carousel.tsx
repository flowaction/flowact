'use client';

import { useMessages } from '@flowact/react/language';
import type { CarouselProps } from '@flowact/ui';
import { ARROW_CLASS, ARROW_LOOK, CAROUSEL_MESSAGES, CAROUSEL_STYLE, carouselAttrs, carouselClass, carouselRow, mountNext, mountPause, mountPlay, mountPrevious } from '@flowact/ui/internal';
import { Carousel as Root, CarouselContent, CarouselIndicator, CarouselIndicatorGroup, CarouselItem, CarouselNext, CarouselPlayToggle, CarouselPrevious, CarouselViewport } from '@ui-sdk/react/carousel';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof CarouselProps | 'children'> & { [data: `data-${string}`]: unknown };

/** `children` draws one slide from its item. */
export const Carousel = /* @__PURE__ */ takesRef(function Carousel<T>({ items, label, itemLabel, page, defaultPage, onPageChange, perView, step, align, gap, orientation, loop, autoplay, interval, arrows, dots, drag, messages: said, className, ref, children, ...rest }: CarouselProps<T> & Native & { children: (item: T, index: number) => ReactNode }) {
  const messages = useMessages('carousel', said);
  const texts = { ...CAROUSEL_MESSAGES, ...messages };
  const cls = carouselClass(orientation);
  return (
    <Root
      {...(rest as object)}
      {...carouselAttrs({ ...(arrows && { arrows }) })}
      {...({ page, defaultPage } as object)}
      aria-label={label}
      aria-roledescription={texts.carousel}
      className={className ? `${cls} ${className}` : cls}
      orientation={orientation ?? 'horizontal'}
      align={align ?? 'start'}
      slidesPerPage={step ?? 1}
      loop={loop === true}
      drag={drag !== false}
      defaultPlaying={autoplay === true}
      interval={interval ?? 5000}
      onPageChange={(next: number) => onPageChange?.(next)}
      ref={useAdopt(CAROUSEL_STYLE, ref as never)}
    >
      <div className="fs-carousel-stage">
        {autoplay && (
          <CarouselPlayToggle className="fs-btn fs-carousel-play" {...ARROW_LOOK}>
            {({ playing }) => (
              <>
                <span key={playing ? 'pause' : 'play'} className="fs-icon" ref={playing ? mountPause : mountPlay} />
                <span className="fs-sr">{playing ? texts.pause : texts.play}</span>
              </>
            )}
          </CarouselPlayToggle>
        )}
        {arrows !== 'none' && (
          <CarouselPrevious className={ARROW_CLASS} {...ARROW_LOOK} aria-label={texts.previous}>
            <span ref={mountPrevious} />
          </CarouselPrevious>
        )}
        <CarouselViewport className="fs-carousel-view">
          <CarouselContent className="fs-carousel-row" {...carouselRow({ ...(perView !== undefined && { perView }), ...(gap !== undefined && { gap }) })}>
            {items.map((item, index) => (
              <CarouselItem key={index} className="fs-carousel-slide" aria-roledescription={texts.slide} aria-label={itemLabel?.(item, index) ?? texts.position(index + 1, items.length)}>
                {children(item, index)}
              </CarouselItem>
            ))}
          </CarouselContent>
        </CarouselViewport>
        {arrows !== 'none' && (
          <CarouselNext className={`${ARROW_CLASS} is-next`} {...ARROW_LOOK} aria-label={texts.next}>
            <span ref={mountNext} />
          </CarouselNext>
        )}
      </div>
      {dots !== false && (
        <CarouselIndicatorGroup className="fs-carousel-dots" aria-label={texts.pages}>
          {({ pageCount }) => Array.from({ length: pageCount ?? 0 }, (_, index) => <CarouselIndicator key={index} page={index + 1} className="fs-carousel-dot" aria-label={texts.page(index + 1)} />)}
        </CarouselIndicatorGroup>
      )}
    </Root>
  );
});
