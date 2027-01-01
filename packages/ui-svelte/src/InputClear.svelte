<script lang="ts">
  import type { InputClearProps } from '@flowact/ui';
  import { INNER_BUTTON, INPUT_CLASS, INPUT_CLEAR_MESSAGES, mountClear } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { InputClear } from '@ui-sdk/svelte/input';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  const { messages: said, class: extra, ...rest }: InputClearProps & HTMLButtonAttributes = $props();
  const messages = $derived.by(useMessages('inputClear', () => said));
</script>

<InputClear aria-label={messages?.clear ?? INPUT_CLEAR_MESSAGES.clear} {...rest as object} {...INNER_BUTTON} class={[INPUT_CLASS.button, extra]}>
  <span class="fs-select-chev" {@attach mountClear}></span>
</InputClear>
