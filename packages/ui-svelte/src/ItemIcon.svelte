<script lang="ts">
  import { mountSvg } from '@flowact/ui/internal';
  import type { Component } from 'svelte';

  // The icon of a data item: SVG path data or trusted markup as text, or an icon component.
  const { icon }: { icon: string | Component | undefined } = $props();
</script>

{#if typeof icon === 'string'}
  <span class="fs-icon fs-icon-slot" aria-hidden="true" {@attach mountSvg(icon)}></span>
{:else if icon}
  {@const Icon = icon}
  <span class="fs-icon fs-icon-slot" aria-hidden="true"><Icon /></span>
{/if}
