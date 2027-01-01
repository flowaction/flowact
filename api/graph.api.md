# @flowact/graph API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { type IconMap, type IconName } from '@flowact/time-editor/icons';

export interface CollapsedRows {
    readonly ids: readonly Id[];
}

export declare const DEFAULT_EDIT_MESSAGES: GraphEditMessages;

export declare const DEFAULT_INSERT_MESSAGES: GraphInsertMessages;

export declare const DEFAULT_LAYOUT_MESSAGES: GraphLayoutMessages;

export declare const DEFAULT_MESSAGES: GraphMessages;

export declare const DEFAULT_NODE_TOOLBAR_MESSAGES: GraphToolbarMessages;

export declare const DEFAULT_SNAP_MESSAGES: GraphSnapMessages;

export interface EdgeAccessor {
    read(): readonly GraphEdge[];
    subscribe(listener: () => void): () => void;
    readonly writable: boolean;
    connect(source: Id, target: Id, kind?: string, ports?: EdgePorts): EdgeWrite;
    disconnect(id: EdgeId): EdgeWrite;
    setKind(id: EdgeId, kind: string | undefined): EdgeWrite;
    reconnect?(id: EdgeId, end: 'source' | 'target', node: Id, port?: string): EdgeWrite;
}

export interface EdgeEditor {
    save(): EdgeWrite;
    destroy?(): void;
}

export type EdgeEditorFactory = (el: HTMLElement, edge: GraphEdge) => EdgeEditor;

export interface EdgeEnd {
    readonly name: string;
    readonly port?: string;
    readonly kind: string | undefined;
    readonly marks: readonly string[];
    readonly values?: string;
}

export type EdgeId = string;

export interface EdgePath {
    readonly points: readonly Point[];
    readonly reversed: boolean;
}

export type EdgePorts = Pick<GraphEdge, 'sourcePort' | 'targetPort'>;

export interface EdgeStoreFields<E> {
    readonly id: (edge: E) => Id;
    readonly source: FieldOf<E, Id | undefined> | RecordField<E, Id | undefined>;
    readonly target: FieldOf<E, Id | undefined> | RecordField<E, Id | undefined>;
    readonly kind?: FieldOf<E, string | undefined> | RecordField<E, string | undefined>;
    readonly sourcePort?: FieldOf<E, string | undefined> | RecordField<E, string | undefined>;
    readonly targetPort?: FieldOf<E, string | undefined> | RecordField<E, string | undefined>;
    readonly create?: (edge: {
        readonly source: Id;
        readonly target: Id;
        readonly kind?: string;
    } & EdgePorts, copied?: E) => E;
}

export type EdgeWrite = GraphRefusal | null;

export interface Graph<R> {
    fit(ids?: readonly Id[]): void;
    getView(): GraphView;
    setView(view: GraphView): void;
    setFilter(filter: ((record: R) => boolean) | undefined): void;
    scrollToNode(id: Id): boolean;
    focusNode(id: Id): boolean;
    getSelection(): readonly Id[];
    setSelection(ids: readonly Id[]): void;
    align(ids: readonly Id[], to: GraphAlign): void;
    distribute(ids: readonly Id[], axis: 'x' | 'y'): void;
    setCollapsed(id: Id, collapsed: boolean): void;
    setCollapsed(rows: CollapsedRows): void;
    isCollapsed(id: Id): boolean;
    getCollapsed(): CollapsedRows;
    collapseAll(): void;
    expandAll(): void;
    destroy(): void;
}

export type GraphAlign = 'start' | 'center' | 'end' | 'top' | 'middle' | 'bottom';

export type GraphAnimation = (graph: GraphMotionContext) => GraphMotion;

export type GraphClipboard<R> = (graph: GraphPartContext<R>) => GraphPart & {
    duplicate(ids: readonly Id[]): void;
};

export interface GraphClipboardOptions<R> {
    readonly copy: (record: R) => R | null;
}

export interface GraphConnectQuery<R> {
    readonly source: R;
    readonly target: R;
    readonly kind?: string;
    readonly sourcePort?: string;
    readonly targetPort?: string;
    readonly edge?: EdgeId;
}

export interface GraphEdge {
    readonly id: EdgeId;
    readonly source: Id;
    readonly target: Id;
    readonly kind?: string;
    readonly sourcePort?: string;
    readonly targetPort?: string;
}

export interface GraphEditMessages {
    readonly historyHelp: string;
    readonly removalHelp: string;
    readonly clipboardHelp: string;
    readonly reconnectHelp: string;
    history(kind: 'undo' | 'redo'): string;
    removed(node: string, edges: number): string;
    copied(node: string): string;
    pasted(node: string, edges: number): string;
    readonly pasteNothing: string;
    reconnecting(edge: string, end: 'source' | 'target'): string;
    cannotConnect(edge: string): string;
}

export interface GraphFields<R> {
    readonly id: (record: R) => Id;
    readonly edges?: EdgeAccessor;
    readonly kind?: FieldOf<R, string | undefined> | RecordField<R, string | undefined>;
    readonly parent?: FieldOf<R, Id | undefined> | RecordField<R, Id | undefined>;
    readonly position?: PointField<R>;
    readonly size?: SizeField<R>;
}

export type GraphHistory<R> = (graph: GraphPartContext<R>) => GraphPart & {
    step(write: () => void): void;
};

export type GraphInsert<R> = (graph: GraphPartContext<R>) => GraphPart;

export interface GraphInsertMessages {
    readonly insertHelp: string;
    insertNode(edge: string): string;
    readonly insertKind: string;
    inserted(node: string, source: string, target: string): string;
}

export interface GraphLayout {
    readonly nodes: ReadonlyMap<Id, NodeBox>;
    readonly edges: ReadonlyMap<EdgeId, EdgePath>;
    readonly parents: ReadonlyMap<Id, EdgePath>;
    readonly width: number;
    readonly height: number;
}

export interface GraphLayoutMessages {
    readonly arranging: string;
    readonly arranged: string;
    arrangeFailed(error: unknown): string;
    readonly retry: string;
}

export interface GraphMarks {
    node?(id: Id): readonly string[];
    edge?(id: EdgeId): readonly string[];
}

export interface GraphMessages {
    readonly graph: string;
    readonly help: string;
    zoom(percent: string): string;
    edge(source: string, target: string, kind: string | undefined, marks?: readonly string[]): string;
    readonly portHelp: string;
    port(node: string, port: string): string;
    connectFrom(source: string): string;
    readonly connectCancelled: string;
    saved(edge: string): string;
    deleted(edge: string): string;
    deletedMerged(edge: string, more: string, drawn: string): string;
    refused(refusal: GraphRefusal | undefined, edge: string): string;
    readonly save: string;
    readonly remove: string;
    readonly cancel: string;
    moving(node: string, x: string, y: string): string;
    moved(node: string, x: string, y: string): string;
    nodes(count: string): string;
    readonly moveCancelled: string;
    collapsed(group: string, hidden: string): string;
    expanded(group: string): string;
    grouping(node: string): string;
    inGroup(node: string, group: string | undefined): string;
    readonly groupCancelled: string;
    parentReadOnly(group: string): string;
    resizing(node: string, width: string, height: string): string;
    resized(node: string, width: string, height: string): string;
    readonly resizeCancelled: string;
    edited(node: string): string;
    readonly add: string;
    added(label: string): string;
    readonly table: string;
    readonly node: string;
    readonly values: string;
    readonly incoming: string;
    readonly outgoing: string;
    end(end: EdgeEnd): string;
    links(incoming: readonly string[], outgoing: readonly string[]): string;
    readOnly(node: string): string;
    readonly selected: string;
    selection(selected: boolean, count: number): string;
}

export type GraphMinimap = (root: HTMLElement, go: (x: number, y: number) => void) => MinimapView;

export interface GraphMotion {
    readonly on: boolean;
    box(id: Id, to: NodeBox): NodeBox;
    points(id: EdgeId, to: readonly Point[]): readonly Point[];
    readonly nodes: Iterable<Id>;
    readonly edges: Iterable<EdgeId>;
    from(rest: boolean): () => void;
    scrolled(dx: number, dy: number): void;
    end(): void;
    destroy(): void;
}

export interface GraphMotionContext {
    readonly root: HTMLElement;
    scene(): Scene;
    view(): Rect;
    zoom(): number;
    readonly nodes: ReadonlyMap<Id, {
        readonly el: HTMLElement;
    }>;
    readonly edges: ReadonlyMap<EdgeId, SVGPathElement>;
    near(): readonly Id[];
    boxOf(id: Id): NodeBox;
    pointsOf(id: EdgeId): readonly Point[];
    draw(): void;
}

export interface GraphOptions<R> {
    readonly store: Store<R>;
    readonly fields: GraphFields<R>;
    readonly node: NodeFactory<R>;
    readonly nodeSize?: NodeSize;
    readonly maxNodeSize?: Partial<Size>;
    readonly label?: string;
    readonly fit?: boolean;
    readonly readOnly?: ReadOnly<R>;
    readonly locale?: string;
    readonly messages?: Partial<GraphMessages & GraphEditMessages & GraphSnapMessages & GraphToolbarMessages & GraphInsertMessages & GraphLayoutMessages>;
    readonly icons?: IconMap;
    readonly kinds?: readonly string[];
    readonly marks?: GraphMarks;
    readonly edgeEditor?: EdgeEditorFactory;
    readonly nodeText?: (id: Id) => NodeText | undefined;
    readonly undrawn?: () => readonly Id[];
    readonly nodeEditor?: NodeEditorFactory<R>;
    readonly palette?: readonly PaletteEntry<R>[];
    readonly container?: (id: Id) => 'group' | 'lane' | undefined;
    readonly layout?: (graph: LayoutGraph, previous: GraphLayout | null) => GraphLayout | Promise<GraphLayout>;
    readonly edgeLabel?: (edge: GraphEdge) => string | undefined;
    readonly selection?: readonly Id[];
    readonly boxSelection?: boolean;
    readonly collapsed?: CollapsedRows;
    readonly onCollapsedChange?: (collapsed: CollapsedRows) => void;
    readonly filter?: (record: R) => boolean;
    readonly minimap?: GraphMinimap;
    readonly ports?: GraphPorts<R>;
    readonly resizeHandles?: GraphResizeHandles;
    readonly minNodeSize?: Size;
    readonly canResize?: (resize: NodeResize<R>) => boolean;
    readonly history?: GraphHistory<R>;
    readonly removal?: GraphRemoval<R>;
    readonly canRemove?: (removal: NodeRemoval<R>) => boolean;
    readonly clipboard?: GraphClipboard<R>;
    readonly reconnect?: GraphReconnect<R>;
    readonly snap?: GraphSnap<R>;
    readonly nodeToolbar?: GraphToolbar<R>;
    readonly insert?: GraphInsert<R>;
    readonly animation?: GraphAnimation;
    readonly canConnect?: (edge: GraphConnectQuery<R>) => boolean;
    readonly view?: GraphView;
    readonly onViewChange?: (view: GraphView) => void;
    readonly onSelectionChange?: (change: SelectionChange) => void;
    readonly onOpen?: (open: OpenInfo<R>) => void;
    readonly onMenu?: (menu: MenuInfo<R>) => void;
}

export interface GraphPart {
    readonly help: string;
    key(e: KeyboardEvent, at: Element): boolean;
    edge?(el: HTMLElement, ends: readonly Point[]): void;
    press?(e: PointerEvent): boolean;
    place?(): void;
    destroy?(): void;
}

export interface GraphPartContext<R> {
    readonly root: HTMLElement;
    readonly options: GraphOptions<R>;
    readonly messages: GraphMessages;
    scene(): Scene;
    idOf(el: Element): Id | undefined;
    nameOf(id: Id): string;
    namesOf(ids: readonly Id[]): string;
    selected(): readonly Id[];
    select(ids: readonly Id[]): void;
    editable(id?: Id): boolean;
    sayLocked(id: Id): boolean;
    say(text: string): void;
    write(run: () => void, name: string, ok: string): boolean;
    busy(): boolean;
    settle(id: Id | undefined): void;
    step(write: () => void): void;
    focused(): {
        readonly node: Id;
    } | {
        readonly edge: EdgeId;
        readonly from: Id;
        readonly dir: 'out' | 'in';
    } | null;
    edgeName(id: EdgeId): string;
    moveEnd(at: {
        readonly from: Id;
        readonly to: Id | undefined;
        readonly fromPort: string | undefined;
        readonly toPort: string | undefined;
        readonly moved: MovedEnd;
    }, pointer?: number): void;
    focusEdge(id: EdgeId, from: Id, dir: 'out' | 'in'): void;
    focusNode(id: Id): void;
    canStart(kind: 'connect' | 'move' | 'parent', id: Id): boolean;
    start(kind: 'connect' | 'move' | 'parent', id: Id): void;
    gesture(): {
        readonly id: Id;
        readonly kind: GraphPressKind;
        readonly tap: boolean;
    } | null;
    cancel(): void;
    adding(on?: boolean): boolean;
    movable(id: Id): boolean;
    view(): Rect;
    zoom(): number;
    at(client: Point): Point;
    nodeSize(): Size;
    label(id: EdgeId): (Point & {
        readonly half: number;
    }) | undefined;
    readonly stage: HTMLElement;
    readonly side: 'left' | 'right';
    choose(title: string, choices: readonly (readonly [
        text: string,
        run: () => void
    ])[], back: Id | undefined | (() => void), more?: HTMLElement): void;
    readonly remove: ((ids: readonly Id[]) => void) | undefined;
    readonly removal: ReturnType<GraphRemoval<R>> | undefined;
    readonly clipboard: ReturnType<GraphClipboard<R>> | undefined;
    readonly snap: ReturnType<GraphSnap<R>> | undefined;
}

export interface GraphPorts<R> {
    readonly of: (record: R) => readonly NodePort[];
    readonly route: (boxes: ReadonlyMap<Id, NodeBox>, portsOf: (id: Id) => readonly NodePort[] | undefined, edges: readonly LayoutEdge[], paths: Map<EdgeId, EdgePath>, solid: readonly NodeBox[], tidy: boolean) => void;
    readonly path: typeof portPath;
    readonly view: (root: HTMLElement) => PortView;
}

export type GraphPressKind = 'connect' | 'parent' | 'end' | 'move' | 'resize';

export interface GraphRead {
    readonly nodes: readonly Id[];
    readonly edges: readonly GraphEdge[];
    readonly outside: readonly GraphEdge[];
    readonly parent: ReadonlyMap<Id, Id>;
}

export type GraphReconnect<R> = (graph: GraphPartContext<R>) => GraphPart;

export type GraphRefusal = {
    readonly kind: 'self';
} | {
    readonly kind: 'duplicate';
} | {
    readonly kind: 'cycle';
    readonly path: readonly Id[];
} | {
    readonly kind: 'read-only';
};

export type GraphRemoval<R> = (graph: GraphPartContext<R>) => GraphPart & {
    remove(ids: readonly Id[]): void;
    can(ids: readonly Id[]): boolean;
};

export type GraphResizeHandles = (root: HTMLElement) => ResizeView;

export interface GraphSceneOptions<R = unknown> extends SceneOptions {
    readonly node?: (id: Id, record: R, box: NodeBox) => readonly SceneItem[];
}

export type GraphSideName = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export type GraphSnap<R> = (graph: GraphPartContext<R>) => GraphPart & {
    drag(id: Id, moving: ReadonlyMap<Id, NodeBox>, b: NodeBox): NodeBox;
    step(id: Id, moving: ReadonlyMap<Id, NodeBox>, b: NodeBox, dx: number, dy: number, step: number): NodeBox;
    lined(): string;
    clear(): void;
    align(ids: readonly Id[], to: GraphAlign): void;
    distribute(ids: readonly Id[], axis: 'x' | 'y'): void;
    readonly title: string;
    ask(ids: readonly Id[], back: Id | undefined): void;
    able(ids: readonly Id[]): readonly Id[];
};

export interface GraphSnapMessages {
    readonly snapHelp: string;
    lined(side: GraphSideName, node: string): string;
    readonly align: string;
    alignTo(side: GraphSideName): string;
    distribute(axis: 'x' | 'y'): string;
    aligned(nodes: string, side: GraphSideName): string;
    distributed(nodes: string, axis: 'x' | 'y'): string;
    readonly alignFew: string;
}

export interface GraphSnapOptions {
    readonly guides?: boolean;
    readonly grid?: number;
    readonly distance?: number;
}

export type GraphToolbar<R> = (graph: GraphPartContext<R>) => GraphPart;

export interface GraphToolbarAction {
    readonly id: string;
    readonly label: string;
    readonly pressed?: boolean;
    run(ids: readonly Id[]): void;
}

export interface GraphToolbarMessages {
    readonly nodeToolbarHelp: string;
    nodeToolbar(node: string): string;
    readonly connectNode: string;
    readonly moveNode: string;
    readonly parentNode: string;
    readonly duplicateNode: string;
    readonly selectMore: string;
    pressTarget(kind: GraphPressKind): string;
}

export interface GraphToolbarOptions<R> {
    actions?(own: readonly GraphToolbarAction[], records: readonly R[]): readonly GraphToolbarAction[];
}

export interface GraphView {
    readonly zoom: number;
    readonly x: number;
    readonly y: number;
}

export interface LayeredOptions {
    readonly direction?: 'down' | 'right';
    readonly nodeGap?: number;
    readonly layerGap?: number;
    readonly previous?: GraphLayout;
    readonly container?: (id: Id) => 'group' | 'lane' | undefined;
}

export interface LayoutEdge {
    readonly id: EdgeId;
    readonly source: Id;
    readonly target: Id;
    readonly look?: string;
    readonly sourcePort?: string;
    readonly targetPort?: string;
}

export interface LayoutGraph {
    readonly nodes: readonly LayoutNode[];
    readonly edges: readonly LayoutEdge[];
}

export interface LayoutNode {
    readonly id: Id;
    readonly width: number;
    readonly height: number;
    readonly fixed?: Point;
    readonly parent?: Id;
    readonly ports?: readonly NodePort[];
}

export interface ListEdgeOptions {
    readonly points?: 'in' | 'out';
    readonly acyclic?: boolean;
}

export interface MinimapView {
    draw(layout: GraphLayout, origin: Point, containers: {
        has(id: Id): boolean;
    }): void;
    show(area: NodeBox): number;
    destroy(): void;
}

export interface NodeBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface NodeEditor {
    save(): void;
    destroy?(): void;
}

export type NodeEditorFactory<R> = (el: HTMLElement, record: R) => NodeEditor;

export type NodeFactory<R> = (el: HTMLElement) => NodeView<R>;

export interface NodePort {
    readonly id: string;
    readonly side: PortSide;
    readonly at?: number;
    readonly label?: string;
}

export interface NodeRemoval<R> {
    readonly records: readonly R[];
}

export interface NodeResize<R> {
    readonly id: Id;
    readonly record: R;
    readonly size: Size;
}

export interface NodeSize {
    readonly width: number | 'auto';
    readonly height: number | 'auto';
}

export interface NodeText {
    readonly name: string;
    readonly values?: string;
}

export interface NodeView<R> {
    update(record: R, index: number): void;
    flush?(): void;
    destroy(): void;
}

export interface OrthogonalOptions {
    readonly margin?: number;
    readonly sides?: 'top-bottom' | 'left-right';
}

export declare const PERT_MESSAGES: Required<PertMessages>;

export interface PaletteEntry<R> {
    readonly label: string;
    create(): R;
}

export type PertFields<R> = TaskFieldMap<R> & {
    readonly name?: FieldOf<R, string | undefined> | RecordField<R, string | undefined>;
};

export interface PertGraph<R> {
    readonly options: Omit<GraphOptions<R>, 'node' | 'nodeSize' | 'layout'> & {
        readonly nodeSize?: Size;
        readonly layout?: (graph: LayoutGraph, previous: GraphLayout | null) => GraphLayout;
    };
    readonly node: NodeFactory<R>;
    values(id: Id): PertNode | undefined;
    text(id: Id): PertText | undefined;
    scale(): TimeScale | undefined;
}

export interface PertMessages {
    duration(work: number, minutesPerDay?: number, units?: DurationUnits): string;
    values(t: PertText): string;
    readonly type: string;
    readonly lag: string;
    readonly notLag: string;
    readonly units?: DurationUnits;
    readonly elapsed?: string;
}

export interface PertNode {
    readonly kind: TaskKind;
    readonly start?: Minute;
    readonly end?: Minute;
    readonly duration?: number;
    readonly scheduled?: ScheduledTask<string>;
}

export interface PertOptions<R> {
    readonly id: (record: R) => Id;
    readonly zone: string;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly project?: ProjectAnchor;
    readonly result?: ScheduleResult<Id, string>;
    readonly locale?: string;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
    readonly calendarSystem?: string;
    readonly messages?: Partial<PertMessages>;
    readonly workDay?: {
        readonly hoursPerDay: number;
        readonly daysPerWeek: number;
    };
    readonly units?: DurationUnits;
    readonly elapsed?: string;
    readonly timeAxis?: PertTimeAxis;
    readonly summaries?: 'node' | 'container';
}

export interface PertText {
    readonly name: string;
    readonly kind: TaskKind;
    readonly scheduled: boolean;
    readonly critical: boolean;
    readonly start?: string;
    readonly end?: string;
    readonly duration?: string;
    readonly totalSlack?: string;
    readonly freeSlack?: string;
}

export interface PertTimeAxis {
    readonly zoom: ZoomLevel;
    readonly hideNonWorking?: boolean;
    readonly weekStart?: number;
    readonly rowGap?: number;
}

export interface Point {
    readonly x: number;
    readonly y: number;
}

export type PointField<R> = RecordField<R, Point | undefined> | {
    readonly x: FieldOf<R, number | undefined>;
    readonly y: FieldOf<R, number | undefined>;
};

export interface PortRelation extends Relation, EdgePorts {
}

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export interface PortView {
    draw(id: Id, ports: readonly NodePort[], fixed: boolean, place: (el: HTMLElement) => void): HTMLElement;
    prune(keep: {
        has(id: Id): boolean;
    }): void;
    at(el: Element): {
        readonly id: Id;
        readonly port: string;
    } | undefined;
    mark(ends: readonly (readonly [
        Id | undefined,
        string | undefined
    ])[]): void;
}

export interface ResizeEdge {
    readonly x: -1 | 0 | 1;
    readonly y: -1 | 0 | 1;
}

export interface ResizeView {
    readonly el: HTMLElement;
    edge(target: Element): ResizeEdge | undefined;
}

export interface Size {
    readonly width: number;
    readonly height: number;
}

export type SizeField<R> = RecordField<R, Size | undefined> | {
    readonly width: FieldOf<R, number | undefined>;
    readonly height: FieldOf<R, number | undefined>;
};

export interface TreeOptions {
    readonly direction?: 'down' | 'right' | 'radial';
    readonly nodeGap?: number;
    readonly layerGap?: number;
    readonly opposite?: (id: Id) => boolean;
    readonly beside?: (id: Id) => 'before' | 'after' | undefined;
}

export declare function attachPorts(graph: LayoutGraph, layout: GraphLayout): GraphLayout;

export declare function createGraph<R>(container: HTMLElement, options: GraphOptions<R>): Graph<R>;

export declare const graphAnimation: () => GraphAnimation;

export declare const graphClipboard: <R>({ copy }: GraphClipboardOptions<R>) => GraphClipboard<R>;

export declare const graphHistory: <R>(graph: GraphPartContext<R>) => ReturnType<GraphHistory<R>>;

export declare const graphInsert: <R>(graph: GraphPartContext<R>) => GraphPart;

export declare const graphMinimap: GraphMinimap;

export declare function graphPorts<R>(of: (record: R) => readonly NodePort[]): GraphPorts<R>;

export declare const graphReconnect: <R>(graph: GraphPartContext<R>) => GraphPart;

export declare const graphRemoval: <R>(graph: GraphPartContext<R>) => ReturnType<GraphRemoval<R>>;

export declare const graphResizeHandles: GraphResizeHandles;

export declare function graphScene<R>(graph: Graph<R>, options: GraphSceneOptions<R>): Scene;

export declare const graphSnap: ({ guides, grid, distance }?: GraphSnapOptions) => <R>(graph: GraphPartContext<R>) => ReturnType<GraphSnap<R>>;

export declare const graphToolbar: <R>({ actions }?: GraphToolbarOptions<R>) => GraphToolbar<R>;

export declare function layered(graph: LayoutGraph, options?: LayeredOptions): GraphLayout;

export declare function listEdges<R>(store: Store<R>, id: (record: R) => Id, field: FieldOf<R, readonly Relation[] | undefined> | RelationField<R>, options?: ListEdgeOptions): EdgeAccessor;

export declare function orthogonal(graph: LayoutGraph, layout: GraphLayout, options?: OrthogonalOptions): GraphLayout;

export declare function pert<R>(store: Store<R>, fields: PertFields<R>, options: PertOptions<R>): PertGraph<R>;

export declare function readGraph<R>(source: RowSource<R>, fields: GraphFields<R>): GraphRead;

export declare function storeEdges<E>(store: Store<E>, fields: EdgeStoreFields<E>, options?: {
    readonly acyclic?: boolean;
}): EdgeAccessor;

export declare function tree(graph: LayoutGraph, options?: TreeOptions): GraphLayout;
```
