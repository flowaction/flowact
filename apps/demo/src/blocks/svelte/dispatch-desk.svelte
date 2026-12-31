<!-- Calls of the day beside the people who can go. Give each one to somebody near. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Column,
    Columns,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
  } from '@flowact/ui-svelte';

  const JOBS = [
    { id: 1, name: 'Leak in the cellar', place: 'Alfama', hours: 2, hurry: true },
    { id: 2, name: 'Window does not close', place: 'Belem', hours: 1, hurry: false },
    { id: 3, name: 'No light in the hall', place: 'Alfama', hours: 1, hurry: false },
    { id: 4, name: 'Door is stuck', place: 'Graca', hours: 1, hurry: true },
  ];
  const PEOPLE = [
    { name: 'Ruth Okafor', place: 'Alfama', free: 3 },
    { name: 'Ines Moreau', place: 'Graca', free: 2 },
    { name: 'Kenji Arai', place: 'Belem', free: 1 },
  ];

  let given = $state.raw<Readonly<Record<number, string>>>({});
  let at = $state(1);
  const job = $derived(JOBS.find(({ id }) => id === at)!);
  const left = (who: string) =>
    PEOPLE.find(({ name }) => name === who)!.free -
    JOBS.reduce((sum, one) => sum + (given[one.id] === who ? one.hours : 0), 0);
  const waiting = $derived(JOBS.filter(({ id }) => !given[id]));
  const give = (who: string) => {
    const next = { ...given, [at]: who };
    given = next;
    at = JOBS.find(({ id }) => !next[id])?.id ?? at;
  };
  const people = $derived(
    [...PEOPLE].sort(
      (a, b) => Number(b.place === job.place) - Number(a.place === job.place)
    )
  );
</script>

<Columns columns={{ base: 1, sm: 2 }} gap={4}>
  <Column>
    <Stack gap={2}>
      <Heading as="h3" size={4}>
        {waiting.length ? `${waiting.length} calls wait` : 'Every call has somebody'}
      </Heading>
      <ItemList>
        {#each JOBS as { id, name, place, hours, hurry } (id)}
          <li>
            <Item
              as="button"
              type="button"
              size="sm"
              aria-current={id === at}
              onclick={() => {
                at = id;
              }}
              style="inline-size: 100%; background: {id === at
                ? 'var(--fs-item-active-bg)'
                : 'transparent'}"
            >
              <ItemContent>
                <ItemTitle>{name}</ItemTitle>
                <ItemDescription>
                  {place}, {hours}
                  {hours === 1 ? 'hour' : 'hours'}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                {#if given[id]}
                  <Badge size="sm" tone="success">{given[id]}</Badge>
                {:else if hurry}
                  <Badge size="sm" tone="danger">Now</Badge>
                {/if}
              </ItemActions>
            </Item>
          </li>
        {/each}
      </ItemList>
    </Stack>
  </Column>
  <Column>
    <Stack gap={2}>
      <Heading as="h3" size={4}>Who can go to {job.place}?</Heading>
      <ItemList>
        {#each people as { name, place } (name)}
          <li>
            <Item size="sm">
              <ItemMedia><Avatar {name} size="sm" decorative /></ItemMedia>
              <ItemContent>
                <ItemTitle>{name}</ItemTitle>
                <ItemDescription>
                  {place === job.place ? 'There already' : `In ${place}`}, {left(name)}
                  {left(name) === 1 ? 'hour' : 'hours'} free
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                {#if given[at] === name}
                  <Button
                    size="sm"
                    aria-label={`Take it back from ${name}`}
                    onPress={() => {
                      const { [at]: _, ...rest } = given;
                      given = rest;
                    }}
                  >
                    Take it back
                  </Button>
                {:else}
                  <Button
                    size="sm"
                    variant={place === job.place ? 'primary' : 'outline'}
                    disabled={!!given[at] || left(name) < job.hours}
                    aria-label={`Send ${name}`}
                    onPress={() => give(name)}
                  >
                    Send
                  </Button>
                {/if}
              </ItemActions>
            </Item>
          </li>
        {/each}
      </ItemList>
    </Stack>
  </Column>
</Columns>
