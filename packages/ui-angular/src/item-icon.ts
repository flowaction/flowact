import { mountSvg } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, ChangeDetectionStrategy, Component, effect, ElementRef, inject, input, type TemplateRef, viewChild } from '@angular/core';

/** SVG path data or trusted markup as text, or a template. */
export type IconSource = string | TemplateRef<unknown>;

/** The icon of a data item. */
@Component({
  selector: 'fs-item-icon',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (template(); as own) {<ng-container [ngTemplateOutlet]="own" />} @else {<span #slot class="fs-icon-slot"></span>}`,
  host: { class: 'fs-icon fs-icon-slot', 'aria-hidden': 'true' },
})
export class ItemIcon {
  readonly icon = input.required<IconSource>();
  private readonly slot = viewChild<ElementRef<HTMLElement>>('slot');

  constructor() {
    effect(() => {
      const icon = this.icon();
      const slot = this.slot();
      if (typeof icon === 'string' && slot) mountSvg(icon)(slot.nativeElement);
    });
  }

  protected template(): TemplateRef<unknown> | null {
    const icon = this.icon();
    return typeof icon === 'string' ? null : icon;
  }
}

/** A boolean input that may stay unsaid, so the component can keep the value itself. */
export const maybe = (value: boolean | '' | undefined): boolean | undefined => (value === undefined ? undefined : booleanAttribute(value));

let count = 0;
/** An id for the label and the description of one component. Limit: one counter per page, `_IdGenerator` of the CDK if two apps ever share one server page. */
export const nextId = (): string => `fs-ng-${++count}`;

/** The element of the component this runs in, in its constructor. */
export const host = (): HTMLElement => inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
