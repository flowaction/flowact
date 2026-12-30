<script lang="ts">
  import { useDirection } from '@flowact/ui-svelte';

  const direction = useDirection();
</script>

<span id="direction">{direction.current}</span>
