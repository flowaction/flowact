<!-- Moves between the places you work in, and makes a new one. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Dialog,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemMedia,
    ItemTitle,
    Popover,
    SearchInput,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const FIRST = [
    { name: 'Garden Works', text: '12 people' },
    { name: 'North Clinic', text: '48 people' },
    { name: 'My own', text: 'Only you' },
  ];

  let places = $state.raw(FIRST);
  let here = $state('Garden Works');
  let word = $state('');
  let open = $state(false);
  let making = $state(false);
  const found = $derived(
    places.filter(({ name }) => name.toLowerCase().includes(word.trim().toLowerCase()))
  );
  const go = (name: string) => {
    here = name;
    open = false;
    word = '';
  };
  const make = (name: string) => {
    if (!places.some((one) => one.name === name))
      places = [...places, { name, text: 'Only you' }];
    making = false;
    go(name);
    toast.success(`${name} is ready`);
  };
</script>

<Stack align="start">
  <Popover
    title="Workspaces"
    {open}
    onOpenChange={(next: boolean) => {
      open = next;
    }}
  >
    {#snippet trigger(props)}
      <Button size="lg" {...props}>
        <Avatar name={here} size="xs" decorative />{here}
      </Button>
    {/snippet}
    <Stack gap={3} style="inline-size: min(280px, 76vw)">
      <SearchInput
        aria-label="Find a workspace"
        placeholder="Find"
        value={word}
        onChange={(next: string) => {
          word = next;
        }}
      />
      <Stack gap={1}>
        {#each found as { name, text } (name)}
          <Item
            as="button"
            type="button"
            size="xs"
            aria-pressed={name === here}
            onclick={() => go(name)}
          >
            <ItemMedia><Avatar {name} size="sm" decorative /></ItemMedia>
            <ItemContent>
              <ItemTitle>{name}</ItemTitle>
              <ItemDescription>{text}</ItemDescription>
            </ItemContent>
            {#if name === here}
              <ItemActions><Badge size="sm">Here</Badge></ItemActions>
            {/if}
          </Item>
        {/each}
        {#if !found.length}
          <Text tone="muted">No workspace has that name.</Text>
        {/if}
      </Stack>
      <Button
        onPress={() => {
          open = false;
          making = true;
        }}
      >
        New workspace
      </Button>
    </Stack>
  </Popover>
  <Dialog
    title="New workspace"
    size="sm"
    open={making}
    onOpenChange={(next: boolean) => {
      making = next;
    }}
  >
    <Form onSubmit={({ name }) => make(String(name))}>
      <Stack gap={4}>
        <Field label="Name" name="name" required><Input autocomplete="off" /></Field>
        <Button type="submit" variant="primary">Make it</Button>
      </Stack>
    </Form>
  </Dialog>
</Stack>
