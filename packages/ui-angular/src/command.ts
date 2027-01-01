import { useMessages } from '@flowact/angular/in-language';
import { buttonAttrs, type Attrs, type CommandEntry, type CommandItem as Item, type CommandMessages, type CommandProps } from '@flowact/ui';
import { COMMAND_CLASS, COMMAND_MESSAGES, commandRows, commandStatus, listenShortcut, MENU_CLASS, mountCommand, mountNext, mountPrevious, mountSearch, mountSvg, runCommand } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, booleanAttribute, Component, computed, DestroyRef, Directive, inject, input, output, type Signal, signal, type TemplateRef, viewChild } from '@angular/core';
import { Command as Root, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemText, CommandList, CommandSeparator, CommandShortcut, CommandStatus, createCommandController } from '@ui-sdk/angular/command';
import { matchesShortcut } from '@ui-sdk/core';
import { FsAttrs } from './attrs.ts';
import { Dialog } from './dialog.ts';
import { FsHere } from './here.ts';
import { FsMount } from './mount.ts';
import { maybe } from './overlay.ts';

type ItemTemplate = TemplateRef<{ $implicit: Item }>;

@Directive()
abstract class CommandBase {
  readonly items = input.required<readonly CommandEntry[]>();
  readonly emptyItems = input<readonly CommandEntry[]>();
  readonly label = input.required<string>();
  /** Every row that ran, after its own. A function rather than an output, which would throw away the promise it returns. */
  readonly onSelect = input<(value: string, item: Item) => unknown>();
  readonly query = input<string>();
  readonly defaultQuery = input<string>();
  readonly queryChange = output<string>();
  readonly pages = input<readonly string[]>();
  readonly defaultPages = input<readonly string[]>();
  readonly pagesChange = output<string[]>();
  readonly filter = input<CommandProps['filter']>();
  readonly status = input<CommandProps['status']>();
  /** The end of the list was reached, so the app can add more. */
  readonly loadMore = output<void>();
  readonly loop = input(true, { transform: booleanAttribute });
  readonly messages = input<Partial<CommandMessages>>();
  protected readonly told = useMessages('command', () => this.messages());
  /** Draws the label of a row in the app's own way: `<ng-template #row let-item>`. `label` stays what a search finds. */
  readonly itemTemplate = input<ItemTemplate>();
  /** Attributes of the Command itself. */
  readonly aria = input<Attrs>({});
}

/** The rows of a Command, on the element that holds them, so nothing stands between a list and its rows. */
@Component({
  selector: '[fsCommandRows]',
  imports: [CommandGroup, CommandGroupLabel, CommandItem, CommandItemText, CommandSeparator, CommandShortcut, NgTemplateOutlet, FsHere, FsMount, CommandRows],
  template: `<ng-template #row let-item>
      @if (item.icon !== undefined) {<span [class]="menu.icon" [fsMount]="glyph(item.icon)"></span>}
      <span [class]="menu.label">@if (custom(); as own) {<ng-container [ngTemplateOutlet]="own" [ngTemplateOutletContext]="{ $implicit: item }" />} @else {<span uiCommandItemText>{{ item.label }}</span>}@if (item.description !== undefined) {<span class="fs-item-desc">{{ item.description }}</span>}</span>
      @if (item.shortcut !== undefined) {<span uiCommandShortcut [class]="menu.shortcut" aria-hidden="true"></span>}
      @if (item.items) {<span [class]="menu.end" [fsMount]="more"></span>}
    </ng-template>
    @if (label() !== undefined) {<div uiCommandGroupLabel [class]="menu.groupLabel">{{ label() }}</div>}
    @for (entry of items(); track $any(entry).value ?? $index) {
      @if (entry.type === 'separator') {
        <div uiCommandSeparator [class]="menu.separator"></div>
      } @else if (entry.type === 'group') {
        <div uiCommandGroup fsCommandRows [class]="menu.group" [items]="entry.items" [label]="entry.label" [custom]="custom()"></div>
      } @else if (entry.href !== undefined && !entry.disabled) {
        <a uiCommandItem [class]="css.item" [attr.href]="entry.href" [attr.target]="entry.target" [value]="entry.value" [label]="entry.label" [keywords]="$any(entry.keywords)" [shortcut]="entry.shortcut">
          <ng-container fsHere #here="fsHere" [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: entry }" [ngTemplateOutletInjector]="here.injector" />
        </a>
      } @else {
        <div uiCommandItem [class]="css.item" [value]="entry.value" [label]="entry.label" [disabled]="entry.disabled" [keywords]="$any(entry.keywords)" [shortcut]="entry.shortcut">
          <ng-container fsHere #here="fsHere" [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ $implicit: entry }" [ngTemplateOutletInjector]="here.injector" />
        </div>
      }
    }`,
})
class CommandRows {
  readonly items = input<readonly CommandEntry[]>([]);
  readonly label = input<string>();
  readonly custom = input<ItemTemplate>();
  protected readonly css: Readonly<Record<string, string>> = COMMAND_CLASS;
  protected readonly menu: Readonly<Record<string, string>> = MENU_CLASS;
  protected readonly glyph = mountSvg;
  protected readonly more = mountNext;
}

/** A search field over a list of actions and pages that stays open. An element marked `fsFooter` stands under the list. In a window of its own it is `fs-command-dialog`. */
@Component({
  selector: 'fs-command',
  imports: [Root, CommandInput, CommandList, CommandEmpty, CommandStatus, CommandRows, FsAttrs, FsMount],
  template: `<div
    uiCommand
    #root="uiCommand"
    [class]="css.root"
    [fsAttrs]="aria()"
    [items]="$any(items())"
    [emptyItems]="$any(emptyItems())"
    [query]="query()"
    [defaultQuery]="defaultQuery()"
    [pages]="$any(pages())"
    [defaultPages]="$any(defaultPages())"
    [filter]="$any(filter())"
    [status]="status()"
    [loop]="loop()"
    [controller]="$any(controller)"
    (queryChange)="queryChange.emit($event)"
    (pagesChange)="pagesChange.emit($event)"
    (loadMore)="loadMore.emit()"
    (action)="run($any($event))"
  >
    <div [class]="css.head" [fsMount]="adopt">
      @if ($any(root.state()).page === null) {
        <span class="fs-icon fs-icon-slot" [fsMount]="search"></span>
      } @else {
        <button class="fs-btn" [fsAttrs]="back()" (click)="leave()"><span class="fs-icon fs-icon-slot" [fsMount]="previous"></span></button>
      }
      <input uiCommandInput [class]="css.input" [attr.aria-label]="label()" [attr.placeholder]="words().placeholder" />
    </div>
    <div uiCommandStatus [class]="css.status">@if (status() === 'loading') {<span class="fs-spinner" data-size="sm" aria-hidden="true"></span>}{{ note() }}</div>
    @if (status() !== 'loading' && status() !== 'error') {<div uiCommandEmpty #empty="uiCommandEmpty" [class]="css.status">@if ($any(empty.state()).empty) {{{ words().empty }}}</div>}
    <div uiCommandList #list="uiCommandList" fsCommandRows [class]="css.list" [items]="rows($any(list.state()).items)" [custom]="itemTemplate()"></div>
    <div [class]="css.foot"><ng-content select="[fsFooter]" /></div>
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class Command extends CommandBase {
  protected readonly css: Readonly<Record<string, string>> = COMMAND_CLASS;
  protected readonly controller: object = createCommandController();
  protected readonly words = computed(() => ({ ...COMMAND_MESSAGES, ...this.messages() }));
  protected readonly note = computed(() => commandStatus(this.status(), this.messages()));
  protected readonly back = computed(() => buttonAttrs({ variant: 'ghost', size: 'xs', label: this.words().back }));
  protected readonly rows = commandRows;
  protected readonly adopt = mountCommand;
  protected readonly search = mountSearch;
  protected readonly previous = mountPrevious;

  protected leave(): void {
    const controller = this.controller as { pop: () => void; focus: () => void };
    controller.pop();
    controller.focus();
  }

  protected run(chosen: { value: string; waitUntil: (work: Promise<unknown>) => void }): void {
    const emptyItems = this.emptyItems();
    const result = runCommand({ items: this.items(), ...(emptyItems && { emptyItems }) }, chosen.value, this.onSelect());
    if (result instanceof Promise) chosen.waitUntil(result);
  }
}

/** A Command in a window, from a shortcut or `[fsTrigger]` on a button. */
@Component({
  selector: 'fs-command-dialog',
  imports: [Command, Dialog],
  template: `<fs-dialog [open]="shows()" (openChange)="change($event)" [title]="label()" hideTitle [closeButton]="false" initialFocus="[role=combobox]">
    <fs-command
      [items]="items()"
      [emptyItems]="emptyItems()"
      [label]="label()"
      [onSelect]="run"
      [query]="query()"
      [defaultQuery]="defaultQuery()"
      (queryChange)="queryChange.emit($event)"
      [pages]="pages()"
      [defaultPages]="defaultPages()"
      (pagesChange)="pagesChange.emit($event)"
      [filter]="filter()"
      [status]="status()"
      (loadMore)="loadMore.emit()"
      [loop]="loop()"
      [messages]="messages()"
      [itemTemplate]="itemTemplate()"
      [aria]="aria()"
      ><ng-content select="[fsFooter]" ngProjectAs="[fsFooter]"
    /></fs-command>
  </fs-dialog>`,
  host: { '[style.display]': `'contents'` },
})
export class CommandDialog extends CommandBase {
  readonly open = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly defaultOpen = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly openChange = output<boolean>();
  /** Opens and closes it from anywhere on the page. */
  readonly shortcut = input<string | false>('mod+k');
  /** `false` keeps it open after a row ran. */
  readonly closeOnSelect = input(true, { transform: booleanAttribute });
  private readonly own = signal<boolean | undefined>(undefined);
  protected readonly shows = computed(() => this.open() ?? this.own() ?? this.defaultOpen() ?? false);
  private readonly dialog = viewChild(Dialog);
  /** @internal What `fsTrigger` needs of it. */
  readonly root: Signal<unknown> = computed(() => this.dialog()?.root());
  /** @internal */
  readonly opensWith = 'press' as const;
  protected readonly run = (value: string, item: Item, own?: unknown): unknown => {
    const result = this.onSelect()?.(value, item);
    if (this.closeOnSelect()) void Promise.all([own, result]).then(() => this.change(false), () => {});
    return result;
  };

  constructor() {
    super();
    let stop = () => {};
    afterNextRender(() => (stop = listenShortcut(() => this.shortcut(), matchesShortcut, () => this.change(!this.shows()))));
    inject(DestroyRef).onDestroy(() => stop());
  }

  /** @internal */
  triggerOff(): boolean {
    return false;
  }

  protected change(next: boolean): void {
    this.own.set(next);
    this.openChange.emit(next);
  }
}
