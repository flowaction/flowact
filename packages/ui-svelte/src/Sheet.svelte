<script lang="ts">
  import type { SheetProps } from '@flowact/ui';
  import Dialog from './Dialog.svelte';

  let { side = 'end', open = $bindable(), ...rest }: SheetProps = $props();
</script>

<Dialog {...rest} bind:open={() => open as boolean, (next) => (open = next)} {side} />
