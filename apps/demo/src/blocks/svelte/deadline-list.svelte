<!-- Promised days against the day each task is really done, with what is left between. -->
<script lang="ts">
  import { Badge, Button, Stack, Text } from '@flowact/ui-svelte';

  const TASKS = [
    { id: 'glass', name: 'Install the glass', done: 28, due: 30 },
    { id: 'heating', name: 'Connect the heating', done: 26, due: 26 },
    { id: 'lights', name: 'Hang the lights', done: 33, due: 31 },
    { id: 'check', name: 'Final check', done: 36, due: 41 },
  ];
  const FROM = 18,
    TO = 44;
  const text = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const day = (n: number) => text.format(Date.UTC(2027, 0, n));
  const left = (n: number) => `${((n - FROM) / (TO - FROM)) * 100}%`;

  let tasks = $state.raw(TASKS);
  const late = $derived(tasks.filter(({ done, due }) => done > due).length);
</script>

<Stack gap={4} style="max-inline-size: 720px; margin-inline: auto">
  <Text role="status" weight="medium">
    {late ? `${late} of ${tasks.length} end after the promised day` : 'All end in time'}
  </Text>
  {#each tasks as { id, name, done, due } (id)}
    {@const room = due - done}
    <Stack gap={2}>
      <Stack direction="row" gap={2} align="center" wrap>
        <Text weight="medium" style="flex: 1 1 140px">{name}</Text>
        <Badge size="sm" tone={room < 0 ? 'danger' : room < 2 ? 'warning' : 'success'}>
          {room < 0 ? `${-room} days late` : room ? `${room} days left` : 'No day left'}
        </Badge>
        <Button
          size="sm"
          aria-label={`Promise a day later: ${name}`}
          onPress={() => {
            tasks = tasks.map((one) =>
              one.id === id ? { ...one, due: due + 1 } : one
            );
          }}
        >
          A day later
        </Button>
      </Stack>
      <div
        role="img"
        aria-label={`Done ${day(done)}, promised for ${day(due)}`}
        style="position: relative; block-size: 14px; border-radius: 4px; background: var(--fs-item-active-bg)"
      >
        <div
          style="position: absolute; inset-block: 3px; inset-inline-start: 0; inline-size: {left(
            done
          )}; border-radius: 4px; background: {room < 0
            ? 'var(--fs-danger)'
            : 'var(--fs-primary)'}"
        ></div>
        <div
          style="position: absolute; inset-block: -3px; inset-inline-start: {left(
            due
          )}; border-inline-start: 3px solid var(--fs-fg)"
        ></div>
      </div>
      <Text size="sm" tone="muted">Done {day(done)}, promised for {day(due)}</Text>
    </Stack>
  {/each}
</Stack>
