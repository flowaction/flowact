import { Gantt, Grid, Kanban, Scheduler, TimelineView } from '@flowact/react';
import { card, gantt, grid, kanban, scheduler, timeline } from './data.ts';

export const App = () => (
  <main>
    <section id="grid"><Grid {...grid} firstView /></section>
    <section id="gantt"><Gantt {...gantt} firstView /></section>
    <section id="scheduler"><Scheduler {...scheduler} firstView /></section>
    <section id="timeline"><TimelineView {...timeline} firstView /></section>
    <section id="kanban"><Kanban {...kanban} renderCard={(t) => <b>{t.name}</b>} firstView={{ card }} /></section>
    <p id="after">After</p>
  </main>
);
