import { useMessages } from '@flowact/angular/in-language';
import { buttonAttrs, pressButton, type Attrs, type ButtonSize, type ButtonVariant, type SidebarAction, type SidebarEntry as Entry, type SidebarGroup as Group, type SidebarItem as Item, type SidebarMessages, type SidebarState } from '@flowact/ui';
import { entryKey, flyoutEntries, isCurrent, isExpanded, mountMore, mountNext, mountSidebar, mountSvg, pressSidebarItem, railAttrs, shellAttrs, SIDEBAR_CLASS, SIDEBAR_ICON, SIDEBAR_MESSAGES, SIDEBAR_WIDTH, sidebarName, sidebarRowAttrs, sidebarState, SKELETON_ROWS, mountButton } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, booleanAttribute, Component, computed, contentChild, DestroyRef, Directive, inject, input, output, signal, TemplateRef } from '@angular/core';
import { matchesShortcut } from '@ui-sdk/core';
import { FsAttrs } from './attrs.ts';
import { Button } from './button.ts';
import { Sheet } from './dialog.ts';
import { host, type IconSource, ItemIcon, nextId } from './item-icon.ts';
import { DropdownMenu } from './menu.ts';
import { FsMount } from './mount.ts';
import { maybe, Trigger } from './overlay.ts';
import { drawAttrs, given } from './part.ts';
import { Skeleton } from './parts.ts';
import { Tooltip } from './popover.ts';

/** `icon` is SVG path data or trusted markup as text, or a template. */
export type SidebarItem = Item<IconSource>;
export type SidebarGroup = Group<IconSource>;
export type SidebarEntry = Entry<IconSource>;

/** Above the rows, and staying there: `<ng-template fsSidebarHeader let-state>`. `state.open` says whether there is room for more than an icon. */
@Directive({ selector: 'ng-template[fsSidebarHeader]' })
export class SidebarHeader {
  readonly content = inject<TemplateRef<{ $implicit: SidebarState }>>(TemplateRef);
}
/** Below the rows. */
@Directive({ selector: 'ng-template[fsSidebarFooter]' })
export class SidebarFooter {
  readonly content = inject<TemplateRef<{ $implicit: SidebarState }>>(TemplateRef);
}
/** After the last row, scrolling with them. */
@Directive({ selector: 'ng-template[fsSidebarExtra]' })
export class SidebarExtra {
  readonly content = inject<TemplateRef<{ $implicit: SidebarState }>>(TemplateRef);
}

@Component({
  selector: '[fsSidebarAction]',
  imports: [Button, DropdownMenu, FsMount, Trigger],
  template: `@if (action().items; as rows) {
      <button fsButton [label]="action().label" variant="ghost" size="xs" [fsTrigger]="menu" (press)="action().onPress?.()"><span class="fs-icon fs-icon-slot" [fsMount]="glyph()"></span></button>
      <fs-dropdown-menu #menu [items]="rows" />
    } @else {
      <button fsButton [label]="action().label" variant="ghost" size="xs" (press)="action().onPress?.()"><span class="fs-icon fs-icon-slot" [fsMount]="glyph()"></span></button>
    }`,
  host: { class: 'fs-side-action', '[class.is-quiet]': 'action().quiet' },
})
class Action {
  readonly action = input.required<SidebarAction>({ alias: 'fsSidebarAction' });
  protected glyph(): (el: Element) => void {
    const icon = this.action().icon;
    return icon === undefined ? mountMore : mountSvg(icon);
  }
}

/** The navigation of an app beside its content, which is what stands inside. It fills its box, so that box needs a height. */
@Component({
  selector: 'fs-sidebar',
  imports: [NgTemplateOutlet, FsAttrs, Button, Sheet, ItemIcon, DropdownMenu, FsMount, Trigger, Skeleton, Tooltip, Action],
  template: `<ng-template #inside let-item let-folds="folds">
      @if (item.icon !== undefined) {<fs-item-icon [icon]="item.icon" />} @else if (icons()) {<span [class]="css.letter" aria-hidden="true">{{ item.label.slice(0, 1) }}</span>}
      @if (!icons()) {<span [class]="css.text">{{ item.label }}</span>}
      @if (item.badge !== undefined) {<span [class]="css.badge">{{ item.badge }}</span>}
      @if (folds) {<span [class]="css.chevron" [fsMount]="more"></span>}
    </ng-template>
    <ng-template #row let-item>
      @let context = { $implicit: item, folds: folds(item) };
      @if (icons()) {
        <div class="fs-side-line">
          @if (item.items && !item.disabled) {
            <button type="button" [class]="css.row" [attr.aria-current]="current(item) ? 'page' : null" [fsTrigger]="[menu, name]"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="context" /></button>
            <fs-dropdown-menu #menu [open]="flyout() === item.value" (openChange)="flyout.set($event ? item.value : undefined)" [side]="away()" [items]="under(item)" />
          } @else if (item.href !== undefined) {
            <a [class]="css.row" [fsAttrs]="attrs(item)" [fsTrigger]="name" (click)="press($event, item)"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="context" /></a>
          } @else {
            <button [class]="css.row" [fsAttrs]="attrs(item)" [fsTrigger]="name" (click)="press($event, item)"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="context" /></button>
          }
          <fs-tooltip #name [text]="nameOf(item)" purpose="name" [side]="away()" [delay]="0" />
        </div>
      } @else {
        <div class="fs-side-line">
          @if (item.href !== undefined) {
            <a [class]="css.row" [fsAttrs]="attrs(item)" (click)="press($event, item)"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="context" /></a>
          } @else {
            <button [class]="css.row" [fsAttrs]="attrs(item)" (click)="press($event, item)"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="context" /></button>
          }
          @if (item.items && item.href !== undefined) {
            <button fsButton class="fs-side-fold" [label]="words().expand(item.label)" variant="ghost" size="xs" [attr.aria-expanded]="shows(item)" (press)="fold(item.value, !shows(item))"><span [class]="css.chevron" [fsMount]="more"></span></button>
          }
          @if (item.action) {<span [fsSidebarAction]="item.action"></span>}
        </div>
        @if (item.items && shows(item)) {<ng-container [ngTemplateOutlet]="list" [ngTemplateOutletContext]="{ $implicit: item.items, id: idOf(item) }" />}
      }
    </ng-template>
    <ng-template #list let-rows let-id="id">
      <ul [class]="css.list" [attr.id]="id">
        @for (item of rows; track item.value) {<li [class]="css.item"><ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: item }" /></li>}
      </ul>
    </ng-template>
    <ng-template #nav>
      <nav [class]="css.side" [attr.id]="id" [attr.aria-label]="label()">
        <div [class]="css.head">@if (header(); as own) {<ng-container [ngTemplateOutlet]="own.content" [ngTemplateOutletContext]="{ $implicit: shown() }" />}</div>
        <div [class]="css.body">
          @if (loading()) {
            <div [class]="css.loading" role="status" [attr.aria-label]="words().loading">
              @for (one of bones; track one) {<div><div fsSkeleton [style.width.%]="icons() ? 100 : one"></div></div>}
            </div>
          } @else {
            @for (block of blocks(); track block.key) {
              @if (block.rows) {
                <ng-container [ngTemplateOutlet]="list" [ngTemplateOutletContext]="{ $implicit: block.rows }" />
              } @else if (block.group; as group) {
                @let open = icons() || shows(group);
                <div [class]="css.group" role="group" [attr.aria-label]="icons() ? group.label : null" [attr.aria-labelledby]="icons() ? null : idOf(group)">
                  @if (!icons()) {
                    <div [class]="css.groupHead">
                      @if (group.collapsible) {
                        <button type="button" [class]="css.groupLabel" [attr.id]="idOf(group)" [attr.aria-expanded]="open" (click)="fold(group.value ?? group.label, !open)">{{ group.label }}<span [class]="css.chevron" [fsMount]="more"></span></button>
                      } @else {
                        <div [class]="css.groupLabel" [attr.id]="idOf(group)">{{ group.label }}</div>
                      }
                      @if (group.action) {<span [fsSidebarAction]="group.action"></span>}
                    </div>
                  }
                  @if (open) {<ng-container [ngTemplateOutlet]="list" [ngTemplateOutletContext]="{ $implicit: group.items }" />}
                </div>
              } @else {
                <div [class]="css.separator"></div>
              }
            }
          }
          @if (extra(); as own) {<ng-container [ngTemplateOutlet]="own.content" [ngTemplateOutletContext]="{ $implicit: shown() }" />}
        </div>
        <div [class]="css.foot">@if (footer(); as own) {<ng-container [ngTemplateOutlet]="own.content" [ngTemplateOutletContext]="{ $implicit: shown() }" />}</div>
        @if (resizable() && !narrow()) {<div [class]="css.rail" tabindex="0" [fsAttrs]="rail()"></div>}
      </nav>
    </ng-template>
    @if (!narrow()) {<ng-container [ngTemplateOutlet]="nav" />}
    <div [class]="css.main"><ng-content /></div>
    @if (narrow()) {
      <fs-sheet [open]="sheet()" (openChange)="sheet.set($event)" [title]="label()" hideTitle [side]="side()" size="sm" [messages]="{ close: words().close }"><ng-container [ngTemplateOutlet]="nav" /></fs-sheet>
    }`,
  host: { class: 'fs-shell', '[style.--fs-side-width]': `size().width + 'px'` },
})
export class Sidebar {
  readonly items = input.required<readonly SidebarEntry[]>();
  readonly label = input.required<string>();
  readonly value = input<string | null>();
  /** Runs on a plain press of a link. Call `event.preventDefault()` and hand the address to a router. */
  readonly navigate = output<{ value: string; event: Event }>();
  readonly side = input<'start' | 'end'>('start');
  readonly variant = input<'plain' | 'floating' | 'inset'>();
  readonly collapse = input<'icon' | 'hide' | 'none'>();
  readonly open = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly defaultOpen = input(true, { transform: booleanAttribute });
  readonly openChange = output<boolean>();
  readonly expanded = input<Readonly<Record<string, boolean>>>();
  readonly defaultExpanded = input<Readonly<Record<string, boolean>>>();
  readonly expandedChange = output<Record<string, boolean>>();
  readonly resizable = input(false, { transform: booleanAttribute });
  readonly width = input<number>();
  readonly defaultWidth = input<number>();
  readonly widthChange = output<number>();
  readonly minWidth = input<number>();
  readonly maxWidth = input<number>();
  /** Read once. */
  readonly sheetBelow = input<number>();
  readonly shortcut = input<string | false>();
  readonly loading = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<SidebarMessages>>();
  protected readonly told = useMessages('sidebar', () => this.messages());

  // Its own templates, not those of a sidebar inside this one.
  protected readonly header = contentChild(SidebarHeader, { descendants: false });
  protected readonly footer = contentChild(SidebarFooter, { descendants: false });
  protected readonly extra = contentChild(SidebarExtra, { descendants: false });
  /** @internal */
  readonly outer: Sidebar | null = inject(Sidebar, { optional: true, skipSelf: true });
  /** @internal */
  readonly id = nextId();
  /** @internal */
  readonly words = computed(() => ({ ...SIDEBAR_MESSAGES, ...this.told() }));

  private readonly ownOpen = signal<boolean | undefined>(undefined);
  private readonly ownExpanded = signal<Readonly<Record<string, boolean>> | undefined>(undefined);
  private readonly ownWidth = signal<number | undefined>(undefined);
  protected readonly narrow = signal(false);
  protected readonly sheet = signal(false);
  protected readonly flyout = signal<string | undefined>(undefined);
  private readonly isOpen = computed(() => this.open() ?? this.ownOpen() ?? this.defaultOpen());
  private readonly chosen = computed(() => this.expanded() ?? this.ownExpanded() ?? this.defaultExpanded());
  protected readonly size = computed(() => ({ width: this.width() ?? this.ownWidth() ?? this.defaultWidth() ?? SIDEBAR_WIDTH, minWidth: this.minWidth(), maxWidth: this.maxWidth() }));
  protected readonly icons = computed(() => !this.narrow() && sidebarState({ open: this.isOpen(), collapse: this.collapse() }) === 'icon');
  protected readonly away = computed(() => (this.side() === 'end' ? 'start' : 'end'));
  protected readonly shown = computed<SidebarState>(() => ({ open: !this.icons(), narrow: this.narrow() }));
  protected readonly rail = computed(() => railAttrs({ ...this.size(), messages: this.told(), controls: this.id }));
  /** Whether the whole of it shows, and whether it opens over the page: `#nav` on `<fs-sidebar>`, `nav.state()`. */
  readonly state = computed<SidebarState>(() => ({ open: this.narrow() ? this.sheet() : this.isOpen(), narrow: this.narrow() }));
  /** Rows that follow each other outside a group are one list. */
  protected readonly blocks = computed(() => {
    const out: { key: string; rows?: SidebarItem[]; group?: SidebarGroup }[] = [];
    this.items().forEach((entry, index) => {
      const key = entryKey(entry, index);
      const last = out.at(-1);
      if (entry.type === 'separator') out.push({ key });
      else if (entry.type === 'group') out.push({ key, group: entry });
      else if (last?.rows) last.rows.push(entry);
      else out.push({ key, rows: [entry] });
    });
    return out;
  });
  protected readonly css: Readonly<Record<string, string>> = SIDEBAR_CLASS;
  protected readonly more = mountNext;
  protected readonly nameOf = sidebarName;
  protected readonly bones = SKELETON_ROWS;

  constructor() {
    const shell = host();
    drawAttrs(() => shellAttrs({ side: this.side(), variant: this.variant(), collapse: this.collapse(), sheetBelow: this.sheetBelow(), open: this.isOpen(), narrow: this.narrow() }));
    let stop = () => {};
    afterNextRender(() => {
      stop = mountSidebar(
        shell,
        {
          read: () => ({ ...this.size(), side: this.side(), collapse: this.collapse(), open: this.isOpen(), shortcut: this.shortcut(), sheetBelow: this.sheetBelow() }),
          narrow: (next) => {
            this.narrow.set(next);
            if (!next) this.sheet.set(false);
          },
          toggle: () => this.toggle(),
          open: (next) => this.change(next),
          resize: (next) => {
            this.ownWidth.set(next);
            this.widthChange.emit(next);
          },
        },
        matchesShortcut,
      );
    });
    inject(DestroyRef).onDestroy(() => stop());
  }

  /** Opens or closes what shows now, the sidebar or its sheet. */
  toggle(): void {
    if (this.narrow()) this.sheet.set(!this.sheet());
    else if (this.collapse() !== 'none') this.change(!this.isOpen());
  }

  private change(next: boolean): void {
    this.ownOpen.set(next);
    this.openChange.emit(next);
  }

  protected fold(key: string, next: boolean): void {
    const all = { ...this.chosen(), [key]: next };
    this.ownExpanded.set(all);
    this.expandedChange.emit(all);
  }

  protected readonly go = (item: Item<unknown>, event: Event): void => {
    this.flyout.set(undefined);
    if (pressSidebarItem(item, event, (value, press) => this.navigate.emit({ value, event: press }))) this.sheet.set(false);
  };

  protected press(event: Event, item: SidebarItem): void {
    if (item.disabled) return event.preventDefault();
    if (this.folds(item)) this.fold(item.value, !this.shows(item));
    this.go(item, event);
  }

  protected shows(entry: SidebarItem | SidebarGroup): boolean {
    return isExpanded(entry, this.value(), this.chosen());
  }
  /** A row that is not a link folds what is under it itself. */
  protected folds(item: SidebarItem): boolean {
    return item.items !== undefined && item.href === undefined && !this.icons();
  }
  protected current(item: SidebarItem): boolean {
    return isCurrent(item, this.value(), this.icons());
  }
  protected idOf(entry: SidebarItem | SidebarGroup): string {
    return `${this.id}-${entry.value ?? entry.label}`;
  }
  protected attrs(item: SidebarItem): Attrs {
    const open = this.folds(item) ? this.shows(item) : undefined;
    return { ...sidebarRowAttrs(item, this.current(item)), ...(open !== undefined && { 'aria-expanded': String(open), 'aria-controls': open ? this.idOf(item) : undefined }) };
  }
  /** Beside icons alone, the rows under a row stand in a menu. */
  protected under(item: SidebarItem) {
    return flyoutEntries(item, this.go);
  }
}

/** Opens and closes the Sidebar it stands in, from anywhere in its content. With one inside another, `side` says which. */
@Component({
  selector: 'button[fsSidebarTrigger]',
  imports: [FsMount],
  template: `<ng-content><span class="fs-icon fs-icon-slot" [fsMount]="panel"></span></ng-content>`,
  host: { class: 'fs-btn', '(click)': 'click($event)' },
})
export class SidebarTrigger {
  readonly side = input<'start' | 'end'>();
  readonly label = input<string>();
  readonly variant = input<ButtonVariant>('ghost');
  readonly size = input<ButtonSize>();
  readonly press = output<void>();
  protected readonly panel = mountSvg(SIDEBAR_ICON);
  private readonly nearest = inject(Sidebar, { optional: true });
  private readonly around = computed(() => {
    let one = this.nearest;
    while (this.side() && one && one.side() !== this.side()) one = one.outer;
    return one;
  });

  constructor() {
    const element = host();
    afterNextRender(() => mountButton(element));
    drawAttrs(() => {
      const around = this.around();
      return { ...this.look(), 'aria-expanded': String(around?.state().open === true), 'aria-controls': around?.id };
    });
  }

  private look(): Attrs {
    return buttonAttrs({ variant: this.variant(), ...given({ size: this.size() }), label: this.label() ?? this.around()?.words().toggle ?? SIDEBAR_MESSAGES.toggle });
  }

  protected click(event: Event): void {
    pressButton(event, {}, () => {
      this.around()?.toggle();
      this.press.emit();
    });
  }
}
