<script lang="ts">
  import type { TextareaProps } from '@flowact/ui';
  import { adoptWith, fitRows, INPUT_CLASS, INPUT_CSS, textareaAttrs } from '@flowact/ui/internal';
  import { Textarea } from '@ui-sdk/svelte/textarea';
  import type { HTMLTextareaAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  let { autoResize, minRows, maxRows, resize, invalid, value = $bindable(), defaultValue, onChange, class: extra, ...rest }: TextareaProps & { onChange?: (value: string) => void } & Omit<HTMLTextareaAttributes, 'value' | 'onchange'> = $props();
</script>

<Textarea
  {...rest as object}
  {...textareaAttrs(given({ autoResize, resize, invalid }))}
  {...given({ defaultValue })}
  bind:value={() => value as string, () => {}}
  autoResize={autoResize === true}
  onValueChange={(next: string) => {
    value = next;
    onChange?.(next);
  }}
  class={[INPUT_CLASS.textarea, extra]}
  {@attach adoptWith(INPUT_CSS)}
  {@attach (el: HTMLElement) => fitRows(el, given({ minRows, maxRows }))}
/>
