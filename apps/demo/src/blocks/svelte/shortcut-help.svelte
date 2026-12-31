<!-- Every shortcut of the app, by what it is for, with a search that knows the words and the keys. -->
<script lang="ts">
  import { Button, Dialog, Stack } from '@flowact/ui-svelte';
  import Shortcuts from './shortcut-help-shortcuts.svelte';
</script>

<Stack gap={5} style="max-inline-size: 460px; margin-inline: auto">
  <Shortcuts />
  <Stack direction="row">
    <Dialog title="Shortcuts" size="sm">
      {#snippet trigger(props)}
        <Button {...props}>Open it as a dialog</Button>
      {/snippet}
      <Shortcuts />
    </Dialog>
  </Stack>
</Stack>
