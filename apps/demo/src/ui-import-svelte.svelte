<!-- A file brought in with its errors shown first, Svelte. -->
<script lang="ts">
  import { Grid } from '@flowact/svelte';
  import { Button } from '@flowact/ui-svelte';
  import FileImport from './outside/FileImport.svelte';
  import { columns, flow, store, trySample } from './ui-import-setup.ts';
</script>

<main class="ui-import">
  <FileImport {flow} />
  <div><Button size="sm" onPress={trySample}>Try it with a file of five orders</Button></div>
  <div class="orders"><Grid source={store} {columns} label="Orders" /></div>
</main>
