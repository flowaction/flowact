<!-- A page of everything that happened: by kind, by day, read or kept for later. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    Empty,
    EmptyTitle,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Switch,
    Tabs,
  } from '@flowact/ui-svelte';

  const FIRST = [
    {
      id: 1,
      kind: 'Tasks',
      who: 'Hana Seo',
      text: 'gave you Install the glass',
      day: 'Today',
      fresh: true,
      later: false,
    },
    {
      id: 2,
      kind: 'Talk',
      who: 'Ola Berg',
      text: 'asked you about the old frames',
      day: 'Today',
      fresh: true,
      later: false,
    },
    {
      id: 3,
      kind: 'Tasks',
      who: 'Ruth Okafor',
      text: 'moved Connect the heating',
      day: 'Yesterday',
      fresh: false,
      later: false,
    },
    {
      id: 4,
      kind: 'Bills',
      who: 'Clara Mendes',
      text: 'paid invoice 014',
      day: 'Yesterday',
      fresh: true,
      later: false,
    },
  ];
  const KINDS = ['All', 'Tasks', 'Talk', 'Bills'];

  let news = $state.raw(FIRST);
  let kind = $state('All');
  let later = $state(false);
  const shown = $derived(
    news.filter((one) => one.later === later && (kind === 'All' || one.kind === kind))
  );
  const put = (ids: readonly number[], next: Partial<(typeof FIRST)[number]>) => {
    news = news.map((one) => (ids.includes(one.id) ? { ...one, ...next } : one));
  };
  const fresh = $derived(shown.filter((one) => one.fresh).map(({ id }) => id));
</script>

<Stack gap={4} style="max-inline-size: 680px; margin-inline: auto">
  <Tabs
    label="Kinds"
    items={KINDS.map((value) => ({
      value,
      label: value,
      count: news.filter(
        (one) => one.fresh && !one.later && (value === 'All' || one.kind === value)
      ).length,
    }))}
    value={kind}
    onChange={(next: string) => {
      kind = next;
    }}
  />
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Switch
      label="Kept for later"
      checked={later}
      onChange={(next: boolean) => {
        later = next;
      }}
    />
    <Button
      size="sm"
      variant="ghost"
      disabled={!fresh.length}
      onPress={() => put(fresh, { fresh: false })}
    >
      I read these
    </Button>
  </Stack>
  {#if shown.length}{#each [...new Set(shown.map((one) => one.day))] as day (day)}
      <Stack gap={2}>
        <Heading as="h3" size={4}>{day}</Heading>
        <ItemList divided>
          {#each shown.filter((one) => one.day === day) as { id, who, text, fresh: isNew } (id)}
            <li>
              <Item size="sm" style="flex-wrap: wrap">
                <ItemMedia><Avatar name={who} size="sm" decorative /></ItemMedia>
                <ItemContent style="flex: 1 1 180px">
                  <ItemTitle
                    style="white-space: normal; font-weight: {isNew ? 700 : 400}"
                  >
                    {who}
                    {text}
                  </ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Button
                    size="xs"
                    variant="ghost"
                    aria-label={`${isNew ? 'Read' : 'Not read'}: ${who} ${text}`}
                    onPress={() => put([id], { fresh: !isNew })}
                  >
                    {isNew ? 'Read' : 'Not read'}
                  </Button>
                  <Button
                    size="xs"
                    aria-label={`${later ? 'Back' : 'Later'}: ${who} ${text}`}
                    onPress={() => put([id], { later: !later })}
                  >
                    {later ? 'Back' : 'Later'}
                  </Button>
                </ItemActions>
              </Item>
            </li>
          {/each}
        </ItemList>
      </Stack>
    {/each}
  {:else}
    <Empty style="margin-inline: auto">
      <EmptyTitle>{later ? 'Nothing is kept' : 'Nothing new here'}</EmptyTitle>
    </Empty>
  {/if}
</Stack>
