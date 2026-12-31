<!-- Three people for one job, side by side: what it costs, when it ends, and what it moves. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';
  import { euros } from './orders.ts';

  const PEOPLE = [
    { name: 'Kenji Arai', end: 'January 28', cost: 2520, hours: 44, moves: 'Nothing' },
    {
      name: 'Lena Voss',
      end: 'January 27',
      cost: 2880,
      hours: 36,
      moves: 'West side doors, 2 days',
    },
    {
      name: 'Ola Berg',
      end: 'February 2',
      cost: 2100,
      hours: 52,
      moves: 'Pier 3 repair, 4 days',
    },
  ];
  const FACTS = [
    { label: 'Done', read: (one: (typeof PEOPLE)[number]) => one.end },
    { label: 'Costs', read: (one: (typeof PEOPLE)[number]) => euros(one.cost) },
    {
      label: 'Hours in the week',
      read: (one: (typeof PEOPLE)[number]) => `${one.hours} of 40`,
    },
    { label: 'Moves', read: (one: (typeof PEOPLE)[number]) => one.moves },
  ];

  let who = $state('Kenji Arai');
  const chosen = $derived(PEOPLE.find(({ name }) => name === who)!);
</script>

<Stack gap={4}>
  <Columns columns={{ base: 1, sm: 3 }} gap={3}>
    {#each PEOPLE as one (one.name)}
      {@const on = one.name === who}
      <Column>
        <Card
          style="block-size: 100%; outline: {on ? '2px solid var(--fs-primary)' : ''}"
        >
          <CardContent>
            <Stack gap={4}>
              <Stack direction="row" gap={2} align="center">
                <Avatar name={one.name} size="sm" decorative />
                <Text weight="medium">{one.name}</Text>
              </Stack>
              <DataList size="sm" orientation="vertical">
                {#each FACTS as { label, read } (label)}
                  <DataListItem>
                    <DataListLabel>{label}</DataListLabel>
                    <DataListValue>{read(one)}</DataListValue>
                  </DataListItem>
                {/each}
              </DataList>
              {#if one.hours > 40}
                <Badge size="sm" tone="warning" style="align-self: start">
                  {one.hours - 40} hours too many
                </Badge>
              {/if}
              <Button
                size="sm"
                aria-pressed={on}
                variant={on ? 'primary' : 'outline'}
                aria-label={`${on ? 'Chosen' : 'Choose'}: ${one.name}`}
                onPress={() => {
                  who = one.name;
                }}
              >
                {on ? 'Chosen' : 'Choose'}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Column>
    {/each}
  </Columns>
  <Stack direction="row" gap={3} align="center" justify="end" wrap>
    <Text role="status" tone="muted">Done {chosen.end}, for {euros(chosen.cost)}</Text>
    <Button
      variant="primary"
      onPress={() => void toast.success(`${who} sets the glass`)}
    >
      Give the job to {who.split(' ')[0]}
    </Button>
  </Stack>
</Stack>
