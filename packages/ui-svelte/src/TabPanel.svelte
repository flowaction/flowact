<script lang="ts">
  import { TabsPanel } from '@ui-sdk/svelte/tabs';
  import { getContext, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  const { value, class: extra, children, ...rest }: { value: string; children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props();
  const kept = getContext<(() => boolean) | undefined>('fs-tabs');
</script>

<TabsPanel {...rest as object} {value} keepMounted={kept?.() ?? false} class={extra ? `fs-tab-panel ${extra}` : 'fs-tab-panel'}>{@render children?.()}</TabsPanel>
