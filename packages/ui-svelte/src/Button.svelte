<script lang="ts">
  import { buttonAttrs, CLASS, pressButton, type ButtonProps } from '@flowact/ui';
  import { mountButton } from '@flowact/ui/internal';
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  // `onPress` runs only when the button can be pressed: never while disabled, `aria-disabled` or loading. Nor does `onclick`.
  const { onPress, onclick, children, class: extra, variant, size, tone, type, disabled, loading, label, ...rest }: ButtonProps & { label?: string; onPress?: () => void; children: Snippet; class?: string } & Omit<HTMLButtonAttributes, 'type' | 'disabled' | 'class' | 'children'> = $props();
  const own = $derived({ ...(variant && { variant }), ...(size && { size }), ...(tone && { tone }), ...(type && { type }), ...(label !== undefined && { label }), disabled: disabled === true, loading: loading === true });
</script>

<button
  {...rest}
  {...buttonAttrs(own)}
  class={[CLASS.button, extra]}
  {@attach mountButton}
  onclick={(event) => {
    // After `mountButton` focused the button, so what the press opens gives focus back to it.
    pressButton(event, own, onPress);
    onclick?.(event);
  }}>{@render children()}{#if own.loading}<span class="fs-spinner" aria-hidden="true"></span>{/if}</button>
