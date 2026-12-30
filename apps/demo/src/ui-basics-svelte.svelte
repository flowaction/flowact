<!-- Basic UI kit, Svelte: the sections of ui-basics-setup.ts drawn with @flowact/ui-svelte. -->
<script lang="ts">
  import { Button, Dialog, Select } from '@flowact/ui-svelte';
  import { change, freshItems, ITEMS, LONG_ITEMS, OTHER_ITEMS, OTHER_MESSAGES, PRESET_NAMES, setPreset } from './ui-basics-setup.ts';

  let page = $state<string | null>(null);
  let live = $state<string | null>(null);
  let liveItems = $state(ITEMS);
  let liveOff = $state(false);
  let liveThere = $state(true);
  let fresh = $state<string | null>(null);
  let narrow = $state<string | null>(null);
  let clipped = $state<string | null>(null);
  let dialogValue = $state<string | null>(null);
  let innerValue = $state<string | null>(null);
  let outer = $state(false);
  let inner = $state(false);
  let opener = $state(true);
  let busy = $state(false);
</script>

<main class="ui-basics">
  <section id="controls">
    {#each PRESET_NAMES as name (name)}
      <Button variant="ghost" onPress={() => setPreset(name)}>{name}</Button>
    {/each}
    <Button variant="primary" onPress={() => (outer = true)}>Open dialog</Button>
    <Button loading={busy} onPress={() => (busy = true)}>Save all</Button>
    <Select items={ITEMS} value={page} placeholder="Choose status" aria={{ 'aria-label': 'Page status' }} onChange={(value) => (change('page', value), (page = value))} />
  </section>

  <section id="live">
    <Button onPress={() => (liveItems = OTHER_ITEMS)}>Change options</Button>
    <Button onPress={() => (liveOff = true)}>Disable</Button>
    <Button onPress={() => (liveThere = false)}>Unmount</Button>
    {#if liveThere}
      <Select items={liveItems} value={live} disabled={liveOff} aria={{ 'aria-label': 'Live status' }} onChange={(value) => (change('live', value), (live = value))} />
    {/if}
  </section>

  <section id="fresh">
    <Select items={freshItems()} value={fresh} aria={{ 'aria-label': 'Fresh status' }} onChange={(value) => (change('fresh', value), (fresh = value))} />
  </section>

  <section id="frozen">
    <Select items={ITEMS} bind:value={() => 'todo', (value) => change('frozen', value)} messages={OTHER_MESSAGES} aria={{ 'aria-label': 'Frozen status' }} />
  </section>

  <section id="narrow">
    <Select items={LONG_ITEMS} value={narrow} messages={OTHER_MESSAGES} aria={{ 'aria-label': 'Narrow status' }} onChange={(value) => (change('narrow', value), (narrow = value))} />
  </section>

  <section id="clipped">
    <Select items={ITEMS} value={clipped} aria={{ 'aria-label': 'Clipped status' }} onChange={(value) => (change('clipped', value), (clipped = value))} />
  </section>

  <section id="gone">
    {#if opener}
      <Button
        onPress={() => {
          opener = false;
          outer = true;
        }}>Open and vanish</Button
      >
    {/if}
  </section>

  <Dialog open={outer} onOpenChange={(next) => (outer = next)} title="New task">
    <div class="ui-stack">
      <Select items={ITEMS} value={dialogValue} placeholder="Choose status" aria={{ 'aria-label': 'Dialog status' }} onChange={(value) => (change('dialog', value), (dialogValue = value))} />
      <Button onPress={() => (inner = true)}>Open inner</Button>
      <Button variant="primary" onPress={() => (outer = false)}>Done</Button>
    </div>
  </Dialog>

  <Dialog open={inner} onOpenChange={(next) => (inner = next)} title="Inner task">
    <div class="ui-stack">
      <Select items={ITEMS} value={innerValue} placeholder="Choose status" aria={{ 'aria-label': 'Inner status' }} onChange={(value) => (change('inner', value), (innerValue = value))} />
      <Button onPress={() => (inner = false)}>Close inner</Button>
    </div>
  </Dialog>
</main>
