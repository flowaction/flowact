<script lang="ts">
  import type { PaginationProps } from '@flowact/ui';
  import { adoptWith, goPage, mountNext, mountPrevious, PAGE_CLASS, pageCountOf, pageLook, PAGINATION_CSS, PAGINATION_MESSAGES, pressPages } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Pagination, PaginationEllipsis, PaginationFirst, PaginationItem, PaginationLast, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/svelte/pagination';

  let { page = $bindable(), defaultPage, onPageChange, total, pageSize, pageCount, siblings = 1, boundaries = 1, showEnds, iconOnly, getHref, onNavigate, size, disabled, messages: said, class: extra, ...native }: PaginationProps & { onPageChange?: (page: number) => void; class?: string } & Record<string, unknown> = $props();
  const messages = $derived.by(useMessages('pagination', () => said));
  const texts = $derived({ ...PAGINATION_MESSAGES, ...messages });
  const count = $derived(pageCountOf({ pageCount, total, pageSize } as PaginationProps));
  const step = (icon: boolean, name: string) => ({ ...pageLook(size, icon), class: icon ? PAGE_CLASS : `${PAGE_CLASS} fs-page-step`, 'aria-label': name });
  const bound = $derived(page === undefined ? {} : { page });
</script>

{#snippet end(mount: (el: Element) => void)}<span class="fs-page-end"><span {@attach mount}></span><span {@attach mount}></span></span>{/snippet}

<Pagination
  aria-label={texts.label}
  {...native}
  {...bound}
  class={extra ? `fs-pages ${extra}` : 'fs-pages'}
  pageCount={count}
  {siblings}
  {boundaries}
  disabled={disabled ?? false}
  {...(defaultPage !== undefined ? { defaultPage } : {})}
  {...(getHref ? { getHref } : {})}
  onPageChange={(next: number, { event }: { event?: Event | undefined }) => {
    goPage(next, event, onNavigate);
    page = next;
    onPageChange?.(next);
  }}
>
  {#snippet children(root)}
    <PaginationList class="fs-pages-list" onclick={(event: Event) => pressPages(event, root.page, onNavigate)}>
      {#snippet children({ items })}
        {#if showEnds}
          <PaginationItem><PaginationFirst {...step(true, texts.first)}>{@render end(mountPrevious)}</PaginationFirst></PaginationItem>
        {/if}
        <PaginationItem>
          <PaginationPrevious {...step(iconOnly === true, texts.previous)}><span {@attach mountPrevious}></span>{#if !iconOnly}<span class="fs-page-text">{texts.previousText}</span>{/if}</PaginationPrevious>
        </PaginationItem>
        {#each items as item (item)}
          <PaginationItem>
            {#if typeof item === 'number'}
              <PaginationLink {...pageLook(size, false)} class={PAGE_CLASS} page={item} aria-label={texts.page(item)}>{item}</PaginationLink>
            {:else}
              <PaginationEllipsis class="fs-page-gap">…</PaginationEllipsis>
            {/if}
          </PaginationItem>
        {/each}
        <PaginationItem>
          <PaginationNext {...step(iconOnly === true, texts.next)}>{#if !iconOnly}<span class="fs-page-text">{texts.nextText}</span>{/if}<span {@attach mountNext}></span></PaginationNext>
        </PaginationItem>
        {#if showEnds}
          <PaginationItem><PaginationLast {...step(true, texts.last)}>{@render end(mountNext)}</PaginationLast></PaginationItem>
        {/if}
      {/snippet}
    </PaginationList>
    <span class="fs-pages-status" role="status" {@attach adoptWith(PAGINATION_CSS)}>{texts.status(root.page, count)}</span>
  {/snippet}
</Pagination>
