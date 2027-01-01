<!-- Talks with an assistant by day: find one, name it, keep it on top, or delete it. -->
<script lang="ts">
  import {
    Button,
    Dialog,
    DropdownMenu,
    Field,
    Form,
    Heading,
    IconButton,
    Input,
    Item,
    ItemContent,
    ItemList,
    ItemTitle,
    SearchInput,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  interface Talk {
    readonly id: number;
    readonly name: string;
    readonly day: string;
    readonly kept?: boolean;
  }
  const TALKS: readonly Talk[] = [
    { id: 1, name: 'Cheaper glass for the roof', day: 'Today' },
    { id: 2, name: 'Letter to the city', day: 'Today' },
    { id: 3, name: 'Hours of January', day: 'Yesterday', kept: true },
    { id: 4, name: 'Which pump fits', day: 'Yesterday' },
    { id: 5, name: 'Words for the offer', day: 'Last week' },
  ];

  let talks = $state.raw(TALKS);
  let at = $state(1);
  let word = $state('');
  let naming = $state<Talk>();
  const found = $derived(
    talks.filter(({ name }) => name.toLowerCase().includes(word.trim().toLowerCase()))
  );
  const groups = $derived(
    ['On top', ...new Set(TALKS.map(({ day }) => day))]
      .map(
        (name) =>
          [
            name,
            found.filter(({ kept, day }) => (kept ? 'On top' : day) === name),
          ] as const
      )
      .filter(([, list]) => list.length)
  );
  const act = (what: string, talk: Talk) => {
    const talksBefore = talks;
    if (what === 'name') {
      naming = talk;
      return;
    }
    if (what === 'keep') {
      talks = talksBefore.map((one) =>
        one.id === talk.id ? { ...one, kept: !one.kept } : one
      );
      return;
    }
    talks = talksBefore.filter(({ id }) => id !== talk.id);
    toast(`${talk.name} is deleted`, {
      action: {
        label: 'Undo',
        onPress: () => {
          talks = talksBefore;
        },
      },
    });
  };
</script>

<Stack gap={3} style="max-inline-size: 360px; margin-inline: auto">
  <SearchInput
    aria-label="Search the talks"
    placeholder="Search"
    value={word}
    onChange={(next: string) => {
      word = next;
    }}
  />
  {#if groups.length}{#each groups as [day, list] (day)}
      <Stack gap={1}>
        <Heading as="h3" size={4}>{day}</Heading>
        <ItemList>
          {#each list as talk (talk.id)}
            <li
              style="display: flex; align-items: center; border-radius: 6px; background: {talk.id ===
              at
                ? 'var(--fs-item-active-bg)'
                : 'transparent'}"
            >
              <Item
                as="button"
                type="button"
                size="sm"
                aria-current={talk.id === at}
                onclick={() => {
                  at = talk.id;
                }}
                style="flex: 1; min-inline-size: 0; background: transparent"
              >
                <ItemContent><ItemTitle>{talk.name}</ItemTitle></ItemContent>
              </Item>
              <DropdownMenu
                align="end"
                items={[
                  { value: 'name', label: 'Rename' },
                  {
                    value: 'keep',
                    label: talk.kept ? 'Do not keep on top' : 'Keep on top',
                  },
                  { type: 'separator' },
                  { value: 'delete', label: 'Delete', tone: 'danger' },
                ]}
                onSelect={(what) => act(what, talk)}
              >
                {#snippet trigger(props)}
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label={`More for ${talk.name}`}
                    {...props}
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="5" cy="12" r="2" />
                      <circle cx="12" cy="12" r="2" />
                      <circle cx="19" cy="12" r="2" />
                    </svg>
                  </IconButton>
                {/snippet}
              </DropdownMenu>
            </li>
          {/each}
        </ItemList>
      </Stack>
    {/each}
  {:else}
    <Text tone="muted">No talk has that name.</Text>
  {/if}
  <Dialog
    title="Rename the talk"
    size="sm"
    open={!!naming}
    onOpenChange={(open) => {
      if (!open) naming = undefined;
    }}
  >
    <Form
      onSubmit={({ name }) => {
        talks = talks.map((one) =>
          one.id === naming!.id ? { ...one, name: String(name) } : one
        );
        naming = undefined;
      }}
    >
      <Stack gap={4}>
        <Field label="Name" name="name" required>
          <Input defaultValue={naming?.name ?? ''} />
        </Field>
        <Button type="submit" variant="primary">Rename</Button>
      </Stack>
    </Form>
  </Dialog>
</Stack>
