# @flowact/kanban API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { evenKeys, isOrderKey, keyBetween, keysBetween, type FirstViewOptions, type RankField, type RankOrder } from '@flowact/dom';

export { type IconMap, type IconName } from '@flowact/time-editor/icons';

export type ApplyResult<R> = {
    readonly ok: true;
    readonly tx: Transaction<R> | null;
} | {
    readonly ok: false;
    readonly refusal: Extract<MoveRefusal, {
        kind: 'stale';
    }>;
};

export interface Board<R> {
    readonly columns: readonly BoardColumn[];
    readonly lanes: readonly BoardLane[];
    readonly cells: readonly (readonly BoardCell[])[];
    cell(column: Scalar, lane?: Scalar): BoardCell | undefined;
    planMove(ids: readonly Id[], target: MoveTarget): MovePlan<R>;
    planRebalance(column: Scalar, lane?: Scalar): MovePlan<R>;
}

export interface BoardCell {
    readonly column: Scalar;
    readonly lane: Scalar;
    readonly ids: readonly Id[];
    readonly count: number;
    readonly limit: number | null;
    readonly wip: WipState;
}

export interface BoardColumn {
    readonly id: Scalar;
    readonly label: string;
    readonly defined: boolean;
    readonly count: number;
    readonly limit: number | null;
    readonly wip: WipState;
}

export interface BoardConfig<R> {
    readonly column: FieldOf<R, Scalar> | RecordField<R, Scalar>;
    readonly columns: readonly KanbanColumn[];
    readonly lane?: FieldOf<R, Scalar> | RecordField<R, Scalar>;
    readonly lanes?: readonly KanbanLane[];
    readonly rank: FieldOf<R, string> | RankField<R>;
    readonly filter?: (record: R) => boolean;
    readonly sort?: readonly SortKey<R>[];
}

export interface BoardLane {
    readonly id: Scalar;
    readonly label: string;
    readonly defined: boolean;
    readonly count: number;
}

export type BoardSource<R> = RowSource<R> & {
    readonly version?: number;
};

export interface CardEditor<R> {
    read(): Partial<R>;
    destroy?(): void;
}

export interface CardEditorContext<R> {
    readonly record: R;
    readonly fields: readonly CardField<R>[];
}

export type CardEditorFactory<R> = (el: HTMLElement, ctx: CardEditorContext<R>) => CardEditor<R>;

export interface CardField<R> {
    readonly key: keyof R & string;
    readonly label: string;
    readonly type?: 'text' | 'number' | 'select';
    readonly options?: readonly {
        readonly value: Scalar;
        readonly label: string;
    }[];
    readonly validate?: (value: unknown, record: R) => string | null;
    readonly time?: TimeField<R>;
    readonly end?: TimeField<R>;
    readonly duration?: DurationField<R>;
    readonly workDay?: {
        readonly hoursPerDay: number;
        readonly daysPerWeek: number;
    };
    readonly relations?: FieldOf<R, readonly Relation[]> | RelationField<R>;
    readonly cardName?: (record: R) => string;
}

export type CardIcon = 'calendar' | 'check' | 'alert' | 'arrow-up' | 'arrow-down' | 'link';

export interface CardParts<R> {
    readonly title: (record: R) => string;
    readonly key?: (record: R) => string | undefined;
    readonly flag?: (record: R) => {
        readonly label: string;
        readonly tone: CardTone;
        readonly icon?: CardIcon;
    } | undefined;
    readonly labels?: (record: R) => readonly {
        readonly text: string;
        readonly color?: string;
    }[] | undefined;
    readonly progress?: (record: R) => number | undefined;
    readonly due?: (record: R) => {
        readonly text: string;
        readonly label?: string;
        readonly tone?: CardTone;
    } | undefined;
    readonly counts?: readonly {
        readonly icon: CardIcon;
        readonly value: (record: R) => string | number | undefined;
        readonly label: (value: string | number) => string;
    }[];
    readonly people?: (record: R) => readonly {
        readonly name: string;
        readonly color?: string;
    }[] | undefined;
    readonly editLabel?: (record: R) => string;
}

export interface CardPatch<R> {
    readonly id: Id;
    readonly patch: Partial<R>;
}

export interface CardPlace {
    readonly column: Scalar;
    readonly lane: Scalar;
    readonly index: number;
}

export type CardTone = 'danger' | 'warning' | 'neutral';

export interface CardView<R> extends RowView<R> {
    flush?(): void;
}

export type CollapseKind = 'column' | 'lane';

export declare const DEFAULT_COLUMN_MESSAGES: KanbanColumnMessages;

export declare const DEFAULT_MESSAGES: Required<KanbanMessages>;

export interface DragInfo {
    readonly ids: readonly Id[];
    readonly via: 'pointer' | 'keyboard';
}

export interface Kanban<R> {
    update(next?: KanbanUpdate<R>): void;
    readonly element: HTMLElement;
    getBoard(): Board<R>;
    getSelection(): readonly Id[];
    setSelection(ids: readonly Id[]): void;
    setColumns(columns: readonly KanbanColumn[]): void;
    setLanes(lanes: readonly KanbanLane[]): void;
    setFilter(filter: ((record: R) => boolean) | undefined): void;
    setSort(keys: readonly SortKey<R>[] | null): void;
    setCardHeight(height: number | 'auto'): void;
    isCollapsed(kind: CollapseKind, id: Scalar): boolean;
    setCollapsed(kind: CollapseKind, id: Scalar, collapsed: boolean): void;
    setCollapsed(collapsed: KanbanCollapsed): void;
    getCollapsed(): KanbanCollapsed;
    scrollToCard(id: Id): boolean;
    focusCard(id: Id): boolean;
    destroy(): void;
}

export type KanbanCallbacks = {
    readonly [K in keyof KanbanEvents as `on${Capitalize<K>}`]?: (event: KanbanEvents[K]) => void;
};

export interface KanbanCollapsed {
    readonly columns?: readonly Scalar[];
    readonly lanes?: readonly Scalar[];
}

export interface KanbanColumn {
    readonly id: Scalar;
    readonly label: string;
    readonly limit?: WipLimit;
}

export interface KanbanColumnChange {
    readonly kind: 'move' | 'rename';
    readonly id: Scalar;
    readonly columns: readonly KanbanColumn[];
}

export type KanbanColumnEdit = (context: KanbanColumnEditContext) => KanbanColumnEditPart;

export interface KanbanColumnMessages {
    readonly columnKeys: string;
    columnName(label: string): string;
    columnMoved(label: string, position: number, count: number): string;
    columnNotMoved(label: string, position: number, count: number): string;
    columnRenamed(from: string, to: string): string;
    columnRefused(label: string, reason: string): string;
}

export interface KanbanEvents {
    readonly selectionChange: SelectionChange;
    readonly focusChange: {
        readonly id: Id | null;
    };
    readonly dragStart: DragInfo;
    readonly dragCancel: DragInfo;
    readonly move: DragInfo & {
        readonly from: readonly CardPlace[];
        readonly to: CardPlace;
    };
    readonly moveRefused: DragInfo & {
        readonly to: CardPlace;
        readonly refusal: MoveRefusal;
    };
    readonly collapsedChange: KanbanCollapsed;
    readonly columnChange: KanbanColumnChange;
}

export interface KanbanFirstView<R> extends FirstViewOptions {
    readonly card: (record: R) => string;
}

export interface KanbanLane {
    readonly id: Scalar;
    readonly label: string;
}

export interface KanbanMessages {
    readonly board: string;
    help(editable: boolean, related: boolean): string;
    readonly selected: string;
    readonly dropPosition: string;
    readonly card: string;
    wip(state: 'at' | 'over' | 'blocked', inLane: boolean): string;
    column(label: string, count: number, limit: number | null, state: string): string;
    lane(label: string, count: number): string;
    toggleColumn(collapsed: boolean, label: string): string;
    toggleLane(collapsed: boolean, label: string): string;
    cell(name: string, shown: number, count: number, limit: number | null, state: string): string;
    position(name: string, index: number, of: number): string;
    refused(refusal: MoveRefusal, place: string): string;
    dropBlocked(reason: string): string;
    readOnly(name: string): string;
    cards(count: number): string;
    pickedUp(name: string, position: string): string;
    dropped(name: string, position: string): string;
    notMoved(name: string, position: string): string;
    cannotMove(name: string, reason: string): string;
    writeFailed(error: unknown): string;
    readonly moveCancelled: string;
    readonly sorted: string;
    history(kind: 'undo' | 'redo'): string;
    selection(selected: boolean, count: number): string;
    editCard(name: string): string;
    related(count: number): string;
    relatedCard(index: number, of: number): string;
    readonly noRelated: string;
    readonly addRelation: string;
    relation(name: string, kind: string | undefined): string;
    missingCard(id: Id): string;
    removeRelation(relation: string): string;
    relationChanged(added: boolean, relation: string): string;
    readonly editDiscarded: string;
    readonly overdue: string;
    readonly cancel: string;
    readonly save: string;
}

export interface KanbanOptions<R> extends BoardConfig<R>, KanbanCallbacks {
    readonly store: Store<R>;
    readonly card: (el: HTMLElement) => CardView<R>;
    readonly cardHeight: number | 'auto';
    readonly laneHeight?: number;
    readonly columnWidth?: number;
    readonly label?: string;
    readonly selection?: readonly Id[];
    readonly onOpen?: (open: OpenInfo<R>) => void;
    readonly onMenu?: (menu: MenuInfo<R>) => void;
    readonly readOnly?: ReadOnly<R>;
    readonly canDrop?: (drop: DropQuery<R>) => boolean;
    readonly columnEdit?: KanbanColumnEdit;
    readonly canChangeColumn?: (change: KanbanColumnChange) => boolean | string;
    readonly messages?: Partial<KanbanMessages & KanbanColumnMessages>;
    readonly icons?: IconMap;
    readonly fields?: readonly CardField<R>[];
    readonly collapsed?: KanbanCollapsed;
    readonly editor?: CardEditorFactory<R>;
    readonly zone?: string;
    readonly calendar?: TimeEditorOptions['calendar'];
    readonly timeEditorMessages?: Partial<TimeEditorMessages>;
    readonly dateGrid?: TimeEditorOptions['dateGrid'];
    readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
    readonly weekStart?: number;
    readonly cardDate?: TimeField<R>;
    readonly cardEnd?: TimeField<R>;
    readonly overdue?: boolean | ((record: R) => boolean);
    readonly now?: () => WallTime;
    readonly locale?: string;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
    readonly calendarSystem?: string;
    readonly relations?: FieldOf<R, readonly Relation[]> | RelationField<R>;
}

export interface KanbanSceneBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface KanbanSceneCardContext<R = unknown> {
    readonly id: Id;
    readonly record: R;
    readonly index: number;
    readonly box: KanbanSceneBox;
}

export interface KanbanSceneOptions<R = unknown> extends SceneOptions {
    readonly card?: (ctx: KanbanSceneCardContext<R>) => readonly SceneItem[];
}

export type KanbanUpdate<R> = {
    readonly [K in 'overdue' | 'now']?: KanbanOptions<R>[K] | undefined;
};

export type MovePlan<R> = {
    readonly ok: true;
    readonly patches: readonly CardPatch<R>[];
    readonly warnings: readonly WipBreach[];
    readonly version: number | null;
} | {
    readonly ok: false;
    readonly refusal: Exclude<MoveRefusal, {
        kind: 'stale';
    }>;
};

export type MoveRefusal = {
    readonly kind: 'stale';
} | {
    readonly kind: 'unknown-column';
    readonly column: Scalar;
} | {
    readonly kind: 'unknown-lane';
    readonly lane: Scalar;
} | {
    readonly kind: 'unknown-card';
    readonly id: Id;
} | ({
    readonly kind: 'wip';
} & WipBreach) | {
    readonly kind: 'not-allowed';
};

export interface MoveTarget {
    readonly column: Scalar;
    readonly lane?: Scalar;
    readonly index: number;
}

export interface WipBreach {
    readonly scope: 'column' | 'cell';
    readonly column: Scalar;
    readonly lane: Scalar;
    readonly limit: number;
    readonly count: number;
}

export interface WipLimit {
    readonly max?: number;
    readonly perLane?: ReadonlyMap<Scalar, number>;
    readonly policy?: 'warn' | 'block';
}

export type WipState = 'ok' | 'at' | 'over';

export declare function applyMove<R>(store: Store<R>, plan: Extract<MovePlan<R>, {
    ok: true;
}>): ApplyResult<R>;

export declare function createKanban<R>(container: HTMLElement, options: KanbanOptions<R>): Kanban<R>;

export declare function deriveBoard<R>(source: BoardSource<R>, config: BoardConfig<R>): Board<R>;

export declare function kanbanCard<R>(parts: CardParts<R>): (el: HTMLElement) => CardView<R>;

export declare function kanbanColumnEdit(core: KanbanColumnEditContext): KanbanColumnEditPart;

export declare function kanbanFirstView<R>(options: Omit<KanbanOptions<R>, 'card' | 'editor'>, first: KanbanFirstView<R>): string;

export declare function kanbanScene<R>(kanban: Kanban<R>, options: KanbanSceneOptions<R>): Scene;
```
