<script lang="ts">
  import type { ProgressCircleProps } from '@flowact/ui';
  import { adoptWith, PROGRESS_CIRCLE_CSS, progressCircleView } from '@flowact/ui/internal';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  // Children stand in the middle instead of the value text.
  const { label, value, max, tone, size, thickness, showValue, formatValue, class: extra, children, ...rest }: ProgressCircleProps & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof ProgressCircleProps | 'class' | 'children'> = $props();
  const view = $derived(progressCircleView({ label, value, max, tone, size, thickness, formatValue } as ProgressCircleProps));
</script>

<div {...rest} {...view.root as object} class={['fs-ring', extra]} {@attach adoptWith(PROGRESS_CIRCLE_CSS)}>
  <svg {...view.svg as object}><circle class="fs-ring-track" {...view.track as object} /><circle class="fs-ring-bar" {...view.bar as object} /></svg>
  {#if children}<span class="fs-ring-in">{@render children()}</span>{:else if showValue}<span class="fs-ring-in">{view.text}</span>{/if}
</div>
