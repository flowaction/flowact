/** A file brought in with its errors shown first, Angular. */
import { Grid } from '@flowact/angular';
import { Button } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { FileImport } from './outside/import-file-angular.ts';
import { mountPage } from './ui-basics-setup.ts';
import { columns, flow, store, trySample } from './ui-import-setup.ts';

@Component({
  selector: 'fs-ui-import',
  imports: [Button, FileImport, Grid],
  template: `<main class="ui-import">
    <app-file-import [flow]="flow" />
    <div><button fsButton size="sm" (press)="trySample()">Try it with a file of five orders</button></div>
    <div class="orders"><fs-grid [source]="store" [columns]="columns" label="Orders" /></div>
  </main>`,
})
class PageComponent {
  readonly flow = flow;
  readonly store = store;
  readonly columns = columns;
  readonly trySample = trySample;
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
