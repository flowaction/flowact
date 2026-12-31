<!-- Folders, a list, and what you read, side by side. Each border can be dragged. -->
<script lang="ts">
  import {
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
      box: 'In',
      who: 'Porto Glass',
      title: 'Your delivery',
      text: 'The glass leaves on Monday and is with you on Tuesday before noon.',
    },
    {
      id: 2,
      box: 'In',
      who: 'Clara Mendes',
      title: 'The door',
      text: 'Can the door open to the garden instead?',
    },
    {
      id: 3,
      box: 'Sent',
      who: 'City of Lisbon',
      title: 'Permit 4410',
      text: 'Here is the plan you asked for, with the new roof.',
    },
    {
      id: 4,
      box: 'Kept',
      who: 'Ruth Okafor',
      title: 'The valve',
      text: 'It comes on Thursday. I can connect it the same day.',
    },
  ];
  const BOXES = ['In', 'Sent', 'Kept'];

  let letters = $state.raw(LETTERS);
  let box = $state('In');
  let id = $state(1);
  const list = $derived(letters.filter((one) => one.box === box));
  const letter = $derived(list.find((one) => one.id === id) ?? list[0]);
</script>

<ScrollArea label="Letters">
  <div style="block-size: 380px; min-inline-size: 640px">
    <Resizable defaultSizes={[20, 32, 48]} style="block-size: 100%">
      <ResizablePanel minSize={15}>
        <ItemList aria-label="Folders">
          {#each BOXES as name (name)}
            <li>
              <Item
                as="button"
                type="button"
                size="sm"
                aria-current={name === box}
                onclick={() => {
                  box = name;
                }}
                style="inline-size: 100%; background: {name === box
                  ? 'var(--fs-item-active-bg)'
                  : 'transparent'}"
              >
                <ItemContent><ItemTitle>{name}</ItemTitle></ItemContent>
                <ItemActions>
                  <Text size="sm" tone="muted">
                    {letters.filter((one) => one.box === name).length}
                  </Text>
                </ItemActions>
              </Item>
            </li>
          {/each}
        </ItemList>
      </ResizablePanel>
      <ResizableHandle label="Resize the folders" />
      <ResizablePanel minSize={24}>
        {#if list.length}
          <ItemList aria-label="Letters">
            {#each list as one (one.id)}
              <li>
                <Item
                  as="button"
                  type="button"
                  size="sm"
                  aria-current={one === letter}
                  onclick={() => {
                    id = one.id;
                  }}
                  style="inline-size: 100%; background: {one === letter
                    ? 'var(--fs-item-active-bg)'
                    : 'transparent'}"
                >
                  <ItemContent>
                    <ItemTitle>{one.who}</ItemTitle>
                    <ItemDescription>{one.title}</ItemDescription>
                  </ItemContent>
                </Item>
              </li>
            {/each}
          </ItemList>
        {:else}
          <Text tone="muted" style="padding: 16px">Nothing here.</Text>
        {/if}
      </ResizablePanel>
      <ResizableHandle label="Resize the list" />
      <ResizablePanel minSize={30}>
        {#if letter}
          <Stack gap={4} style="padding: 20px">
            <Heading as="h3" size={4}>{letter.title}</Heading>
            <Text>{letter.text}</Text>
            <Stack direction="row" gap={2} wrap>
              {#each BOXES.filter((name) => name !== box && name !== 'Sent') as name (name)}
                <Button
                  size="sm"
                  onPress={() => {
                    letters = letters.map((one) =>
                      one === letter ? { ...one, box: name } : one
                    );
                  }}
                >
                  Move to {name}
                </Button>
              {/each}
            </Stack>
          </Stack>
        {/if}
      </ResizablePanel>
    </Resizable>
  </div>
</ScrollArea>
