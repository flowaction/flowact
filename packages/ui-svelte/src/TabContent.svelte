<script lang="ts">
  import type { TabItem } from '@flowact/ui';
  import type { Component } from 'svelte';
  import ItemIcon from './ItemIcon.svelte';

  const { item }: { item: TabItem<string | Component> } = $props();
</script>

<ItemIcon icon={item.icon} />{item.label}{#if item.count !== undefined}<span class="fs-tab-count">{item.count}</span>{/if}
