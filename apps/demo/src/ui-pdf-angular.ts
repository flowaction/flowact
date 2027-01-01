/** A PDF in the page, Angular. */
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { PdfViewer } from './outside/pdf-angular.ts';
import { mountPage } from './ui-basics-setup.ts';
import { plan, worker } from './ui-pdf-setup.ts';

@Component({
  selector: 'fs-ui-pdf',
  imports: [PdfViewer],
  template: `<main class="ui-pdf"><app-pdf-viewer label="Delivery plan" [src]="plan" [worker]="worker" fileName="delivery-plan.pdf" /></main>`,
})
class PageComponent {
  readonly plan = plan;
  readonly worker = worker;
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
