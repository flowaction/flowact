<script lang="ts">
  import { CLASS, type CopyButtonProps } from '@flowact/ui';
  import { adoptWith, COPY_BUTTON_STYLE, copyView, createCopier, mountCopy, type CopyState } from '@flowact/ui/internal';
  import { announce } from '@ui-sdk/core';
  import { onDestroy } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  const { value, variant, size, disabled, showLabel, messages, onCopy, class: extra, onclick, ...rest }: CopyButtonProps & { onCopy?: (done: boolean) => void; class?: string } & Omit<HTMLButtonAttributes, 'type' | 'value' | 'disabled' | 'class' | 'children'> = $props();
  let now = $state.raw<CopyState>('idle');
  const copier = createCopier(
    () => ({ value, messages }),
    (next) => (now = next),
    announce,
    (done) => onCopy?.(done),
  );
  onDestroy(copier.stop);
  const view = $derived(copyView({ variant, size, disabled, showLabel, messages }, now));
</script>

<button
  {...rest}
  {...view.attrs}
  class={[CLASS.button, extra]}
  {@attach adoptWith(...COPY_BUTTON_STYLE)}
  onclick={(event) => {
    onclick?.(event);
    void copier.press(event.currentTarget);
  }}><span class={view.mark} {@attach mountCopy}></span>{view.text ?? ''}</button>
