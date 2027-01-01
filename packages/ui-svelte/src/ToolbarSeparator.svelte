<script lang="ts">
  import { TOOLBAR_CLASS } from '@flowact/ui/internal';
  import { ToolbarSeparator } from '@ui-sdk/svelte/toolbar';

  const { class: extra, ...rest }: { class?: string } = $props();
</script>

<ToolbarSeparator {...rest} class={[TOOLBAR_CLASS.separator, extra]} />
