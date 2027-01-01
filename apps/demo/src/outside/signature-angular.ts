import { Button, connectControl, type ConnectedControl } from '@flowact/ui-angular';
import { type AfterViewInit, Component, ElementRef, inject, input, type OnDestroy, signal, viewChild } from '@angular/core';
import { createSignature, EMPTY, type Signature } from './signature.ts';
import './signature.css';

@Component({
  selector: 'app-signature',
  imports: [Button],
  template: `
    <div class="signature-pad">
      <canvas #canvas role="img" aria-label="Box to draw in"></canvas>
      @if (state().image) {<img [src]="state().image" alt="" />}
    </div>
    <!-- form is empty, so it belongs to no form: what is sent is the signature. -->
    <input class="fs-field fs-input" role="textbox" form="" data-draft="" placeholder="Or type your name" autocomplete="name" maxlength="80" [disabled]="off()" [value]="state().name" (input)="type($event)" />
    <div class="signature-row">
      <span role="status">{{ state().text }}</span>
      <button fsButton size="sm" [disabled]="off()" [attr.aria-disabled]="state().strokes === 0" (press)="undo()">Undo stroke</button>
      <button fsButton size="sm" [disabled]="off()" [attr.aria-disabled]="state().text === empty.text" (press)="clear()">Clear</button>
    </div>
    <p class="signature-law">This is a picture of a name. It is not an electronic signature in law and does not prove who signed.</p>`,
  host: { class: 'signature', '[attr.data-off]': "off() ? '' : null" },
})
/** Goes in a Field. */
export class SignatureBox implements AfterViewInit, OnDestroy {
  /** The SVG it starts with. */
  readonly value = input('');
  protected readonly empty = EMPTY;
  protected readonly state = signal(EMPTY);
  protected readonly off = signal(false);
  private signature: Signature | undefined;
  private field: ConnectedControl | undefined;
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  ngAfterViewInit(): void {
    const made = createSignature({ el: this.el, canvas: this.canvas().nativeElement, value: this.value(), onState: (now) => this.state.set(now), onChange: () => this.field?.changed() });
    this.signature = made;
    this.field = connectControl({ ...made, setDisabled: (off) => (made.setDisabled(off), this.off.set(off)) });
  }
  ngOnDestroy(): void {
    this.field?.destroy();
    this.signature?.destroy();
  }
  protected type(event: Event): void {
    this.signature?.type((event.target as HTMLInputElement).value);
  }
  protected undo(): void {
    this.signature?.undo();
  }
  protected clear(): void {
    this.signature?.clear();
  }
}
