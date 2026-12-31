<!-- One table in its four states: loading, failed, empty, and full. -->
<script lang="ts">
  import {
    Alert,
    AlertActions,
    AlertDescription,
    AlertTitle,
    Button,
    Empty,
    EmptyDescription,
    EmptyTitle,
    Skeleton,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { dayText, euros, ORDERS } from './orders.ts';

  const STATES = ['Loading', 'Failed', 'Empty', 'Rows'].map((value) => ({
    value,
    label: value,
  }));

  let status = $state('Failed');
  // Stands in for your request: it takes a second, then the rows are there.
  $effect(() => {
    if (status !== 'Loading') return;
    const timer = setTimeout(() => {
      status = 'Rows';
    }, 2500);
    return () => clearTimeout(timer);
  });
</script>

<Stack gap={3}>
  <ToggleGroup
    label="State"
    size="sm"
    items={STATES}
    value={[status]}
    onChange={([next]) => {
      if (next) status = next;
    }}
    variant="segmented"
    emptiable={false}
    style="align-self: start"
  />
  <TableScroll label="Orders">
    <Table
      aria-busy={status === 'Loading'}
      style="white-space: nowrap; table-layout: fixed; min-inline-size: {status ===
      'Rows'
        ? 420
        : 0}px"
    >
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Day</TableHead>
          <TableHead align="end">Sum</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#if status === 'Rows'}{#each ORDERS.slice(0, 5) as one (one.id)}
            <TableRow>
              <TableCell>{one.id}</TableCell>
              <TableCell>{one.customer}</TableCell>
              <TableCell>{dayText(one.day)}</TableCell>
              <TableCell align="end">{euros(one.sum)}</TableCell>
            </TableRow>
          {/each}
        {/if}
        {#if status === 'Loading'}{#each [70, 90, 60, 80, 65] as width (width)}
            <TableRow>
              {#each [1, 2, 3, 4] as n (n)}
                <TableCell><Skeleton style="inline-size: {width}%" /></TableCell>
              {/each}
            </TableRow>
          {/each}
        {/if}
        {#if status === 'Empty'}
          <TableRow>
            <TableCell colspan={4}>
              <Empty style="margin-inline: auto">
                <EmptyTitle>No orders yet</EmptyTitle>
                <EmptyDescription>
                  The first one shows up here by itself.
                </EmptyDescription>
              </Empty>
            </TableCell>
          </TableRow>
        {/if}
        {#if status === 'Failed'}
          <TableRow>
            <TableCell colspan={4} style="white-space: normal">
              <Alert tone="danger" live="assertive">
                <AlertTitle>The orders did not load</AlertTitle>
                <AlertDescription>
                  The server did not answer in ten seconds.
                </AlertDescription>
                <AlertActions>
                  <Button
                    size="sm"
                    onPress={() => {
                      status = 'Loading';
                    }}
                  >
                    Try again
                  </Button>
                </AlertActions>
              </Alert>
            </TableCell>
          </TableRow>
        {/if}
      </TableBody>
    </Table>
  </TableScroll>
</Stack>
