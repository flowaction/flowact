<!-- As many lines as the offer needs: add, copy, or remove one, and the sum follows. -->
<script lang="ts">
  import {
    Button,
    DropdownMenu,
    Input,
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
    VisuallyHidden,
  } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  interface Line {
    readonly id: number;
    readonly name: string;
    readonly count: number;
    readonly price: number;
  }
  const DOES = [
    { value: 'copy', label: 'Copy the line' },
    { value: 'remove', label: 'Remove the line', tone: 'danger' as const },
  ];

  let lines = $state.raw<readonly Line[]>([
    { id: 1, name: 'Glass, 120 x 80', count: 24, price: 310 },
    { id: 2, name: 'Setting it in', count: 6, price: 420 },
  ]);
  let table = $state<HTMLDivElement>();
  const next = $derived(Math.max(0, ...lines.map(({ id }) => id)) + 1);
  const change = (id: number, to: Partial<Line>) => {
    lines = lines.map((one) => (one.id === id ? { ...one, ...to } : one));
  };
  const add = () => {
    lines = [...lines, { id: next, name: '', count: 1, price: 0 }];
    // The new line is where the person goes on writing.
    requestAnimationFrame(() =>
      table?.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus()
    );
  };
  const act = (what: string, line: Line) => {
    lines =
      what === 'copy'
        ? lines.flatMap((one) => (one === line ? [one, { ...one, id: next }] : [one]))
        : lines.filter((one) => one !== line);
  };
</script>

<Stack gap={3}>
  <div bind:this={table}>
    <TableScroll label="Lines of the offer">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>What</TableHead>
            <TableHead>Count</TableHead>
            <TableHead>Price</TableHead>
            <TableHead align="end">Sum</TableHead>
            <TableHead><VisuallyHidden>Actions</VisuallyHidden></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each lines as line, i (line.id)}
            <TableRow>
              <TableCell style="min-inline-size: 170px; inline-size: 50%">
                <Input
                  aria-label={`Line ${i + 1}, what`}
                  size="sm"
                  value={line.name}
                  onChange={(name) => change(line.id, { name })}
                />
              </TableCell>
              <TableCell>
                <div style="inline-size: 90px">
                  <NumberInput
                    aria-label={`Line ${i + 1}, count`}
                    size="sm"
                    min={1}
                    value={line.count}
                    onChange={(count) => change(line.id, { count: count ?? 1 })}
                  />
                </div>
              </TableCell>
              <TableCell>
                <div style="inline-size: 110px">
                  <NumberInput
                    aria-label={`Line ${i + 1}, price`}
                    size="sm"
                    min={0}
                    step={10}
                    value={line.price}
                    onChange={(price) => change(line.id, { price: price ?? 0 })}
                  />
                </div>
              </TableCell>
              <TableCell align="end">{euros(line.count * line.price)}</TableCell>
              <TableCell align="end">
                <DropdownMenu
                  align="end"
                  items={DOES}
                  onSelect={(what) => act(what, line)}
                >
                  {#snippet trigger(props)}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`More for line ${i + 1}`}
                      {...props}
                    >
                      More
                    </Button>
                  {/snippet}
                </DropdownMenu>
              </TableCell>
            </TableRow>
          {/each}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colspan={3}>Sum</TableCell>
            <TableCell align="end">
              {euros(lines.reduce((sum, one) => sum + one.count * one.price, 0))}
            </TableCell>
            <TableCell />
          </TableRow>
        </TableFooter>
      </Table>
    </TableScroll>
  </div>
  <Stack direction="row"><Button onPress={add}>Add a line</Button></Stack>
</Stack>
