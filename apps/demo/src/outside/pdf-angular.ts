import { Toggle, Toolbar, ToolbarButton, ToolbarInput, ToolbarLink } from '@flowact/ui-angular';
import { type AfterViewInit, Component, computed, ElementRef, inject, input, type OnDestroy, signal, viewChild } from '@angular/core';
import { createPdf, ICONS, isWide, LOADING, type Pdf } from './pdf.ts';
import './pdf.css';

@Component({
  selector: 'app-pdf-viewer',
  imports: [Toggle, Toolbar, ToolbarButton, ToolbarInput, ToolbarLink],
  template: `
    <div fsToolbar [label]="'Tools for ' + label()" variant="plain" class="pdf-tools">
      <fs-toggle label="Pictures of the pages" title="Pictures of the pages" [(pressed)]="pictures"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.thumbs" /></svg></fs-toggle>
      @for (one of turns(); track one.text) {
        <button fsToolbarButton [label]="one.text" [title]="one.text" [attr.aria-disabled]="one.off" (press)="go(one.to)"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="one.icon" /></svg></button>
      }
      <input fsToolbarInput label="Page" inputmode="numeric" [value]="typed() ?? state().page" (input)="typed.set(text($event))" (blur)="shown($event)" (keydown.enter)="turn($event)" />
      <span>of {{ state().pages }}</span>
      <button fsToolbarButton label="Zoom out" title="Zoom out" (press)="zoom('out')"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.out" /></svg></button>
      <span>{{ state().zoom }}%</span>
      <button fsToolbarButton label="Zoom in" title="Zoom in" (press)="zoom('in')"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.in" /></svg></button>
      <button fsToolbarButton label="Fit the width" title="Fit the width" (press)="zoom('width')"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.width" /></svg></button>
      <input fsToolbarInput label="Find in the document" type="search" placeholder="Find" (input)="find(text($event))" (keydown.enter)="find()" (keydown.shift.enter)="find(undefined, true)" />
      <button fsToolbarButton label="Previous match" title="Previous match" (press)="find(undefined, true)"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.back" /></svg></button>
      <button fsToolbarButton label="Next match" title="Next match" (press)="find()"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.next" /></svg></button>
      <span role="status">{{ state().found }}</span>
      <!-- Angular marks an address of the page itself, blob:, as unsafe in a binding, so it is set by hand. -->
      <a #save fsToolbarLink [attr.download]="fileName()" aria-label="Download" title="Download"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.save" /></svg></a>
    </div>
    <div class="pdf-problem" role="status">{{ state().problem }}</div>
    <div class="pdf-body">
      <div #thumbs class="pdf-thumbs" role="group" aria-label="Pages" [hidden]="!pictures()"></div>
      <div class="pdf-frame"><div #view class="pdf-view" role="region" [attr.aria-label]="'Pages of ' + label()" tabindex="0"><div class="pdfViewer"></div></div></div>
    </div>`,
  host: { class: 'pdf', role: 'group', '[attr.aria-label]': 'label()' },
})
export class PdfViewer implements AfterViewInit, OnDestroy {
  /** Names the document to a screen reader. */
  readonly label = input.required<string>();
  /** An address, or the bytes of the file. */
  readonly src = input.required<string | Uint8Array>();
  /** The address of the library's worker on your server. */
  readonly worker = input.required<string>();
  readonly files = input<string>();
  /** The page to open at. */
  readonly page = input<number>();
  /** What a download is called. */
  readonly fileName = input('document.pdf');

  protected readonly icons = ICONS;
  protected readonly state = signal(LOADING);
  protected readonly pictures = signal(isWide());
  protected readonly typed = signal<string | undefined>(undefined);
  protected readonly turns = computed(() => [
    { icon: ICONS.up, text: 'Previous page', to: this.state().page - 1, off: this.state().page <= 1 },
    { icon: ICONS.down, text: 'Next page', to: this.state().page + 1, off: this.state().page >= this.state().pages },
  ]);
  private pdf: Pdf | undefined;
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly view = viewChild.required<ElementRef<HTMLDivElement>>('view');
  private readonly thumbs = viewChild.required<ElementRef<HTMLElement>>('thumbs');
  private readonly save = viewChild.required('save', { read: ElementRef<HTMLAnchorElement> });

  ngAfterViewInit(): void {
    const files = this.files();
    const page = this.page();
    this.pdf = createPdf({ el: this.el.nativeElement, view: this.view().nativeElement, thumbs: this.thumbs().nativeElement, src: this.src(), worker: this.worker(), ...(files && { files }), ...(page && { page }), onState: (now) => {
      this.state.set(now);
      this.save().nativeElement.href = now.href;
    } });
  }
  ngOnDestroy(): void {
    this.pdf?.destroy();
  }
  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
  protected go(page: number): void {
    this.pdf?.go(page);
  }
  protected turn(event: Event): void {
    this.go(Number(this.typed()));
    this.shown(event);
  }
  /** The box shows the page again. By hand, because the binding may not have seen what was typed. */
  protected shown(event: Event): void {
    this.typed.set(undefined);
    (event.target as HTMLInputElement).value = String(this.state().page);
  }
  protected zoom(to: 'in' | 'out' | 'width'): void {
    this.pdf?.zoom(to);
  }
  protected find(text?: string, back = false): void {
    this.pdf?.find(text, back);
  }
}
