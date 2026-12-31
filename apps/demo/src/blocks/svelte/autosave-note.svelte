<!-- A note that saves itself, says when it did, and keeps the text when it could not. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Field,
    Stack,
    Switch,
    Text,
    Textarea,
  } from '@flowact/ui-svelte';

  const LOOK = {
    saved: ['Saved', 'success'],
    waiting: ['Not saved yet', 'warning'],
    saving: ['Saving', 'info'],
    failed: ['Not saved, no connection', 'danger'],
  } as const;

  let text = $state(
    'The old frames come out on Thursday. Ola needs a second pair of hands.'
  );
  let status = $state<keyof typeof LOOK>('saved');
  let online = $state(true);
  // Stands in for your request: it starts when nobody has typed for a moment.
  $effect(() => {
    (void text, online);
    if (status !== 'waiting' && status !== 'saving') return;
    const timer = setTimeout(() => {
      status = status === 'waiting' ? 'saving' : online ? 'saved' : 'failed';
    }, 700);
    return () => clearTimeout(timer);
  });
</script>

<Stack gap={3} style="max-inline-size: 600px; margin-inline: auto">
  <Field label="Note on the job">
    <Textarea
      rows={5}
      value={text}
      onChange={(next) => {
        text = next;
        status = 'waiting';
      }}
    />
  </Field>
  <Stack direction="row" gap={3} align="center" wrap>
    <Badge role="status" tone={LOOK[status][1]}>{LOOK[status][0]}</Badge>
    {#if status === 'failed'}
      <Button
        size="sm"
        onPress={() => {
          status = 'saving';
        }}
      >
        Try again
      </Button>
    {/if}
    <Text size="sm" tone="muted" style="margin-inline-end: auto">
      {text.trim() ? text.trim().split(/\s+/).length : 0} words
    </Text>
    <Switch
      label="Connected"
      checked={online}
      onChange={(next: boolean) => {
        online = next;
      }}
    />
  </Stack>
</Stack>
