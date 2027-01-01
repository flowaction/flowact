/**
 * Angular wrapper over the framework-free graph view. An `<ng-template fsGraphNode let-record>` child renders each
 * drawn node as a view attached to the application; a node leaving the drawn area destroys its view. A change of
 * `selection`, `collapsed`, `filter` or `view` goes through the view's setter; a change of any other input recreates the view.
 * `selectionChange`, `collapsedChange`, `viewChange` and `open` are outputs; the view instance is `engine`.
 */
import type { Id, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, SelectionChange } from '@flowact/dom';
import { createGraph, type CollapsedRows, type Graph as GraphEngine, type GraphOptions, type GraphView } from '@flowact/graph';
import { ApplicationRef, Component, ContentChild, Directive, ElementRef, EventEmitter, Input, Output, TemplateRef, PLATFORM_ID, inject, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core';
import { createChanged, mountTemplate } from './templates.ts';
import { useInLanguage } from './in-language.ts';
import { defined, GRAPH, keysOf, same } from './options.ts';

/** What an `fsGraphNode` template gets: the node's record as the implicit `let-record`, and by name. */
export interface GraphNodeContext<R> {
  readonly $implicit: R;
  readonly record: R;
  /** The node's position in the store's order. */
  readonly index: number;
}

/** `<ng-template fsGraphNode let-record>`: renders each node. Read when a node element is first filled. */
@Directive({ selector: 'ng-template[fsGraphNode]' })
export class GraphNode<R = unknown> {
  readonly template: TemplateRef<GraphNodeContext<R>> = inject(TemplateRef);
}

const CREATE = keysOf(GRAPH, 'recreate');
const OPTIONS = keysOf(GRAPH, 'recreate', 'setter');

@Component({
  selector: 'fs-graph',
  template: '',
  host: { '[style.display]': "'block'", '[style.height]': "'100%'" },
})
export class Graph<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) store!: Store<R>;
  @Input({ required: true }) fields!: GraphOptions<R>['fields'];
  /** The size of a node without one of its own; an `'auto'` side is as large as what it holds. See `GraphOptions.nodeSize`. */
  @Input() nodeSize?: GraphOptions<R>['nodeSize'];
  /** The most an `'auto'` side takes. See `GraphOptions.maxNodeSize`. */
  @Input() maxNodeSize?: GraphOptions<R>['maxNodeSize'];
  @Input() label?: string | undefined;
  /** Fits the graph in its box on the first draw and on each resize. See `GraphOptions.fit`. */
  @Input() fit?: boolean | undefined;
  /** Which records may not be edited. See `GraphOptions.readOnly`. */
  @Input() readOnly?: GraphOptions<R>['readOnly'];
  /** BCP 47 locale of the numbers in announcements. A change recreates the view. */
  @Input() locale?: string | undefined;
  /** Replaces some or all of the view's `DEFAULT_MESSAGES`. A change recreates the view. */
  @Input() messages?: GraphOptions<R>['messages'];
  @Input() icons?: GraphOptions<R>['icons'];
  @Input() kinds?: GraphOptions<R>['kinds'];
  @Input() marks?: GraphOptions<R>['marks'];
  @Input() edgeEditor?: GraphOptions<R>['edgeEditor'];
  @Input() nodeEditor?: GraphOptions<R>['nodeEditor'];
  @Input() palette?: GraphOptions<R>['palette'];
  @Input() nodeText?: GraphOptions<R>['nodeText'];
  @Input() undrawn?: GraphOptions<R>['undrawn'];
  @Input() container?: GraphOptions<R>['container'];
  @Input() layout?: GraphOptions<R>['layout'];
  @Input() edgeLabel?: GraphOptions<R>['edgeLabel'];
  /** A small picture of the whole graph: pass `graphMinimap`. See `GraphOptions.minimap`. */
  @Input() minimap?: GraphOptions<R>['minimap'];
  /** Handles to resize a node by pointer: pass `graphResizeHandles`. See `GraphOptions.resizeHandles`. */
  @Input() resizeHandles?: GraphOptions<R>['resizeHandles'];
  /** The points of a node where edges start and end, from `graphPorts`. See `GraphOptions.ports`. */
  @Input() ports?: GraphOptions<R>['ports'];
  /** The least size a resize leaves. See `GraphOptions.minNodeSize`. */
  @Input() minNodeSize?: GraphOptions<R>['minNodeSize'];
  /** Whether a node may take a new size. See `GraphOptions.canResize`. */
  @Input() canResize?: GraphOptions<R>['canResize'];
  /** Undo and redo by key: pass `graphHistory`. See `GraphOptions.history`. */
  @Input() history?: GraphOptions<R>['history'];
  /** Delete by key: pass `graphRemoval`. See `GraphOptions.removal`. */
  @Input() removal?: GraphOptions<R>['removal'];
  /** Whether nodes may be deleted. See `GraphOptions.canRemove`. */
  @Input() canRemove?: GraphOptions<R>['canRemove'];
  /** Copy, cut, paste and duplicate by key: pass `graphClipboard({ copy })`. See `GraphOptions.clipboard`. */
  @Input() clipboard?: GraphOptions<R>['clipboard'];
  /** Move an end of an edge: pass `graphReconnect`. See `GraphOptions.reconnect`. */
  @Input() reconnect?: GraphOptions<R>['reconnect'];
  /** Line nodes up: pass `graphSnap()`. See `GraphOptions.snap`. */
  @Input() snap?: GraphOptions<R>['snap'];
  /** A toolbar on the selected node: pass `graphToolbar()`. See `GraphOptions.nodeToolbar`. */
  @Input() nodeToolbar?: GraphOptions<R>['nodeToolbar'];
  /** Putting a node into an edge: pass `graphInsert`. See `GraphOptions.insert`. */
  @Input() insert?: GraphOptions<R>['insert'];
  /** Slides nodes and edges to their places after a layout: pass `graphAnimation()`. See `GraphOptions.animation`. */
  @Input() animation?: GraphOptions<R>['animation'];
  /** Whether an edge may join two nodes. See `GraphOptions.canConnect`. */
  @Input() canConnect?: GraphOptions<R>['canConnect'];
  /** Controlled selection. See `GraphOptions.selection`. */
  @Input() selection?: readonly Id[] | undefined;
  /** The groups shown collapsed. See `GraphOptions.collapsed`. */
  @Input() collapsed?: CollapsedRows | undefined;

  /** Lets the user draw a box over nodes to select them. See `GraphOptions.boxSelection`. */
  @Input() boxSelection?: boolean | undefined;
  /** Which records are shown. See `GraphOptions.filter`. */
  @Input() filter?: GraphOptions<R>['filter'];
  /** The part of the graph shown. See `GraphOptions.view`. */
  @Input() view?: GraphView | undefined;

  @Output() readonly selectionChange = new EventEmitter<SelectionChange>();
  @Output() readonly collapsedChange = new EventEmitter<CollapsedRows>();
  @Output() readonly viewChange: EventEmitter<GraphView> = new EventEmitter();
  @Output() readonly open = new EventEmitter<OpenInfo<R>>();
  @Output() readonly menu: EventEmitter<MenuInfo<R>> = new EventEmitter();

  @ContentChild(GraphNode) node?: GraphNode<R>;

  /** The view instance, from view init until destroy. */
  engine: GraphEngine<R> | null = null;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  private readonly filled = useInLanguage('graph', this, () => {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.create();
  });
  private readonly appRef = inject(ApplicationRef);

  ngAfterViewInit(): void {
    if (this.browser) this.create();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.engine) return;
    if (CREATE.some((k) => createChanged(changes[k]))) {
      this.ngOnDestroy();
      this.create();
      return;
    }
    if (changes['filter']) this.engine.setFilter(this.filter);
    if (changes['selection'] && this.selection) this.engine.setSelection(this.selection);
    if (changes['collapsed'] && this.collapsed) this.engine.setCollapsed(this.collapsed);
    // By content: a view written inline is a new object on every check.
    if (changes['view'] && this.view && !same(this.view, changes['view'].previousValue)) this.engine.setView(this.view);
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  private create(): void {
    this.engine = createGraph<R>(this.host, {
      ...defined(this.filled, OPTIONS),
      onSelectionChange: (c) => this.selectionChange.emit(c),
      onCollapsedChange: (c) => this.collapsedChange.emit(c),
      onViewChange: (v) => this.viewChange.emit(v),
      onOpen: (o) => this.open.emit(o),
      ...(this.menu.observed && { onMenu: (m) => this.menu.emit(m) }),
      node: (el) => {
        let view: ReturnType<typeof mountTemplate<GraphNodeContext<R>>> | undefined;
        return {
          update: (record, index) => {
            const context = { $implicit: record, record, index };
            if (view) view.update(context);
            else if (this.node) view = mountTemplate(this.appRef, this.node.template, el, context);
          },
          destroy: () => view?.destroy(),
        };
      },
    });
  }
}
