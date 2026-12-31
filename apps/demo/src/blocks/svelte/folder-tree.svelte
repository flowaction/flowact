<!-- Folders on the side, the files of the chosen one beside them. Move a file by choosing where it goes. -->
<script lang="ts">
  import {
    Button,
    Column,
    Columns,
    DropdownMenu,
    Empty,
    EmptyTitle,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    toast,
    TreeView,
  } from '@flowact/ui-svelte';

  const TREE = [
    {
      value: 'plans',
      label: 'Plans',
      children: [
        { value: 'roof', label: 'Roof' },
        { value: 'doors', label: 'Doors' },
      ],
    },
    {
      value: 'papers',
      label: 'Papers',
      children: [
        { value: 'offers', label: 'Offers' },
        { value: 'permits', label: 'Permits' },
      ],
    },
    { value: 'photos', label: 'Photos' },
  ];
  const FOLDERS = TREE.flatMap((one) =>
    'children' in one && one.children ? one.children : [one]
  );
  const FILES = [
    { name: 'Roof, east side.pdf', size: '2.4 MB', in: 'roof' },
    { name: 'Roof, west side.pdf', size: '2.1 MB', in: 'roof' },
    { name: 'Offer Porto.pdf', size: '240 KB', in: 'offers' },
    { name: 'Permit 4410.pdf', size: '96 KB', in: 'permits' },
    { name: 'Before.jpg', size: '3.8 MB', in: 'photos' },
  ];

  let open = $state.raw<readonly string[]>(['plans', 'papers']);
  let folder = $state('roof');
  let files = $state.raw(FILES);
  const nameOf = (id: string) => FOLDERS.find(({ value }) => value === id)!.label;
  const shown = $derived(files.filter((one) => one.in === folder));
  const move = (name: string, to: string) => {
    const filesBefore = files;
    files = filesBefore.map((one) => (one.name === name ? { ...one, in: to } : one));
    toast(`${name} is in ${nameOf(to)}`, {
      action: {
        label: 'Undo',
        onPress: () => {
          files = filesBefore;
        },
      },
    });
  };
</script>

<Columns columns={{ base: 1, md: 3 }} gap={5}>
  <Column>
    <TreeView
      label="Folders"
      items={TREE}
      expanded={open}
      onExpandedChange={(next) => {
        open = next;
      }}
      expandOnPress
      value={[folder]}
      onChange={([next]) => {
        if (next && FOLDERS.some(({ value }) => value === next)) folder = next;
      }}
    />
  </Column>
  <Column span={{ base: 1, md: 2 }}>
    <Stack gap={3}>
      <Heading as="h3" size={3}>{nameOf(folder)}</Heading>
      {#if shown.length}
        <ItemList divided>
          {#each shown as { name, size } (name)}
            <li>
              <Item size="sm">
                <ItemContent>
                  <ItemTitle>{name}</ItemTitle>
                  <ItemDescription>{size}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <DropdownMenu
                    align="end"
                    items={FOLDERS.filter(({ value }) => value !== folder).map(
                      ({ value, label }) => ({ value, label })
                    )}
                    onSelect={(to) => move(name, to)}
                  >
                    {#snippet trigger(props)}
                      <Button size="sm" aria-label={`Move ${name}`} {...props}>
                        Move
                      </Button>
                    {/snippet}
                  </DropdownMenu>
                </ItemActions>
              </Item>
            </li>
          {/each}
        </ItemList>
      {:else}
        <Empty style="margin-inline: auto">
          <EmptyTitle>No file in here</EmptyTitle>
        </Empty>
      {/if}
    </Stack>
  </Column>
</Columns>
