import { useMessages } from '@flowact/angular/in-language';
import { mountChevron, type Attrs, type NavigationLink as Link, type NavigationMenuItem as Item, type NavigationMenuMessages } from '@flowact/ui';
import { adoptWith, hasPanel, holdsPage, navigate, NAVIGATION_CLASS, NAVIGATION_MESSAGES, NAVIGATION_STYLE, navigationKey, navigationTop, watchNarrow } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, booleanAttribute, Component, computed, DestroyRef, forwardRef, inject, input, output, signal, type TemplateRef } from '@angular/core';
import {
  NavigationMenu as Root,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem as Entry,
  NavigationMenuLink as Anchor,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from '@ui-sdk/angular/navigation-menu';
import { FsAttrs } from './attrs.ts';
import { FsHere } from './here.ts';
import { type IconSource, ItemIcon } from './item-icon.ts';
import { FsMount } from './mount.ts';

/** `icon` is SVG path data or trusted markup as text, or a template. */
export type NavigationLink = Link<IconSource>;
export type NavigationMenuItem = Item<IconSource>;

const adopt = adoptWith(...NAVIGATION_STYLE);

/** A link of a panel the app draws. Following it closes the panel. Its content stands in for `label` and `description`. */
@Component({
  selector: 'fs-navigation-menu-link',
  imports: [Anchor, FsAttrs, ItemIcon],
  template: `<a uiNavigationMenuLink [class]="css.link" [attr.href]="href()" [attr.target]="target()" [current]="key() === menu?.value()" [fsAttrs]="aria()" (click)="menu?.go($event, key())">
    @if (icon(); as own) {<fs-item-icon [icon]="own" />}<ng-content><span [class]="css.text">{{ label() }}@if (description() !== undefined) {<span [class]="css.description">{{ description() }}</span>}</span></ng-content>
  </a>`,
  host: { '[style.display]': `'contents'` },
})
export class NavigationMenuLink {
  readonly href = input.required<string>();
  readonly value = input<string>();
  readonly label = input<string>();
  readonly description = input<string>();
  readonly icon = input<IconSource>();
  readonly target = input<string>();
  readonly aria = input<Attrs>({});
  protected readonly menu = inject<NavigationMenu>(
    forwardRef(() => NavigationMenu),
    { optional: true },
  );
  protected readonly css: Readonly<Record<string, string>> = NAVIGATION_CLASS;
  protected readonly key = computed(() => this.value() ?? this.href());
}

@Component({
  selector: 'fs-navigation-menu',
  imports: [Root, NavigationMenuList, Entry, NavigationMenuTrigger, NavigationMenuContent, NavigationMenuViewport, NavigationMenuIndicator, Anchor, NavigationMenuLink, NgTemplateOutlet, FsAttrs, FsHere, FsMount, ItemIcon],
  template: `<ng-template #links let-item>
      <div [class]="css.body">
        @if (item.links) {
          <ul [class]="css.links" [attr.data-columns]="item.columns">
            @for (link of item.links; track key(link)) {
              <li><fs-navigation-menu-link [href]="link.href" [value]="link.value" [label]="link.label" [description]="link.description" [icon]="link.icon" [target]="link.target" /></li>
            }
          </ul>
        }
        @if (item.panel && panelTemplate(); as own) {<ng-container fsHere #here="fsHere" [ngTemplateOutlet]="own" [ngTemplateOutletContext]="{ $implicit: item }" [ngTemplateOutletInjector]="here.injector" />}
      </div>
    </ng-template>
    <ng-template #inside let-item>
      @if (item.href === undefined) {
        @if (item.icon) {<fs-item-icon [icon]="item.icon" />}{{ item.label }}
      }
      <span [class]="css.chevron" [fsMount]="chevron"></span>
    </ng-template>
    <nav uiNavigationMenu [class]="css.root" [class.is-narrow]="narrow()" [fsAttrs]="named()" [orientation]="narrow() ? 'vertical' : orientation()" [openOnHover]="openOnHover()" [delay]="delay()" [closeDelay]="closeDelay()" [fsMount]="adopt">
      <ul uiNavigationMenuList [class]="css.list">
        @for (item of items(); track key(item)) {
          <li uiNavigationMenuItem [value]="key(item)" [class]="css.item">
            @if (item.href !== undefined && !item.disabled) {
              <a uiNavigationMenuLink [class]="css.trigger" [fsAttrs]="look" [attr.href]="item.href" [attr.target]="item.target" [current]="key(item) === value()" (click)="go($event, key(item))">@if (item.icon) {<fs-item-icon [icon]="item.icon" />}{{ item.label }}</a>
            } @else if (!panel(item)) {
              <button type="button" [class]="css.trigger" [fsAttrs]="look" disabled>@if (item.icon) {<fs-item-icon [icon]="item.icon" />}{{ item.label }}</button>
            }
            @if (panel(item)) {
              @if (narrow()) {
                <details [class]="css.fold">
                  <summary [class]="css.trigger" [fsAttrs]="own(item)"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="{ $implicit: item }" /></summary>
                  <ng-container fsHere #here="fsHere" [ngTemplateOutlet]="links" [ngTemplateOutletContext]="{ $implicit: item }" [ngTemplateOutletInjector]="here.injector" />
                </details>
              } @else {
                <button uiNavigationMenuTrigger type="button" [class]="css.trigger" [fsAttrs]="own(item)"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="{ $implicit: item }" /></button>
                <div *uiNavigationMenuContent [class]="css.content"><ng-container fsHere #here="fsHere" [ngTemplateOutlet]="links" [ngTemplateOutletContext]="{ $implicit: item }" [ngTemplateOutletInjector]="here.injector" /></div>
              }
            }
          </li>
        }
      </ul>
      @if (indicator() && !narrow()) {<div uiNavigationMenuIndicator [class]="css.indicator"></div>}
      @if (!narrow()) {<div *uiNavigationMenuViewport="$any(place())" [class]="css.viewport" [fsMount]="adopt"></div>}
    </nav>`,
  host: { '[style.display]': `'contents'` },
})
export class NavigationMenu {
  readonly items = input.required<readonly NavigationMenuItem[]>();
  readonly label = input.required<string>();
  readonly value = input<string | null>();
  /** Runs on a plain press. Call `event.preventDefault()` and hand the address to a router. */
  readonly navigate = output<{ value: string; event: Event }>();
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  /** Read once. */
  readonly collapseBelow = input(640);
  readonly openOnHover = input(true, { transform: booleanAttribute });
  readonly delay = input<number>();
  readonly closeDelay = input<number>();
  readonly align = input<'start' | 'center' | 'end'>();
  readonly indicator = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<NavigationMenuMessages>>();
  protected readonly told = useMessages('navigationMenu', () => this.messages());
  /** What the panel of an item with `panel` shows: `<ng-template #more let-item>`. */
  readonly panelTemplate = input<TemplateRef<{ $implicit: NavigationMenuItem }>>();
  readonly aria = input<Attrs>({});
  protected readonly narrow = signal(false);
  protected readonly named = computed<Attrs>(() => ({ ...this.aria(), 'aria-label': this.label() }));
  protected readonly place = computed(() => ({ sideOffset: 8, ...(this.align() && { align: this.align() }) }));
  protected readonly css: Readonly<Record<string, string>> = NAVIGATION_CLASS;
  protected readonly look = navigationTop;
  protected readonly key = navigationKey;
  protected readonly panel = hasPanel;
  protected readonly chevron = mountChevron;
  protected readonly adopt = adopt;

  constructor() {
    let stop = () => {};
    afterNextRender(() => (stop = watchNarrow(this.collapseBelow(), (next) => this.narrow.set(next))));
    inject(DestroyRef).onDestroy(() => stop());
  }

  /** @internal */
  go(event: Event, value: string): void {
    if (!event.defaultPrevented) navigate(event, value, (next) => this.navigate.emit({ value: next, event }));
  }

  protected own(item: NavigationMenuItem): Attrs {
    const top = { ...navigationTop, ...holdsPage(item, this.value()) };
    return item.href === undefined ? top : { ...top, 'data-icon': true, 'aria-label': (this.told()?.more ?? NAVIGATION_MESSAGES.more)(item.label) };
  }
}
