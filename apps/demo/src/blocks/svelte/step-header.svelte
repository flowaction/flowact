<!-- A task that takes over the page: its name, how far you are, and a way out that asks first. -->
<script lang="ts">
  import {
    AlertDialog,
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Heading,
    IconButton,
    Progress,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const STEPS = [
    { title: 'Which rooms?', text: 'Count every room with a window.' },
    { title: 'How old is the house?', text: 'A guess is fine.' },
    { title: 'When can we come?', text: 'Any morning in the next two weeks.' },
    { title: 'All done', text: 'You get an offer by Friday.' },
  ];

  let at = $state(1);
  let left = $state(false);
  const { title, text } = $derived(STEPS[at]!);
</script>

{#if left}
  <Empty style="margin-inline: auto">
    <EmptyTitle>Your answers are kept</EmptyTitle>
    <EmptyDescription>You stopped at step {at + 1} of {STEPS.length}.</EmptyDescription>
    <EmptyActions>
      <Button
        variant="primary"
        onPress={() => {
          left = false;
        }}
      >
        Go on
      </Button>
    </EmptyActions>
  </Empty>
{:else}
  <Stack
    gap={0}
    style="border: 1px solid var(--fs-border); border-radius: 8px; overflow: hidden"
  >
    <Stack as="header" direction="row" gap={3} align="center" style="padding: 12px">
      <AlertDialog
        title="Leave the offer?"
        description="Your answers are kept for a week."
        onConfirm={() => {
          left = true;
        }}
        messages={{ confirm: 'Leave', cancel: 'Stay' }}
      >
        {#snippet trigger(props)}
          <IconButton label="Leave" variant="ghost" {...props}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </IconButton>
        {/snippet}
      </AlertDialog>
      <Text weight="medium" style="margin-inline-end: auto">New offer</Text>
      <Text size="sm" tone="muted">Step {at + 1} of {STEPS.length}</Text>
    </Stack>
    <Progress
      label="How far you are"
      hideLabel
      size="sm"
      value={at + 1}
      max={STEPS.length}
    />
    <Stack gap={5} align="center" style="padding: 56px 20px">
      <Stack gap={2} align="center">
        <Heading as="h3" size={2}>{title}</Heading>
        <Text tone="muted">{text}</Text>
      </Stack>
      <Stack direction="row" gap={2}>
        <Button
          disabled={!at}
          onPress={() => {
            at = at - 1;
          }}
        >
          Back
        </Button>
        <Button
          variant="primary"
          disabled={at === STEPS.length - 1}
          onPress={() => {
            at = at + 1;
          }}
        >
          Next
        </Button>
      </Stack>
    </Stack>
  </Stack>
{/if}
