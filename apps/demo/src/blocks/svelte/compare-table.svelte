<!-- Pick two or three offers and read them side by side. What is best in a row is marked. -->
<script lang="ts">
  import {
    Badge,
    Button,
    CheckboxGroup,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    toast,
  } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  const OFFERS = [
    {
      id: 'porto',
      name: 'Porto Glass',
      price: 12_600,
      days: 9,
      years: 10,
      sets: 'Yes',
    },
    {
      id: 'nord',
      name: 'Nord Fenster',
      price: 13_900,
      days: 5,
      years: 15,
      sets: 'Yes',
    },
    { id: 'alba', name: 'Alba Vetro', price: 11_200, days: 21, years: 5, sets: 'No' },
  ];
  type Offer = (typeof OFFERS)[number];
  const ROWS: readonly {
    name: string;
    text: (offer: Offer) => string;
    rank?: (offer: Offer) => number;
  }[] = [
    { name: 'Price', text: (one) => euros(one.price), rank: (one) => -one.price },
    { name: 'Delivery', text: (one) => `${one.days} days`, rank: (one) => -one.days },
    {
      name: 'Guarantee',
      text: (one) => `${one.years} years`,
      rank: (one) => one.years,
    },
    { name: 'They set it in', text: (one) => one.sets },
  ];

  let picked = $state.raw<readonly string[]>(['porto', 'nord']);
  let only = $state(false);
  const shown = $derived(OFFERS.filter(({ id }) => picked.includes(id)));
  const rows = $derived(
    ROWS.filter(({ text }) => !only || new Set(shown.map(text)).size > 1)
  );
</script>

<Stack gap={4}>
  <Stack direction="row" gap={5} align="center" wrap>
    <CheckboxGroup
      label="Offers"
      items={OFFERS.map(({ id, name }) => ({ value: id, label: name }))}
      value={picked}
      onChange={(next) => {
        picked = next;
      }}
    />
    <Switch
      label="Only what differs"
      checked={only}
      onChange={(next: boolean) => {
        only = next;
      }}
    />
  </Stack>
  {#if shown.length > 1}
    <TableScroll label="Offers side by side">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Offer</TableHead>
            {#each shown as { id, name } (id)}
              <TableHead>{name}</TableHead>
            {/each}
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each rows as { name, text, rank } (name)}
            {@const best = rank && Math.max(...shown.map(rank))}
            <TableRow>
              <TableCell>{name}</TableCell>
              {#each shown as one (one.id)}
                <TableCell>
                  {text(one)}
                  {#if rank && rank(one) === best}
                    <Badge size="sm" tone="success">Best</Badge>
                  {/if}
                </TableCell>
              {/each}
            </TableRow>
          {/each}
          <TableRow>
            <TableCell />
            {#each shown as { id, name } (id)}
              <TableCell>
                <Button
                  size="sm"
                  onPress={() => void toast.success(`${name} gets the order`)}
                  aria-label={`Take it: ${name}`}
                >
                  Take it
                </Button>
              </TableCell>
            {/each}
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  {:else}
    <Text tone="muted">Pick two offers to compare them.</Text>
  {/if}
</Stack>
