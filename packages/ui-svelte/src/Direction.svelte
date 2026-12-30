<script lang="ts">
  import { adoptWith, DIRECTION_CSS, type DirectionProps } from '@flowact/ui';
  import type { Snippet } from 'svelte';
  import { shareDirection } from './use-direction.ts';

  const { dir, class: extra, children, ...rest }: DirectionProps & { class?: string; children: Snippet } & Record<string, unknown> = $props();
  shareDirection(() => dir);
</script>

<div {...rest} {dir} class={['fs-direction', extra]} {@attach adoptWith(DIRECTION_CSS)}>{@render children()}</div>
