import { buttonAttrs, pressButton, type ButtonProps, type ButtonSize, type ButtonVariant } from '@flowact/ui';
import { adoptWith, mountButton, TOOLBAR_STYLE, toolbarAttrs, toolLinkAttrs, toolLook } from '@flowact/ui/internal';
import { afterNextRender, booleanAttribute, Component, Directive, input, output } from '@angular/core';
import { Toolbar as Root, ToolbarButton as Item, ToolbarGroup as Group, ToolbarInput as Field, ToolbarLink as Anchor, ToolbarSeparator as Line } from '@ui-sdk/angular/toolbar';
import { adopts, drawAttrs, given } from './part.ts';

/** Buttons, toggles, menus and fields with one tab stop. `fsToggle` and `fs-toggle-group` join by themselves. */
@Directive({ selector: '[fsToolbar]', hostDirectives: [{ directive: Root, inputs: ['orientation', 'loop', 'disabled'] }], host: { class: 'fs-toolbar fs-tools' } })
export class Toolbar {
  readonly label = input.required<string>();
  readonly variant = input<'box' | 'plain'>();

  constructor() {
    const element = drawAttrs(() => toolbarAttrs({ label: this.label(), ...given({ variant: this.variant() }) }));
    adopts(element, adoptWith(...TOOLBAR_STYLE));
  }
}

/** A Button of the toolbar. With `[fsTrigger]` it opens a menu or a popover from there. */
@Component({
  selector: 'button[fsToolbarButton]',
  hostDirectives: [{ directive: Item, inputs: ['disabled'] }],
  template: `<ng-content />@if (loading()) {<span class="fs-spinner" aria-hidden="true"></span>}`,
  host: { class: 'fs-btn', '(click)': 'click($event)' },
})
export class ToolbarButton {
  readonly variant = input<ButtonVariant>();
  readonly size = input<ButtonSize>();
  readonly tone = input<'danger'>();
  readonly label = input<string>();
  readonly loading = input(false, { transform: booleanAttribute });
  readonly press = output<void>();

  constructor() {
    const element = drawAttrs(() => buttonAttrs(this.props()));
    afterNextRender(() => mountButton(element));
  }

  private props(): ButtonProps & { label?: string } {
    return toolLook(given({ variant: this.variant(), size: this.size(), tone: this.tone(), label: this.label(), loading: this.loading() }));
  }

  /** A button turned off carries `aria-disabled`, which the press reads. */
  protected click(event: Event): void {
    pressButton(event, this.props(), () => this.press.emit());
  }
}

/** On the app's own link, so a router's directive stands beside it. */
@Directive({ selector: 'a[fsToolbarLink]', hostDirectives: [Anchor], host: { class: 'fs-btn' } })
export class ToolbarLink {
  readonly variant = input<ButtonVariant>();
  readonly size = input<ButtonSize>();

  constructor() {
    drawAttrs(() => toolLinkAttrs(given({ variant: this.variant(), size: this.size() })));
  }
}

/** On a native text field. The arrow keys leave it only from its ends. */
@Directive({ selector: 'input[fsToolbarInput]', hostDirectives: [{ directive: Field, inputs: ['disabled'] }], host: { class: 'fs-field fs-input fs-tools-input', '[attr.aria-label]': 'label()' } })
export class ToolbarInput {
  readonly label = input.required<string>();
}

@Directive({ selector: '[fsToolbarGroup]', hostDirectives: [{ directive: Group, inputs: ['disabled'] }], host: { class: 'fs-tools-group', '[attr.aria-label]': 'label()' } })
export class ToolbarGroup {
  readonly label = input<string>();
}

@Directive({ selector: '[fsToolbarSeparator]', hostDirectives: [Line], host: { class: 'fs-tools-sep' } })
export class ToolbarSeparator {}
