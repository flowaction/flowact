<script lang="ts">
  import * as kit from '@flowact/ui-svelte';
  import type { Component } from 'svelte';
  import { type Node, TREE } from './ui-parts-tree.ts';

  const parts = kit as unknown as Record<string, Component<Record<string, unknown>>>;
</script>

{#snippet draw(node: Node)}
  {#if typeof node === 'string'}{node}{:else}
    {@const Part = parts[node[0]] as Component<Record<string, unknown>>}
    <Part {...node[1]}>{#each node.slice(2) as child}{@render draw(child as Node)}{/each}</Part>
  {/if}
{/snippet}

<main class="ui-basics">{#each TREE as node}{@render draw(node)}{/each}<kit.Badge as="a" href="#badge" tone="info">A badge that is a link</kit.Badge></main>
