<!-- Put together a page of numbers: add a card, change its width, move it, or take it out. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    DropdownMenu,
    Stack,
    Stat,
    StatLabel,
    StatValue,
    Text,
  } from '@flowact/ui-svelte';

  const CARDS = {
    sales: ['Sales', '€11,352'],
    orders: ['Orders', '24'],
    late: ['Late', '5'],
    hours: ['Hours', '182'],
    people: ['People', '18'],
  } as const;
  type Id = keyof typeof CARDS;
  interface Place {
    readonly id: Id;
    readonly wide: boolean;
  }
  const FIRST: readonly Place[] = [
    { id: 'sales', wide: true },
    { id: 'orders', wide: false },
    { id: 'late', wide: false },
    { id: 'hours', wide: true },
  ];

  let places = $state.raw(FIRST);
  let edit = $state(true);
  const rest = $derived(
    (Object.keys(CARDS) as Id[]).filter((id) => !places.some((one) => one.id === id))
  );
  const move = (i: number, by: number) => {
    const next = [...places];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    places = next;
  };
</script>

<Stack gap={4}>
  <Stack direction="row" gap={2} align="center" justify="end" wrap>
    <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
      {places.length} cards
    </Text>
    {#if edit}
      <DropdownMenu
        align="end"
        items={rest.map((id) => ({ value: id, label: CARDS[id][0] }))}
        onSelect={(id) => {
          places = [...places, { id: id as Id, wide: false }];
        }}
      >
        {#snippet trigger(props)}
          <Button size="sm" disabled={!rest.length} {...props}>Add a card</Button>
        {/snippet}
      </DropdownMenu>
    {/if}
    <Button
      size="sm"
      variant={edit ? 'primary' : 'outline'}
      onPress={() => {
        edit = !edit;
      }}
    >
      {edit ? 'Done' : 'Change the page'}
    </Button>
  </Stack>
  <Columns columns={{ base: 1, sm: 2, lg: 4 }} gap={3}>
    {#each places as { id, wide }, i (id)}
      {@const [name, value] = CARDS[id]}
      <Column span={{ base: 1, sm: wide ? 2 : 1 }}>
        <Card style="block-size: 100%; border-style: {edit ? 'dashed' : ''}">
          <CardContent>
            <Stack gap={3}>
              <Stat>
                <StatLabel>{name}</StatLabel>
                <StatValue>{value}</StatValue>
              </Stat>
              {#if edit}
                <Stack direction="row" gap={1} wrap>
                  <Button
                    size="xs"
                    disabled={!i}
                    aria-label={`Back: ${name}`}
                    onPress={() => move(i, -1)}
                  >
                    Back
                  </Button>
                  <Button
                    size="xs"
                    disabled={i === places.length - 1}
                    aria-label={`On: ${name}`}
                    onPress={() => move(i, 1)}
                  >
                    On
                  </Button>
                  <Button
                    size="xs"
                    aria-label={`${wide ? 'Narrow' : 'Wide'}: ${name}`}
                    onPress={() => {
                      places = places.map((one) =>
                        one.id === id ? { id, wide: !wide } : one
                      );
                    }}
                  >
                    {wide ? 'Narrow' : 'Wide'}
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    aria-label={`Take out ${name}`}
                    onPress={() => {
                      places = places.filter((one) => one.id !== id);
                    }}
                  >
                    Take out
                  </Button>
                </Stack>
              {/if}
            </Stack>
          </CardContent>
        </Card>
      </Column>
    {/each}
  </Columns>
</Stack>
