<!-- One box for pages, people, tasks, and commands. What you used last comes first. -->
<script lang="ts">
  import {
    Button,
    Command,
    CommandDialog,
    Kbd,
    KbdGroup,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const PAGES = [
    { value: 'plan', label: 'Plan' },
    { value: 'inbox', label: 'Inbox' },
    { value: 'files', label: 'Files' },
  ];
  const PEOPLE = [
    { value: 'hana', label: 'Hana Seo', description: 'Site lead' },
    { value: 'ola', label: 'Ola Berg', description: 'Carpenter' },
    { value: 'kenji', label: 'Kenji Arai', description: 'Glazier' },
  ];
  const ACTS = [
    { value: 'new', label: 'New task', keywords: ['add', 'create'] },
    { value: 'give', label: 'Give work to', items: PEOPLE },
    { value: 'export', label: 'Export the plan', keywords: ['pdf', 'print'] },
  ];
  const EVERY = [...PAGES, ...PEOPLE, ...ACTS.filter((one) => !one.items)];

  let last = $state.raw<readonly string[]>(['plan']);
  const items = $derived(
    [
      {
        label: 'Last used',
        items: last.map((value) => ({
          ...EVERY.find((one) => one.value === value)!,
          value: `last-${value}`,
        })),
      },
      { label: 'Pages', items: PAGES },
      { label: 'People', items: PEOPLE },
      { label: 'Do', items: ACTS },
    ].map((group) => ({ type: 'group' as const, ...group }))
  );
  const choose = (value: string) => {
    const id = value.replace('last-', '');
    toast(`You chose ${EVERY.find((one) => one.value === id)?.label ?? id}`);
    last = [id, ...last.filter((one) => one !== id)].slice(0, 3);
  };
</script>

<Stack gap={4} style="max-inline-size: 560px; margin-inline: auto">
  <Stack direction="row" gap={3} align="center" justify="between" wrap>
    <Text tone="muted" size="sm">
      In your app it opens over the page, from a button or the keyboard.
    </Text>
    <CommandDialog label="Search everything" {items} shortcut={false} onSelect={choose}>
      {#snippet trigger(props)}
        <Button {...props}>
          Search <KbdGroup>
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </Button>
      {/snippet}
    </CommandDialog>
  </Stack>
  <Command
    label="Search everything here"
    {items}
    onSelect={choose}
    style="max-block-size: 340px"
  />
</Stack>
