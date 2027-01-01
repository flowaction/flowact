<script lang="ts">
  import type { InputProps } from '@flowact/ui';
  import { adoptWith, INPUT_CLASS, INPUT_CSS, inputAttrs } from '@flowact/ui/internal';
  import { Input } from '@ui-sdk/svelte/input';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  let { size, invalid, value = $bindable(), defaultValue, onChange, class: extra, ...rest }: InputProps & { onChange?: (value: string) => void } & Omit<HTMLInputAttributes, 'size' | 'value' | 'onchange'> = $props();
  // `bind:`, not a plain prop: the library keeps an uncontrolled value in the prop itself, and any other prop that changes would reset it.
</script>

<Input {...rest as object} {...inputAttrs({ size, invalid })} {...given({ defaultValue })} bind:value={() => value as string, () => {}} onValueChange={(next: string) => {
    value = next;
    onChange?.(next);
  }} class={[INPUT_CLASS.input, extra]} {@attach adoptWith(INPUT_CSS)} />
