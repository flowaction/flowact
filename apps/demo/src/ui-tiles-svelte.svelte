<!-- TileLayout, Svelte: the sections of ui-tiles-react.tsx. -->
<script lang="ts">
  import { TileLayout } from '@flowact/ui-svelte';
  import { type Card, CARDS, FEW, FEW_PLACES, fresh, note, onRefresh, ROWS, save, saved, TILE_WORDS } from './ui-tiles-setup.ts';

  let layout = $state.raw(saved());
  let cards = $state.raw(CARDS);
  onRefresh(() => (cards = fresh()));
</script>

{#snippet content(card: Card)}
  <p>{card.text}</p>
  <input aria-label={`Note on ${card.label}`} />
  {#if card.id === 'tasks'}{#each ROWS as row (row)}<p>Task {row}</p>{/each}{/if}
{/snippet}

<main class="ui-tiles">
  <section id="main">
    <h2>Saved by the page</h2>
    <TileLayout id="dashboard" label="Dashboard" items={cards} bind:layout onLayoutChange={save} children={content} />
  </section>
  <section id="own">
    <h2>Six columns, low rows, a fixed card, other words</h2>
    <TileLayout label="Own" items={FEW} defaultLayout={FEW_PLACES} columns={6} rowHeight={40} messages={TILE_WORDS} onLayoutChange={(next) => note('own', next)} children={content} />
  </section>
  <section id="refused">
    <h2>An app that keeps its layout</h2>
    <TileLayout label="Refused" items={FEW} bind:layout={() => FEW_PLACES, () => {}} columns={6} onLayoutChange={(next) => note('refused', next)} children={content} />
  </section>
  <section id="read">
    <h2>Read-only</h2>
    <TileLayout label="Read-only" items={FEW} defaultLayout={FEW_PLACES} columns={6} readOnly children={content} />
  </section>
</main>
