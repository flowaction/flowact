<!-- The bar over an app: where you are, a search in the middle, and what you can start. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    DropdownMenu,
    NavigationMenu,
    SearchInput,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const PAGES = [
    { value: 'home', label: 'Home', href: '#home' },
    { value: 'plans', label: 'Plans', href: '#plans' },
    {
      value: 'people',
      label: 'People',
      links: [
        { value: 'team', label: 'Team', href: '#team', description: 'Who works here' },
        {
          value: 'load',
          label: 'Load',
          href: '#load',
          description: 'Who has too much',
        },
      ],
    },
  ];
  const NEW = [
    { value: 'Task', label: 'Task', shortcut: 'T' },
    { value: 'Project', label: 'Project', shortcut: 'P' },
    { value: 'Person', label: 'Person' },
  ];

  let page = $state('plans');
  let word = $state('');
</script>

<Stack gap={0} style="border: 1px solid var(--fs-border); border-radius: 8px">
  <Stack
    as="header"
    direction="row"
    gap={3}
    align="center"
    wrap
    style="padding: 10px; border-block-end: 1px solid var(--fs-border)"
  >
    <NavigationMenu
      label="App"
      items={PAGES}
      value={page}
      collapseBelow={0}
      onNavigate={(next, event) => {
        event.preventDefault();
        page = next;
      }}
    />
    <div style="flex: 1 1 180px; max-inline-size: 360px; margin-inline: auto">
      <SearchInput
        aria-label="Search the app"
        placeholder="Search"
        value={word}
        onChange={(next: string) => {
          word = next;
        }}
      />
    </div>
    <Stack direction="row" gap={3} align="center">
      <DropdownMenu
        align="end"
        items={NEW}
        onSelect={(what) => void toast.success(`${what} made`)}
      >
        {#snippet trigger(props)}
          <Button variant="primary" {...props}>New</Button>
        {/snippet}
      </DropdownMenu>
      <Avatar name="Hana Seo" size="sm" />
    </Stack>
  </Stack>
  <Stack align="center" style="padding: 56px 20px">
    <Text tone="muted" role="status">
      {word
        ? `Looking for ${word}`
        : `This is the page ${page[0]!.toUpperCase()}${page.slice(1)}`}
    </Text>
  </Stack>
</Stack>
