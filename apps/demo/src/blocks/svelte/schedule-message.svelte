<!-- Write now, send later: a time that suits the other side, and a way to stop it. -->
<script lang="ts">
  import {
    Alert,
    AlertActions,
    AlertDescription,
    AlertTitle,
    Button,
    DateTimePicker,
    Field,
    Stack,
    Text,
    Textarea,
    toast,
  } from '@flowact/ui-svelte';

  const TIMES = [
    { value: '2027-01-20T08:00', label: 'Tomorrow, 08:00' },
    { value: '2027-01-20T13:00', label: 'Tomorrow, 13:00' },
    { value: '2027-01-25T08:00', label: 'Monday, 08:00' },
  ];
  const AHEAD = 9;
  const text = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  });
  const there = (at: string) =>
    text.format(Date.parse(`${at}:00Z`) + AHEAD * 3_600_000);

  let words = $state('The glass is on its way. Can you be at the gate?');
  let at = $state<string | null>('2027-01-20T08:00');
  let waits = $state(false);
  const hour = $derived(at ? (Number(at.slice(11, 13)) + AHEAD) % 24 : 12);
  const asleep = $derived(hour < 7 || hour >= 22);
</script>

<Stack gap={4} style="max-inline-size: 520px; margin-inline: auto">
  <Field label="To Kenji, in Osaka">
    <Textarea
      rows={3}
      readOnly={waits}
      value={words}
      onChange={(next: string) => {
        words = next;
      }}
    />
  </Field>
  {#if waits && at}
    <Alert tone="info" live="polite">
      <AlertTitle>It waits</AlertTitle>
      <AlertDescription>Kenji gets it on {there(at)}, in Osaka.</AlertDescription>
      <AlertActions>
        <Button
          size="sm"
          onPress={() => {
            waits = false;
          }}
        >
          Stop it
        </Button>
      </AlertActions>
    </Alert>
  {:else}
    <Stack direction="row" gap={2} wrap>
      {#each TIMES as { value, label } (value)}
        <Button
          size="sm"
          aria-pressed={at === value}
          variant={at === value ? 'secondary' : 'outline'}
          onPress={() => {
            at = value;
          }}
        >
          {label}
        </Button>
      {/each}
    </Stack>
    <Field label="Or at">
      <DateTimePicker
        clearable={false}
        min="2027-01-19T12:00"
        value={at}
        onChange={(next) => {
          at = next;
        }}
      />
    </Field>
    <Text size="sm" tone={asleep ? 'danger' : 'muted'}>
      {at
        ? `${there(at)} in Osaka${asleep ? '. Most people sleep then.' : ''}`
        : 'Choose a time'}
    </Text>
    <Stack direction="row" gap={2} justify="end">
      <Button disabled={!words.trim()} onPress={() => void toast.success('Sent')}>
        Send now
      </Button>
      <Button
        variant="primary"
        disabled={!at || !words.trim()}
        onPress={() => {
          waits = true;
        }}
      >
        Send later
      </Button>
    </Stack>
  {/if}
</Stack>
