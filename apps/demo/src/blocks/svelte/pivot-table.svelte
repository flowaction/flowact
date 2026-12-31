<!-- Choose what stands down the side, what stands on top, and what is added up. -->
<script lang="ts">
  import {
    Field,
    NativeSelect,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { euros, ORDERS } from './orders.ts';

  const SIDES = [
    { value: 'customer', label: 'Customer' },
    { value: 'region', label: 'Region' },
    { value: 'state', label: 'State' },
  ];
  const WHAT = [
    { value: 'sum', label: 'Sum' },
    { value: 'count', label: 'Orders' },
  ];
  type Side = 'customer' | 'region' | 'state';

  let down = $state<Side>('region');
  let over = $state<Side>('state');
  let what = $state('sum');
  const names = (side: Side) => [...new Set(ORDERS.map((one) => one[side]))].sort();
  const value = (row?: string, column?: string) => {
    const list = ORDERS.filter(
      (one) => (!row || one[down] === row) && (!column || one[over] === column)
    );
    return what === 'sum' ? list.reduce((sum, one) => sum + one.sum, 0) : list.length;
  };
  const show = (is: number) => (is ? (what === 'sum' ? euros(is) : is) : '');
  // The two sides change places when one takes what the other has.
  const pick = (which: 'down' | 'over', next: Side) => {
    if (which === 'down') {
      if (next === over) over = down;
      down = next;
    } else {
      if (next === down) down = over;
      over = next;
    }
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={3} align="end" wrap>
    <div style="inline-size: 130px">
      <Field label="Down the side">
        <NativeSelect
          items={SIDES}
          value={down}
          onChange={(next) => pick('down', next as Side)}
        />
      </Field>
    </div>
    <div style="inline-size: 130px">
      <Field label="On top">
        <NativeSelect
          items={SIDES}
          value={over}
          onChange={(next) => pick('over', next as Side)}
        />
      </Field>
    </div>
    <ToggleGroup
      label="Add up"
      items={WHAT}
      value={[what]}
      onChange={([next]) => {
        if (next) what = next;
      }}
      variant="segmented"
      emptiable={false}
    />
  </Stack>
  <TableScroll label="Orders added up">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>{SIDES.find((one) => one.value === down)!.label}</TableHead>
          {#each names(over) as name (name)}
            <TableHead align="end">{name}</TableHead>
          {/each}
          <TableHead align="end">All</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each names(down) as row (row)}
          <TableRow>
            <TableHead scope="row">{row}</TableHead>
            {#each names(over) as column (column)}
              <TableCell align="end">{show(value(row, column))}</TableCell>
            {/each}
            <TableCell align="end"><strong>{show(value(row))}</strong></TableCell>
          </TableRow>
        {/each}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>All</TableCell>
          {#each names(over) as column (column)}
            <TableCell align="end">{show(value(undefined, column))}</TableCell>
          {/each}
          <TableCell align="end">{show(value())}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  </TableScroll>
</Stack>
