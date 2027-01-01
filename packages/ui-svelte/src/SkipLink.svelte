<script lang="ts">
  import type { SkipLinkProps } from '@flowact/ui';
  import { mountSkipLink, skip, SKIP_LINK_CLASS, SKIP_LINK_MESSAGES, skipLinkAttrs } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes } from 'svelte/elements';

  const { target, messages: said, children, class: extra, onclick, ...rest }: SkipLinkProps & { children?: Snippet } & Omit<HTMLAnchorAttributes, 'target' | 'href' | 'children'> = $props();
  const messages = $derived.by(useMessages('skipLink', () => said));
</script>

<a
  {...rest}
  {...skipLinkAttrs(target)}
  class={[SKIP_LINK_CLASS, extra]}
  {@attach mountSkipLink}
  onclick={(event) => {
    onclick?.(event);
    skip(event, target);
  }}>{#if children}{@render children()}{:else}{messages?.skip ?? SKIP_LINK_MESSAGES.skip}{/if}</a>
