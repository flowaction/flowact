<!-- A page that did not load: what happened, what still works, and what to tell the people who help. -->
<script lang="ts">
  import {
    Button,
    CopyButton,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Kbd,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const CODE = 'plan-504-7f21';

  let tries = $state(0);
  let busy = $state(false);
  const again = async () => {
    busy = true;
    await new Promise((done) => setTimeout(done, 700));
    busy = false;
    tries = tries + 1;
  };
</script>

{#if tries > 1}
  <Empty style="margin-inline: auto">
    <EmptyTitle>The plan is here again</EmptyTitle>
    <EmptyDescription>Nothing you wrote was lost.</EmptyDescription>
    <EmptyActions>
      <Button
        onPress={() => {
          tries = 0;
        }}
      >
        Break it again
      </Button>
    </EmptyActions>
  </Empty>
{:else}
  <Empty role="alert" style="margin-inline: auto">
    <EmptyTitle>The plan did not load</EmptyTitle>
    <EmptyDescription>
      {tries
        ? 'The server still does not answer. Try once more.'
        : 'The server took too long to answer. Your changes are kept on this device.'}
    </EmptyDescription>
    <EmptyActions>
      <Button variant="primary" loading={busy} onPress={again}>Try again</Button>
      <Button onPress={() => void toast('The copy of 14:10 opens')}>
        Open the last copy
      </Button>
    </EmptyActions>
    <Stack direction="row" gap={2} align="center" justify="center">
      <Text tone="muted" size="sm">Tell us this code</Text>
      <Kbd>{CODE}</Kbd>
      <CopyButton value={CODE} size="sm" />
    </Stack>
  </Empty>
{/if}
