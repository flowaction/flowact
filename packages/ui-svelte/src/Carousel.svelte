<script lang="ts" generics="T">
  import type { CarouselProps } from '@flowact/ui';
  import { adoptWith, ARROW_CLASS, ARROW_LOOK, CAROUSEL_MESSAGES, CAROUSEL_STYLE, carouselAttrs, carouselClass, carouselRow, mountNext, mountPause, mountPlay, mountPrevious } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Carousel, CarouselContent, CarouselIndicator, CarouselIndicatorGroup, CarouselItem, CarouselNext, CarouselPlayToggle, CarouselPrevious, CarouselViewport } from '@ui-sdk/svelte/carousel';
  import type { Snippet } from 'svelte';

  // `children` draws one slide from its item and its index.
  let { items, label, itemLabel, page = $bindable(), defaultPage, onPageChange, perView, step, align, gap, orientation, loop, autoplay, interval, arrows, dots, drag, messages: said, class: extra, children: slide, ...rest }: CarouselProps<T> & { children: Snippet<[T, number]>; class?: string } & Record<string, unknown> = $props();
  const messages = $derived.by(useMessages('carousel', () => said));
  const texts = $derived({ ...CAROUSEL_MESSAGES, ...messages });
  const row = $derived(carouselRow({ ...(perView !== undefined && { perView }), ...(gap !== undefined && { gap }) }));
  const bound = $derived({ ...(page !== undefined && { page }), ...(defaultPage !== undefined && { defaultPage }) });
</script>

<Carousel
  {...rest as object}
  {...carouselAttrs({ ...(arrows && { arrows }) })}
  {...bound}
  aria-label={label}
  aria-roledescription={texts.carousel}
  class={extra ? `${carouselClass(orientation)} ${extra}` : carouselClass(orientation)}
  orientation={orientation ?? 'horizontal'}
  align={align ?? 'start'}
  slidesPerPage={step ?? 1}
  loop={loop === true}
  drag={drag !== false}
  defaultPlaying={autoplay === true}
  interval={interval ?? 5000}
  onPageChange={(next: number) => {
    page = next;
    onPageChange?.(next);
  }}
  {@attach adoptWith(...CAROUSEL_STYLE)}
>
  <div class="fs-carousel-stage">
    {#if autoplay}
      <CarouselPlayToggle class="fs-btn fs-carousel-play" {...ARROW_LOOK}>
        {#snippet children({ playing }: { playing: boolean })}
          {#if playing}<span class="fs-icon" {@attach mountPause}></span>{:else}<span class="fs-icon" {@attach mountPlay}></span>{/if}<span class="fs-sr">{playing ? texts.pause : texts.play}</span>
        {/snippet}
      </CarouselPlayToggle>
    {/if}
    {#if arrows !== 'none'}<CarouselPrevious class={ARROW_CLASS} {...ARROW_LOOK} aria-label={texts.previous}><span {@attach mountPrevious}></span></CarouselPrevious>{/if}
    <CarouselViewport class="fs-carousel-view">
      <CarouselContent class="fs-carousel-row" {...row}>
        {#each items as item, index (index)}
          <CarouselItem class="fs-carousel-slide" aria-roledescription={texts.slide} aria-label={itemLabel?.(item, index) ?? texts.position(index + 1, items.length)}>{@render slide(item, index)}</CarouselItem>
        {/each}
      </CarouselContent>
    </CarouselViewport>
    {#if arrows !== 'none'}<CarouselNext class="{ARROW_CLASS} is-next" {...ARROW_LOOK} aria-label={texts.next}><span {@attach mountNext}></span></CarouselNext>{/if}
  </div>
  {#if dots !== false}
    <CarouselIndicatorGroup class="fs-carousel-dots" aria-label={texts.pages}>
      {#snippet children({ pageCount }: { pageCount: number | null })}
        {#each { length: pageCount ?? 0 }, index}
          <CarouselIndicator page={index + 1} class="fs-carousel-dot" aria-label={texts.page(index + 1)} />
        {/each}
      {/snippet}
    </CarouselIndicatorGroup>
  {/if}
</Carousel>
