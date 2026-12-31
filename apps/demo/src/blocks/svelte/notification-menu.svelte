<!-- The bell of an app: how much is new, the news itself, and one press to have read it all. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    IconButton,
    Indicator,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Popover,
    Stack,
    Switch,
    Text,
  } from '@flowact/ui-svelte';

  const NEWS = [
    {
      id: 1,
      who: 'Hana Seo',
      text: 'gave you Install the glass',
      when: '5 minutes ago',
    },
    {
      id: 2,
      who: 'Ola Berg',
      text: 'wrote in Delivery of the glass',
      when: 'An hour ago',
    },
    {
      id: 3,
      who: 'Ruth Okafor',
      text: 'moved Connect the heating to Thursday',
      when: 'Yesterday',
    },
    { id: 4, who: 'Ines Moreau', text: 'joined the project', when: 'Monday' },
  ];

  let fresh = $state.raw<readonly number[]>([1, 2, 3]);
  let only = $state(false);
  const shown = $derived(NEWS.filter(({ id }) => !only || fresh.includes(id)));
</script>

<Stack direction="row" gap={3} align="center" justify="between">
  <Text weight="medium">Greenhouse retrofit</Text>
  <Indicator count={fresh.length} label={`${fresh.length} new`}>
    <Popover title="News" align="end">
      {#snippet trigger(props)}
        <IconButton label="News" {...props}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2 2 0 0 0 4 0"
            />
          </svg>
        </IconButton>
      {/snippet}
      <Stack gap={3} style="inline-size: min(360px, 80vw)">
        <Stack direction="row" gap={3} align="center" justify="between">
          <Switch
            label="Only new"
            size="sm"
            checked={only}
            onChange={(next: boolean) => {
              only = next;
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            disabled={!fresh.length}
            onPress={() => {
              fresh = [];
            }}
          >
            I read them all
          </Button>
        </Stack>
        {#if shown.length}
          <ItemList divided>
            {#each shown as { id, who, text, when } (id)}
              <li>
                <Item size="sm">
                  <ItemMedia><Avatar name={who} size="sm" decorative /></ItemMedia>
                  <ItemContent>
                    <ItemTitle style="white-space: normal">{who} {text}</ItemTitle>
                    <ItemDescription>{when}</ItemDescription>
                  </ItemContent>
                  {#if fresh.includes(id)}
                    <ItemActions>
                      <Button
                        size="xs"
                        onPress={() => {
                          fresh = fresh.filter((one) => one !== id);
                        }}
                        aria-label={`I read: ${who} ${text}`}
                      >
                        Read
                      </Button>
                    </ItemActions>
                  {/if}
                </Item>
              </li>
            {/each}
          </ItemList>
        {:else}
          <Text tone="muted">Nothing new.</Text>
        {/if}
      </Stack>
    </Popover>
  </Indicator>
</Stack>
