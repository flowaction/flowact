<!-- The hours you can be booked. Press the cells, or a whole day. -->
<script lang="ts">
  import {
    Button,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    VisuallyHidden,
  } from '@flowact/ui-svelte';

  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const HOURS = [8, 9, 10, 11, 13, 14, 15, 16];
  const START = DAYS.flatMap((day) =>
    day === 'Wed'
      ? []
      : HOURS.filter((hour) => hour > 8 && hour < 15).map((hour) => `${day} ${hour}`)
  );

  let free = $state.raw<ReadonlySet<string>>(new Set(START));
  const put = (keys: readonly string[], on: boolean) => {
    free = new Set(
      on ? [...free, ...keys] : [...free].filter((key) => !keys.includes(key))
    );
  };
</script>

<Stack gap={3} style="max-inline-size: 640px; margin-inline: auto">
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Text role="status" weight="medium">{free.size} hours a week</Text>
    <Stack direction="row" gap={2}>
      <Button
        size="sm"
        variant="ghost"
        onPress={() => {
          free = new Set();
        }}
      >
        Clear
      </Button>
      <Button
        size="sm"
        onPress={() => {
          free = new Set(START);
        }}
      >
        Usual hours
      </Button>
    </Stack>
  </Stack>
  <TableScroll label="Hours you can be booked">
    <Table size="sm">
      <TableHeader>
        <TableRow>
          <TableHead><VisuallyHidden>Hour</VisuallyHidden></TableHead>
          {#each DAYS as day (day)}
            {@const keys = HOURS.map((hour) => `${day} ${hour}`)}
            {@const all = keys.every((key) => free.has(key))}
            <TableHead align="center">
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={all}
                aria-label={`${day}, the whole day`}
                onPress={() => put(keys, !all)}
              >
                {day}
              </Button>
            </TableHead>
          {/each}
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each HOURS as hour (hour)}
          <TableRow>
            <TableHead scope="row">{hour}:00</TableHead>
            {#each DAYS as day (day)}
              {@const key = `${day} ${hour}`}
              {@const on = free.has(key)}
              <TableCell style="padding: 2px">
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`${day}, ${hour}:00`}
                  onclick={() => put([key], !on)}
                  style="display: block; inline-size: 100%; min-inline-size: 48px; block-size: 28px; border: 1px solid var(--fs-border); border-radius: 4px; cursor: pointer; background: {on
                    ? 'var(--fs-primary)'
                    : 'transparent'}"
                ></button>
              </TableCell>
            {/each}
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
