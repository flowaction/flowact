<script lang="ts">
  import { mountChevron, type TraceStepProps } from '@flowact/ui';
  import { mountTraceMark, traceOpen, traceStepClass, traceWord, safeHref } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/svelte/collapsible';
  import type { Snippet } from 'svelte';
  import type { HTMLLiAttributes } from 'svelte/elements';

  // A step of a Trace. Children are its detail, a Trace of its own for instance, and make it open and close.
  let { label, state: at, description, time, icon, href, open = $bindable(), defaultOpen, onOpenChange, autoOpen, messages: said, class: extra, children, ...rest }: TraceStepProps & { children?: Snippet; class?: string } & Omit<HTMLLiAttributes, 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('trace', () => said));
  let chosen = $state.raw<boolean>();
  const shown = $derived(traceOpen({ open, defaultOpen, autoOpen, state: at }, chosen));
  const word = $derived(traceWord({ state: at, messages }));
</script>

{#snippet row()}
  <span class={`fs-trace-mark is-${at}`} {@attach mountTraceMark(at, icon)}></span>
  {#if href !== undefined && !children}
    <a class={['fs-trace-label', at === 'running' && 'fs-shimmer']} href={safeHref(href)}>{label}</a>
  {:else}
    <span class={['fs-trace-label', at === 'running' && 'fs-shimmer']}>{label}</span>
  {/if}
  {#if word}<span class="fs-sr">, {word}</span>{/if}
  {#if description}<span class="fs-trace-desc">{description}</span>{/if}
  {#if time}<span class="fs-trace-time">{time}</span>{/if}
{/snippet}

<li {...rest} class={[traceStepClass(at), extra]}>
  {#if children}
    <Collapsible
      bind:open={
        () => shown,
        (next: boolean | undefined) => {
          chosen = next === true;
          open = chosen;
          onOpenChange?.(chosen);
        }
      }
    >
      <CollapsibleTrigger class="fs-trace-row">{@render row()}<span class="fs-acc-icon" {@attach mountChevron}></span></CollapsibleTrigger>
      <CollapsiblePanel class="fs-acc-panel is-single"><div class="fs-trace-detail">{@render children()}</div></CollapsiblePanel>
    </Collapsible>
  {:else}
    <div class="fs-trace-row">{@render row()}</div>
  {/if}
</li>
