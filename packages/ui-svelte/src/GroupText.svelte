<script lang="ts">
  // The name and the help text a group shows above its items.
  const { id, label, description }: { id: string; label?: string | undefined; description?: string | undefined } = $props();
</script>

{#if label}<span class="fs-label" id="{id}-label">{label}</span>{/if}
{#if description}<span class="fs-help" id="{id}-desc">{description}</span>{/if}
