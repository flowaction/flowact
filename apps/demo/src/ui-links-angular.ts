/** Links from data, Angular. */
import { Attachment, Button, Command, DropdownMenu, NavigationMenu, Sidebar, TabNav, toast, Toaster, Trace, TraceStep, TreeView, Trigger } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { mountPage } from './ui-basics-setup.ts';
import { BAD, FILES, ROWS, SITE } from './ui-links-setup.ts';

@Component({
  selector: 'fs-ui-links',
  imports: [Attachment, Button, Command, DropdownMenu, NavigationMenu, Sidebar, TabNav, Toaster, Trace, TraceStep, TreeView, Trigger],
  template: `<main class="ui-basics">
    <section id="tabs"><fs-tab-nav label="Tabs" [items]="ROWS" value="good" /></section>
    <section id="tree"><fs-tree-view label="Tree" [items]="FILES" /></section>
    <section id="command"><fs-command label="Commands" [items]="ROWS" /></section>
    <section id="site"><fs-navigation-menu label="Site" [items]="SITE" /></section>
    <section id="attachment"><fs-attachment name="report.pdf" [href]="BAD" /></section>
    <section id="trace"><ol fsTrace><li fsTraceStep label="Source" [href]="BAD"></li></ol></section>
    <section id="sidebar"><fs-sidebar label="Side" [items]="ROWS" /></section>
    <section id="buttons">
      <button fsButton [fsTrigger]="menu">Menu</button>
      <fs-dropdown-menu #menu [items]="ROWS" />
      <button fsButton (press)="ready()">Toast</button>
    </section>
    <fs-toaster />
  </main>`,
})
class PageComponent {
  readonly BAD = BAD;
  readonly FILES = FILES;
  readonly ROWS = ROWS;
  readonly SITE = SITE;
  readonly ready = () => toast('Ready', { action: { label: 'Open', href: BAD } });
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
