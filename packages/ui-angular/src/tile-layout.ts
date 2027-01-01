import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, MenuEntry, TileItem, TileLayoutMessages, TilePlace } from '@flowact/ui';
import { mountGrip, mountMore, mountTiles, TILE_LAYOUT_CLASS, TILE_LAYOUT_MESSAGES, tileHandleAttrs, tileMenu, tileListStyle, tilesOf, type TileLayoutHandle } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, booleanAttribute, Component, computed, contentChild, DestroyRef, ElementRef, inject, input, output, signal, TemplateRef, untracked, viewChild } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { Button } from './button.ts';
import { maybeNumber } from './form-control.ts';
import { DropdownMenu } from './menu.ts';
import { FsMount } from './mount.ts';
import { Trigger } from './overlay.ts';

/** `<ng-template let-item>` inside draws the content of a card from its item. `[(layout)]` holds the places. */
@Component({
  selector: 'fs-tile-layout',
  imports: [NgTemplateOutlet, Button, DropdownMenu, FsAttrs, FsMount, Trigger],
  template: `<div #root [class]="css.root"><ul [class]="css.list" role="list" [attr.aria-label]="label()" [style.--tile-columns]="lines()['--tile-columns']" [style.--tile-row]="lines()['--tile-row']">
    @for (card of drawn().cards; track card.item.id) {
      <li [class]="css.tile" [attr.data-tile]="card.item.id" [style.--tile-x]="card.place.x" [style.--tile-y]="card.place.y" [style.--tile-width]="card.place.width" [style.--tile-height]="card.place.height">
        <div [class]="css.head">
          @if (!readOnly() && !card.item.fixed) {<button type="button" [class]="css.handle" [fsAttrs]="attrs(card.item)"><span class="fs-icon-slot" [fsMount]="grip"></span></button>}
          <div [class]="css.title">{{ card.item.label }}</div>
          @if (!readOnly() && !card.item.fixed) {
            <button fsButton variant="ghost" size="sm" class="fs-tile-menu" [label]="arrange(card.item)" [fsTrigger]="menu"><span class="fs-icon fs-icon-slot" [fsMount]="more"></span></button>
            <fs-dropdown-menu #menu align="end" [items]="entries()" (select)="step(card.item, $event.value)" />
          }
        </div>
        <div [class]="css.body">@if (template(); as content) {<ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ $implicit: card.item }" />}</div>
        @if (!readOnly() && !card.item.fixed) {<span [class]="css.corner" aria-hidden="true"></span>}
      </li>
    }
  </ul></div>`,
  host: { '[style.display]': `'block'`, '[style.min-width]': `'0'` },
})
export class TileLayout<T extends TileItem> {
  /** The cards. Their order does not matter: the layout has the order. */
  readonly items = input.required<readonly T[]>();
  readonly label = input.required<string>();
  readonly layout = input<readonly TilePlace[]>();
  readonly defaultLayout = input<readonly TilePlace[]>();
  /** Once a card is dropped and after each step of its menu, for saving. */
  readonly layoutChange = output<TilePlace[]>();
  readonly columns = input(undefined, { transform: maybeNumber });
  readonly rowHeight = input(undefined, { transform: maybeNumber });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<TileLayoutMessages>>();
  protected readonly told = useMessages('tileLayout', () => this.messages());
  protected readonly template = contentChild<TemplateRef<{ $implicit: T }>>(TemplateRef);
  protected readonly css: Readonly<Record<string, string>> = TILE_LAYOUT_CLASS;
  protected readonly grip = mountGrip;
  protected readonly more = mountMore;
  private readonly own = signal<readonly TilePlace[] | undefined>(undefined);
  protected readonly drawn = computed(() => tilesOf(this.items(), this.layout() ?? this.own() ?? this.defaultLayout(), this.columns()));
  protected readonly lines = computed(() => tileListStyle(this.columns(), this.rowHeight()));
  protected readonly entries = computed<MenuEntry[]>(() => tileMenu(this.told(), () => {}));
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  private handle: TileLayoutHandle | undefined;

  constructor() {
    afterRenderEffect(() => {
      const next = {
        items: this.items(),
        layout: this.drawn().layout,
        columns: this.columns(),
        readOnly: this.readOnly(),
        messages: this.told(),
        onChange: (layout: TilePlace[]) => {
          this.own.set(layout);
          this.layoutChange.emit(layout);
        },
      };
      untracked(() => (this.handle ? this.handle.update(next) : (this.handle = mountTiles(this.root().nativeElement, next))));
    });
    inject(DestroyRef).onDestroy(() => this.handle?.destroy());
  }

  protected attrs(item: T): Attrs {
    return tileHandleAttrs(item, this.told());
  }
  protected arrange(item: T): string {
    return (this.told()?.arrange ?? TILE_LAYOUT_MESSAGES.arrange)(item.label);
  }
  protected step(item: T, step: string): void {
    this.handle?.step(item.id, step as Parameters<TileLayoutHandle['step']>[1]);
  }
}
