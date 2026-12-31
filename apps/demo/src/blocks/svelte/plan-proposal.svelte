<!-- The assistant proposes a change to a plan. Before and after stand on one line of time. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    Checkbox,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const TASKS = [
    { id: 1, name: 'Install the glass', was: [0, 6], is: [0, 6], why: '' },
    {
      id: 2,
      name: 'Connect the heating',
      was: [0, 4],
      is: [2, 6],
      why: 'Ruth is away on Monday',
    },
    {
      id: 3,
      name: 'Hang the lights',
      was: [6, 9],
      is: [4, 7],
      why: 'Can start in the west bay',
    },
    {
      id: 4,
      name: 'Final check',
      was: [9, 12],
      is: [7, 10],
      why: 'Follows the lights',
    },
  ] as const;
  const DAYS = 12;

  let taken = $state.raw<readonly number[]>([2, 3, 4]);
  let said = $state(false);
  const end = $derived(
    Math.max(...TASKS.map((one) => (taken.includes(one.id) ? one.is : one.was)[1]))
  );
</script>

<Card style="max-inline-size: 680px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">Two days earlier, with the same people</CardTitle>
    <CardDescription>Take what you like. Nothing has moved yet.</CardDescription>
  </CardHeader>
  <CardContent>
    <Stack gap={4}>
      {#each TASKS as { id, name, was, is, why } (id)}
        {@const moves = was[0] !== is[0]}
        {@const on = taken.includes(id)}
        <Stack gap={1}>
          <Stack direction="row" gap={2} align="center" justify="between">
            {#if moves}
              <Checkbox
                label={name}
                disabled={said}
                checked={on}
                onChange={(next) => {
                  taken = next ? [...taken, id] : taken.filter((one) => one !== id);
                }}
              />
            {:else}
              <Text>{name}</Text>
            {/if}
            <Text size="sm" tone="muted">{why || 'Stays'}</Text>
          </Stack>
          <div
            role="img"
            aria-label={on && moves
              ? `Day ${was[0] + 1} becomes day ${is[0] + 1}`
              : `Starts on day ${was[0] + 1}`}
            style="position: relative; block-size: 18px; background: var(--fs-item-active-bg); border-radius: 3px"
          >
            {#if on && moves}
              <div
                style="position: {'absolute' as const}; inset-inline-start: {(was[0] /
                  DAYS) *
                  100}%; inline-size: {((was[1] - was[0]) / DAYS) *
                  100}%; border-radius: 3px; inset-block: 2px; border: 1px dashed var(--fs-muted-fg); box-sizing: border-box"
              ></div>
            {/if}
            <div
              style="position: {'absolute' as const}; inset-inline-start: {((on
                ? is
                : was)[0] /
                DAYS) *
                100}%; inline-size: {(((on ? is : was)[1] - (on ? is : was)[0]) /
                DAYS) *
                100}%; border-radius: 3px; inset-block: 5px; background: var(--fs-primary)"
            ></div>
          </div>
        </Stack>
      {/each}
    </Stack>
  </CardContent>
  <CardFooter style="gap: 8px; flex-wrap: wrap; align-items: center">
    <Text role="status" style="margin-inline-end: auto">
      {said ? 'Moved. ' : ''}{end < DAYS
        ? `Done ${DAYS - end} ${DAYS - end === 1 ? 'day' : 'days'} earlier`
        : 'Done on the same day'}
    </Text>
    {#if said}
      <Button
        onPress={() => {
          said = false;
        }}
      >
        Undo
      </Button>
    {:else}
      <Button
        variant="primary"
        disabled={!taken.length}
        onPress={() => {
          said = true;
        }}
      >
        Move {taken.length}
        {taken.length === 1 ? 'task' : 'tasks'}
      </Button>
    {/if}
  </CardFooter>
</Card>
