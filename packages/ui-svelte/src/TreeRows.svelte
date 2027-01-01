<script lang="ts">
  import type { TreeViewItem } from '@flowact/ui';
  import { safeHref } from '@flowact/ui/internal';
  import { TreeGroup, TreeItem, TreeItemLabel } from '@ui-sdk/svelte/tree';
  import type { Component } from 'svelte';
  import TreeRow from './TreeRow.svelte';
  import TreeRows from './TreeRows.svelte';

  const { items, checkable, failed, off }: { items: readonly TreeViewItem<string | Component>[]; checkable: boolean; failed: string; off: boolean } = $props();
</script>

{#each items as item (item.value)}
  {#snippet link({ props }: { props: Record<string, unknown> })}<a {...props} href={safeHref(item.href)}><TreeRow {item} {checkable} {failed} /></a>{/snippet}
  <TreeItem value={item.value} label={item.label} branch={item.children !== undefined} disabled={item.disabled ?? false} class="fs-tree-item">
    <TreeItemLabel class="fs-item fs-tree-row" {...item.href === undefined || item.disabled || off ? {} : { render: link }}><TreeRow {item} {checkable} {failed} /></TreeItemLabel>
    {#if item.children && item.children.length > 0}<TreeGroup class="fs-tree-group"><TreeRows items={item.children} {checkable} {failed} {off} /></TreeGroup>{/if}
  </TreeItem>
{/each}
