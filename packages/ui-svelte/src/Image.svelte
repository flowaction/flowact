<script lang="ts">
  import type { ImageProps } from '@flowact/ui';
  import { adoptWith, IMAGE_CSS, imageAttrs, mountImage, splitImage } from '@flowact/ui/internal';
  import type { Snippet } from 'svelte';

  // `placeholder` shows while the picture loads and `fallback` when it fails, instead of a plain box and of the `alt` text.
  const { src, alt, fallbackSrc, ratio, fit, shape, placeholder, fallback, class: extra, ...rest }: ImageProps & { placeholder?: Snippet; fallback?: Snippet; class?: string } & Record<string, unknown> = $props();
  const parts = $derived(splitImage(rest));
</script>

<span {...parts.root} {...imageAttrs({ ...(ratio && { ratio }), ...(fit && { fit }), ...(shape && { shape }), ...(fallbackSrc !== undefined && { fallbackSrc }) })} class={['fs-image', extra]} {@attach adoptWith(IMAGE_CSS)} {@attach mountImage}>
  <img {...parts.img} {src} {alt} />
  {#if placeholder}<span class="fs-image-over is-loading" aria-hidden="true">{@render placeholder()}</span>{:else}<span class="fs-image-over is-loading" aria-hidden="true"></span>{/if}
  <span class="fs-image-over is-failed" aria-hidden="true">{#if fallback}{@render fallback()}{:else}{alt}{/if}</span>
</span>
