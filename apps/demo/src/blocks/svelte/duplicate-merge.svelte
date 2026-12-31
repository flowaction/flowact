<!-- Two records that may be one person: choose which value stays in each line, then join them. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Heading,
    RadioGroup,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const LINES = [
    { id: 'name', label: 'Name', a: 'Clara Mendes', b: 'C. Mendes' },
    { id: 'mail', label: 'Email', a: 'clara@example.com', b: 'c.mendes@example.com' },
    { id: 'phone', label: 'Phone', a: 'None', b: '555 0142' },
    { id: 'city', label: 'City', a: 'Lisbon', b: 'Lisbon' },
  ];
  const FIRST: Readonly<Record<string, string>> = { name: 'a', mail: 'a', phone: 'b' };

  let keep = $state.raw(FIRST);
  let done = $state(false);
  const kept = $derived(
    LINES.map((one) => ({ ...one, value: one[(keep[one.id] ?? 'a') as 'a' | 'b'] }))
  );
</script>

{#if done}
  <Alert tone="success" style="max-inline-size: 560px; margin-inline: auto">
    <AlertTitle>One record is left</AlertTitle>
    <AlertDescription>
      <Stack gap={2}>
        <span>
          {kept.map(({ value }) => value).join(', ')}. It has the 7 orders of both.
        </span>
        <Stack direction="row">
          <Button
            size="sm"
            onPress={() => {
              done = false;
            }}
          >
            Undo
          </Button>
        </Stack>
      </Stack>
    </AlertDescription>
  </Alert>
{:else}
  <Stack gap={4} style="max-inline-size: 560px; margin-inline: auto">
    <Stack direction="row" gap={2} align="center" justify="between" wrap>
      <Heading as="h3" size={3}>Is this one person?</Heading>
      <Badge tone="warning">2 of 4 are the same or close</Badge>
    </Stack>
    {#each LINES as { id, label, a, b } (id)}{#if a === b}
        <Stack gap={1}>
          <Text weight="medium">{label}</Text>
          <Text tone="muted">{a}, the same in both</Text>
        </Stack>
      {:else}
        <RadioGroup
          {label}
          orientation="horizontal"
          items={[
            { value: 'a', label: a },
            { value: 'b', label: b },
          ]}
          value={keep[id]!}
          onChange={(next) => {
            keep = { ...keep, [id]: next };
          }}
        />
      {/if}
    {/each}
    <Stack direction="row" gap={2} justify="end">
      <Button
        variant="ghost"
        onPress={() => {
          keep = FIRST;
        }}
      >
        Reset
      </Button>
      <Button
        variant="primary"
        onPress={() => {
          done = true;
        }}
      >
        Join them
      </Button>
    </Stack>
  </Stack>
{/if}
