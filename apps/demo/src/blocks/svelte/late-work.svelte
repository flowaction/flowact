<!-- What is late, by how much, and one press to ask or to give it a new day. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    DropdownMenu,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
  } from '@flowact/ui-svelte';

  const LATE = [
    { id: 1, name: 'Old mill valves', who: 'Ruth Okafor', days: 9 },
    { id: 2, name: 'Pier 3 drawings', who: 'Ola Berg', days: 4 },
    { id: 3, name: 'Order the door', who: 'Kenji Arai', days: 2 },
    { id: 4, name: 'Send the permit', who: 'Hana Seo', days: 1 },
  ];

  let asked = $state.raw<readonly number[]>([]);
  let moved = $state.raw<Readonly<Record<number, string>>>({});
  const left = $derived(LATE.filter(({ id }) => !moved[id]));
</script>

<Card style="max-inline-size: 680px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">Late work</CardTitle>
    <CardDescription role="status">
      {left.length
        ? `${left.length} tasks, ${left.reduce((sum, one) => sum + one.days, 0)} days in all`
        : 'Nothing is late'}
    </CardDescription>
  </CardHeader>
  <CardContent>
    <ItemList divided>
      {#each LATE as { id, name, who, days } (id)}
        <li>
          <Item size="sm" style="flex-wrap: wrap">
            <ItemContent style="flex: 1 1 180px">
              <ItemTitle>{name}</ItemTitle>
              <ItemDescription>{who}</ItemDescription>
            </ItemContent>
            <ItemActions>
              {#if moved[id]}
                <Badge tone="success">New day: {moved[id]}</Badge>
              {:else}
                <Badge tone={days > 3 ? 'danger' : 'warning'}>
                  {days}
                  {days === 1 ? 'day' : 'days'}
                </Badge>
                <Button
                  size="sm"
                  disabled={asked.includes(id)}
                  aria-label={`${asked.includes(id) ? 'Asked' : 'Ask'}: ${who} about ${name}`}
                  onPress={() => {
                    asked = [...asked, id];
                  }}
                >
                  {asked.includes(id) ? 'Asked' : 'Ask'}
                </Button>
                <DropdownMenu
                  align="end"
                  items={['Tomorrow', 'Friday', 'Next Monday'].map((label) => ({
                    value: label,
                    label,
                  }))}
                  onSelect={(to) => {
                    moved = { ...moved, [id]: to };
                  }}
                >
                  {#snippet trigger(props)}
                    <Button size="sm" aria-label={`New day for ${name}`} {...props}>
                      New day
                    </Button>
                  {/snippet}
                </DropdownMenu>
              {/if}
            </ItemActions>
          </Item>
        </li>
      {/each}
    </ItemList>
  </CardContent>
</Card>
