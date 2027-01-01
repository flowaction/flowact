<script lang="ts">
  import { mountChevron, type Item, type NativeSelectProps } from '@flowact/ui';
  import { adoptWith, firstValue, inputAttrs, isGroup, mountNativeSelect, NATIVE_SELECT_CLASS, NATIVE_SELECT_CSS } from '@flowact/ui/internal';
  import { FieldControl } from '@ui-sdk/svelte/field';
  import { onMount, untrack } from 'svelte';
  import type { HTMLSelectAttributes } from 'svelte/elements';
  import { given, ownValue } from './given.ts';

  // The class goes to the box. The other native attributes go to the select.
  let { items, value = $bindable(), defaultValue, placeholder, size, invalid, disabled, required, onChange, class: extra, ...rest }: NativeSelectProps & { onChange?: (value: string) => void } & Omit<HTMLSelectAttributes, keyof NativeSelectProps | 'onchange' | 'multiple'> = $props();
  const own = ownValue(() => value);
  const read = () => given({ value: own.now(), defaultValue, placeholder }) as Pick<NativeSelectProps, 'value' | 'defaultValue' | 'placeholder'>;
  // The option marked `selected` is what the page opens with and what a form reset comes back to.
  const first = untrack(() => firstValue(read()));
  let box: HTMLElement;
  const select = () => box.querySelector('select') as HTMLSelectElement;
  onMount(() => mountNativeSelect(select(), read, (next) => {
    own.wrote(next);
    value = next;
    onChange?.(next);
  }));
  $effect(() => {
    void items;
    const now = own.now();
    if (now !== undefined) select().value = now;
  });
</script>

{#snippet options(list: readonly Item[])}
  {#each list as item (item.value)}
    <option value={item.value} disabled={item.disabled ?? false} selected={item.value === first}>{item.label}</option>
  {/each}
{/snippet}

<span class={[NATIVE_SELECT_CLASS, extra]} {...inputAttrs({ size })} bind:this={box} {@attach adoptWith(NATIVE_SELECT_CSS)}>
  <FieldControl {...rest as object} {...inputAttrs({ invalid })} {...given({ disabled: disabled || undefined, required: required || undefined })}>
    {#snippet render({ props }: { props: Record<string, unknown> })}
      <select {...props}>
        {#if placeholder !== undefined}
          <option value="" disabled hidden selected={first === ''}>{placeholder}</option>
        {/if}
        {#each items as item, i (i)}
          {#if isGroup(item)}
            <optgroup label={item.label} disabled={item.disabled ?? false}>{@render options(item.items)}</optgroup>
          {:else}
            {@render options([item])}
          {/if}
        {/each}
      </select>
    {/snippet}
  </FieldControl>
  <span {@attach mountChevron}></span>
</span>
