<!-- Choose a day and how many you are, then a room and a time that is still free. -->
<script lang="ts">
  import {
    Badge,
    Button,
    DatePicker,
    Item,
    ItemContent,
    ItemDescription,
    ItemTitle,
    NumberInput,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const ROOMS = [
    { name: 'Garden', seats: 4, busy: [9, 10, 14] },
    { name: 'Harbor', seats: 8, busy: [9, 11, 13, 15] },
    { name: 'Library', seats: 14, busy: [10, 11, 12] },
  ];
  const HOURS = [9, 10, 11, 12, 13, 14, 15, 16];
  const text = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

  let day = $state('2027-01-20');
  let people = $state(5);
  let mine = $state.raw<readonly string[]>([]);
  let pick = $state<{ room: string; hour: string }>();
  const key = (room: string, hour: string) => `${day} ${room} ${hour}`;
  // Another day has other meetings.
  const shift = $derived(Number(day.slice(-2)) % 4);
</script>

<Stack gap={4}>
  <Stack direction="row" gap={3} align="center" wrap>
    <DatePicker
      aria-label="Day"
      min="2027-01-20"
      clearable={false}
      value={day}
      onChange={(next) => {
        if (next) {
          day = next;
          pick = undefined;
        }
      }}
    />
    <div style="inline-size: 150px">
      <NumberInput
        aria-label="People"
        min={1}
        max={14}
        suffix="people"
        value={people}
        onChange={(next) => {
          people = next ?? 1;
          pick = undefined;
        }}
      />
    </div>
  </Stack>
  {#each ROOMS as { name, seats, busy } (name)}
    {@const small = seats < people}
    <Item variant="outline" style="flex-wrap: wrap">
      <ItemContent style="flex: 1 1 130px">
        <ItemTitle>{name}</ItemTitle>
        <ItemDescription>{seats} seats</ItemDescription>
      </ItemContent>
      {#if small}
        <Badge tone="warning">Too small</Badge>
      {:else}
        <Stack
          role="group"
          aria-label={`Times in ${name}`}
          direction="row"
          gap={1}
          wrap
        >
          {#each HOURS.map(text) as hour, i (hour)}
            {@const on = pick?.room === name && pick.hour === hour}
            <Button
              size="sm"
              variant={on ? 'primary' : 'outline'}
              aria-pressed={on}
              disabled={busy.includes(9 + ((i + shift) % 8)) ||
                mine.includes(key(name, hour))}
              onPress={() => {
                pick = { room: name, hour };
              }}
            >
              {hour}
            </Button>
          {/each}
        </Stack>
      {/if}
    </Item>
  {/each}
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Text tone="muted" role="status">
      {pick ? `${pick.room}, ${pick.hour}, one hour` : 'Pick a time that is free.'}
    </Text>
    <Button
      variant="primary"
      disabled={!pick}
      onPress={() => {
        const pickBefore = pick;
        mine = [...mine, key(pickBefore!.room, pickBefore!.hour)];
        pick = undefined;
        toast.success(`${pickBefore!.room} is yours at ${pickBefore!.hour}`);
      }}
    >
      Book
    </Button>
  </Stack>
</Stack>
