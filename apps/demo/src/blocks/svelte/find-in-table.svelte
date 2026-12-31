<!-- Look for a word in all cells and step from one to the next. -->
<script lang="ts">
  import {
    Button,
    SearchInput,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
  } from '@flowact/ui-svelte';
  import { euros, type Order, ORDERS } from './orders.ts';

  const ROWS = ORDERS.slice(0, 9);
  const cells = (one: Order) => [
    one.id,
    one.customer,
    one.region,
    one.state,
    euros(one.sum),
  ];

  let word = $state('no');
  let at = $state(0);
  let box = $state<HTMLDivElement>();
  const look = $derived(word.trim().toLowerCase());
  const found = $derived(
    look
      ? ROWS.flatMap((one) =>
          cells(one).flatMap((text, i) =>
            text.toLowerCase().includes(look) ? [`${one.id} ${i}`] : []
          )
        )
      : []
  );
  const here = $derived(found[at]);
  const go = (step: number) => {
    const foundBefore = found;
    const next = (at + step + foundBefore.length) % foundBefore.length;
    at = next;
    box
      ?.querySelector(`[data-cell="${foundBefore[next]}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={2} align="center" wrap>
    <div style="inline-size: 240px">
      <SearchInput
        aria-label="Find in the table"
        value={word}
        onChange={(next) => {
          word = next;
          at = 0;
        }}
      />
    </div>
    <Text size="sm" tone="muted" role="status">
      {look ? (found.length ? `${at + 1} of ${found.length}` : 'Not found') : ''}
    </Text>
    <Button size="sm" disabled={!found.length} onPress={() => go(-1)}>
      Back
    </Button><Button size="sm" disabled={!found.length} onPress={() => go(1)}>
      Next
    </Button>
  </Stack>
  <div bind:this={box}>
    <TableScroll label="Orders" style="max-block-size: 260px">
      <Table sticky style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            {#each ['Order', 'Customer', 'Region', 'State'] as head (head)}<TableHead>
                {head}
              </TableHead>{/each}<TableHead align="end">Sum</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each ROWS as one (one.id)}<TableRow>
              {#each cells(one) as text, i (i)}<TableCell
                  data-cell={`${one.id} ${i}`}
                  align={i === 4 ? 'end' : 'start'}
                >
                  {#if (look ? text
                        .toLowerCase()
                        .indexOf(look) : -1) < 0}{text}{:else}{text.slice(
                      0,
                      look ? text.toLowerCase().indexOf(look) : -1
                    )}<mark
                      style="border-radius: 2px; color: inherit; background: color-mix(in oklab, var(--fs-primary) {here ===
                      `${one.id} ${i}`
                        ? 45
                        : 18}%, transparent)"
                    >
                      {text.slice(
                        look ? text.toLowerCase().indexOf(look) : -1,
                        (look ? text.toLowerCase().indexOf(look) : -1) + look.length
                      )}
                    </mark>{text.slice(
                      (look ? text.toLowerCase().indexOf(look) : -1) + look.length
                    )}{/if}
                </TableCell>{/each}
            </TableRow>{/each}
        </TableBody>
      </Table>
    </TableScroll>
  </div>
</Stack>
