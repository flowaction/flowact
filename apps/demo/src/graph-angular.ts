/**
 * Graph view demo, Angular: the data of graph-setup.ts with nodes from an `fsGraphNode` template whose component injects
 * a value provided above the view.
 */
import { Component, InjectionToken, Input, ViewChild, inject, signal, type OnDestroy, type OnInit } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Graph, GraphNode } from '@flowact/angular';
import type { Graph as GraphEngine } from '@flowact/graph';
import { collapses, log, nodeText, onOpen, onSelectionChange, opens, options, pertView, selections, store, views, type GraphDemo, type Node } from './graph-setup.ts';
import { menuHandler } from './menu-demo.ts';

const PARENT = new InjectionToken<string>('parent-value');

// The template computes the text, not this component: the view updates a drawn node when PERT values change with
// other records, and a component given the same record would not be checked again.
@Component({ selector: 'fs-node', template: '<div [attr.data-parent]="parent">{{ text }}</div>' })
class NodeView implements OnInit, OnDestroy {
  @Input({ required: true }) text!: string;
  readonly parent = inject(PARENT);
  ngOnInit(): void {
    log.created++;
  }
  ngOnDestroy(): void {
    log.destroyed++;
  }
}

performance.mark('fs:render-start');

@Component({
  selector: 'fs-graph-demo',
  imports: [Graph, GraphNode, NodeView],
  providers: [{ provide: PARENT, useValue: 'parent' }],
  template: `
    <fs-graph [store]="o.store" [fields]="o.fields" [label]="label()" [locale]="locale()" [messages]="messages()" [nodeSize]="o.nodeSize" [maxNodeSize]="o.maxNodeSize" [kinds]="o.kinds" [marks]="o.marks" [nodeEditor]="o.nodeEditor" [palette]="o.palette" [nodeText]="o.nodeText" [undrawn]="o.undrawn" [edgeEditor]="o.edgeEditor" [selection]="selection()" [collapsed]="collapsed()" (collapsedChange)="o.onCollapsedChange?.($event)" [boxSelection]="o.boxSelection" [minimap]="o.minimap" [ports]="o.ports" [resizeHandles]="o.resizeHandles" [minNodeSize]="o.minNodeSize" [canResize]="o.canResize" [history]="o.history" [removal]="o.removal" [canRemove]="o.canRemove" [clipboard]="o.clipboard" [reconnect]="o.reconnect" [snap]="o.snap" [nodeToolbar]="o.nodeToolbar" [insert]="o.insert" [animation]="o.animation" [layout]="o.layout" [canConnect]="o.canConnect" [filter]="filter()" [view]="shown()" (viewChange)="o.onViewChange?.($event)" (selectionChange)="report($event)" (open)="opened($event)" (menu)="onMenu($event)">
      <ng-template fsGraphNode let-record><fs-node [text]="text(record)" /></ng-template>
    </fs-graph>
  `,
})
class App {
  readonly o = options;
  readonly text = nodeText;
  readonly label = signal(options.label);
  readonly selection = signal(options.selection);
  readonly collapsed = signal(options.collapsed);
  readonly filter = signal(options.filter);
  readonly shown = signal(options.view);
  readonly report = onSelectionChange;
  readonly opened = options.onOpen ? onOpen : (): void => {};
  readonly onMenu = menuHandler;
  readonly locale = signal(options.locale);
  readonly messages = signal(options.messages);
  @ViewChild(Graph) view?: Graph<Node>;
}

void createApplication().then((appRef) => {
  const app = appRef.bootstrap(App, document.getElementById('app') as HTMLElement).instance;
  performance.mark('fs:first-render');
  const set = (apply: () => void): void => {
    apply();
    appRef.tick();
  };
  const demo: GraphDemo = {
    label: (l) => set(() => app.label.set(l)),
    messages: (m) => set(() => app.messages.set(m)),
    locale: (l) => set(() => app.locale.set(l)),
    selection: (ids) => set(() => app.selection.set(ids)),
    set: (p) =>
      set(() => {
        if (p.collapsed) app.collapsed.set(p.collapsed);
        if ('filter' in p) app.filter.set(p.filter);
        if (p.view) app.shown.set(p.view);
      }),
    unmount: () => appRef.destroy(),
  };
  const engine = (): GraphEngine<Node> | null | undefined => app.view?.engine;
  Object.defineProperty(window, 'graph', { get: engine, configurable: true });
  Object.assign(window, { store, log, demo, selections, collapses, views, opens, pert: pertView });
});
