import { adoptWith, handleAttrs, mountGrip, RESIZABLE_STYLE } from '@flowact/ui/internal';
import { booleanAttribute, Component, Directive, inject, input, output } from '@angular/core';
import { Resizable as Root, ResizableHandle as Handle, ResizablePanel as Panel } from '@ui-sdk/angular/resizable';
import { host } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts, drawAttrs } from './part.ts';

/** Panels a person resizes: `<div fsResizable>` around `fsResizablePanel`, `fsResizableHandle`, `fsResizablePanel`. It fills its box. */
@Directive({
  selector: '[fsResizable]',
  hostDirectives: [{ directive: Root, inputs: ['layout: sizes', 'defaultLayout: defaultSizes', 'orientation', 'disabled', 'step', 'largeStep', 'autoSaveId'], outputs: ['layoutChange: sizesChange'] }],
  host: { class: 'fs-resizable' },
})
export class Resizable {
  /** Once the hand or the key lets go, for saving. */
  readonly sizesChangeEnd = output<number[]>();

  constructor() {
    const element = host();
    inject(Root).layoutCommit.subscribe(({ value }) => this.sizesChangeEnd.emit(value));
    adopts(element, adoptWith(...RESIZABLE_STYLE));
  }
}

@Directive({ selector: '[fsResizablePanel]', hostDirectives: [{ directive: Panel, inputs: ['id', 'defaultSize', 'minSize', 'maxSize', 'collapsible', 'collapsedSize'] }], host: { class: 'fs-resizable-panel' } })
export class ResizablePanel {}

@Component({
  selector: '[fsResizableHandle]',
  hostDirectives: [{ directive: Handle, inputs: ['disabled'] }],
  imports: [FsMount],
  template: `@if (grip()) {<span class="fs-resizable-grip" [fsMount]="dots"></span>}`,
  host: { class: 'fs-resizable-handle' },
})
export class ResizableHandle {
  /** The accessible name: what it resizes. */
  readonly label = input.required<string>();
  readonly grip = input(false, { transform: booleanAttribute });
  protected readonly dots = mountGrip;

  constructor() {
    drawAttrs(() => handleAttrs({ label: this.label() }));
  }
}
