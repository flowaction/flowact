import type { Attrs, TabItem as Item, TabNavItem as NavItem } from '@flowact/ui';
import { mountTabNav, pressTabLink, tabLinkAttrs, tabsAttrs, tabsClass } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, booleanAttribute, Component, computed, contentChildren, DestroyRef, Directive, ElementRef, inject, input, output, TemplateRef, viewChild } from '@angular/core';
import { Tabs as TabsRoot, TabsList, TabsPanel, TabsTab } from '@ui-sdk/angular/tabs';
import { FsAttrs } from './attrs.ts';
import { type IconSource, ItemIcon } from './item-icon.ts';
import { given } from './part.ts';

/** `icon` is SVG path data or trusted markup as text, or a template. */
export type TabItem = Item<IconSource>;
export type TabNavItem = NavItem<IconSource>;

/** The panel of one tab, as a template: `<ng-template fsTabPanel="general">` or `<p *fsTabPanel="'general'">`. */
@Directive({ selector: '[fsTabPanel]' })
export class TabPanel {
  readonly value = input.required<string>({ alias: 'fsTabPanel' });
  readonly content = inject<TemplateRef<unknown>>(TemplateRef);
}

@Directive()
abstract class Look {
  readonly label = input.required<string>();
  readonly variant = input<'pill' | 'underline'>();
  readonly size = input<'sm' | 'md'>();
  protected readonly look = computed<Attrs>(() => tabsAttrs({ label: this.label(), ...given({ variant: this.variant(), size: this.size() }) }));
}

/** The row of tabs from `items`, and a template with `fsTabPanel` for each. */
@Component({
  selector: 'fs-tabs',
  imports: [TabsRoot, TabsList, TabsTab, TabsPanel, FsAttrs, ItemIcon, NgTemplateOutlet],
  template: `<div uiTabs [class]="css()" [orientation]="orientation()" [activation]="activation()" [loop]="loop()" [value]="value()" [defaultValue]="defaultValue()" (valueChange)="pick($event)">
    <div uiTabsList #list class="fs-tabs" [fsAttrs]="look()">
      @for (item of items(); track item.value) {
        <button type="button" uiTabsTab class="fs-tab" [value]="item.value" [disabled]="item.disabled ?? false">@if (item.icon) {<fs-item-icon [icon]="item.icon" />}{{ item.label }}@if (item.count !== undefined) {<span class="fs-tab-count">{{ item.count }}</span>}</button>
      }
    </div>
    @for (panel of panels(); track panel) {
      <ng-template uiTabsPanel [value]="panel.value()" [keepMounted]="keepMounted()"><div class="fs-tab-panel"><ng-container [ngTemplateOutlet]="panel.content" /></div></ng-template>
    }
  </div>`,
  host: { '[style.display]': `'block'`, '[style.min-width]': `'0'` },
})
export class Tabs extends Look {
  readonly items = input.required<readonly TabItem[]>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string>();
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  readonly activation = input<'automatic' | 'manual'>('automatic');
  readonly keepMounted = input(false, { transform: booleanAttribute });
  readonly loop = input(true, { transform: booleanAttribute });
  readonly valueChange = output<string>();
  protected readonly panels = contentChildren(TabPanel);
  protected readonly css = computed(() => tabsClass(this.orientation()));
  private readonly list = viewChild.required('list', { read: ElementRef<HTMLElement> });

  constructor() {
    super();
    let stop = () => {};
    afterNextRender(() => (stop = mountTabNav(this.list().nativeElement)));
    inject(DestroyRef).onDestroy(() => stop());
  }

  protected pick(value: string | null): void {
    if (value !== null) this.valueChange.emit(value);
  }
}

@Component({
  selector: 'fs-tab-nav',
  imports: [FsAttrs, ItemIcon],
  template: `<nav #nav class="fs-tabs" [fsAttrs]="look()">
    @for (item of items(); track item.value) {
      <a class="fs-tab" [fsAttrs]="link(item)" (click)="press($event, item)">@if (item.icon) {<fs-item-icon [icon]="item.icon" />}{{ item.label }}@if (item.count !== undefined) {<span class="fs-tab-count">{{ item.count }}</span>}</a>
    }
  </nav>`,
  host: { '[style.display]': `'block'`, '[style.min-width]': `'0'` },
})
export class TabNav extends Look {
  readonly items = input.required<readonly TabNavItem[]>();
  readonly value = input<string | null>(null);
  /** Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. */
  readonly navigate = output<{ value: string; event: MouseEvent }>();
  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('nav');

  constructor() {
    super();
    let stop = () => {};
    afterNextRender(() => (stop = mountTabNav(this.nav().nativeElement)));
    inject(DestroyRef).onDestroy(() => stop());
  }

  protected link(item: TabNavItem): Attrs {
    return tabLinkAttrs(item, this.value());
  }

  protected press(event: MouseEvent, item: TabNavItem): void {
    pressTabLink(event, item, (value) => this.navigate.emit({ value, event }));
  }
}
