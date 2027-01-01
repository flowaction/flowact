<script lang="ts">
  import { adoptWith, partAttrs, partRest, type Part } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import type { Snippet } from 'svelte';

  const { spec, props }: { spec: Part; props: { as?: string; children?: Snippet; class?: string } } = $props();
  const words = $derived.by(useMessages('labels', () => undefined));
  const rest = $derived.by(() => {
    const { as: _, children: __, class: ___, ...left } = partRest(spec, props) as { as?: unknown; children?: unknown; class?: unknown };
    return left;
  });
</script>

{#if props.children}
  <svelte:element this={props.as ?? spec.tag} {...partAttrs(spec, props, words)} {...rest} class={[spec.class, props.class]} {@attach adoptWith(...spec.css)}>{@render props.children()}</svelte:element>
{:else}
  <svelte:element this={props.as ?? spec.tag} {...partAttrs(spec, props, words)} {...rest} class={[spec.class, props.class]} {@attach adoptWith(...spec.css)}></svelte:element>
{/if}
