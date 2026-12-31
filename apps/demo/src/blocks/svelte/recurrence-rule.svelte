<!-- How often something comes back, in words you can check, with the next dates. -->
<script lang="ts">
  import {
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    DatePicker,
    NativeSelect,
    NumberInput,
    RadioGroup,
    Separator,
    Stack,
    Tag,
    Text,
  } from '@flowact/ui-svelte';

  const UNITS = [
    { value: 'day', label: 'days' },
    { value: 'week', label: 'weeks' },
  ];
  const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({
    value: String(i + 1),
    label,
  }));
  const ENDS = [
    { value: 'never', label: 'Never' },
    { value: 'day', label: 'On a day' },
  ];
  const FIRST = Date.UTC(2027, 0, 18),
    DAY = 86_400_000;
  const text = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  /** The first `count` days of the rule, from Monday, January 18. */
  function next(
    every: number,
    unit: string,
    days: readonly string[],
    until: string | null,
    count = 5
  ) {
    const found: number[] = [];
    for (let i = 0; i < 1500 && found.length < count; i++) {
      const at = FIRST + i * DAY;
      if (until && at > Date.parse(until)) break;
      if (
        unit === 'day'
          ? i % every === 0
          : Math.floor(i / 7) % every === 0 && days.includes(String((i % 7) + 1))
      )
        found.push(at);
    }
    return found;
  }

  let every = $state<number | null>(2);
  let unit = $state('week');
  let days = $state.raw<readonly string[]>(['1', '4']);
  let ends = $state('never');
  let until = $state<string | null>('2027-02-28');
  const dates = $derived(next(every || 1, unit, days, ends === 'day' ? until : null));
</script>

<Card style="max-inline-size: 560px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Clean the filters</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      <Stack direction="row" gap={2} align="center" wrap>
        <Text>Every</Text>
        <div style="inline-size: 90px">
          <NumberInput
            aria-label="How many"
            min={1}
            max={30}
            value={every}
            onChange={(next) => {
              every = next;
            }}
          />
        </div>
        <div style="inline-size: 120px">
          <NativeSelect
            aria-label="Days or weeks"
            items={UNITS}
            value={unit}
            onChange={(next: string) => {
              unit = next;
            }}
          />
        </div>
      </Stack>
      {#if unit === 'week'}
        <Stack role="group" aria-label="On these days" direction="row" gap={2} wrap>
          {#each WEEK as { value, label } (value)}
            <Tag
              {label}
              selectable
              selected={days.includes(value)}
              onChange={(on) => {
                days = on ? [...days, value] : days.filter((one) => one !== value);
              }}
            />
          {/each}
        </Stack>
      {/if}
      <RadioGroup
        label="Ends"
        items={ENDS}
        value={ends}
        onChange={(next: string) => {
          ends = next;
        }}
        orientation="horizontal"
      />
      {#if ends === 'day'}
        <DatePicker
          aria-label="Last day"
          min="2027-01-18"
          value={until}
          onChange={(next) => {
            until = next;
          }}
        />
      {/if}
      <Separator />
      <Stack gap={2} role="status">
        <Text weight="medium">
          {dates.length ? 'The next ones' : 'It never happens. Choose a day.'}
        </Text>
        <Stack direction="row" gap={2} wrap>
          {#each dates as at (at)}
            <Badge>{text.format(at)}</Badge>
          {/each}
        </Stack>
      </Stack>
    </Stack>
  </CardContent>
</Card>
