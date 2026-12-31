<!-- Pick rows, and a bar says how many and what can be done with them. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Checkbox,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    toast,
    Toolbar,
    ToolbarButton,
    ToolbarSeparator,
  } from '@flowact/ui-svelte';
  import { euros, type Order, ORDERS, TONE } from './orders.ts';

  let orders = $state.raw<readonly Order[]>(ORDERS.slice(0, 6));
  let picked = $state.raw<readonly string[]>(['A-2042', 'A-2044']);
  const all = $derived(orders.length > 0 && picked.length === orders.length);
  const change = (next: readonly Order[], said: string) => {
    const ordersBefore = orders;
    orders = next;
    picked = [];
    toast(said, {
      action: {
        label: 'Undo',
        onPress: () => {
          orders = ordersBefore;
        },
      },
    });
  };
</script>

<Stack gap={3}>
  <TableScroll label="Orders">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>
            <Checkbox
              aria-label="Pick every order"
              checked={all}
              indeterminate={!all && picked.length > 0}
              onChange={() => {
                picked = all ? [] : orders.map(({ id }) => id);
              }}
            />
          </TableHead>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>State</TableHead>
          <TableHead align="end">Sum</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {#each orders as one (one.id)}
          {@const on = picked.includes(one.id)}
          <TableRow selected={on}>
            <TableCell>
              <Checkbox
                aria-label={`Pick ${one.id}`}
                checked={on}
                onChange={() => {
                  picked = on
                    ? picked.filter((id) => id !== one.id)
                    : [...picked, one.id];
                }}
              />
            </TableCell>
            <TableCell>{one.id}</TableCell>
            <TableCell>{one.customer}</TableCell>
            <TableCell>
              <Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge>
            </TableCell>
            <TableCell align="end">{euros(one.sum)}</TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableScroll>
  <Stack direction="row" justify="center" style="min-block-size: 50px">
    {#if picked.length}
      <Toolbar label="Picked orders" style="inline-size: fit-content">
        <Text size="sm" weight="medium" role="status" style="padding-inline: 8px">
          {picked.length} picked
        </Text>
        <ToolbarSeparator />
        <ToolbarButton
          onPress={() =>
            change(
              orders.map((one) =>
                picked.includes(one.id) ? { ...one, state: 'Sent' } : one
              ),
              `${picked.length} marked as sent`
            )}
        >
          Mark as sent
        </ToolbarButton>
        <ToolbarButton
          tone="danger"
          onPress={() =>
            change(
              orders.filter((one) => !picked.includes(one.id)),
              `${picked.length} deleted`
            )}
        >
          Delete
        </ToolbarButton>
        <ToolbarButton
          onPress={() => {
            picked = [];
          }}
        >
          Clear
        </ToolbarButton>
      </Toolbar>
    {:else if orders.length}
      <Text tone="muted" size="sm">Pick a row to work with it.</Text>
    {:else}
      <Button
        onPress={() => {
          orders = ORDERS.slice(0, 6);
        }}
      >
        Bring the orders back
      </Button>
    {/if}
  </Stack>
</Stack>
