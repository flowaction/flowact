<script lang="ts">
  import { Toggle, Toolbar, ToolbarButton, ToolbarInput, ToolbarLink } from '@flowact/ui-svelte';
  import { createPdf, ICONS, isWide, LOADING, type Pdf } from './pdf.ts';
  import './pdf.css';

  interface Props {
    /** Names the document to a screen reader. */
    label: string;
    /** An address, or the bytes of the file. */
    src: string | Uint8Array;
    /** The address of the library's worker on your server. */
    worker: string;
    files?: string;
    /** The page to open at. */
    page?: number;
    /** What a download is called. */
    fileName?: string;
  }
  const { label, src, worker, files, page, fileName = 'document.pdf' }: Props = $props();
  let el: HTMLElement;
  let view: HTMLDivElement;
  let thumbs: HTMLElement;
  let pdf: Pdf | undefined;
  let now = $state.raw(LOADING);
  let pictures = $state(isWide());
  let typed = $state<string>();

  $effect(() => {
    pdf = createPdf({ el, view, thumbs, src, worker, ...(files && { files }), ...(page && { page }), onState: (next) => (now = next) });
    return pdf.destroy;
  });
  const pageKey = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    pdf?.go(Number(typed));
    typed = undefined;
  };
</script>

{#snippet icon(name: keyof typeof ICONS)}<svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>{/snippet}
{#snippet button(name: keyof typeof ICONS, text: string, run: () => void, off = false)}
  <ToolbarButton label={text} title={text} aria-disabled={off} onPress={run}>{@render icon(name)}</ToolbarButton>
{/snippet}

<div class="pdf" bind:this={el} role="group" aria-label={label}>
  <Toolbar label={`Tools for ${label}`} variant="plain" class="pdf-tools">
    <Toggle label="Pictures of the pages" title="Pictures of the pages" pressed={pictures} onChange={(next) => (pictures = next)}>{@render icon('thumbs')}</Toggle>
    {@render button('up', 'Previous page', () => pdf?.go(now.page - 1), now.page <= 1)}
    {@render button('down', 'Next page', () => pdf?.go(now.page + 1), now.page >= now.pages)}
    <ToolbarInput label="Page" inputmode="numeric" value={typed ?? String(now.page)} oninput={(event) => (typed = event.currentTarget.value)} onblur={() => (typed = undefined)} onkeydown={pageKey} />
    <span>of {now.pages}</span>
    {@render button('out', 'Zoom out', () => pdf?.zoom('out'))}
    <span>{now.zoom}%</span>
    {@render button('in', 'Zoom in', () => pdf?.zoom('in'))}
    {@render button('width', 'Fit the width', () => pdf?.zoom('width'))}
    <ToolbarInput label="Find in the document" type="search" placeholder="Find" oninput={(event) => pdf?.find(event.currentTarget.value)} onkeydown={(event) => event.key === 'Enter' && pdf?.find(undefined, event.shiftKey)} />
    {@render button('back', 'Previous match', () => pdf?.find(undefined, true))}
    {@render button('next', 'Next match', () => pdf?.find())}
    <span role="status">{now.found}</span>
    <ToolbarLink href={now.href} download={fileName} aria-label="Download" title="Download">{@render icon('save')}</ToolbarLink>
  </Toolbar>
  <div class="pdf-problem" role="status">{now.problem}</div>
  <div class="pdf-body">
    <div class="pdf-thumbs" bind:this={thumbs} role="group" aria-label="Pages" hidden={!pictures}></div>
    <!-- What scrolls takes the keys that scroll it. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="pdf-frame"><div class="pdf-view" bind:this={view} role="region" aria-label={`Pages of ${label}`} tabindex="0"><div class="pdfViewer"></div></div></div>
  </div>
</div>
