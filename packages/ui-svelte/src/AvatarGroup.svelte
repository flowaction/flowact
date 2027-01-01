<script lang="ts">
  import type { AvatarGroupProps } from '@flowact/ui';
  import { adoptWith, AVATAR_STYLE, avatarGroup } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import type { HTMLAttributes } from 'svelte/elements';
  import Avatar from './Avatar.svelte';

  const { items, max, total, size, label, messages: said, class: extra, ...rest }: AvatarGroupProps & { class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('avatarGroup', () => said));
  const group = $derived(avatarGroup({ items, ...(max !== undefined && { max }), ...(total !== undefined && { total }), ...(messages && { messages }) }));
  const look = $derived({ ...(size && { size }), ...(messages && { messages }) });
</script>

<div role="group" aria-label={label} {...rest} class={['fs-avatars', extra]} {@attach adoptWith(...AVATAR_STYLE)}>
  {#each group.shown as item, index (index)}<Avatar {...item} {...look} />{/each}{#if group.rest > 0}<span class="fs-avatar is-more" data-size={size === 'md' ? undefined : size} role="img" aria-label={group.more}>+{group.rest}</span>{/if}
</div>
