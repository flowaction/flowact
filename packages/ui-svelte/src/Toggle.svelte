<script lang="ts">
  import type { ToggleProps } from '@flowact/ui';
  import { adoptWith, TOGGLE_CLASS, TOGGLE_STYLE, toggleAttrs } from '@flowact/ui/internal';
  import { Toggle } from '@ui-sdk/svelte/toggle';
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  let { pressed = $bindable(), defaultPressed, onChange, variant, size, label, class: extra, children, ...rest }: ToggleProps & { children?: Snippet; class?: string } & Omit<HTMLButtonAttributes, keyof ToggleProps | 'children' | 'class'> = $props();
</script>

<Toggle
  {...rest as object}
  {...toggleAttrs({ ...(variant && { variant }), ...(size && { size }), ...(label !== undefined && { label }) })}
  {...{ defaultPressed } as object}
  class={extra ? `${TOGGLE_CLASS} ${extra}` : TOGGLE_CLASS}
  bind:pressed={() => pressed as boolean, (next: boolean | 'mixed' | undefined) => {
    pressed = next === true;
    onChange?.(next === true);
  }}
  {@attach adoptWith(...TOGGLE_STYLE)}>{@render children?.()}</Toggle
>
