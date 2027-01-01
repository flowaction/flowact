<script lang="ts">
  import { mountCheck, type TreeViewItem } from '@flowact/ui';
  import { mountMinus, mountNext } from '@flowact/ui/internal';
  import { TreeItemCheckbox, TreeItemIndicator } from '@ui-sdk/svelte/tree';
  import type { Component } from 'svelte';
  import ItemIcon from './ItemIcon.svelte';

  const { item, checkable, failed }: { item: TreeViewItem<string | Component>; checkable: boolean; failed: string } = $props();
</script>

{#if item.children}<TreeItemIndicator class="fs-tree-toggle"><span class="fs-tree-arrow" {@attach mountNext}></span><span class="fs-spinner" data-size="sm"></span></TreeItemIndicator>{/if}
{#if checkable}<TreeItemCheckbox class="fs-check"><span class="is-on" {@attach mountCheck}></span><span class="is-mixed" {@attach mountMinus}></span></TreeItemCheckbox>{/if}
<ItemIcon icon={item.icon} /><span class="fs-tree-text">{item.label}</span>
{#if item.children}<span class="fs-tree-failed">{failed}</span>{/if}
