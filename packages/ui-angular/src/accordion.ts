import { mountChevron, type HeadingLevel } from '@flowact/ui';
import { ACCORDION_CSS, accordionClass, adoptWith, mountMinus, mountPlus, triggerIcons } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, contentChildren, Directive, inject, input, numberAttribute, output, TemplateRef } from '@angular/core';
import { Accordion as AccordionRoot, AccordionHeader, AccordionItem as ItemRoot, AccordionPanel, AccordionTrigger } from '@ui-sdk/angular/accordion';
import { Collapsible as CollapsibleRoot, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/angular/collapsible';
import { host, maybe } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts } from './part.ts';

/** One item, as a template that holds its panel: `<ng-template fsAccordionItem value="a" label="Shipping">`. */
@Directive({ selector: 'ng-template[fsAccordionItem]' })
export class AccordionItem {
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly content = inject<TemplateRef<unknown>>(TemplateRef);
}

@Directive()
abstract class Panels {
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly icon = input<'chevron' | 'plus' | 'none'>();
  readonly iconPosition = input<'start' | 'end'>();
  readonly keepMounted = input(false, { transform: booleanAttribute });
  readonly hiddenUntilFound = input(false, { transform: booleanAttribute });
  protected readonly icons = computed(() => triggerIcons(this.icon(), this.iconPosition()));
  protected readonly mount = { chevron: mountChevron, plus: mountPlus, minus: mountMinus };

  constructor() {
    const element = host();
    adopts(element, adoptWith(ACCORDION_CSS));
  }
}

@Component({
  selector: 'fs-accordion',
  imports: [AccordionRoot, AccordionHeader, ItemRoot, AccordionPanel, AccordionTrigger, FsMount, NgTemplateOutlet],
  template: `<div uiAccordion [class]="css()" [class.is-disabled]="disabled()" [multiple]="multiple()" [collapsible]="collapsible()" [disabled]="disabled()" [keepMounted]="keepMounted()" [hiddenUntilFound]="hiddenUntilFound()" [value]="$any(value())" [defaultValue]="$any(defaultValue())" (valueChange)="valueChange.emit($event)">
    @for (item of items(); track item) {
      <div uiAccordionItem class="fs-acc-item" [class.is-disabled]="item.disabled()" [value]="item.value()" [disabled]="item.disabled()">
        <div uiAccordionHeader class="fs-acc-head" role="heading" [attr.aria-level]="headingLevel()">
          <button type="button" uiAccordionTrigger class="fs-acc-trigger"><span class="fs-acc-title">{{ item.label() }}</span>@for (one of icons(); track one.name) {<span [class]="one.class" [fsMount]="mount[one.name]"></span>}</button>
        </div>
        <div *uiAccordionPanel class="fs-acc-panel"><div class="fs-acc-body"><ng-container [ngTemplateOutlet]="item.content" /></div></div>
      </div>
    }
  </div>`,
  host: { '[style.display]': `'block'`, '[style.width]': `'100%'` },
})
export class Accordion extends Panels {
  readonly value = input<readonly string[]>();
  readonly defaultValue = input<readonly string[]>();
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly collapsible = input(true, { transform: booleanAttribute });
  readonly variant = input<'line' | 'box' | 'card'>();
  readonly headingLevel = input<HeadingLevel, HeadingLevel | string>(3, { transform: (value) => numberAttribute(value, 3) as HeadingLevel });
  readonly valueChange = output<string[]>();
  protected readonly items = contentChildren(AccordionItem);
  protected readonly css = computed(() => accordionClass(this.variant()));
}

@Component({
  selector: 'fs-collapsible',
  imports: [CollapsibleRoot, CollapsiblePanel, CollapsibleTrigger, FsMount],
  template: `<div uiCollapsible class="fs-collapsible" [class.is-disabled]="disabled()" [open]="open()" [defaultOpen]="defaultOpen()" [disabled]="disabled()" (openChange)="openChange.emit($event)">
    <button type="button" uiCollapsibleTrigger class="fs-acc-trigger"><span class="fs-acc-title">{{ label() }}</span>@for (one of icons(); track one.name) {<span [class]="one.class" [fsMount]="mount[one.name]"></span>}</button>
    <ng-template uiCollapsiblePanel [keepMounted]="keepMounted()" [hiddenUntilFound]="hiddenUntilFound()"><div class="fs-acc-panel is-single"><div class="fs-acc-body"><ng-content /></div></div></ng-template>
  </div>`,
  host: { '[style.display]': `'block'`, '[style.width]': `'100%'` },
})
export class Collapsible extends Panels {
  readonly label = input.required<string>();
  readonly open = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly defaultOpen = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly openChange = output<boolean>();
}
