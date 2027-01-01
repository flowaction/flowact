import { Prose } from '@flowact/ui-angular';
import { afterRenderEffect, Component, ElementRef, input, viewChild } from '@angular/core';
import { drawAnswer } from './answer.ts';
import './answer.css';

@Component({ selector: 'app-answer', imports: [Prose], template: '<div fsProse #el></div>' })
export class Answer {
  readonly text = input.required<string>();
  readonly done = input.required<boolean>();
  private readonly el = viewChild.required<ElementRef<HTMLElement>>('el');

  constructor() {
    afterRenderEffect(() => drawAnswer(this.el().nativeElement, this.text(), this.done()));
  }
}
