<!-- A text field. The arrow keys leave it only from its ends. -->
<script lang="ts">
  import { TOOLBAR_CLASS } from '@flowact/ui/internal';
  import { ToolbarInput } from '@ui-sdk/svelte/toolbar';

  const { label, class: extra, ...rest }: { label: string; class?: string } = $props();
</script>

<ToolbarInput {...rest} aria-label={label} class={[TOOLBAR_CLASS.input, extra]} />
