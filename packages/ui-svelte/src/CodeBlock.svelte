<script lang="ts">
  import type { CodeBlockProps } from '@flowact/ui';
  import { adoptWith, CODE_BLOCK_STYLE, codeView, fitCode } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import CopyButton from './CopyButton.svelte';

  // `actions` are buttons of the app beside the one that copies.
  const { code, title, language, tokens, html, lineNumbers, startLine, highlight, added, removed, wrap, maxRows, size, tone, copy, messages: said, actions, class: extra, ...rest }: CodeBlockProps & { actions?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('codeBlock', () => said));
  const view = $derived(codeView({ code, title, language, tokens, html, lineNumbers, startLine, highlight, added, removed, wrap, maxRows, size, tone, messages }));
</script>

{#snippet end()}
  {#if copy !== false || actions}
    <span class={['fs-codeblock-end', !view.head && 'is-floating']}>
      {@render actions?.()}
      {#if copy !== false}<CopyButton value={code} size="xs" {...messages ? { messages } : {}} />{/if}
    </span>
  {/if}
{/snippet}

<div {...rest} {...view.root} class={['fs-codeblock', extra]} {@attach adoptWith(...CODE_BLOCK_STYLE)}>
  {#if view.head}
    <div class="fs-codeblock-head">
      {#if title !== undefined}<span class="fs-codeblock-title">{title}</span>{/if}
      {#if language !== undefined}<span class="fs-codeblock-language">{language}</span>{/if}
      {@render end()}
    </div>
  {/if}
  <!-- On one line: every space in here shows. -->
  <pre {...view.pre} class="fs-codeblock-code" {@attach (el) => fitCode(el, maxRows)}><code>{#each view.lines as line, index (index)}<span {...line.attrs}>{#if line.html !== undefined}{@html line.html}{:else}{#each line.tokens as one, n (n)}{#if one.class || one.color}<span class={one.class} style:color={one.color}>{one.text}</span>{:else}{one.text}{/if}{/each}{/if}</span>{/each}</code></pre>
  {#if !view.head}{@render end()}{/if}
</div>
