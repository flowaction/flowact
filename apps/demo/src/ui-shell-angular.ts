/** Shell components of the basic UI kit, Angular: the entries of ui-shell-setup.ts drawn with @flowact/ui-angular. */
import {
  Button,
  Command,
  CommandDialog,
  Drawer,
  DropdownMenu,
  HoverCard,
  Menubar,
  NavigationMenu,
  NavigationMenuLink,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Sidebar,
  SidebarExtra,
  SidebarFooter,
  SidebarHeader,
  SidebarTrigger,
  ToggleGroup,
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarInput,
  ToolbarLink,
  ToolbarSeparator,
  Tooltip,
  Trigger,
} from '@flowact/ui-angular';
import { Component, computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { ALIGN, AREAS, ask, asked, change, COMMANDS, DETAILS, DRAWERS, endless, grown, HELD, type Held, icon, LONG, menus, mountPage, NAVIGATION, navigated, OWNED, SIDEBAR, SIDEBARS, STATES, TOOLBARS } from './ui-shell-setup.ts';

@Component({
  selector: 'fs-ui-shell',
  imports: [
    Button,
    Command,
    CommandDialog,
    Drawer,
    DropdownMenu,
    HoverCard,
    Menubar,
    NavigationMenu,
    NavigationMenuLink,
    Resizable,
    ResizableHandle,
    ResizablePanel,
    ScrollArea,
    Sidebar,
    SidebarExtra,
    SidebarFooter,
    SidebarHeader,
    SidebarTrigger,
    ToggleGroup,
    Toolbar,
    ToolbarButton,
    ToolbarGroup,
    ToolbarInput,
    ToolbarLink,
    ToolbarSeparator,
    Tooltip,
    Trigger,
  ],
  template: `<div class="ui-basics ui-shell">
    <section id="bars">
      <fs-menubar [menus]="menus()" label="Application" (select)="note('menubar', $event.value)" />
      <fs-menubar [menus]="menus()" label="Upright menus" orientation="vertical" [loop]="false" (select)="note('menubar', $event.value)" />
    </section>

    <section id="navigation">
      <ng-template #panel><div class="promo"><b>What is new</b><p>A panel holds whatever the app draws.</p><fs-navigation-menu-link href="#news" label="Read it" description="Closes the panel" /></div></ng-template>
      <fs-navigation-menu [items]="navigation" [value]="place()" (navigate)="visit($event.value, $event.event)" label="Site" indicator [panelTemplate]="panel" />
      <fs-navigation-menu [items]="navigation" [value]="place()" (navigate)="visit($event.value, $event.event)" label="Section" orientation="vertical" [openOnHover]="false" [collapseBelow]="0" [panelTemplate]="panel" />
      <fs-navigation-menu [items]="navigation" [value]="place()" (navigate)="visit($event.value, $event.event)" label="Folded" [collapseBelow]="10000" [panelTemplate]="panel" />
    </section>

    <section id="sidebars">
      <div class="frame">
        <fs-sidebar id="shell" [items]="sidebar" label="Main" [value]="page()" (navigate)="turn($event.value, $event.event)" resizable (openChange)="note('open', $event)" (widthChange)="note('width', $event)" (expandedChange)="note('expanded', $event)">
          <ng-template fsSidebarHeader let-state><div class="brand">{{ state.open ? 'Acme' : 'A' }}</div></ng-template>
          <ng-template fsSidebarFooter let-state>{{ state.open ? 'Signed in as Kim' : 'K' }}</ng-template>
          <ng-template fsSidebarExtra let-state>@if (state.open) {<small>Version 1.0</small>}</ng-template>
          <fs-sidebar id="details" [items]="details.items" [label]="details.label" side="end" collapse="hide" [defaultOpen]="false" [defaultWidth]="details.defaultWidth" resizable [minWidth]="details.minWidth" [maxWidth]="details.maxWidth" [messages]="details.messages">
            <ng-template fsSidebarExtra><div class="pad">The app draws this.</div></ng-template>
            <main>
              <div class="ui-row"><button fsSidebarTrigger side="start"></button><b>{{ page() }}</b><button fsSidebarTrigger></button></div>
              @for (text of lines; track text) {<div>{{ text }}</div>}
            </main>
          </fs-sidebar>
        </fs-sidebar>
      </div>
      <div class="cell">
        <fs-sidebar id="owned" [items]="owned.items" [label]="owned.label" collapse="hide" [sheetBelow]="0" [shortcut]="false" resizable [open]="held().open" [width]="held().width" [expanded]="held().expanded" (navigate)="stay($event.value, $event.event)" (openChange)="ask({ open: $event })" (widthChange)="ask({ width: $event })" (expandedChange)="ask({ expanded: $event })">
          <div class="page"><button fsSidebarTrigger></button><button fsButton (press)="apply()">Apply</button></div>
        </fs-sidebar>
      </div>
      @for (one of sidebars; track one.label) {
        <div class="cell">
          <fs-sidebar [items]="one.items" [label]="one.label" [value]="one.value" [variant]="one.variant" [collapse]="one.collapse" [defaultOpen]="one.defaultOpen ?? true" [width]="one.width" [sheetBelow]="one.sheetBelow" [shortcut]="one.shortcut" [loading]="one.loading ?? false" (navigate)="stay($event.value, $event.event)">
            <div class="page"><button fsSidebarTrigger></button>{{ one.label }}</div>
          </fs-sidebar>
        </div>
      }
    </section>

    <section id="commands">
      <div class="cell auto">
        <fs-command id="palette" [items]="commands" label="Commands" [onSelect]="run" (pagesChange)="note('pages', $event.join('/'))"><span fsFooter>Enter runs it</span></fs-command>
      </div>
      @for (one of states; track one.label) {
        <div class="cell auto"><fs-command [items]="one.items" [emptyItems]="one.emptyItems" [label]="one.label" [status]="one.status" [filter]="one.filter" [loop]="one.loop ?? true" [messages]="one.messages" [onSelect]="run" /></div>
      }
      <div class="cell auto"><fs-command [items]="endless()" label="Endless commands" (loadMore)="grow()" [onSelect]="run" /></div>
      <button fsButton [fsTrigger]="palette">Open the palette</button>
      <fs-command-dialog #palette [items]="commands" label="Command palette" [onSelect]="run" />
      <button fsButton (press)="open.set(true)">Controlled palette</button>
      <fs-command-dialog [items]="commands" label="Controlled palette" [shortcut]="false" [closeOnSelect]="false" [open]="open()" (openChange)="open.set($event)" [onSelect]="run" />
    </section>

    <section id="drawers">
      @for (one of drawers; track one.name) {
        <button fsButton [fsTrigger]="drawer">{{ one.name }}</button>
        <fs-drawer
          #drawer
          [title]="one.title"
          [hideTitle]="one.hideTitle ?? false"
          [description]="one.description"
          [side]="one.side ?? 'bottom'"
          [size]="one.size"
          [snapPoints]="one.snapPoints"
          [defaultSnapPoint]="one.defaultSnapPoint"
          [modalAbove]="one.modalAbove"
          [handle]="one.handle ?? true"
          [closeButton]="one.closeButton ?? false"
          [closeOnOutsidePress]="one.closeOnOutsidePress"
          [dismissible]="one.dismissible ?? true"
          (dismissAttempt)="one.onDismissAttempt?.()"
          (snapPointChange)="note('snap', $event)"
          (openChange)="note('drawer', $event)"
        >
          @if (one.long) {
            @for (text of lines; track text) {<div>{{ text }}</div>}
          } @else {
            <input class="fs-field" [attr.aria-label]="'Text in ' + one.name" />
          }
          @if (one.name === 'Drawer') {
            <button fsButton [fsTrigger]="nested">Open another</button>
            <fs-drawer #nested title="Nested">It stands over the first one.</fs-drawer>
          }
          <button fsButton fsFooter (press)="drawer.close()">Done</button>
        </fs-drawer>
      }
      <button fsButton (press)="pulled.set(true)">Controlled drawer</button>
      <fs-drawer [open]="pulled()" (openChange)="pulled.set($event)" title="Controlled" />
    </section>

    <section id="cards">
      <a href="#kim" [fsTrigger]="kim">&#64;kim</a>
      <fs-hover-card #kim arrow side="bottom" align="start" [aria]="{ id: 'card' }" (openChange)="note('card', $event)"><b>Kim</b><div>Draws calendars. Joined in March.</div></fs-hover-card>
      <a href="#lee" [fsTrigger]="lee">&#64;lee</a>
      <fs-hover-card #lee [delay]="0" [closeDelay]="0">At once</fs-hover-card>
      <a href="#off" [fsTrigger]="off">&#64;off</a>
      <fs-hover-card #off disabled>Never</fs-hover-card>
    </section>

    <section id="panels">
      <div class="cell">
        <div fsResizable [sizes]="sizes()" (sizesChange)="resize($event)" (sizesChangeEnd)="note('commit', rounded($event))">
          <div fsResizablePanel class="pad" [minSize]="20" maxSize="70%" [collapsible]="true">List</div>
          <div fsResizableHandle label="Resize the list" grip></div>
          <div fsResizablePanel class="pad">{{ shown() }}</div>
        </div>
      </div>
      <div class="cell">
        <div fsResizable orientation="vertical" [step]="5" [largeStep]="20">
          <div fsResizablePanel class="pad" defaultSize="80px">Editor</div>
          <div fsResizableHandle label="Resize the editor" grip></div>
          <div fsResizablePanel>
            <div fsResizable>
              <div fsResizablePanel class="pad">Terminal</div>
              <div fsResizableHandle label="Fixed" [disabled]="true"></div>
              <div fsResizablePanel class="pad">Output</div>
            </div>
          </div>
        </div>
      </div>
      <div class="cell">
        <div fsResizable autoSaveId="ui-shell">
          <div fsResizablePanel id="kept-start" class="pad">Kept</div>
          <div fsResizableHandle label="Resize the kept panel"></div>
          <div fsResizablePanel id="kept-end" class="pad">Rest</div>
        </div>
      </div>
    </section>

    <section id="areas">
      @for (one of areas; track one.label) {
        <fs-scroll-area class="cell" [label]="one.label" [axis]="one.axis" [scrollbars]="one.scrollbars" [fade]="one.fade ?? false" [hideDelay]="one.hideDelay" [stickToEnd]="one.stickToEnd ?? false" (scrolled)="moved(one.label, $event)">
          <div class="pad" [class.wide]="one.axis === 'both' || one.axis === 'horizontal'">
            @if (one.axis === 'horizontal') {{{ lines[0] }}} @else {
              @for (text of lines; track text) {<div>{{ text }}</div>}
            }
          </div>
        </fs-scroll-area>
      }
    </section>

    <section id="toolbars">
      @for (one of toolbars; track one.label) {
        <div fsToolbar [label]="one.label" [variant]="one.variant" [orientation]="one.orientation" [loop]="one.loop" [disabled]="one.disabled">
          <button fsToolbarButton label="Undo" (press)="note('tool', 'undo')"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="pencil" /></svg></button>
          <button fsToolbarButton [disabled]="true" [fsTrigger]="why">Delete</button>
          <fs-tooltip #why text="Nothing to delete" />
          <div fsToolbarSeparator></div>
          <fs-toggle-group label="Align" [items]="align" [defaultValue]="['left']" />
          <div fsToolbarGroup label="Insert">
            <button fsToolbarButton [fsTrigger]="insert">Insert</button>
            <fs-dropdown-menu #insert [items]="kinds" (select)="note('tool', $event.value)" />
            <a fsToolbarLink href="#docs">Docs</a>
          </div>
          <input fsToolbarInput [label]="'Find in ' + one.label" placeholder="Find" />
        </div>
      }
    </section>
  </div>`,
})
class PageComponent {
  readonly navigation = NAVIGATION;
  readonly sidebar = SIDEBAR;
  readonly sidebars = SIDEBARS;
  readonly owned = OWNED;
  readonly held = signal<Held>(HELD);
  readonly ask = ask;
  readonly count = signal(20);
  readonly endless = computed(() => endless(this.count()));
  readonly details = DETAILS;
  readonly commands = COMMANDS;
  readonly states = STATES;
  readonly drawers = DRAWERS;
  readonly areas = AREAS;
  readonly toolbars = TOOLBARS;
  readonly align = ALIGN;
  readonly lines = LONG;
  readonly pencil = icon('pencil');
  readonly kinds = [{ label: 'Image' }, { label: 'Table' }];
  readonly page = signal('recent');
  readonly place = signal('#overview');
  readonly open = signal(false);
  readonly pulled = signal(false);
  readonly ruler = signal(true);
  readonly zoom = signal('fit');
  readonly sizes = signal<number[]>([30, 70]);
  readonly shown = computed(() => this.sizes().map(Math.round).join(' / '));
  readonly menus = computed(() => menus({ ruler: this.ruler(), setRuler: (on) => this.ruler.set(on), zoom: this.zoom(), setZoom: (value) => this.zoom.set(value) }));
  readonly turn = navigated('page', (value) => this.page.set(value));
  readonly visit = navigated('nav', (value) => this.place.set(value));
  readonly stay = navigated('page');
  readonly run = (value: string) => change('command', value);
  readonly rounded = (next: readonly number[]) => next.map(Math.round).join('/');

  apply(): void {
    this.held.update((held) => ({ ...held, ...asked() }));
  }

  grow(): void {
    this.count.update(grown);
  }

  resize(next: number[]): void {
    this.sizes.set(next);
    change('sizes', this.rounded(next));
  }

  moved(name: string, event: Event): void {
    change(name, String(Math.round((event.currentTarget as Element).scrollTop)));
  }

  note(name: string, value: unknown): void {
    change(name, typeof value === 'object' ? JSON.stringify(value) : String(value));
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
