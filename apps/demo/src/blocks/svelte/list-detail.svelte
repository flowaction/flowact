<!-- A list on one side and what you chose on the other, with a border you can drag. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Resizable,
    ResizableHandle,
    ResizablePanel,
    ScrollArea,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  const LETTERS = [
    {
      id: 1,
      who: 'Porto Glass',
      title: 'Your delivery',
      when: '09:12',
      text: 'The glass leaves on Monday and is with you on Tuesday before noon. Someone has to sign for it.',
    },
    {
      id: 2,
      who: 'Clara Mendes',
      title: 'A question about the door',
      when: '08:40',
      text: 'Can the door open to the garden instead? I would like to decide before you order the frame.',
    },
    {
      id: 3,
      who: 'City of Lisbon',
      title: 'Permit 4410',
      when: 'Yesterday',
      text: 'Your permit is valid until the end of June. Keep a copy at the site.',
    },
    {
      id: 4,
      who: 'Ola Berg',
      title: 'Old frames',
      when: 'Yesterday',
      text: 'Three of five are out. The last two need a second pair of hands.',
    },
    {
      id: 5,
      who: 'Ruth Okafor',
      title: 'The valve',
      when: 'Monday',
      text: 'It comes on Thursday. I can connect the heating the same day.',
    },
  ];

  let id = $state(2);
  let read = $state.raw<readonly number[]>([2, 3, 5]);
  const letter = $derived(LETTERS.find((one) => one.id === id)!);
  const open = (next: number) => {
    id = next;
    read = [...new Set([...read, next])];
  };
</script>

<div style="height: 420px">
  <Resizable defaultSizes={[42, 58]} style="block-size: 100%">
    <ResizablePanel minSize={30} maxSize={60}>
      <ScrollArea label="Messages" style="block-size: 100%">
        <ItemList>
          {#each LETTERS as one (one.id)}
            <li>
              <Item
                as="button"
                size="sm"
                type="button"
                aria-current={one.id === id}
                onclick={() => open(one.id)}
                style="inline-size: 100%; background: {one.id === id
                  ? 'var(--fs-item-active-bg)'
                  : 'transparent'}"
              >
                <ItemContent>
                  <ItemTitle style="font-weight: {read.includes(one.id) ? 400 : 700}">
                    {one.who}
                  </ItemTitle>
                  <ItemDescription>{one.title}</ItemDescription>
                </ItemContent>
                {#if !read.includes(one.id)}
                  <ItemActions><Badge size="sm">New</Badge></ItemActions>
                {/if}
              </Item>
            </li>
          {/each}
        </ItemList>
      </ScrollArea>
    </ResizablePanel>
    <ResizableHandle label="Resize the list" grip />
    <ResizablePanel minSize={40}>
      <Stack gap={4} style="padding: 20px">
        <Stack direction="row" gap={3} align="center">
          <Avatar name={letter.who} decorative />
          <Stack gap={0} style="min-inline-size: 0">
            <Heading as="h3" size={4}>{letter.title}</Heading>
            <Text tone="muted" size="sm">{letter.who}, {letter.when}</Text>
          </Stack>
        </Stack>
        <Text>{letter.text}</Text>
        <Stack direction="row" gap={2} wrap>
          <Button
            size="sm"
            onPress={() => {
              read = read.filter((one) => one !== id);
            }}
          >
            Mark as new
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={id === LETTERS.length}
            onPress={() => open(id + 1)}
          >
            Next
          </Button>
        </Stack>
      </Stack>
    </ResizablePanel>
  </Resizable>
</div>
