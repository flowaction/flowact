<!-- Before a task moves, see everything that would move with it. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertTitle,
    Button,
    Slider,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    Text,
  } from '@flowact/ui-svelte';

  const CHAIN = [
    { name: 'Install the glass', end: 28, owner: 'Kenji Arai' },
    { name: 'Hang the lights', end: 33, owner: 'Ines Moreau' },
    { name: 'Final check', end: 36, owner: 'Hana Seo' },
    { name: 'Hand over', end: 36, owner: 'Hana Seo' },
  ];
  const PROMISED = 38;
  const text = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const day = (n: number) => text.format(Date.UTC(2027, 0, n));

  let days = $state(3);
  let kept = $state(0);
  const late = $derived(CHAIN.at(-1)!.end + kept + days - PROMISED);
</script>

<Stack gap={4} style="max-inline-size: 640px; margin-inline: auto">
  <Stack gap={2}>
    <Text weight="medium">
      What if the glass comes {days}
      {days === 1 ? 'day' : 'days'} late?
    </Text>
    <Slider
      aria-label="Days late"
      min={0}
      max={7}
      marks={[0, 7]}
      value={days}
      onChange={(next: number) => {
        days = next;
      }}
    />
  </Stack>
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>Task</TableHead>
        <TableHead align="end">Ends</TableHead>
        <TableHead align="end">Would end</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {#each CHAIN as { name, end, owner } (name)}
        <TableRow>
          <TableCell>
            <Stack gap={0}>{name}<Text size="sm" tone="muted">{owner}</Text></Stack>
          </TableCell>
          <TableCell align="end">{day(end + kept)}</TableCell>
          <TableCell align="end">
            {#if days}
              <strong>{day(end + kept + days)}</strong>
            {:else}{day(end + kept + days)}{/if}
          </TableCell>
        </TableRow>
      {/each}
    </TableBody>
  </Table>
  <Alert tone={late > 0 ? 'danger' : 'success'} live="polite">
    <AlertTitle>
      {late > 0
        ? `${late} ${late === 1 ? 'day' : 'days'} after the promised day`
        : 'The promised day holds'}
    </AlertTitle>
    <AlertDescription>Hand over is promised for {day(PROMISED)}.</AlertDescription>
  </Alert>
  <Stack direction="row" gap={2} justify="end">
    <Button
      disabled={!kept}
      onPress={() => {
        kept = 0;
      }}
    >
      Undo
    </Button>
    <Button
      variant="primary"
      disabled={!days}
      onPress={() => {
        kept = kept + days;
        days = 0;
      }}
    >
      Move all four
    </Button>
  </Stack>
</Stack>
