/** TileLayout, Angular: the sections of ui-tiles-react.tsx. */
import type { TilePlace } from '@flowact/ui';
import { TileLayout } from '@flowact/ui-angular';
import { NgTemplateOutlet } from '@angular/common';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { mountPage } from './ui-basics-setup.ts';
import { CARDS, FEW, FEW_PLACES, fresh, note, onRefresh, ROWS, save, saved, TILE_WORDS } from './ui-tiles-setup.ts';

@Component({
  selector: 'fs-ui-tiles',
  imports: [NgTemplateOutlet, TileLayout],
  template: `<main class="ui-tiles">
    <ng-template #content let-card><p>{{ card.text }}</p><input [attr.aria-label]="'Note on ' + card.label" />@if (card.id === 'tasks') {@for (row of ROWS; track row) {<p>Task {{ row }}</p>}}</ng-template>
    <section id="main">
      <h2>Saved by the page</h2>
      <fs-tile-layout id="dashboard" label="Dashboard" [items]="cards()" [layout]="layout()" (layoutChange)="keep($event)"><ng-template let-card><ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ $implicit: card }" /></ng-template></fs-tile-layout>
    </section>
    <section id="own">
      <h2>Six columns, low rows, a fixed card, other words</h2>
      <fs-tile-layout label="Own" [items]="FEW" [defaultLayout]="FEW_PLACES" columns="6" rowHeight="40" [messages]="TILE_WORDS" (layoutChange)="note('own', $event)"><ng-template let-card><ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ $implicit: card }" /></ng-template></fs-tile-layout>
    </section>
    <section id="refused">
      <h2>An app that keeps its layout</h2>
      <fs-tile-layout label="Refused" [items]="FEW" [layout]="FEW_PLACES" columns="6" (layoutChange)="note('refused', $event)"><ng-template let-card><ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ $implicit: card }" /></ng-template></fs-tile-layout>
    </section>
    <section id="read">
      <h2>Read-only</h2>
      <fs-tile-layout label="Read-only" [items]="FEW" [defaultLayout]="FEW_PLACES" columns="6" readOnly><ng-template let-card><ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ $implicit: card }" /></ng-template></fs-tile-layout>
    </section>
  </main>`,
})
class PageComponent {
  readonly cards = signal(CARDS);
  readonly FEW = FEW;
  readonly FEW_PLACES = FEW_PLACES;
  readonly ROWS = ROWS;
  readonly TILE_WORDS = TILE_WORDS;
  readonly note = note;
  readonly layout = signal(saved());

  constructor() {
    onRefresh(() => this.cards.set(fresh()));
  }

  keep(next: TilePlace[]): void {
    save(next);
    this.layout.set(next);
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
