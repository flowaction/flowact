<!-- Nobody has done anything for a while. A last minute to stay, then the way back in. -->
<script lang="ts">
  import {
    Button,
    Dialog,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Progress,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const LAST = 30;

  let left = $state<number>();
  const open = $derived(left !== undefined && left > 0);
  $effect(() => {
    void left;
    if (!open) return;
    const timer = setTimeout(() => {
      left = left! - 1;
    }, 1000);
    return () => clearTimeout(timer);
  });
</script>

{#if left === 0}
  <Empty style="margin-inline: auto">
    <EmptyTitle>You are signed out</EmptyTitle>
    <EmptyDescription>What you wrote is still here.</EmptyDescription>
    <EmptyActions>
      <Button
        variant="primary"
        onPress={() => {
          left = undefined;
        }}
      >
        Sign in again
      </Button>
    </EmptyActions>
  </Empty>
{:else}
  <Stack gap={3} align="center">
    <Text tone="muted">After 20 minutes without a key or a click, this comes up.</Text>
    <Dialog
      title="Are you still there?"
      size="sm"
      closeOnOutsidePress={false}
      {open}
      onOpenChange={(next) => {
        left = next ? LAST : undefined;
      }}
    >
      {#snippet trigger(props)}
        <Button {...props}>Skip the 20 minutes</Button>
      {/snippet}
      <Stack gap={4}>
        <Text>
          You are signed out in {left}
          {left === 1 ? 'second' : 'seconds'}, so that nobody else uses your account.
        </Text>
        <Progress
          label="Time left"
          hideLabel
          size="sm"
          value={left ?? 0}
          max={LAST}
          tone={(left ?? 0) > 10 ? 'primary' : 'danger'}
        />
        <Stack direction="row" gap={2} justify="end">
          <Button
            variant="ghost"
            onPress={() => {
              left = 0;
            }}
          >
            Sign out now
          </Button>
          <Button
            variant="primary"
            onPress={() => {
              left = undefined;
            }}
          >
            Stay signed in
          </Button>
        </Stack>
      </Stack>
    </Dialog>
  </Stack>
{/if}
