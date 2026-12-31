<script lang="ts">
  import {
    Avatar,
    Button,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    HoverCard,
    Link,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const PEOPLE = {
    hana: {
      name: 'Hana Seo',
      role: 'Site lead',
      place: 'Lisbon',
      time: '10:40',
      state: 'Here',
    },
    kenji: {
      name: 'Kenji Arai',
      role: 'Glazier',
      place: 'Osaka',
      time: '19:40',
      state: 'Away until Monday',
    },
  } as const;

  let { id }: { id: keyof typeof PEOPLE } = $props();
  const { name, role, place, time, state } = $derived(PEOPLE[id]);
</script>

<HoverCard>
  {#snippet trigger(props)}
    <Link href={`#${id}`} onclick={(event) => event.preventDefault()} {...props}>
      {name}
    </Link>
  {/snippet}
  <Stack gap={3} style="min-inline-size: 240px">
    <Stack direction="row" gap={3} align="center">
      <Avatar {name} decorative />
      <Stack gap={0}>
        <Text weight="medium">{name}</Text>
        <Text size="sm" tone="muted">{role}</Text>
      </Stack>
    </Stack>
    <DataList size="sm">
      <DataListItem>
        <DataListLabel>In {place}</DataListLabel>
        <DataListValue>{time}</DataListValue>
      </DataListItem>
      <DataListItem>
        <DataListLabel>State</DataListLabel>
        <DataListValue>{state}</DataListValue>
      </DataListItem>
    </DataList>
    <Button size="sm" onPress={() => void toast(`A message to ${name}`)}>
      Write to {name.split(' ')[0]}
    </Button>
  </Stack>
</HoverCard>
