/** Overlays of the basic UI kit, Angular: the sections of ui-overlays-setup.ts drawn with @flowact/ui-angular. */
import { AlertDialog, Button, ContextMenu, Dialog, Drawer, DropdownMenu, Popover, Sheet, Tooltip, Trigger, type MenuEntry } from '@flowact/ui-angular';
import { Component, computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, DIALOGS, entries, LONG, mountPage, PLUS, remove, SHEETS, TRASH, why } from './ui-overlays-setup.ts';

@Component({
  selector: 'fs-ui-overlays',
  imports: [AlertDialog, Button, ContextMenu, Dialog, Drawer, DropdownMenu, Popover, Sheet, Tooltip, Trigger],
  template: `<main class="ui-basics">
    <section id="dialogs">
      <button fsButton variant="primary" [fsTrigger]="share">Share</button>
      <fs-dialog #share title="Share this file" description="Anyone with the link can read it." [aria]="{ id: 'share' }" (openChange)="note('share', $event)">
        <input aria-label="Link" class="fs-field" value="https://example.com/file" />
        <button fsButton fsFooter (press)="share.close()">Not now</button>
        <button fsButton fsFooter variant="primary" (press)="share.close()">Copy link</button>
      </fs-dialog>
      @for (one of dialogs; track one.name) {
        <button fsButton [fsTrigger]="plain">{{ one.name }}</button>
        <fs-dialog #plain [title]="one.title" [description]="one.description" [size]="one.size ?? 'md'" [hideTitle]="one.hideTitle" [closeButton]="one.closeButton ?? true" [closeOnOutsidePress]="one.closeOnOutsidePress" [modal]="one.modal ?? true" [initialFocus]="one.initialFocus" [finalFocus]="one.finalFocus" [messages]="one.messages">
          <button type="button">First</button>
          <button type="button" [attr.id]="one.name === 'Focus' ? 'second' : null">Second</button>
          @if (one.long) {
            @for (text of lines; track text) {<div>{{ text }}</div>}
          }
          <button fsButton fsFooter (press)="plain.close()">Done</button>
        </fs-dialog>
      }
      <button fsButton (press)="open.set(true)">Controlled</button>
      <fs-dialog [open]="open()" (openChange)="kept() || open.set($event)" title="Controlled dialog">
        <button fsButton (press)="kept.set(!kept())">{{ kept() ? 'Let go' : 'Keep open' }}</button>
        <button fsButton [fsTrigger]="second">Open second</button>
        <fs-dialog #second title="Second dialog">
          <button fsButton [fsTrigger]="inner">Menu inside</button>
          <fs-dropdown-menu #inner [items]="items()" (select)="note('select', $event.value)" />
        </fs-dialog>
      </fs-dialog>
      <button fsButton (press)="mounted.set(true)">Mount open</button>
      @if (mounted()) {<fs-dialog defaultOpen title="Open from the start" />}
      <button fsButton id="elsewhere">Elsewhere</button>
    </section>

    <section id="alerts">
      <button fsButton [fsTrigger]="leave">Leave page</button>
      <fs-alert-dialog #leave title="Leave this page?" description="What you typed is lost." size="sm" [onConfirm]="left" />
      <button fsButton tone="danger" [fsTrigger]="destroy">Delete file</button>
      <fs-alert-dialog #destroy title="Delete this file?" description="It is deleted for everyone." tone="danger" [messages]="{ confirm: 'Delete', cancel: 'Keep it' }" [onConfirm]="remove">
        <svg fsMedia class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="trash" /></svg>
        @if (failed()) {<div role="alert">No connection. Try again.</div>}
      </fs-alert-dialog>
    </section>

    <section id="sheets">
      @for (one of sheets; track one.name) {
        <button fsButton [fsTrigger]="sheet">{{ one.name }}</button>
        <fs-sheet #sheet [title]="one.title" [description]="one.description" [size]="one.size ?? 'md'" [side]="one.side ?? 'end'" [closeOnOutsidePress]="one.closeOnOutsidePress">
          <button type="button">First</button>
          @if (one.long) {
            @for (text of lines; track text) {<div>{{ text }}</div>}
          }
          <button fsButton fsFooter (press)="sheet.close()">Done</button>
        </fs-sheet>
      }
    </section>

    <section id="popovers">
      <button fsButton [fsTrigger]="rename">Rename view</button>
      <fs-popover #rename title="Rename" description="Everyone sees the new name." arrow closeButton (openChange)="note('rename-view', $event)">
        <input aria-label="View name" class="fs-field" value="Board" />
        <button fsButton (press)="rename.close()">Save</button>
      </fs-popover>
      <button fsButton [fsTrigger]="wide">A trigger that is rather wide</button>
      <fs-popover #wide [aria]="{ 'aria-label': 'As wide as the trigger' }" width="trigger" side="top" align="start" modal><button type="button">Inside</button></fs-popover>
      <button fsButton [fsTrigger]="field">At the field</button>
      <fs-popover #field [aria]="{ 'aria-label': 'At the field below' }" anchor="#anchor" side="end" [sideOffset]="12" arrow><button type="button">Inside</button></fs-popover>
      <span id="anchor">Anchor</span>
    </section>

    <section id="reasons">
      <button fsButton [fsTrigger]="whyDialog">Why dialog</button>
      <fs-dialog #whyDialog title="Reasons" (openDetails)="why($event.open, $event)"><button fsButton (press)="whyDialog.close()">By code</button></fs-dialog>
      <button fsButton [fsTrigger]="whySheet">Why sheet</button>
      <fs-sheet #whySheet title="Reasons" (openDetails)="why($event.open, $event)" />
      <button fsButton [fsTrigger]="whyDrawer">Why drawer</button>
      <fs-drawer #whyDrawer title="Reasons" (openDetails)="why($event.open, $event)" />
      <button fsButton [fsTrigger]="whyQuestion">Why question</button>
      <fs-alert-dialog #whyQuestion title="Reasons" description="Nothing happens." (openDetails)="why($event.open, $event)" />
      <button fsButton [fsTrigger]="whyPopover">Why popover</button>
      <fs-popover #whyPopover title="Reasons" (openDetails)="why($event.open, $event)"><button type="button">Inside</button></fs-popover>
    </section>

    <section id="tooltips">
      <button fsButton data-icon [fsTrigger]="add"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="plus" /></svg></button>
      <fs-tooltip #add text="Add a row" purpose="name" />
      <button fsButton [fsTrigger]="save">Save</button>
      <fs-tooltip #save text="Saves every change" shortcut="mod+s" arrow side="bottom" [delay]="100" [closeDelay]="100" />
      <button fsButton aria-disabled="true" [fsTrigger]="publish" (press)="note('publish', 'pressed')">Publish</button>
      <fs-tooltip #publish text="Give it a title first" side="end" align="center" />
      <button fsButton [fsTrigger]="[both, bothTip]">Both</button>
      <fs-tooltip #bothTip text="Opens a dialog" />
      <fs-dialog #both title="Opened from a button with a tooltip">
        <button fsButton [fsTrigger]="inside">First in the dialog</button>
        <fs-tooltip #inside text="Inside the dialog" />
      </fs-dialog>
    </section>

    <section id="menus">
      <button fsButton [fsTrigger]="actions">Actions</button>
      <fs-dropdown-menu #actions [items]="items()" (select)="note('select', $event.value)" />
      <button fsButton label="More" [fsTrigger]="[more, moreTip]"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="plus" /></svg></button>
      <fs-tooltip #moreTip text="More actions" purpose="name" />
      <fs-dropdown-menu #more [items]="items()" side="end" align="start" (select)="note('select', $event.value)" />
      <button fsButton [fsTrigger]="own">Own rows</button>
      <ng-template #person let-item><strong>{{ item.label }} Example</strong></ng-template>
      <fs-dropdown-menu #own [items]="people" [itemTemplate]="person" (select)="note('select', $event.value)" />
      <button fsButton loading [fsTrigger]="busy" (click)="note('busy', 'pressed')">Busy</button>
      <fs-dropdown-menu #busy [items]="items()" />
      <button fsButton aria-disabled="true" [fsTrigger]="closed" (click)="note('closed', 'pressed')">Closed</button>
      <fs-dropdown-menu #closed [items]="items()" />
      <button fsButton [fsTrigger]="off">Off</button>
      <fs-dropdown-menu #off [items]="items()" disabled />
      <div [fsTrigger]="context" tabindex="0" class="fs-card" id="area">Right click here</div>
      <fs-context-menu #context [items]="items()" (select)="note('select', $event.value)" />
    </section>
  </main>`,
})
class PageComponent {
  readonly dialogs = DIALOGS;
  readonly sheets = SHEETS;
  readonly lines = LONG;
  readonly trash = TRASH;
  readonly plus = PLUS;
  readonly why = why;
  readonly people: readonly MenuEntry[] = [{ label: 'Ada' }, { label: 'Grace' }];
  readonly open = signal(false);
  readonly kept = signal(false);
  readonly mounted = signal(false);
  readonly status = signal(true);
  readonly position = signal('bottom');
  readonly failed = signal(false);
  readonly items = computed(() => entries({ status: this.status(), setStatus: (on) => this.status.set(on), position: this.position(), setPosition: (value) => this.position.set(value) }));
  readonly left = () => change('leave', 'yes');
  readonly remove = () => {
    this.failed.set(false);
    return remove().catch((error) => {
      this.failed.set(true);
      throw error;
    });
  };

  note(name: string, value: unknown): void {
    change(name, String(value));
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
