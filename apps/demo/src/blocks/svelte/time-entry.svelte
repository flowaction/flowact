<!-- The hours of a week for each task, with the sum of each day and each row. -->
<script lang="ts">
  import {
    Badge,
    Button,
    NumberInput,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const DAYS = ['Mon 18', 'Tue 19', 'Wed 20', 'Thu 21', 'Fri 22'];
  const FIRST: Readonly<Record<string, readonly (number | null)[]>> = {
    'Install the glass': [4, 6, 8, null, null],
    'Repair at Pier 3': [3, 2, null, null, null],
    Meetings: [1, null, 1, null, null],
  };
  const sum = (hours: readonly (number | null)[]) =>
    hours.reduce<number>((all, one) => all + (one ?? 0), 0);

  let week = $state.raw(FIRST);
  const names = $derived(Object.keys(week));
  const day = (i: number) => sum(names.map((name) => week[name]![i]!));
  const total = $derived(sum(DAYS.map((_, i) => day(i))));
</script>

<Stack gap={3}>
  <TableScroll label="Hours of the week">
    <Table size="sm" style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>Task</TableHead>
          {#each DAYS as name (name)}
            <TableHead>{name}</TableHead>
          {/each}
          <TableHead align="end">Sum</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each names as name (name)}
          <TableRow>
            <TableCell>{name}</TableCell>
            {#each DAYS as on, i (on)}
              <TableCell>
                <div style="inline-size: 78px">
                  <NumberInput
                    aria-label={`${name}, ${on}`}
                    size="sm"
                    min={0}
                    max={24}
                    step={0.5}
                    value={week[name]![i] ?? null}
                    onChange={(hours) => {
                      week = {
                        ...week,
                        [name]: week[name]!.map((was, at) => (at === i ? hours : was)),
                      };
                    }}
                  />
                </div>
              </TableCell>
            {/each}
            <TableCell align="end">{sum(week[name]!)}</TableCell>
          </TableRow>
        {/each}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>All</TableCell>
          {#each DAYS as on, i (on)}
            <TableCell>
              {day(i)}{#if day(i) > 8}{' '}<Badge size="sm" tone="warning">
                  Over 8
                </Badge>
              {/if}
            </TableCell>
          {/each}
          <TableCell align="end">{total}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  </TableScroll>
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Text tone="muted" size="sm" role="status">
      {total >= 40 ? 'The week is full.' : `${40 - total} of 40 hours are missing.`}
    </Text>
    <Stack direction="row" gap={2}>
      <Button
        onPress={() => {
          week = Object.fromEntries(
            names.map((name) => [
              name,
              DAYS.map((_, i) => week[name]![i] ?? (i ? week[name]![i - 1]! : null)),
            ])
          );
        }}
      >
        Copy the day before
      </Button>
      <Button
        variant="primary"
        onPress={() => void toast.success(`${total} hours sent`)}
      >
        Send
      </Button>
    </Stack>
  </Stack>
</Stack>
