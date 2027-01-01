<script lang="ts">
  import type { IndicatorProps } from '@flowact/ui';
  import { adoptWith, INDICATOR_STYLE, indicatorView } from '@flowact/ui/internal';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  // The children are what the mark sits on.
  const { label, count, max, showZero, tone, size, placement, shape, visible, class: extra, children, ...rest }: IndicatorProps & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLSpanElement>, keyof IndicatorProps | 'class' | 'children'> = $props();
  const view = $derived(indicatorView({ ...(max !== undefined && { max }), ...(count !== undefined && { count }), ...(tone && { tone }), ...(size && { size }), ...(placement && { placement }), ...(shape && { shape }), showZero: showZero === true, visible: visible !== false }));
</script>

<span {...rest} class={['fs-indicator', extra]} {@attach adoptWith(...INDICATOR_STYLE)}>
  {@render children?.()}
  {#if view.shown}<span class="fs-indicator-mark" {...view.attrs} aria-hidden="true">{view.text}</span><span class="fs-sr">{label}</span>{/if}
</span>
