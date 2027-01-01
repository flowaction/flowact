<!-- The rows of a view in a server render with `firstView`. Hydration takes them out in the task that draws the view. -->
<script lang="ts">
  const { first, html }: { first: unknown; html: () => string } = $props();
  const server = typeof document === 'undefined';
</script>

{#if server && first}{@html html()}{/if}
