<!-- A row that opens to what is behind it, without leaving the table. -->
<script lang="ts">
  import {
    Badge,
    Button,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    IconButton,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    toast,
    VisuallyHidden,
  } from '@flowact/ui-svelte';
  import { dayText, euros, ORDERS, TONE } from './orders.ts';

  const THINGS = ['Desk lamp', 'Step stool', 'Hall bench'];

  let open = $state.raw<readonly string[]>(['A-2042']);
</script>

<TableScroll label="Orders">
  <Table style="white-space: nowrap">
    <TableHeader>
      <TableRow>
        <TableHead><VisuallyHidden>Details</VisuallyHidden></TableHead>
        <TableHead>Order</TableHead>
        <TableHead>Customer</TableHead>
        <TableHead>State</TableHead>
        <TableHead align="end">Sum</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {#each ORDERS.slice(0, 5) as one, i (one.id)}
        {@const on = open.includes(one.id)}
        <TableRow>
          <TableCell>
            <IconButton
              size="sm"
              variant="ghost"
              label={`Details of ${one.id}`}
              aria-expanded={on}
              onPress={() => {
                open = on ? open.filter((id) => id !== one.id) : [...open, one.id];
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                style="rotate: {on ? '90deg' : '0deg'}"
              >
                <path d="M9 5l7 7-7 7" />
              </svg>
            </IconButton>
          </TableCell>
          <TableCell>{one.id}</TableCell>
          <TableCell>{one.customer}</TableCell>
          <TableCell>
            <Badge size="sm" tone={TONE[one.state]}>{one.state}</Badge>
          </TableCell>
          <TableCell align="end">{euros(one.sum)}</TableCell>
        </TableRow>
        {#if on}
          <TableRow>
            <TableCell />
            <TableCell colspan={4}>
              <Stack
                direction="row"
                gap={6}
                justify="between"
                wrap
                style="padding-block: 8px"
              >
                <DataList size="sm">
                  {#each [['Ordered', dayText(one.day)], ['Region', one.region], ['What', `${1 + (i % 3)} ${THINGS[i % 3]}`]] as [label, value] (label)}
                    <DataListItem>
                      <DataListLabel>{label}</DataListLabel>
                      <DataListValue>{value}</DataListValue>
                    </DataListItem>
                  {/each}
                </DataList>
                <Stack direction="row" gap={2} align="end">
                  <Button size="sm" onPress={() => void toast(`A note on ${one.id}`)}>
                    Add a note
                  </Button>
                  <Button size="sm" onPress={() => void toast(`${one.id} opens`)}>
                    Open the order
                  </Button>
                </Stack>
              </Stack>
            </TableCell>
          </TableRow>
        {/if}
      {/each}
    </TableBody>
  </Table>
</TableScroll>
