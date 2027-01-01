import { useMessages } from '@flowact/angular/in-language';
import { mountCheck, type TagMessages, type Tone } from '@flowact/ui';
import { adoptWith, mountClose, removeName, removeTag, TAG_STYLE, tagAttrs, tagClass, tagKey } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { Toggle } from '@ui-sdk/angular/toggle';
import { FsAttrs } from './attrs.ts';
import { host, type IconSource, ItemIcon, maybe } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts, given } from './part.ts';

/** `icon` is SVG path data or trusted markup as text, or a template. */
@Component({
  selector: 'fs-tag',
  imports: [Toggle, FsAttrs, FsMount, ItemIcon],
  template: `<span [class]="css()" [fsAttrs]="attrs()" (keydown)="key($event)">@if (selectable()) {<button type="button" uiToggle class="fs-tag-press" [disabled]="disabled()" [pressed]="selected()" [defaultPressed]="defaultSelected()" (pressedChange)="selectedChange.emit($event)"><span class="fs-tag-on" [fsMount]="check"></span>@if (icon(); as own) {<span class="fs-tag-icon fs-icon"><fs-item-icon [icon]="own" /></span>}<span class="fs-tag-text">{{ label() }}</span></button>} @else {@if (icon(); as own) {<fs-item-icon [icon]="own" />}<span class="fs-tag-text">{{ label() }}</span>}@if (removable()) {<button type="button" class="fs-tag-x" [attr.aria-label]="name()" [disabled]="disabled()" (click)="take($event)"><span class="fs-icon fs-icon-slot" [fsMount]="cross"></span></button>}</span>`,
  host: { '[style.display]': `'inline-flex'`, '[style.max-width]': `'100%'` },
})
export class Tag {
  readonly label = input.required<string>();
  readonly icon = input<IconSource>();
  readonly tone = input<Tone>();
  readonly variant = input<'solid' | 'soft' | 'outline'>();
  readonly size = input<'sm' | 'md' | 'lg'>();
  readonly removable = input(false, { transform: booleanAttribute });
  readonly selectable = input(false, { transform: booleanAttribute });
  readonly selected = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly defaultSelected = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<TagMessages>>();
  protected readonly told = useMessages('tag', () => this.messages());
  /** Asks the app to take the tag away. */
  readonly remove = output<void>();
  readonly selectedChange = output<boolean>();
  protected readonly css = computed(() => tagClass(this.disabled()));
  protected readonly attrs = computed(() => tagAttrs(given({ tone: this.tone(), variant: this.variant(), size: this.size() })));
  protected readonly name = computed(() => removeName(this.label(), this.told()));
  protected readonly check: (el: Element) => void = mountCheck;
  protected readonly cross: (el: Element) => void = mountClose;

  constructor() {
    const element = host();
    adopts(element, adoptWith(...TAG_STYLE));
  }

  protected take(event: Event): void {
    removeTag(event.currentTarget, () => this.remove.emit());
  }

  protected key(event: KeyboardEvent): void {
    tagKey(event, { removable: this.removable(), disabled: this.disabled() }, () => this.remove.emit());
  }
}
