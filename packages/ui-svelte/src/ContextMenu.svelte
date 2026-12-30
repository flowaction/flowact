<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import Menu from './Menu.svelte';

  let { open = $bindable(), ...props }: ComponentProps<typeof Menu> = $props();
</script>

<Menu {...props} bind:open={() => open as boolean, (next) => (open = next)} context />
