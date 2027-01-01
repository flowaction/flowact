import '@angular/compiler';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { Gantt, Grid, Kanban, KanbanCard, Scheduler, TimelineView } from '@flowact/angular';
import { provideClientHydration } from '@angular/platform-browser';
import { card, gantt, grid, kanban, scheduler, timeline } from './data.ts';

const bind = (props: string, of: string[]): string => of.map((k) => `[${k}]="${props}.${k}"`).join(' ');

@Component({
  selector: 'app-root',
  imports: [Gantt, Grid, Kanban, KanbanCard, Scheduler, TimelineView],
  template: `<main>
    <section id="grid"><fs-grid ${bind('grid', Object.keys(grid))} [firstView]="true" /></section>
    <section id="gantt"><fs-gantt ${bind('gantt', Object.keys(gantt))} [firstView]="true" /></section>
    <section id="scheduler"><fs-scheduler ${bind('scheduler', Object.keys(scheduler))} [firstView]="true" /></section>
    <section id="timeline"><fs-timeline-view ${bind('timeline', Object.keys(timeline))} [firstView]="true" /></section>
    <section id="kanban"><fs-kanban ${bind('kanban', Object.keys(kanban))} [firstView]="first"><ng-template fsKanbanCard let-record><b>{{ record.name }}</b></ng-template></fs-kanban></section>
    <p id="after">After</p>
  </main>`,
})
export class App {
  grid = grid;
  gantt = gantt;
  scheduler = scheduler;
  timeline = timeline;
  kanban = kanban;
  first = { card };
}
export const providers = [provideZonelessChangeDetection(), provideClientHydration()];
