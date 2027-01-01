<!-- A link of a panel the app draws. Following it closes the panel. Its children stand in for `label` and `description`. -->
<script lang="ts">
  import { navigate, NAVIGATION_CLASS as CLASS, navigationTop, safeHref } from '@flowact/ui/internal';
  import { NavigationMenuLink } from '@ui-sdk/svelte/navigation-menu';
  import { getContext, type Component, type Snippet } from 'svelte';
  import ItemIcon from './ItemIcon.svelte';

  // `top` is one of the row itself.
  const { href, value, label, description, icon, top, onclick, class: extra, children, ...rest }: { href: string; value?: string; label?: string; description?: string; icon?: string | Component; top?: boolean; onclick?: (event: MouseEvent) => void; class?: string; children?: Snippet } = $props();
  const around = getContext<{ value: () => string | null | undefined; go: (value: string, event: Event) => void } | undefined>('fs-navigation');
  const key = $derived(value ?? href);
</script>

<NavigationMenuLink
  {...rest}
  {...(top ? navigationTop : {}) as object}
  href={safeHref(href)}
  current={key === around?.value()}
  class={[top ? CLASS.trigger : CLASS.link, extra]}
  onclick={(event: MouseEvent) => {
    onclick?.(event);
    if (!event.defaultPrevented) navigate(event, key, around?.go);
  }}
>
  <ItemIcon {icon} />
  {#if children}
    {@render children()}
  {:else if top}
    {label}
  {:else}
    <span class={CLASS.text}>{label}{#if description !== undefined}<span class={CLASS.description}>{description}</span>{/if}</span>
  {/if}
</NavigationMenuLink>
