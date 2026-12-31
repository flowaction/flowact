<!-- Several records open at once, each in a tab that keeps its text and can be closed. -->
<script lang="ts">
  import {
    Button,
    DropdownMenu,
    Empty,
    EmptyActions,
    EmptyTitle,
    Heading,
    Stack,
    Tabs,
    Textarea,
  } from '@flowact/ui-svelte';

  const ALL = [
    { id: 'glass', name: 'Install the glass', text: 'Six days, from January 21.' },
    { id: 'heating', name: 'Connect the heating', text: 'Waits for the valve.' },
    { id: 'lights', name: 'Hang the lights', text: 'After the glass.' },
    { id: 'check', name: 'Final check', text: 'With Clara, on February 5.' },
  ];

  let open = $state.raw<readonly string[]>(['glass', 'heating', 'lights']);
  let at = $state('heating');
  let texts = $state.raw<Readonly<Record<string, string>>>(
    Object.fromEntries(ALL.map(({ id, text }) => [id, text]))
  );
  const here = $derived(ALL.find(({ id }) => id === at));
  const rest = $derived(ALL.filter(({ id }) => !open.includes(id)));
  const close = (id: string) => {
    const openBefore = open;
    const left = openBefore.filter((one) => one !== id);
    open = left;
    if (id === at) at = left[Math.min(openBefore.indexOf(id), left.length - 1)] ?? '';
  };
  const show = (id: string) => {
    open = open.includes(id) ? open : [...open, id];
    at = id;
  };
</script>

<Stack gap={4}>
  <Stack direction="row" gap={2} align="center">
    <div style="flex: 1; min-inline-size: 0; overflow-x: auto">
      {#if here}
        <Tabs
          label="Open tasks"
          items={open.map((id) => ({
            value: id,
            label: ALL.find((one) => one.id === id)!.name,
          }))}
          value={at}
          onChange={(next: string) => {
            at = next;
          }}
        />
      {/if}
    </div>
    <DropdownMenu
      align="end"
      items={rest.map(({ id, name }) => ({ value: id, label: name }))}
      onSelect={show}
    >
      {#snippet trigger(props)}
        <Button size="sm" disabled={!rest.length} {...props}>Open</Button>
      {/snippet}
    </DropdownMenu>
  </Stack>
  {#if here}
    <Stack gap={3}>
      <Stack direction="row" gap={2} align="center">
        <Heading as="h3" size={4} style="flex: 1">{here.name}</Heading>
        <Button size="sm" variant="ghost" onPress={() => close(at)}>
          Close the tab
        </Button>
      </Stack>
      <Textarea
        aria-label={`Text of ${here.name}`}
        rows={4}
        value={texts[at]!}
        onChange={(next) => {
          texts = { ...texts, [at]: next };
        }}
      />
    </Stack>
  {:else}
    <Empty style="margin-inline: auto">
      <EmptyTitle>Nothing is open</EmptyTitle>
      <EmptyActions>
        <Button onPress={() => show('glass')}>Open Install the glass</Button>
      </EmptyActions>
    </Empty>
  {/if}
</Stack>
