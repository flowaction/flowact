<!-- Talk between people: channels with what is new, days between the messages, and where you stopped reading. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Bubble,
    Column,
    Columns,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Marker,
    Message,
    MessageAvatar,
    MessageContent,
    MessageHeader,
    MessageName,
    MessageScroller,
    MessageTime,
    PromptInput,
    Stack,
  } from '@flowact/ui-svelte';

  interface Said {
    readonly who: string;
    readonly at: string;
    readonly text: string;
    readonly day?: string;
    readonly fresh?: boolean;
  }
  const FIRST: Readonly<Record<string, readonly Said[]>> = {
    Glass: [
      {
        who: 'Hana Seo',
        at: '09:12',
        day: 'Monday',
        text: 'Can the glass come a week earlier?',
      },
      { who: 'You', at: '09:30', text: 'I will ask Porto.' },
      {
        who: 'Kenji Arai',
        at: '08:05',
        day: 'Today',
        fresh: true,
        text: 'They can send it on Monday, for 180 euros more.',
      },
      { who: 'Hana Seo', at: '08:20', text: 'That is fine. Who signs for it?' },
    ],
    Heating: [
      {
        who: 'Ruth Okafor',
        at: '16:40',
        day: 'Monday',
        text: 'The valve comes on Thursday.',
      },
    ],
    Everyone: [
      {
        who: 'Ines Moreau',
        at: '10:00',
        day: 'Today',
        text: 'Good morning. I start on the lights next week.',
      },
    ],
  };

  let said = $state.raw(FIRST);
  let room = $state('Glass');
  let fresh = $state.raw<Readonly<Record<string, number>>>({ Everyone: 1 });
  const open = (name: string) => {
    room = name;
    fresh = { ...fresh, [name]: 0 };
  };
</script>

<Columns columns={{ base: 1, md: 3 }} gap={4}>
  <Column>
    <ItemList>
      {#each Object.entries(said) as [name, all] (name)}
        <li>
          <Item
            as="button"
            type="button"
            size="sm"
            aria-current={name === room}
            onclick={() => open(name)}
            style="inline-size: 100%; background: {name === room
              ? 'var(--fs-item-active-bg)'
              : 'transparent'}"
          >
            <ItemContent>
              <ItemTitle>{name}</ItemTitle>
              <ItemDescription
                style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap"
              >
                {all.at(-1)!.text}
              </ItemDescription>
            </ItemContent>
            {#if !!fresh[name]}
              <ItemActions>
                <Badge size="sm" tone="primary">{fresh[name]} new</Badge>
              </ItemActions>
            {/if}
          </Item>
        </li>
      {/each}
    </ItemList>
  </Column>
  <Column span={{ base: 1, md: 2 }}>
    <Stack gap={3}>
      <div style="display: grid; block-size: 320px">
        {#key room}
          <MessageScroller messages={{ label: `Messages in ${room}` }}>
            {#each said[room]! as { who, at, text, day, fresh: here }, i (i)}
              {#if day}
                <Marker>{day}</Marker>
              {/if}
              {#if here}
                <Marker tone="danger">New since you were here</Marker>
              {/if}
              <Message side={who === 'You' ? 'end' : 'start'}>
                {#if who !== 'You'}
                  <MessageAvatar>
                    <Avatar name={who} size="sm" decorative />
                  </MessageAvatar>
                {/if}
                <MessageContent>
                  <MessageHeader>
                    <MessageName>{who}</MessageName>
                    <MessageTime>{at}</MessageTime>
                  </MessageHeader>
                  <Bubble variant={who === 'You' ? ('primary' as const) : undefined}>
                    {text}
                  </Bubble>
                </MessageContent>
              </Message>
            {/each}
          </MessageScroller>
        {/key}
      </div>
      <PromptInput
        label={`Message to ${room}`}
        placeholder={`Write to ${room}`}
        onSubmit={({ text }) => {
          said = { ...said, [room]: [...said[room]!, { who: 'You', at: 'Now', text }] };
        }}
      />
    </Stack>
  </Column>
</Columns>
