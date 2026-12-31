<!-- Rows inside rows: fold a part of the work, and its line keeps the sum. -->
<script lang="ts">
  import { createStore, type RowQuery } from '@flowact/data';
  import { Grid } from '@flowact/svelte';
  import type { ColumnDef } from '@flowact/grid';
  import { Button, Stack, Text } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  interface Cost {
    readonly id: string;
    readonly name: string;
    readonly parent?: string;
    readonly plan?: number;
    readonly spent?: number;
  }
  const COSTS: readonly Cost[] = [
    { id: 'prepare', name: 'Prepare' },
    { id: 'survey', name: 'Site survey', parent: 'prepare', plan: 900, spent: 860 },
    {
      id: 'frames',
      name: 'Remove old frames',
      parent: 'prepare',
      plan: 2400,
      spent: 2750,
    },
    { id: 'build', name: 'Build' },
    { id: 'glass', name: 'Glass', parent: 'build', plan: 12_600, spent: 12_600 },
    { id: 'work', name: 'Work on the glass', parent: 'build', plan: 5200, spent: 1300 },
    { id: 'heating', name: 'Heating', parent: 'build', plan: 7400, spent: 5100 },
    { id: 'open', name: 'Hand over' },
    { id: 'check', name: 'Final check', parent: 'open', plan: 600, spent: 0 },
  ];
  const PARTS = COSTS.filter((one) => !one.parent).map(({ id }) => id);
  const sum = (cost: Cost, key: 'plan' | 'spent'): number =>
    cost[key] ??
    COSTS.filter(({ parent }) => parent === cost.id).reduce(
      (all, one) => all + sum(one, key),
      0
    );
  const left = (cost: Cost) => sum(cost, 'plan') - sum(cost, 'spent');
  const store = createStore<Cost>({ getId: (one) => one.id, records: COSTS });
  const number = (
    id: string,
    header: string,
    value: (cost: Cost) => number
  ): ColumnDef<Cost> => ({
    id,
    header,
    width: 130,
    align: 'end',
    type: 'number',
    value,
    format: (is) => euros(Number(is)),
  });
  const columns: ColumnDef<Cost>[] = [
    { id: 'name', header: 'Part', width: 240, value: (one) => one.name },
    number('plan', 'Planned', (one) => sum(one, 'plan')),
    number('spent', 'Spent', (one) => sum(one, 'spent')),
    number('left', 'Left', left),
  ];

  let closed = $state.raw<RowQuery<Cost>['collapsed']>(new Set(['prepare']));
  const query = $derived({
    parent: (one: Cost) => one.parent,
    ...(closed && { collapsed: closed }),
  });
  const total = PARTS.reduce((all, id) => all + left(store.get(id)!), 0);
</script>

<Stack gap={3} style="max-inline-size: 640px; margin-inline: auto">
  <Stack direction="row" gap={2} align="center" wrap>
    <Button
      size="sm"
      onPress={() => {
        closed = new Set();
      }}
    >
      Open all
    </Button>
    <Button
      size="sm"
      onPress={() => {
        closed = new Set(PARTS);
      }}
    >
      Fold all
    </Button>
    <Text tone="muted" size="sm" style="margin-inline-start: auto">
      {euros(total)} left in all
    </Text>
  </Stack>
  <div style="height: 330px">
    <Grid
      source={store}
      {columns}
      {query}
      onQueryChange={(next) => {
        closed = next.collapsed;
      }}
      treeColumn="name"
      rowHeight={38}
      label="Costs"
    />
  </div>
</Stack>
