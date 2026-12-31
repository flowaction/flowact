<!-- Two lists, and what you tick moves from one to the other. -->
<script lang="ts">
  import { Column, Columns } from '@flowact/ui-svelte';
  import Side from './transfer-list-side.svelte';

  const ALL = [
    'Order',
    'Customer',
    'State',
    'Region',
    'Sum',
    'Day',
    'Paid',
    'Sent by',
    'Weight',
    'Note',
  ];
  const FIRST = ['Order', 'Customer', 'Sum'];

  let inside = $state.raw<readonly string[]>(FIRST);
</script>

<Columns
  columns={{ base: 1, sm: 2 }}
  gap={4}
  style="max-inline-size: 680px; margin-inline: auto"
>
  <Column>
    <Side
      title="Left out"
      items={ALL.filter((one) => !inside.includes(one))}
      does="Put in the export"
      onMove={(items) => {
        inside = [...inside, ...items];
      }}
    />
  </Column>
  <Column>
    <Side
      title="In the export"
      items={inside}
      does="Leave out"
      onMove={(items) => {
        inside = inside.filter((one) => !items.includes(one));
      }}
    />
  </Column>
</Columns>
