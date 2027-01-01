<script lang="ts">
  import { maskText, type MaskedInputProps } from '@flowact/ui';
  import { maskAttrs, mountMask } from '@flowact/ui/internal';
  import { given } from './given.ts';
  import Input from './Input.svelte';

  let { mask, value = $bindable(), defaultValue, onChange, ...rest }: MaskedInputProps & { onChange?: (value: string) => void } & Record<string, unknown> = $props();
  const shaped = (text: string | undefined) => (text === undefined ? undefined : maskText(text, mask));
  const attrs = $derived.by(() => {
    const { inputMode: inputmode, pattern } = maskAttrs(mask);
    return { inputmode, pattern };
  });
</script>

<Input
  {...attrs}
  {...rest}
  {...given({ defaultValue: shaped(defaultValue) }) as object}
  bind:value={() => shaped(value) as string, (next: string) => (value = next)}
  onChange={(next: string) => onChange?.(next)}
  {@attach (el: HTMLElement) => mountMask(el as HTMLInputElement, () => mask)}
/>
