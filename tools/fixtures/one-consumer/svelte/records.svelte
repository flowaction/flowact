<!-- Type-checked only: the installed package hands a template the record type of its store, so a wrong field is an error, from the barrel and from the component's own file. -->
<script lang="ts">
  import type { Store } from 'flowact/data';
  import { Grid, type GridCellArgs } from 'flowact/svelte';
  import GridFile from 'flowact/svelte/Grid.svelte';

  interface Item { readonly id: number; readonly name: string }
  const { store }: { store: Store<Item> } = $props();
</script>

{#snippet name({ record }: GridCellArgs<Item>)}{record.name}{/snippet}

<Grid source={store} label="Items" columns={[{ id: 'name', header: 'Name', value: (r) => r.name }]} cells={{ name }} />
<Grid source={store} label="Items" columns={[{ id: 'name', header: 'Name',
  // @ts-expect-error Item has no `nam`
  value: (r) => r.nam }]} />
<GridFile source={store} label="Items" columns={[{ id: 'name', header: 'Name',
  // @ts-expect-error Item has no `nam`
  value: (r) => r.nam }]} />
