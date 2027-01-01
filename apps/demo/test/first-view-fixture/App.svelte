<script lang="ts">
  import { Gantt, Grid, Kanban, Scheduler, TimelineView } from '@flowact/svelte';
  import { card as cardText, gantt, grid, kanban, scheduler, timeline } from './data.ts';
</script>

<main>
  <section id="grid"><Grid {...grid} firstView /></section>
  <section id="gantt"><Gantt {...gantt} firstView /></section>
  <section id="scheduler"><Scheduler {...scheduler} firstView /></section>
  <section id="timeline"><TimelineView {...timeline} firstView /></section>
  <section id="kanban"><Kanban {...kanban} firstView={{ card: cardText }}>{#snippet card({ record })}<b>{record.name}</b>{/snippet}</Kanban></section>
  <p id="after">After</p>
</main>
