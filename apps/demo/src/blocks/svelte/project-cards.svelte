<!-- Projects as cards: how far, who, and until when. Sort them by what needs you first. -->
<script lang="ts">
  import {
    AvatarGroup,
    Badge,
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Columns,
    Progress,
    Select,
    Stack,
    Text,
    Toggle,
  } from '@flowact/ui-svelte';

  const PROJECTS = [
    {
      name: 'Greenhouse retrofit',
      place: 'Lisbon',
      done: 46,
      days: 17,
      state: 'Late',
      people: ['Hana Seo', 'Kenji Arai', 'Ruth Okafor', 'Ines Moreau'],
    },
    {
      name: 'Pier 3',
      place: 'Porto',
      done: 82,
      days: 6,
      state: 'On time',
      people: ['Ola Berg', 'Kenji Arai'],
    },
    {
      name: 'Old market',
      place: 'Porto',
      done: 12,
      days: 64,
      state: 'On time',
      people: ['Hana Seo', 'Ines Moreau'],
    },
    {
      name: 'West side',
      place: 'Lisbon',
      done: 0,
      days: 90,
      state: 'Not started',
      people: ['Ola Berg'],
    },
  ];
  const TONE = { Late: 'danger', 'On time': 'success', 'Not started': 'info' } as const;
  const SORTS = [
    { value: 'days', label: 'What ends first' },
    { value: 'done', label: 'What is furthest' },
    { value: 'name', label: 'Name' },
  ];

  let sort = $state('days');
  let pinned = $state.raw<readonly string[]>(['Greenhouse retrofit']);
  const list = $derived(
    [...PROJECTS].sort(
      (a, b) =>
        Number(pinned.includes(b.name)) - Number(pinned.includes(a.name)) ||
        (sort === 'days'
          ? a.days - b.days
          : sort === 'done'
            ? b.done - a.done
            : a.name.localeCompare(b.name))
    )
  );
</script>

<Stack gap={4}>
  <Stack direction="row" gap={2} align="center" justify="between" wrap>
    <Text tone="muted" size="sm">{PROJECTS.length} projects</Text>
    <Select
      aria-label="Sort by"
      size="sm"
      items={SORTS}
      value={sort}
      onChange={(next) => {
        if (next) sort = next;
      }}
    />
  </Stack>
  <Columns columns={{ base: 1, sm: 2 }} gap={4}>
    {#each list as { name, place, done, days, state, people } (name)}
      <Card size="sm">
        <CardHeader>
          <CardTitle as="h3">{name}</CardTitle>
          <CardDescription>{place}</CardDescription>
          <CardAction>
            <Toggle
              size="sm"
              aria-label={`Pin ${name}`}
              pressed={pinned.includes(name)}
              onChange={(on) => {
                pinned = on ? [...pinned, name] : pinned.filter((one) => one !== name);
              }}
            >
              Pin
            </Toggle>
          </CardAction>
        </CardHeader>
        <CardContent>
          <Stack gap={4}>
            <Progress label={`${name}, done`} hideLabel size="sm" value={done} />
            <Stack direction="row" gap={2} align="center">
              <Badge size="sm" tone={TONE[state as keyof typeof TONE]}>{state}</Badge>
              <Text size="sm" tone="muted" style="flex: 1">
                {done}%, {days} days left
              </Text>
              <AvatarGroup size="xs" max={3} items={people.map((name) => ({ name }))} />
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    {/each}
  </Columns>
</Stack>
