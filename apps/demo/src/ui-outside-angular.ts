/** Controls of other libraries in a Field and in a Grid cell, Angular. */
import { Grid } from '@flowact/angular';
import { Button, Field, Form } from '@flowact/ui-angular';
import { type AfterViewInit, Component, Directive, ElementRef, inject, type OnDestroy, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { connectBox } from './outside/plain-box.ts';
import { RichText } from './outside/rich-text-angular.ts';
import { ownsKey } from './outside/rich-text.ts';
import { mountPage } from './ui-basics-setup.ts';
import { columns, sent, store, STORED } from './ui-outside-setup.ts';

@Directive({
  selector: '[appBox]',
  host: { class: 'fs-field fs-input fs-textarea', role: 'textbox', 'aria-multiline': 'true', tabindex: '0', contenteditable: 'true' },
})
export class Box implements AfterViewInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private stop: (() => void) | undefined;
  ngAfterViewInit(): void {
    this.stop = connectBox(this.el);
  }
  ngOnDestroy(): void {
    this.stop?.();
  }
}

@Component({
  selector: 'fs-ui-outside',
  imports: [Box, Button, Field, Form, Grid, RichText],
  template: `<main class="ui-outside">
    <section id="plain">
      <h2>A plain editing box</h2>
      <form fsForm [onSubmit]="sent" aria-label="Plain">
        <fs-field label="Reason" name="reason" description="Seen by the team." required [disabled]="off()"><div appBox></div></fs-field>
        @if (shown()) {<fs-field label="Remark" name="remark" error="Too short."><div appBox></div></fs-field>}
        <button fsButton type="submit" variant="primary">Send</button>
        <button fsButton type="reset">Reset</button>
        <button fsButton (press)="off.set(!off())">Turn off</button>
        <button fsButton (press)="shown.set(!shown())">Hide the remark</button>
      </form>
    </section>
    <section id="editor">
      <h2>A rich text editor</h2>
      <form fsForm [onSubmit]="sent" aria-label="Editor">
        <fs-field label="Description" name="description" description="What has to be done, and why." required [disabled]="off()"><app-rich-text /></fs-field>
        <fs-field label="Stored notes" name="stored"><app-rich-text [value]="stored" /></fs-field>
        <button fsButton type="submit" variant="primary">Save</button>
        <button fsButton type="reset">Start over</button>
      </form>
    </section>
    <section id="cells">
      <h2>In a Grid</h2>
      <div class="grid"><fs-grid [source]="store" [columns]="columns" label="Tasks" [editors]="editors" [rowHeight]="36" /></div>
    </section>
  </main>`,
})
class PageComponent {
  readonly sent = sent;
  readonly stored = STORED;
  readonly store = store;
  readonly columns = columns;
  readonly editors = { richText: { component: RichText, ownsKey } };
  readonly off = signal(false);
  readonly shown = signal(true);
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
