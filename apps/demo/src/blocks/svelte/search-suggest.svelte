<!-- A search that helps: what you looked for last, what fits as you type, and where it is. -->
<script lang="ts">
  import { Card, Command, Stack, Text } from '@flowact/ui-svelte';

  const THINGS = [
    { value: 'Install the glass', group: 'Tasks' },
    { value: 'Order the glass', group: 'Tasks' },
    { value: 'Porto Glass', group: 'Companies' },
    { value: 'Kenji Arai, glazier', group: 'People' },
    { value: 'Ruth Okafor, heating', group: 'People' },
    { value: 'Connect the heating', group: 'Tasks' },
  ];
  const entry = ({ value }: { value: string }) => ({ value, label: value });

  let query = $state('');
  let last = $state.raw<readonly string[]>(['Porto Glass', 'Connect the heating']);
  let found = $state<string>();
  const items = ['Tasks', 'People', 'Companies'].map((label) => ({
    type: 'group' as const,
    label,
    items: THINGS.filter(({ group }) => group === label).map(entry),
  }));
  const open = (value: string) => {
    found = value;
    last = [value, ...last.filter((one) => one !== value)].slice(0, 3);
    query = '';
  };
</script>

<Stack gap={3} style="max-inline-size: 520px; margin-inline: auto">
  <Card>
    <Command
      label="Search tasks, people, and companies"
      {items}
      emptyItems={[
        {
          type: 'group',
          label: 'You looked for',
          items: last.map((value) => ({ value, label: value })),
        },
      ]}
      {query}
      onQueryChange={(next: string) => {
        query = next;
      }}
      onSelect={open}
      messages={{ placeholder: 'Search tasks, people, and companies' }}
    />
  </Card>
  <Text role="status" size="sm" tone="muted">
    {found ? `You opened ${found}` : 'Type glass or heating'}
  </Text>
</Stack>
