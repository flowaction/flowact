<script lang="ts">
  import type { AvatarProps } from '@flowact/ui';
  import { adoptWith, AVATAR_STYLE, avatarAttrs, initialsOf } from '@flowact/ui/internal';
  import { Avatar, AvatarFallback, AvatarImage } from '@ui-sdk/svelte/avatar';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  // Children stand in for the initials, an icon for instance.
  const { name, src, initials, size, status, decorative, delay, messages, class: extra, children, ...rest }: AvatarProps & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLSpanElement>, 'class' | 'children'> = $props();
</script>

<span {...rest} {...avatarAttrs({ name, decorative: decorative === true, ...(size && { size }), ...(status && { status }), ...(messages && { messages }) })} class={['fs-avatar', extra]} {@attach adoptWith(...AVATAR_STYLE)}>
  <Avatar class="fs-avatar-in">
    {#if src}<AvatarImage {src} alt="" />{/if}
    <AvatarFallback {...delay === undefined ? {} : { delay }}>{#if children}{@render children()}{:else}{initials ?? initialsOf(name)}{/if}</AvatarFallback>
  </Avatar>
  {#if status}<span class="fs-avatar-dot" data-status={status}></span>{/if}
</span>
