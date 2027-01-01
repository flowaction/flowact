<!-- A Dialog that leaves the page usable, moved by its head and sized by its corner. -->
<script lang="ts">
  import type { FloatingPanelProps } from '@flowact/ui';
  import { createFloating } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { type Snippet, untrack } from 'svelte';
  import Dialog from './Dialog.svelte';

  let { children: content, defaultPlace, onPlaceChangeEnd, resizable, minWidth, minHeight, messages: said, open = $bindable(), ...rest }: FloatingPanelProps & { class?: string; trigger?: Snippet<[Record<string, unknown>]>; children?: Snippet<[() => void]>; footer?: Snippet<[() => void]> } = $props();
  const messages = $derived.by(useMessages('floatingPanel', () => said));

  const floating = createFloating(() => ({ defaultPlace, onPlaceChangeEnd, resizable, minWidth, minHeight, messages }));
</script>

<Dialog {...rest} {...{ messages } as object} modal={false} closeOnOutsidePress={false} bind:open={() => open as boolean, (next: boolean) => (open = next)}>
  {#snippet children(close)}
    {@render content?.(close)}
    <div class="fs-float-tools" {@attach (el: HTMLElement) => untrack(() => floating.mount(el))}></div>
  {/snippet}
</Dialog>
